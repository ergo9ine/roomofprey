// @ts-check
/*
 * Pack-3 (`검은방 3` / Room of Prey 3) host world-input lane (cursor3 pipeline).
 *
 * Owns the idle-room tap/keypad/OK legs, the world nav (cursor + camera), the
 * derived kind-3 sprite-object hit list, the world gate/vibrate seams, the
 * touch/dispatch verdict publishers and the parked-dispatch completion
 * journal. Extracted from `src/packs/rop3/index.js` lines 8701-9198; every ARM
 * `@0x...` provenance comment and `canvas.dataset.rop3*` key is preserved
 * verbatim. All shared mutable host state lives on `c.state.<group>.<field>`
 * (see `./state.js`) and every cross-lane method is called dynamically through
 * `c.<fn>(...)`. Stage 3C-1c is ADDITIVE ONLY: `src/packs/rop3/index.js`
 * keeps its local copies until the follow-up cutover.
 */

import {
  hitTestRoP3,
  rop3CameraState,
  rop3MapViewRect,
  ROP3_EDGE_NONE,
  ROP3_TRIGGER_ENTRY,
  ROP3_TRIGGER_OK,
  spriteCollisionRectRoP3,
  worldInputEnabledRoP3,
} from '../domain/cursor.js';
import * as ROP3W from '../domain/world.js';
import { ROP3_HUD_ACT_TO_KEY } from '../presentation/render/hud.js';
import { parseSpriteRecord3 } from '../presentation/render/sprite.js';
import { rop3RoomSpritePair } from '../domain/data/sprites.js';

// ================= RO P3 WORLD INPUT (cursor3 pipeline) =================
// The RoP3 equivalent of RoP2's canvas world tap: an idle-room pointerdown
// at a logical (240x400) point, outside every owning surface (HUD band,
// menu, select, popup, gameover, credits, minigame, title), resolves
// through resolveRoP3WorldInput() — GameFrame_checkTouchPoint world stage +
// Cursor_moveX/Y + checkMapEdge (gate-first, priority LEFT->RIGHT->UP->DOWN)
// + checkObject (priority edge -> door kind2 -> sprite-object kind3 ->
// zone kind4, miss -999) — and the host dispatches the verb the verdict
// names: hotspot -> session.dispatchEvent(trigger 2, eventId)
// (EventMgr_OnEventMsgOkKey @0x4beb8), edge -> session.moveEdge(dir+1)
// (EventMgr_onMsgMoveEdge @0x4be64 trigger 255, slot-direct _eventManager
// [0x418+dir]). A verb the VM does not expose THROWS the greppable
// `rop3 world input MISSING` from cursor3.js — the host never invents one.
//
// The host owns the cursor + camera the pure functions thread through
// (native Cursor bank + Map camera). The screen<->world window is pinned
// to the Map_initVar camera the renderer actually paints with
// (boot.roomOrigin draws at showX-camX/showY-camY and the frozen renderer
// has no host-camera scroll), so hits stay consistent with the pixels.
//
// The kind-3 sprite-object hit list is the ONE thing the VM does not
// expose: it is derived from the live room model — every placed
// `sno/SPR_NO_%02d` record's collision[action 0] box (+230 in a second-set room, P3-C09) (the Objects_loadObject
// loader default; Objects_getEvtObjCol @0x83800 kind 3 reads the current
// action) translated by the record x/y, with the shared-object banks
// (Objects_moveXY op31 kind3 -> game.objPos, Objects_setShow op43 kind3 ->
// game.objShow) applied. A record with no collision box (0x7FFF sentinel /
// zero size) keeps a zero-size rect and can never pass the inclusive
// overlap test — never widened to make a tap land.
// [rop3-host-r4]

// S05-03: Retain distinct raw key identity so mixing digit and arrow aliases
// does not trigger double-click.
const NATIVE_ROOM_CODES = Object.freeze({
  ArrowUp: -1,
  ArrowDown: -2,
  ArrowLeft: -3,
  ArrowRight: -4,
  '8': 0x32, // approved PC numpad UP -> native phone 2 UP
  '2': 0x38, // approved PC numpad DOWN -> native phone 8 DOWN
  '4': 0x34,
  '6': 0x36,
  '5': 0x35,
  Enter: -5,
  ' ': -5,
  Escape: -16,
  Backspace: -16,
});

/** Mapped alias -> native phone key code (the KeyProc direction/OK/CLR table). */
const ROOM_ALIAS_CODES = Object.freeze({ up: -1, down: -2, left: -3, right: -4, OK: -5, CLR: -16 });

/**
 * Map_getCameraState 0x7254c == 0 counterpart: a scripted camera move
 * owns movement while active; completed descriptors never block.
 * @param {any} c
 * @returns {any}
 */
function rop3WorldCameraState(c) {
  return rop3CameraState(c.rop3.session);
}

/**
 * Parse (and cache) one sprite definition record for the kind-3 hit list.
 * @param {any} c
 * @param {string} definition
 * @param {any[]} raw
 * @returns {any} the parsed record or null
 */
function readRop3SpriteDef(c, definition, raw) {
  const cache = c.state.art.spriteDefCache;
  let rec = cache.get(definition);
  if (rec !== undefined) return rec;
  const entry = raw.find((item) => item.name === definition && item.payloadHex);
  try {
    rec = entry
      ? parseSpriteRecord3(Uint8Array.from(String(entry.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name)
      : null;
  } catch { /* expected: an undecodable sprite record stays a null definition */ rec = null; }
  cache.set(definition, rec);
  return rec;
}

/**
 * Build one kind-3 sprite-object hit entry from a placed room record.
 * @param {any} c
 * @param {any} placed
 * @param {number} i
 * @param {any} scene
 * @param {any[]} raw
 * @param {any} g
 * @returns {{ x: number, y: number, eventId: number|null, enabled: boolean, rect: { x: number, y: number, w: number, h: number } }}
 */
function buildRop3WorldObject(c, placed, i, scene, raw, g) {
  const definition = rop3RoomSpritePair(placed.resourceId, scene?.roomId).definition; // [P3-C09] +230 in a second-set room (descriptor id @0x848b8)
  const rec = readRop3SpriteDef(c, definition, raw);
  // Objects_getEvtObjCol @0x83800 kind 3: collision[record+0x17], the
  // action Objects_setMotion @0x836ec kind 3 wrote (session reader).
  const col = spriteCollisionRectRoP3(rec?.collision, c.rop3.session.spriteMotion(i));
  const moved = g.objPos?.[`3:${i}`];
  const shown = g.objShow?.[`3:${i}`];
  return {
    x: Number.isInteger(moved?.x) ? moved.x : placed.x,
    y: Number.isInteger(moved?.y) ? moved.y : placed.y,
    eventId: placed.eventId ?? null,
    enabled: shown !== false,
    rect: col && col.w > 0 && col.h > 0
      ? { x: col.x, y: col.y, w: col.w, h: col.h }
      : { x: 0, y: 0, w: 0, h: 0 },
  };
}

// [rop3-host-r4]
/**
 * The derived kind-3 sprite-object hit list for the live room model.
 * @param {any} c
 * @returns {any[]}
 */
function rop3WorldObjects(c) {
  const session = c.rop3.session;
  const g = session.game;
  const key = `${session.mapId}:${JSON.stringify(g.spriteMotions ?? {})}`;
  const cache = c.state.art.worldObjCache;
  if (cache && cache.key === key) return cache.list;
  const scene = c.rop3.pack3.scenario.byScene.get(session.mapId);
  const raw = c.rop3.pack3.spritesJson?.sprites ?? [];
  const list = [];
  for (const [i, placed] of (scene?.sprites ?? []).entries()) {
    list.push(buildRop3WorldObject(c, placed, i, scene, raw, g));
  }
  c.state.art.worldObjCache = { key, list };
  return list;
}

/**
 * Publish the +0x41c banner/camera gate state for a refused tap.
 * @param {any} c
 * @param {string|null} reason
 * @param {{ accepted?: boolean }} [options]
 * @returns {void}
 */
function publishRop3WorldGate(c, reason, { accepted = false } = {}) {
  const g = c.rop3.session.game;
  c.canvas.dataset.rop3WorldGate = JSON.stringify({
    accepted,
    reason: accepted ? null : reason,
    titleBannerStep: g.titleBannerStep ?? -1, // signed: -1 open, 0..24 banner
    cameraState: rop3WorldCameraState(c),
    wait: c.rop3.session.wait ?? null,
  });
}

/* S08-07 SM_Vibrator @0x8a8b8: read the live vibrate gate (option cell 9,
 *  written by SM_SetVibrator @0x8a048) and forward the duration to the
 *  device. world3's Map_SetEffShake asks for 500 ms (@0x747e0). */
/**
 * @param {any} c
 * @param {number} ms
 * @returns {void}
 */
function rop3WorldVibrate(c, ms) {
  let on = 0;
  try { on = c.rop3OptionCells()[9]; } catch { /* expected: option cells unavailable in minimal harnesses */ on = 0; }
  if (!on || !(on & 0xff)) return;
  try { globalThis.navigator?.vibrate?.(ms); } catch { /* expected: no vibrator on this host */ }
}

/**
 * Live cursor/camera ARE the VM's native blocks (session.world3); the host
 * supplies the kind-3 hit list and the clock through these seams.
 * @param {any} c
 * @returns {any}
 */
function buildRop3World3Hooks(c) {
  return {
    norObjects: () => rop3WorldObjects(c),
    now: () => c.rop3WallNow(),
    /** @param {any} ms */
    vibrate: (ms) => rop3WorldVibrate(c, ms), // SM_Vibrator @0x8a8b8
    // [rop3-parity-title-menu] the Graphics page cells' native readers:
    // Map_drawFgi @0x73750 / Map_drawMap @0x758c0 (cell 3), Map_drawBgi
    // @0x72da0 (cell 4), Objects_drawObject @0x83b0c (cell 3, _cTObj) and
    // @0x83e20 (cell 5, _cParObj).
    drawOptions: () => {
      const cells = c.rop3OptionCells();
      return { fgiOption: cells[3], bgiOption: cells[4], topObjects: cells[3], parObjects: cells[5], miscFx: cells[5] };
    },
    // Cursor_initValue @0x372d8 reads GameData_getCashSwitch(0) — the RAM
    // cash bank MainFrame_Initialize loads @0x6e704 / the purchase updates.
    cashSwitch: () => {
      try { return c.state.session.host.saves.loadCashData()?.cash?.[0] ?? 0; } catch { /* expected: cash bank absent in minimal harnesses */ return 0; }
    },
    // GameFrame_KeyProc @0x50f3c non-direction table arms (executed by the
    // VM frame processor after the latch/gate checks).
    /** @param {any} key */
    keyArm: (key) => c.state.session.sessionObj.hudKeyArm(key),
    // GameFrame_checkTouchPoint @0x4f808 classifies the PENDING point
    // against the element's T_D_IG page 0 when GameFrame_Process consumes
    // it (@0x51e94) — never on the host tap event. The VM reads the live
    // decoded bank through this seam.
    hudTouch: () => c.state.art.touchLayouts?.['td/T_D_IG'] ?? null,
    isMenuOpen: () => c.state.shell.shell.leaf !== null || c.state.shell.shell.menu !== null,
  };
}

/**
 * Rebuild the world nav on the live map: Cursor_initValue + Map_initVar and
 * the kind-3/clock hooks the VM reads while moving the cursor.
 * @param {any} c
 * @returns {void}
 */
function rop3ResetWorldNav(c) {
  const session = c.rop3.session;
  const scene = c.rop3.pack3.scenario.byScene.get(session.mapId);
  const dims = scene ? c.rop3.pack3.imageDimensions.get(scene.imageId) : null;
  c.state.art.worldObjCache = null;
  if (!scene || !dims) {
    c.state.world.nav = null;
    c.canvas.dataset.rop3WorldCursor = '';
    return;
  }
  const view = rop3MapViewRect(dims.w, dims.h); // Map_initVar @0x71600
  // [rop3-parity-room] the live cursor/camera ARE the VM's native blocks
  // (session.world3); the host supplies the kind-3 hit list and the clock.
  session.world3Hooks = {
    ...(session.world3Hooks ?? {}),
    ...buildRop3World3Hooks(c),
  };
  c.state.world.nav = {
    mapId: session.mapId,
    view,
    /** @returns {any} */
    get cursor() { return rop3World3Cursor(c); },
    /** @returns {{ x: number, y: number }} */
    get camera() {
      const v = ROP3W.rop3WorldView(c.rop3.session.world3);
      return { x: v.camX, y: v.camY };
    },
  };
  publishRop3IdleNav(c, c.state.world.nav);
}

/**
 * The legacy cursor shape (cursor3 readers) over the VM's cursor block.
 * @param {any} c
 * @returns {any}
 */
function rop3World3Cursor(c) {
  const v = ROP3W.rop3WorldView(c.rop3.session.world3);
  return { ...v.cursor, type: v.cursor.type, itemId: v.cursor.item, itemSlot: v.cursor.slot, edgeDir: v.cursor.edgeDir };
}

/**
 * Publish a HUD page-0 act consumed by the world touch pipeline.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @param {number} act
 * @param {any} res
 * @returns {string|null} the verdict, or null when the act is not a HUD key
 */
function publishRop3WorldHudAct(c, lx, ly, act, res) {
  const d = c.canvas.dataset;
  d.rop3HudTap = `${lx},${ly}`;
  const key = /** @type {any} */ (ROP3_HUD_ACT_TO_KEY)[act];
  if (key === undefined) return null;
  d.rop3HudKey = String(key);
  d.rop3MenuKey = res?.queued === false
    ? `hud:0x${(key >>> 0).toString(16)}:pending-touch`
    : `hud:0x${(key >>> 0).toString(16)}:queued`;
  return `hud:key:${key}`;
}

/** One idle-world canvas tap through the cursor3 pipeline. Returns the
 *  verdict label published into dataset.rop3SoftkeyTap. */
// [rop3-host-r4]
/**
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<string>}
 */
async function handleRoP3WorldTap(c, lx, ly) {
  const session = c.rop3.session;
  const d = c.canvas.dataset;
  // EventMgr busy byte: a tap during ANY wait is an inert consume, never
  // a world resolve (resolveRoP3WorldInput already gates this too).
  if (session.wait !== null) {
    d.rop3WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-gated', reason: 'busy', mapId: session.mapId });
    d.rop3WorldVerb = 'refused:busy';
    return 'world:consume-gated:busy';
  }
  if (!c.state.world.nav || c.state.world.nav.mapId !== session.mapId) rop3ResetWorldNav(c);
  const nav = c.state.world.nav;
  if (!nav) {
    d.rop3WorldTap = JSON.stringify({ x: lx, y: ly, type: 'no-geometry', mapId: session.mapId });
    d.rop3WorldVerb = 'none:no-geometry';
    return 'world:no-geometry';
  }
  // MainFrame_setTouchPoint @0x6e0f4 queues ONE pending point; the next
  // GameFrame_Process consumes it (@0x51e94 -> @0x4f808). A second down
  // before that frame replaces it only when the pending X is exactly 0.
  if ((session.funcQueue?.length ?? 0) > 0) {
    d.rop3WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-gated', reason: 'event', mapId: session.mapId });
    d.rop3WorldVerb = 'refused:event';
    return 'world:consume-gated:event';
  }
  const res = session.world3Touch(lx, ly);
  publishRop3IdleNav(c, nav);
  const act = session._world3PendingAct ?? -1;
  if (act !== -1) {
    const hud = publishRop3WorldHudAct(c, lx, ly, act, res);
    return hud ?? 'hud:inert-act';
  }
  if (!res.queued) {
    d.rop3WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-gated', reason: 'pending-touch', mapId: session.mapId });
    d.rop3WorldVerb = 'refused:pending-touch';
    return 'world:consume-gated:pending-touch';
  }
  d.rop3WorldTap = JSON.stringify({ x: lx, y: ly, type: 'queued', mapId: session.mapId });
  d.rop3WorldVerb = 'queued';
  return 'world:queued';
}

/** Publish the consumed world point's verdict (the tap itself only queues
 *  it; GameFrame_Process runs Cursor_forTouchMoveY/X and the -5 latch). */
/**
 * @param {any} c
 * @returns {void}
 */
function publishRop3WorldTouchResult(c) {
  const session = c.rop3.session;
  const t = session.world3LastTouch;
  if (!t || t.seq === c.state.world.touchSeen) return;
  c.state.world.touchSeen = t.seq;
  if (t.hudKey !== undefined) {
    // A HUD page-0 zone consumed by GameFrame_checkTouchPoint @0x4f808:
    // MainFrame_KeyPressed ran at Process time, so publish the key then.
    c.canvas.dataset.rop3HudVmKey = String(t.hudKey);
    return;
  }
  if (!c.state.world.nav || c.state.world.nav.mapId !== session.mapId) rop3ResetWorldNav(c);
  const nav = c.state.world.nav;
  if (!nav) return;
  const v = ROP3W.rop3WorldView(session.world3);
  const d = c.canvas.dataset;
  const edgeDir = v.cursor.edgeDir;
  const world = rop3WorldInputData(c);
  const hover = hitTestRoP3({ x: v.cursor.x, y: v.cursor.y }, {
    doors: world.doors, objects: world.objects, zones: world.zones, edgeDir,
  });
  let type = 'move';
  let eventId = null;
  if (edgeDir !== ROP3_EDGE_NONE) {
    type = 'edge';
    const raw = world.edgeMap?.[edgeDir];
    eventId = Number.isInteger(raw) ? raw & 0xff : -1;
  } else if (v.cursor.eventId !== -999 && hover.latched) {
    type = 'hotspot';
    eventId = v.cursor.eventId & 0xff; // Cursor_doingOkKey `ldrb` @0x35da8
  }
  const isEdge = type === 'edge';
  const isHotspot = type === 'hotspot';
  const kind = isEdge ? 'edge' : (hover.kind ?? null);
  const dir = isEdge ? edgeDir : null;
  const edge = isEdge ? edgeDir + 1 : null;
  const trigger = isEdge ? ROP3_TRIGGER_ENTRY : (isHotspot ? ROP3_TRIGGER_OK : null);
  d.rop3WorldTap = JSON.stringify({
    x: t.x, y: t.y, type, kind, eventId, mapId: nav.mapId,
    cursorX: v.cursor.x, cursorY: v.cursor.y, camX: v.camX, camY: v.camY,
    dir, edge, trigger,
  });
  d.rop3WorldVerb = type === 'move' ? 'cursor-move' : 'ok-press';
  publishRop3WorldGate(c, null, { accepted: true });
  publishRop3IdleNav(c, nav);
}

// A tap-dispatched chunk that PARKS on a player-owned wait (dialogue/
// select/popup) has not finished: its op journal is incomplete at the
// dispatch instant. Keep the open chunk on c.state.world.pendingDispatch;
// the pump re-publishes rop3WorldDispatch (completed:true, full effects)
// once the VM drains it.
/** Publish the event a drawn OK press / edge dispatched (the VM records
 *  it in world3LastDispatch on the frame it ran), and arm the completion
 *  journal. Called by the pump after every VM frame. */
/**
 * @param {any} c
 * @returns {void}
 */
function publishRop3World3Dispatch(c) {
  const session = c.rop3.session;
  const p = session.world3LastDispatch;
  if (!p || p.seq === c.state.world.seenSeq) return;
  c.state.world.seenSeq = p.seq;
  const d = c.canvas.dataset;
  d.rop3WorldVerb = p.verb;
  d.rop3WorldDispatch = JSON.stringify({
    verb: p.verb, kind: p.kind === 'edge' ? 'edge' : null, trigger: p.trigger, eventId: p.eventId,
    dispatched: p.dispatched === true, mapBefore: p.mapBefore, mapAfter: session.mapId,
    waitAfter: session.wait ?? null,
    effects: session.effects.slice(p.effectsBefore).map(/** @param {any} e */ (e) => e.type).slice(0, 24),
  });
  const parks = p.dispatched === true && session.mapId === p.mapBefore
    && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0);
  c.state.world.pendingDispatch = parks
    ? { verbLabel: p.verb, kind: p.kind === 'edge' ? 'edge' : null, trigger: p.trigger, eventId: p.eventId, mapBefore: p.mapBefore, effectsBefore: p.effectsBefore }
    : null;
}

// ===================== [p3-G3] wait + room keyboard legs =================
// GameFrame_KeyProc @0x50ed8 (room) and EventMgr_KeyPressed @0x4964c
// (text waits) are the ORIGINAL key owners; the port's keydown had no
// leg reaching either. These helpers run the SAME pure verbs the tap
// pipeline already uses, under the SAME acceptance gate.

/* GameFrame_KeyProc @0x50ef0-@0x50f2c: key latched (port: always, the
 *  host delivers live keys), Map_getCameraState()==0, _eventManager+0x41c
 *  bit 7 open (banner), Cursor_getCursorMot()!=1 — the same
 *  worldInputEnabledRoP3 gate resolveRoP3WorldInput enforces for taps. */
/**
 * @param {any} c
 * @returns {boolean}
 */
function rop3RoomKeyGateOpen(c) {
  if (!c.state.session.gameStarted) return false;
  const g = c.rop3.session.game;
  const nav = c.state.world.nav;
  return worldInputEnabledRoP3({
    bannerStep: g.titleBannerStep ?? -1,
    cameraState: rop3WorldCameraState(c),
    keyLatched: true,
    cursorMot: (nav && nav.cursor) ? (nav.cursor.mot ?? 0) : 0,
  });
}

/** The live hit world the cursor verbs walk against — the same inputs
 *  resolveRoP3WorldInput packs (doors/zones/edgeMap from the VM run,
 *  kind-3 sprite objects from the derived list). */
/**
 * @param {any} c
 * @returns {{ doors: any[], objects: any[], zones: any[], edgeMap: any[] }}
 */
function rop3WorldInputData(c) {
  const g = c.rop3.session.game;
  return {
    doors: g.doors ?? [],
    objects: rop3WorldObjects(c),
    zones: g.zones ?? [],
    edgeMap: g.edgeMap ?? [],
  };
}

/**
 * Publish the live cursor/camera for an idle-room nav.
 * @param {any} c
 * @param {any} nav
 * @returns {void}
 */
function publishRop3IdleNav(c, nav) {
  const v = ROP3W.rop3WorldView(c.rop3.session.world3);
  c.canvas.dataset.rop3WorldCursor = JSON.stringify({
    mapId: nav.mapId,
    cursorX: v.cursor.x, cursorY: v.cursor.y,
    camX: v.camX, camY: v.camY,
    showX: v.showX, showY: v.showY, showW: v.showW, showH: v.showH,
    mapW: v.mapW, mapH: v.mapH,
    edgeDir: v.cursor.edgeDir, mot: v.cursor.mot, armed: v.cursor.armed, cameraState: v.cameraState,
    type: v.cursor.type, item: v.cursor.item, slot: v.cursor.slot, // [P3-C11] live cursor owner readout
    useChar: c.rop3.session.game.useDataChar ?? 0,
    hero: c.rop3.session.game.heroChar ?? 0, // [SB-04 mfix A-03] initUseChar's target cell, so the reset is assertable
  });
}

/**
 * Classify the live cursor latch for the world verdict labels.
 * @param {any} cursor
 * @returns {'edge'|'latch'|'open'}
 */
function rop3CursorLatchKind(cursor) {
  if (cursor.edgeDir !== ROP3_EDGE_NONE) return 'edge';
  if (cursor.eventId !== -999) return 'latch';
  return 'open';
}

/* GameFrame_KeyProc '1' @0x5112c: `bl GameData_initUseChar @0x4c52c` +
 *  `Cursor_changeCursor(0) @0x34f24` — drop the armed item-use cursor back
 *  to plain inspect at the SAME world position and re-latch. [P3-C11] Both
 *  halves run on the VM seam (session.rop3IdleCursorReset). */
/**
 * @param {any} c
 * @returns {string}
 */
function rop3IdleCursorReset(c) {
  if (!c.state.world.nav || c.state.world.nav.mapId !== c.rop3.session.mapId) rop3ResetWorldNav(c);
  const nav = c.state.world.nav;
  if (!nav) return 'world:no-geometry';
  // [P3-C11] KeyProc '1' @0x5112c FULL shim: GameData_initUseChar
  // (useDataChar := hero, item untouched) + Cursor_changeCursor(0) on the
  // VM's live cursor block (session.world3.cur is the single owner).
  c.rop3.session.rop3IdleCursorReset();
  publishRop3IdleNav(c, nav);
  const v = ROP3W.rop3WorldView(c.rop3.session.world3);
  return `world:cursor-reset:${rop3CursorLatchKind(v.cursor)}`;
}

/* [P3-C11] Cursor_changeHandCursor @0x361ac for the QuickMenu cancel arm
 *  (initUseChar + ITEM:=-1 + type 0) — NOT the KeyProc '1' rotation. */
/**
 * @param {any} c
 * @returns {string}
 */
function rop3ChangeHandCursor(c) {
  c.rop3.session.changeHandCursor();
  if (c.state.world.nav) publishRop3IdleNav(c, c.state.world.nav);
  return 'world:cursor-hand';
}

/**
 * Resolve the native phone key code for a mapped key, preferring the raw
 * physical key identity so digit and arrow aliases stay distinct.
 * @param {string} mapped
 * @param {string|null} rawKey
 * @returns {number|undefined}
 */
function resolveRoomKeyCode(mapped, rawKey) {
  if (rawKey && /** @type {any} */ (NATIVE_ROOM_CODES)[rawKey] !== undefined) return /** @type {any} */ (NATIVE_ROOM_CODES)[rawKey];
  return /** @type {any} */ (ROOM_ALIAS_CODES)[mapped];
}

/**
 * Apply one native room key code through the VM cursor/key latch.
 * @param {any} c
 * @param {number} code
 * @param {string} mapped
 * @returns {string}
 */
function applyRop3RoomKey(c, code, mapped) {
  if (!c.state.world.nav || c.state.world.nav.mapId !== c.rop3.session.mapId) rop3ResetWorldNav(c);
  // GameFrame_KeyPressed @0x50594 stores sample 1 (hold stamp and the
  // next click's previous stamp) and samples again at @0x505ac for the
  // 199 ms compare. The second sample is taken independently.
  const keyWallNow = typeof c.rop3WallNow === 'function' ? c.rop3WallNow() : performance.now();
  const keyCompareNow = typeof c.rop3WallNow === 'function' ? c.rop3WallNow() : keyWallNow;
  const accepted = c.rop3.session.world3KeyDown(code, keyWallNow, keyCompareNow);
  // GameFrame_KeyPressed @0x50554 only latches the key; GameFrame_Process
  // runs KeyProc on the scheduled frame (@0x51eac / @0x51ed4) — never on
  // the host input event. A quick down/up before that frame is cleared by
  // GameFrame_KeyReleased @0x51250-@0x51264 and never opens a menu.
  if (c.state.world.nav) publishRop3IdleNav(c, c.state.world.nav);
  if (accepted === false) return `world:key-latched:${mapped}`;
  const v = ROP3W.rop3WorldView(c.rop3.session.world3);
  if (code === -5 || code === 0x35) return 'world:key-ok';
  if (code === -16) return 'hud:-16:pending';
  return `world:step:${mapped}:${rop3CursorLatchKind(v.cursor)}`;
}

/* Room-idle mapped-key leg (GameFrame_KeyProc @0x50ed8 table arms), the
 *  SYNCHRONOUS verdict form the keydown handler needs (a keydown must
 *  reach preventDefault without an intervening await — the repaint and
 *  Cursor_pressOkKey dispatch ride a void continuation, RoP2 idle-OK
 *  parity `void rop2IdlePressOk()` @16218). Direction pair ->
 *  Cursor_moveAndCheck, OK -> Cursor_pressOkKey, CLR -> the -16 arm
 *  @0x511b8 (GameMenu_OnMsgOpen(0,1)) through the SAME hudKey seam the
 *  band taps drive. Everything sits behind the KeyProc acceptance gate;
 *  a gated key is an inert consume. */
/**
 * @param {any} c
 * @param {string} mapped
 * @param {string|null} [rawKey]
 * @returns {string|null}
 */
function rop3RoomIdleKeySync(c, mapped, rawKey = null) {
  if (c.rop3.session.wait !== null) return null;
  if ((c.rop3.session.funcQueue?.length ?? 0) > 0) return 'world:consume-gated:event';
  // GameFrame_KeyPressed @0x50554 only latches the first key; the room
  // gates (banner/camera/cursor motion) are KeyProc's (@0x50ef0-@0x50f2c),
  // applied by the frame processor. A gated key therefore waits in the
  // latch, never on the host clock.
  const code = resolveRoomKeyCode(mapped, rawKey);
  if (code === undefined) return null;
  return applyRop3RoomKey(c, code, mapped);
}

/**
 * Human label for one dialogue key tap verdict.
 * @param {string} step
 * @returns {string}
 */
function rop3DialogueAdvanceLabel(step) {
  if (step === 'page') return 'advance-page';
  if (step === 'close') return 'advance';
  return `advance:${step}`;
}

/**
 * Dialogue arm of EventMgr_KeyPressed 0x4964c: OK(-5) pages through the
 * host page cursor and closes only at the last page (0x496a0 isOkKey ->
 * 0x49844 tail keyPressInTextBox 0x48c0c); every other mapped key is
 * ignored.
 * @param {any} c
 * @param {string} mapped
 * @returns {string}
 */
function rop3WaitDialogueKey(c, mapped) {
  if (mapped !== 'OK') return 'dialogue:swallow';
  // EventMgr_keyPressedInTextBox @0x48c0c mutates only: the reveal jump
  // (@0x48c88/@0x48c8c) or initTextBox (@0x48c84 -> @0x48b8c). No
  // renderer/interpreter call happens in the key callback.
  const step = c.rop3AdvanceDialogueTap(); // VM/page mutation is synchronous
  return rop3DialogueAdvanceLabel(step);
}

/**
 * Select arm of EventMgr_KeyPressed 0x4964c: the up/down pair ('8'/'2' +
 * -1/-2 0x496b0-0x496c8) moves the row cursor (0x77970 tail), OK
 * confirms the CURSOR row (0x48cdc family), CLR(-16) opens the GameMenu
 * over the parked select (0x49804-0x4983c TimerPause/RTimerPause/
 * STimerPause + GameMenu_OnMsgOpen(0,1) 0x59108) — the selectBack seam.
 * @param {any} c
 * @param {any} snap
 * @param {string} mapped
 * @returns {string}
 */
function rop3WaitSelectKey(c, snap, mapped) {
  if (mapped !== 'up' && mapped !== 'down' && mapped !== 'OK' && mapped !== 'CLR') return 'select:swallow';
  c.syncRoP3SelectMount(snap);
  const out = c.state.session.host.select.handleKey(mapped); // cursor move / confirm / back are synchronous
  // [S14-07 / S19-V01] EventMgr_KeyPressed @0x496c8-@0x49724 changes the row and does not
  // call tickTextBox @0x48384 or Render. The next EventMgr_Render @0x4c368 draws the faces,
  // prompt and rows together; a room fill here would erase the battle layer.
  c.publishRoP3VmState();
  return `select:${out ?? 'none'}`;
}

/* Close-up arm of EventMgr_KeyPressed @0x4964c. */
// [rop3-parity-vm] op53 OK arm @0x497dc
/**
 * @param {any} c
 * @param {string} mapped
 * @returns {string}
 */
function rop3WaitCloseUpKey(c, mapped) {
  if (mapped !== 'OK') return 'closeUp:swallow';
  c.rop3.session.releaseCloseUp();
  return 'closeUp';
}

/**
 * Popup arm of EventMgr_KeyPressed 0x4964c: OK releases (0x49730 arm).
 * @param {any} c
 * @param {string} mapped
 * @returns {string}
 */
function rop3WaitPopupKey(c, mapped) {
  if (mapped !== 'OK') return 'event-blocked';
  // EventMgr_KeyPressed @0x497c4-@0x497cc: the descriptor closes at the
  // key but the event owner survives to the next EventMgr_Render tick;
  // a second OK in that interval cannot acknowledge the next notice.
  if (c.rop3.session.popupAckedThisFrame?.() === true || c.rop3.session._popupRetirePending === true) return 'popup:ack-wait';
  c.rop3.session.dismissPopup();
  void rop3RepaintAfterTap(c).catch(() => { /* expected: popup repaint is best-effort */ });
  return 'popup';
}

/* EventMgr_KeyPressed @0x4964c legs for the three text waits the keydown
 *  used to drop (keyboard-dead-in-dialogue-waits) — synchronous mutate +
 *  verdict. The text box is painted by the next scheduled EventMgr_Render,
 *  never by the key callback (keyPressedInTextBox @0x48c84 tails to
 *  EventMgr_initTextBox @0x48b8c, which only clears state).
 *  While _bSkipEvent holds EVERY key is ignored (@0x49664). */
/**
 * @param {any} c
 * @param {any} snap
 * @param {string} mapped
 * @returns {string|null}
 */
function rop3WaitKeySync(c, snap, mapped) {
  if (snap.skipping === true) return 'skip:consume';
  const dialogue = snap.wait === 'dialogue' || c.rop3.session?._dialogueRetirePending === true;
  if (dialogue) return rop3WaitDialogueKey(c, mapped);
  if (snap.wait === 'select') return rop3WaitSelectKey(c, snap, mapped);
  if (snap.wait === 'closeUp') return rop3WaitCloseUpKey(c, mapped);
  const popup = snap.wait === 'popup' || c.rop3.session?._popupRetirePending === true
    || c.rop3.session?.popupAckedThisFrame?.() === true;
  if (popup) return rop3WaitPopupKey(c, mapped);
  if ((c.rop3.session?.funcQueue?.length ?? 0) > 0) {
    return 'event-blocked';
  }
  return null;
}

/**
 * Reset the host dialogue page cursor to a fresh page-0 state.
 * @param {any} c
 * @returns {void}
 */
function resetRop3DialoguePaging(c) {
  const paging = c.state.dialogue;
  paging.key = null;
  paging.pageIndex = 0;
  paging.pageCount = 0;
  paging.hasMore = false;
}

/** Repaint the room (and a held dialogue page) after a world dispatch so
 *  the frozen renderer matches the VM's post-dispatch state. Dialogue
 *  repaints go through the host paging cursor so a held multi-page
 *  string resumes on its current page instead of restarting or closing. */
/**
 * @param {any} c
 * @returns {Promise<void>}
 */
async function rop3RepaintAfterTap(c) {
  const snap = c.rop3.session.snapshot();
  const text = snap.wait === 'dialogue' ? (snap.dialogue?.rawText ?? '') : '';
  if (text) {
    const view = c.syncRoP3DialoguePaging(snap);
    // [rop3-host-r4] an input-only repaint: advance:false keeps the room
    // state (particle clock, moving camera, object cells) on the last
    // native frame; the next timer frame advances it once.
    await c.rop3PaintRoomAndDialogue(text, {
      page: c.state.dialogue.pageIndex,
      mode: snap.dialogue?.mode ?? 0,
      opcode: snap.dialogue?.opcode ?? null,
      battleFace: snap.dialogue?.battleFace === true,
      charId: snap.dialogue?.charId ?? null,
      animate: false,
    });
    c.canvas.dataset.rop3DialoguePage = String(view?.pageIndex ?? 0);
    c.canvas.dataset.rop3DialoguePages = String(view?.pageCount ?? 1);
    c.canvas.dataset.rop3DialogueHasMore = view?.hasMore ? '1' : '0';
  } else {
    resetRop3DialoguePaging(c);
    await c.rop3PaintRoomAndDialogue('', { animate: false });
  }
  c.publishRoP3VmState();
}

/**
 * Publish a finished tap-dispatch journal under `rop3WorldDispatch`.
 * @param {any} c
 * @param {any} pending
 * @param {any} session
 * @param {any} waitAfter
 * @returns {void}
 */
function publishRop3CompletedJournal(c, pending, session, waitAfter) {
  c.canvas.dataset.rop3WorldDispatch = JSON.stringify({
    verb: pending.verbLabel, kind: pending.kind, trigger: pending.trigger, eventId: pending.eventId,
    dispatched: true, mapBefore: pending.mapBefore, mapAfter: session.mapId,
    waitAfter, completed: true,
    effects: session.effects.slice(pending.effectsBefore).map(/** @param {any} e */ (e) => e.type).slice(0, 48),
  });
}

/** The pump runs a parked tap-dispatch chunk to completion (the player
 *  resolved its last wait): re-publish rop3WorldDispatch with the FULL op
 *  journal (completed:true, waitAfter:null). A chunk that WALKED while the
 *  pump drained its pacing waits republishes on the NEW map instead of
 *  being dropped: mapAfter/transition/mapLoad are the walk's own effects. */
/**
 * @param {any} c
 * @returns {void}
 */
function rop3FinishWorldDispatchJournal(c) {
  const p = c.state.world.pendingDispatch;
  if (!p) return;
  const session = c.rop3.session;
  if (session.error) { c.state.world.pendingDispatch = null; return; }
  if (session.mapId !== p.mapBefore) {
    c.state.world.pendingDispatch = null;
    if (session.effects.length < p.effectsBefore) return; // a load rebuilt the bank
    publishRop3CompletedJournal(c, p, session, session.wait ?? null);
    return;
  }
  if (session.wait !== null || (session.funcQueue?.length ?? 0) > 0) return;
  c.state.world.pendingDispatch = null;
  if (session.effects.length < p.effectsBefore) return; // a load rebuilt the bank
  publishRop3CompletedJournal(c, p, session, null);
}

/**
 * Install the Pack-3 world-input lane on the shared host context `c`. All
 * mutable host state is read/written through `c.state`; `c.rop3`, `c.canvas`
 * and the cross-lane methods are used dynamically so the eventual cutover in
 * `src/packs/rop3/index.js` stays a pure call swap.
 * @param {any} c
 * @returns {any} the installed api object (also assigned onto `c`)
 */
export function createRop3WorldInputHost(c) {
  const api = {
    /** @returns {any} */
    rop3WorldCameraState: () => rop3WorldCameraState(c),
    /** @returns {any[]} */
    rop3WorldObjects: () => rop3WorldObjects(c),
    /** @param {string|null} reason @param {{ accepted?: boolean }} [options] @returns {void} */
    rop3PublishWorldGate: (reason, options) => publishRop3WorldGate(c, reason, options),
    /** @param {number} ms @returns {void} */
    rop3WorldVibrate: (ms) => rop3WorldVibrate(c, ms),
    /** @returns {void} */
    rop3ResetWorldNav: () => rop3ResetWorldNav(c),
    /** @returns {any} */
    rop3World3Cursor: () => rop3World3Cursor(c),
    /** @param {number} lx @param {number} ly @returns {Promise<string>} */
    handleRoP3WorldTap: (lx, ly) => handleRoP3WorldTap(c, lx, ly),
    /** @returns {void} */
    rop3PublishWorldTouchResult: () => publishRop3WorldTouchResult(c),
    /** @returns {void} */
    rop3PublishWorld3Dispatch: () => publishRop3World3Dispatch(c),
    /** @returns {boolean} */
    rop3RoomKeyGateOpen: () => rop3RoomKeyGateOpen(c),
    /** @returns {any} */
    rop3WorldInputData: () => rop3WorldInputData(c),
    /** @param {any} nav @returns {void} */
    rop3PublishIdleNav: (nav) => publishRop3IdleNav(c, nav),
    /** @returns {string} */
    rop3IdleCursorReset: () => rop3IdleCursorReset(c),
    /** @returns {string} */
    rop3ChangeHandCursor: () => rop3ChangeHandCursor(c),
    /** @param {string} mapped @param {string|null} [rawKey] @returns {string|null} */
    rop3RoomIdleKeySync: (mapped, rawKey = null) => rop3RoomIdleKeySync(c, mapped, rawKey),
    /** @param {any} snap @param {string} mapped @returns {string|null} */
    rop3WaitKeySync: (snap, mapped) => rop3WaitKeySync(c, snap, mapped),
    /** @returns {Promise<void>} */
    rop3RepaintAfterTap: () => rop3RepaintAfterTap(c),
    /** @returns {void} */
    rop3FinishWorldDispatchJournal: () => rop3FinishWorldDispatchJournal(c),
  };
  Object.assign(c, api);
  return api;
}
