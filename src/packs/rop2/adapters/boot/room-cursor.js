// @ts-check
import { ROP2_FGI } from '../../presentation/render/room.js';
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import {
  ROP2_CURSOR_ART, cursorVisualInitRoP2, cursorVisualAfterRefreshRoP2, cursorVisualPressRoP2, cursorVisualOkDoneRoP2, cursorVisualFrameRoP2, cursorScreenOriginRoP2, cursorSetMotRoP2, cursorVisualReleaseRoP2, cursorOkMotionBusyRoP2, cursorVisualMoveRoP2, cursorHandoffRescanRoP2,
} from '../../domain/cursor.js';
import {
  drawSpriteCell, parseSpriteRecord, resolveDrawnCell, getMaxFrame,
} from '../../presentation/render/sprite.js';

/** @typedef {Record<string, any>} RoP2BootHostState */

/**
 * @param {any} visual
 * @param {any} refreshed
 * @param {any} [opts]
 * @returns {any}
 */
export function applyRefreshCursorVisual(visual, refreshed, opts = {}) {
  const { doors = [], keyLatch = null, dir = null, noteStepDir, policy: activePolicy = null } = opts;
  // Approved ROP2-B17 (S05-R7-01, ROP1-B14 analog): record current movement direction into lastDir BEFORE cursorSetBefore restores saved motion.
  if (!refreshed.objectOnly && Number.isInteger(dir) && dir >= 0 && dir <= 3
    && applyRoP2Patch(activePolicy, 'ROP2-B17', 'Cursor_moveAndCheck:record-lastDir-before-restore', { prevDir: visual.lastDir, dir })) {
    visual = noteStepDir(dir, visual);
  }
  const afterRefresh = cursorVisualAfterRefreshRoP2(visual, refreshed, doors, keyLatch, { policy: activePolicy });
  const nextVisual = refreshed.objectOnly ? afterRefresh : cursorVisualMoveRoP2(afterRefresh);
  if (!refreshed.objectOnly) return noteStepDir(dir, nextVisual);
  return nextVisual;
}

/**
 * @param {any} vis
 * @returns {any}
 */
export function cursorRenderKeys(vis) {
  if (!vis) return null;
  const bank = vis.type === 2 ? 1 : 0;
  const action = vis.motion + (bank === 0 && vis.hover ? 4 : 0);
  return { bank, action };
}

/**
 * @param {any} live
 * @param {any} visual
 * @param {any} opts
 * @returns {any}
 */
export function isCursorVisualUnchanged(live, visual, { sceneId, x, y, newKeys }) {
  if (!live?.visual || live.sceneId !== sceneId) return false;
  if (live.x !== (x | 0) || live.y !== (y | 0)) return false;
  const liveKeys = cursorRenderKeys(live.visual);
  if (liveKeys.bank !== newKeys.bank || liveKeys.action !== newKeys.action) return false;
  if (Boolean(live.visual.hover) !== Boolean(visual.hover)) return false;
  if (live.visual.type !== visual.type || live.visual.motion !== visual.motion || live.visual.dir !== visual.dir) return false;
  return live.visual.cells[liveKeys.bank] === visual.cells[newKeys.bank];
}

/**
 * @param {any} live
 * @param {any} prevVis
 * @param {any} sceneId
 * @param {any} verb
 * @param {any} opts
 * @returns {any}
 */
export function pickInitialRoomCursorVisual(live, prevVis, sceneId, verb, { halfToggle, lastDir }) {
  const carryHalf = prevVis?.halfToggle ?? halfToggle;
  if (live && live.sceneId === sceneId && verb !== 'init') {
    return { visual: live.visual, initialized: false };
  }
  const fresh = cursorVisualInitRoP2(carryHalf);
  return {
    visual: { ...fresh, lastDir, halfToggle: carryHalf },
    initialized: true,
  };
}

/**
 * @param {any} live
 * @param {any} sceneId
 * @param {any} verb
 * @param {any} visual
 * @param {any} opts
 * @returns {any}
 */
export function computeRoomCursorDrawState(live, sceneId, verb, visual, { x, y, cursorDrawnCell }) {
  const newKeys = cursorRenderKeys(visual);
  const unchanged = isCursorVisualUnchanged(live, visual, { sceneId, x, y, newKeys });
  const preserveDraw = (verb === 'refresh' || verb === 'touchGate') && unchanged;
  if (preserveDraw) return { draw: live.draw, drawOverlay: live.drawOverlay };
  if (verb !== 'refresh' || !live || live.sceneId !== sceneId) return { draw: null, drawOverlay: null };
  const recomputedCell = cursorDrawnCell(newKeys.bank, newKeys.action, visual.dir, visual.cells[newKeys.bank]);
  const draw = { bank: newKeys.bank, action: newKeys.action, dir: visual.dir, cell: recomputedCell };
  const drawOverlay = visual.type === 1 && visual.hover
    ? { bank: 0, action: 8, dir: 0, cell: cursorDrawnCell(0, 8, 0, visual.cells[0]) }
    : null;
  return { draw, drawOverlay };
}

/**
 * @param {any} visual
 * @param {any} opts
 * @returns {any}
 */
export function resolveRoomCursorVisual(visual, opts) {
  const { verb, refreshed, doors, keyLatch, dir, motion, noteStepDir, activePolicy } = opts;
  if (verb === 'refresh' && refreshed) {
    return applyRefreshCursorVisual(visual, refreshed, { doors, keyLatch, dir, noteStepDir, policy: activePolicy });
  }
  if (verb === 'touchGate') return cursorVisualMoveRoP2(visual);
  if (verb === 'press') return cursorVisualPressRoP2(visual); // a set [+0x21] latch swallows it (@0x30c48)
  if (verb === 'okDone') return cursorVisualOkDoneRoP2(visual);
  // Held keys (Cursor_moveAndCheck @0x31c94 setCursorMot(100, 2|3, dir)) and
  // their release (GameFrame_KeyReleased @0x45068). moveAndCheck returns
  // before any setCursorMot while the OK motion plays (@0x31cc8).
  if (verb === 'motion' && motion && !cursorOkMotionBusyRoP2(visual)) {
    return noteStepDir(motion.dir, cursorSetMotRoP2(visual, 100, motion.act, motion.dir));
  }
  if (verb === 'release') return cursorVisualReleaseRoP2(visual);
  return visual;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} bank
 * @returns {any}
 */
export function cursorBankImpl(S, bank) {
  const { childrenOf, cursorArt, definitionBytes } = S;
  if (cursorArt.has(bank)) return cursorArt.get(bank);
  const names = ROP2_CURSOR_ART[bank];
  const bytes = names ? definitionBytes.get(names.definition) : null;
  const record = bytes ? parseSpriteRecord(bytes, names.definition) : null;
  const metas = names ? childrenOf(names.container) : [];
  const art = record && metas.length > 0 ? { record, metas, container: names.container } : null;
  cursorArt.set(bank, art);
  return art;
}

/**
 * @param {RoP2BootHostState} S
 * @param {number} bank
 * @param {number} action
 * @param {number} dir
 * @returns {number}
 */
export function cursorMaxFrameImpl(S, bank, action, dir) {
  const { cursorBank } = S;
  const art = cursorBank(bank);
  return art ? getMaxFrame(art.record, action, dir) : -1;
}

/**
 * @param {RoP2BootHostState} S
 * @param {number} bank
 * @param {number} action
 * @param {number} dir
 * @param {number} cell
 * @returns {number}
 */
export function cursorDrawnCellImpl(S, bank, action, dir, cell) {
  const { cursorBank } = S;
  const art = cursorBank(bank);
  return art ? resolveDrawnCell(art.record, action, dir, cell).drawnCell : 0;
}

/** @param {RoP2BootHostState} S @returns {any} */
export function roomObjectShownImpl(S) {
  const { session } = S;
  return session.mapId === S.currentSceneId ? session.objShow ?? null : null;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [s]
 * @returns {boolean}
 */
export function fgiOptionOnImpl(S, s = null) {
  s = s ?? S.session;
  return ((s.rop2Options?.[ROP2_FGI.optionIndex] ?? 0) & 0xff) !== 0;
}

/** @param {RoP2BootHostState} S @returns {number} */
export function textMainFrameImpl(S) {
  const { session } = S;
  return session.gameFrameCount | 0;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function roomCursorLiveImpl(S) {
  const { session } = S;
  return S.roomCursor && S.roomCursor.sceneId === S.currentSceneId
    && S.roomCursor.block === (session.camFx ?? null) ? S.roomCursor : null;
}

/** Cursor_setShow: hidden while an event owns the frame
 * @param {RoP2BootHostState} S
 * @param {any} [frameOwnerHold]
 * @returns {any}
 *  (EventMgr_OnMsgEvent @ 0x39bac setShow(0)) or a menu element is up. */
export function roomCursorShownImpl(S, frameOwnerHold = false) {
  const { roomCursorLive, session } = S;
  if (!roomCursorLive()) return false;
  if (!frameOwnerHold) {
    if (session.wait !== null || session.selectRetiredThisFrame === true) return false;
    if (Array.isArray(session.funcQueue) && session.funcQueue.length > 0) return false;
  }
  try { return S.roomCursorGate() !== false; } catch { return false; }
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} vis
 * @returns {any}
 */
export function syncCursorTypeImpl(S, vis) {
  const { session } = S;
  if (!vis) return vis;
  const armed = session.game?.cursorType === 1;
  if (armed) {
    if (!S.lastSyncArmed) {
      // Fresh arm event: Cursor_setItemCursor writes type=1 unconditionally
      vis.type = 1;
    } else if (vis.type !== 2) {
      // Already armed, not on a door/edge: keep type 1
      vis.type = 1;
    }
    // When already armed and on a door/edge (type 2), leave foot alone
    // — Cursor_checkObject set it after the arm event.
  } else {
    if (vis.type === 1) vis.type = 0;
    else if (vis.type === 2 && vis.savedType === 1) vis.savedType = 0;
  }
  S.lastSyncArmed = armed;
  return vis;
}

/** Host verbs: publish the cursor position and drive the visual cells.
 *  `verb`: 'init' (Cursor_initValue), 'refresh' (a move tail — checkMapEdge
 *  + checkObject, needs { edgeDir, hover, doors }), 'press'
 *  (Cursor_pressOkKey), 'okDone' (Cursor_doingOkKey ran synchronously).
 *  @param {RoP2BootHostState} S @param {any} [opts] @returns {any} */
export function setRoomCursorImpl(S, { sceneId, x, y, verb = null, refreshed = null, doors = [], motion = null, dir = null, keyLatch = null, policy: callPolicy = null } = {}) {
  const { session, policy, roomCursorLive, syncCursorType, cursorDrawnCell } = S;
  const roomCursorHalfToggle = S.roomCursorHalfToggle;
  const roomCursorLastDir = S.roomCursorLastDir;
  if (!Number.isInteger(sceneId) || !Number.isFinite(x) || !Number.isFinite(y)) {
    S.roomCursor = null;
    return null;
  }
  const roomCursor = S.roomCursor;
  const live = roomCursorLive();
  const init = pickInitialRoomCursorVisual(live, roomCursor?.visual, sceneId, verb, {
    halfToggle: roomCursorHalfToggle,
    lastDir: roomCursorLastDir,
  });
  let visual = init.visual;
  if (init.initialized) {
    S.roomCursorOkDone = false; // Cursor_initValue: [+0x21] := 0 (@0x31348)
    S.lastSyncArmed = false; // Cursor_initValue resets; a new visual must re-detect arm transitions
  }
  const noteStepDir = /** @type {(d: any, targetVis?: any) => any} */ ((d, targetVis = visual) => {
    let updated = targetVis;
    if (Number.isInteger(d) && d >= 0 && d <= 3) {
      updated = { ...updated, lastDir: d };
      S.roomCursorLastDir = d;
    }
    if (targetVis === visual) visual = updated;
    return updated;
  });
  visual = resolveRoomCursorVisual(visual, {
    verb, refreshed, doors, keyLatch, dir, motion, noteStepDir, activePolicy: callPolicy ?? policy,
  });
  syncCursorType(visual);
  S.roomCursorHalfToggle = visual.halfToggle;
  // S03-07: Cursor_drawCursor @0x30eb8 draws pre-step cell before stepping;
  // preserve the in-flight draw snapshot across same-scene refresh until paint,
  // but invalidate/recompute if refresh changes visual meaning (hover, bank/type,
  // motion, direction) or moves the cursor. Invalidate on ownership changes or
  // re-initialization (verb === 'init').
  const { draw, drawOverlay } = computeRoomCursorDrawState(live, sceneId, verb, visual, { x, y, cursorDrawnCell });
  S.roomCursor = { sceneId, block: session.camFx ?? null, x: x | 0, y: y | 0, visual, draw, drawOverlay };
  // [cursor+0xa]/[+0xc] live in the VM cursor block (scripted ops 7/8/9 and
  // the camera terminals' Cursor_moveCenter(1) move it too).
  if (sceneId === session.mapId && typeof session.setRoomCursor === 'function') session.setRoomCursor(x | 0, y | 0);
  // S05-15: sync live cursor type (0 inspect, 1 item, 2 foot) for condition evaluation
  if (session?.game) session.game.liveCursorType = visual.type;
  return { ...S.roomCursor, visual: { ...visual } };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} fn
 * @returns {any}
 */
export function setRoomCursorGateImpl(S, fn) {
  S.roomCursorGate = typeof fn === 'function' ? fn : () => true;
}

/** [+0x21] && motion 1: moves/touches are swallowed (@ 0x31cc8/@ 0x3162c). */
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function roomCursorOkBusyImpl(S) {
  const { roomCursorLive } = S;
  const live = roomCursorLive();
  return !!live && cursorOkMotionBusyRoP2(live.visual);
}

// Cursor_changeCursor @0x30198: Key 1 toggle between examine (0) and equipped item (1).
// Guards foot cursor (type 2) and resets cell animation via cursorSetMotRoP2.
/**
 * @param {RoP2BootHostState} S
 * @param {any} type
 * @param {any} [opts]
 * @returns {any}
 */
export function toggleRoomCursorTypeImpl(S, type, opts = null) {
  const { policy, session } = S;
  if (!S.roomCursor?.visual) return;
  const vis = S.roomCursor.visual;
  if (vis.type === 2) return; // Cursor_changeCursor @0x30198 foot guard
  let nextVisual = cursorSetMotRoP2(vis, type, 0, 0);
  // Approved ROP2-B06 (S05-06 2차): clearing the cancelled OK examine animation
  // also clears the stale cursor[+0x21] okLatch so subsequent OK keys work.
  if (vis.okLatch && applyRoP2Patch(opts?.policy ?? policy, 'ROP2-B06', 'Cursor_changeCursor:clear-ok-latch', { prevType: vis.type, nextType: type })) {
    nextVisual = { ...nextVisual, okLatch: 0 };
  }
  S.roomCursor = {
    ...S.roomCursor,
    visual: nextVisual,
    // The type/motion changed at input time: the next Cursor_drawCursor
    // paints the new bank from its cell 0, not the previous frame's
    // pre-step snapshot (S03-07 preserves that only for a plain refresh).
    draw: null,
    drawOverlay: null,
  };
  S.roomCursorHalfToggle = S.roomCursor.visual.halfToggle;
  if (session?.game) {
    session.game.cursorType = S.roomCursor.visual.type;
    session.game.liveCursorType = S.roomCursor.visual.type;
  }
}

// Cursor_setItemCursor @0x30280: item equip (type 1) or disarm (type 0).
// Stores type 1 unconditionally for item != -1 at 0x302a4, including over foot (type 2),
// without resetting motion or cells. Disarm (0) resets type 1 to 0 (@0x302b4) or
// savedType 1 to 0 under foot (@0x302d0).
/**
 * @param {RoP2BootHostState} S
 * @param {any} type
 * @returns {any}
 */
export function setRoomCursorTypeImpl(S, type, { toggle = false, resetMot = false } = {}) {
  const { session, toggleRoomCursorType } = S;
  if (!S.roomCursor?.visual) return;
  if (toggle) {
    toggleRoomCursorType(type);
    return;
  }
  const vis = S.roomCursor.visual;
  if (resetMot) {
    // Cursor_setCursorMot(type, 0, 0) @0x30094: full reset of type, motion,
    // dir and bank cell — used by QuickMenu_InvenKey empty-row close @0x6fd90.
    S.roomCursor = {
      ...S.roomCursor,
      visual: cursorSetMotRoP2(vis, type, 0, 0),
      draw: null,
    };
  } else if (type === 1) {
    S.roomCursor = {
      ...S.roomCursor,
      visual: { ...vis, type: 1 },
      draw: null,
    };
  } else if (type === 0) {
    let nextVis = vis;
    if (vis.type === 1) {
      nextVis = { ...vis, type: 0 };
    } else if (vis.type === 2 && vis.savedType === 1) {
      nextVis = { ...vis, savedType: 0 };
    }
    S.roomCursor = {
      ...S.roomCursor,
      visual: nextVis,
      draw: null,
    };
  } else {
    S.roomCursor = {
      ...S.roomCursor,
      visual: { ...vis, type },
      draw: null,
    };
  }
  S.roomCursorHalfToggle = S.roomCursor.visual.halfToggle;
  if (session?.game) {
    if (type === 1) {
      session.game.cursorType = 1;
      session.game.liveCursorType = 1;
    } else if (type === 0) {
      session.game.cursorType = 0;
      session.game.liveCursorType = S.roomCursor.visual.type;
    } else {
      session.game.liveCursorType = S.roomCursor.visual.type;
    }
  }
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} item
 * @param {any} [actor]
 * @returns {any}
 */
export function setRoomCursorItemImpl(S, item, actor = 0) {
  const { session, setRoomCursorType } = S;
  if (!S.roomCursor?.visual) return;
  // Cursor_setItemCursor @0x3029c writes the cursor's own item cell
  // `[cursor,#0x16]` (drawn by Cursor_drawCursor @0x31130 and read by
  // QuickMenu_OnMsgOpen @0x70974); the _useData tuple has its own writers.
  if (session) session.cursorItem = item !== -1 && item !== null && item !== undefined && item >= 0 ? (item & 0xffff) : -1;
  if (item !== -1 && item !== null && item !== undefined && item >= 0) {
    setRoomCursorType(1);
    if (session?.game) {
      if (Array.isArray(session.game.useData)) session.game.useData[0] = item;
      if (actor !== undefined) session.game.useDataChar = actor;
    }
  } else {
    setRoomCursorType(0);
    if (session?.game) {
      if (Array.isArray(session.game.useData)) session.game.useData[0] = -1;
    }
  }
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function takeRoomCursorOkDoneImpl(S) {
  const done = S.roomCursorOkDone;
  S.roomCursorOkDone = false;
  return done;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} cursor
 * @param {any} [world]
 * @param {any} [opts]
 * @returns {any}
 */
export function cursorHandoffRescanImpl(S, cursor, world = {}, opts = null) {
  const { policy } = S;
  const resolvedWorld = world ?? {};
  const activePolicy = resolvedWorld.policy ?? policy;
  return cursorHandoffRescanRoP2(
    cursor,
    resolvedWorld,
    opts ?? (activePolicy ? { policy: activePolicy } : null),
  );
}

/** One Cursor_drawCursor frame of the visual cells (advance only — the
 *  paint reads the current cells). Returns true when the drawn cell moved.
 *  @param {RoP2BootHostState} S @returns {boolean} */
export function advanceRoomCursorImpl(S) {
  const { roomCursorShown, syncCursorType, cursorMaxFrame, cursorDrawnCell } = S;
  let { roomCursor, roomCursorHalfToggle, roomCursorOkDone } = S;
  if (!roomCursorShown()) return false;
  syncCursorType(roomCursor.visual);
  const before = roomCursor.visual;
  const frame = cursorVisualFrameRoP2(before, { maxFrame: cursorMaxFrame, drawnCellOf: cursorDrawnCell });
  roomCursor = { ...roomCursor, visual: frame.vis, draw: frame.draw, drawOverlay: frame.overlay };
  roomCursorHalfToggle = frame.vis.halfToggle;
  if (frame.okDone) roomCursorOkDone = true;
  const bank = frame.vis.type === 2 ? 1 : 0;
  const action = frame.vis.motion + (bank === 0 && frame.vis.hover ? 4 : 0);
  const drawnAfter = cursorDrawnCell(bank, action, frame.vis.dir, frame.vis.cells[bank]);
  const drawnBefore = frame.draw ? frame.draw.cell : null;
  S.roomCursor = roomCursor;
  S.roomCursorHalfToggle = roomCursorHalfToggle;
  S.roomCursorOkDone = roomCursorOkDone;
  return drawnAfter !== drawnBefore || frame.vis.type !== before.type || frame.vis.motion !== before.motion;
}

/** Cursor_getCursorX/Y @ 0x30574/@ 0x30598: the VM cursor block position
 * @param {RoP2BootHostState} S
 * @param {any} [held]
 * @returns {any}
 *  (what Cursor_drawCursor and the flashlight read), else the published one. */
export function roomCursorPositionImpl(S, held = null) {
  const { session } = S;
  if (held) {
    const c = held.cursorBlock;
    if (c && held.mapId === held.sceneId && Number.isFinite(c.x) && Number.isFinite(c.y)) return { x: c.x, y: c.y };
    return held.roomCursor ? { x: held.roomCursor.x, y: held.roomCursor.y } : { x: 0, y: 0 };
  }
  const c = session.cursorBlock;
  if (c && session.mapId === S.currentSceneId && Number.isFinite(c.x) && Number.isFinite(c.y)) return { x: c.x, y: c.y };
  return S.roomCursor ? { x: S.roomCursor.x, y: S.roomCursor.y } : { x: 0, y: 0 };
}

/** Cursor type sync for a HELD paint's cloned visual (the held twin of
 *  syncCursorType: the snapshot's armed byte drives the same writes).
 *  @param {any} vis @param {any} game @param {any} held */
export function applyHeldCursorTypeSync(vis, game, held) {
  const armed = game?.cursorType === 1;
  if (armed) {
    if (!held.lastSyncArmed) vis.type = 1;
    else if (vis.type !== 2) vis.type = 1;
  } else if (vis.type === 1) {
    vis.type = 0;
  } else if (vis.type === 2 && vis.savedType === 1) {
    vis.savedType = 0;
  }
}

/** Resolve the cursor record + visual a paint plans from: the held snapshot
 *  (scene/block gated, gate honored, type-synced on a clone) or the live
 *  cursor (shown gate, type-synced in place). Null = paint no cursor.
 *  @param {RoP2BootHostState} S @param {boolean} frameOwnerHold @param {any} held
 *  @returns {{ cur: any, vis: any, game: any } | null} */
export function resolveCursorForPlan(S, frameOwnerHold, held) {
  const { session, roomCursorShown, syncCursorType } = S;
  let cur = S.roomCursor;
  let vis = null;
  const game = held ? held.game : session.game;
  if (held) {
    cur = held.roomCursor;
    if (!cur || cur.sceneId !== held.sceneId || cur.block !== held.camFxRef) return null;
    try { if (S.roomCursorGate() === false) return null; } catch { return null; }
    vis = cur.visual ? { ...cur.visual } : null;
    if (!vis) return null;
    applyHeldCursorTypeSync(vis, game, held);
  } else {
    if (!roomCursorShown(frameOwnerHold)) return null;
    syncCursorType(S.roomCursor.visual);
    vis = S.roomCursor.visual;
  }
  return { cur, vis, game };
}

/** The armed-item cursor plan (Cursor_drawCursor @ 0x31130 item icon, plus
 *  the hover action-8 overlay while the hotspot flag stands).
 *  @param {RoP2BootHostState} S @param {any} opts @returns {any} */
export function planArmedItemCursor(S, opts) {
  const { cur, vis, view, camera, camFx, held, armedType } = opts;
  const { childrenOf, roomCursorPosition, cursorBank, cursorDrawnCell, containerChildren } = S;
  const icons = childrenOf('i/IMG_I');
  const icon = icons[armedType & 0xff];
  if (!icon) return null;
  const at = cursorScreenOriginRoP2(roomCursorPosition(held), view, camera, { x: camFx?.shakeX ?? 0, y: camFx?.shakeY ?? 0 });
  const [left, top] = applyAnchor(at.x, at.y, icon.width, icon.height, 0x12);
  /** @type {any[]} */ const parts = [{ child: 0, left: Math.round(left), top: Math.round(top), width: icon.width, height: icon.height }];
  const hoverArt = vis.hover ? cursorBank(0) : null;
  const container = `rop2:item-cursor:${hoverArt ? `${armedType & 0xff}+hover` : armedType & 0xff}`;
  if (!containerChildren.has(container)) containerChildren.set(container, [icon, ...(hoverArt ? hoverArt.metas : [])]);
  if (hoverArt) {
    const hoverCell = (cur.drawOverlay && Number.isInteger(cur.drawOverlay.cell))
      ? cur.drawOverlay.cell : cursorDrawnCell(0, 8, 0, vis.cells[0]);
    const frame = drawSpriteCell(hoverArt.record, [{ children: hoverArt.metas.map(/** @type {(m: any) => any} */ ((m) => ({ width: m.width, height: m.height }))) }], {
      action: 8, dir: 0, cell: hoverCell, x: at.x, y: at.y, flags: 0x12, firstFrame: false,
    });
    if (!frame.skipped) for (const p of frame.parts) parts.push({ ...p, child: p.child + 1, width: p.width ?? hoverArt.metas[p.child]?.width ?? null, height: p.height ?? hoverArt.metas[p.child]?.height ?? null });
  }
  return { key: 'cursor', container, bank: 'item', action: 0, dir: 0, cell: 0, x: at.x, y: at.y, itemType: armedType & 0xff, parts };
}

/** The plain sprite cursor plan (Cursor_drawCursor @ 0x30ff4: the pre-step
 *  draw snapshot SP_drawSprite consumes).
 *  @param {RoP2BootHostState} S @param {any} opts @returns {any} */
export function planSpriteCursor(S, opts) {
  const { cur, vis, view, camera, camFx, held } = opts;
  const { roomCursorPosition, cursorBank, cursorDrawnCell } = S;
  // S03-07: Cursor_drawCursor @0x30ff4 calls SP_drawSprite before incrementing at
  // 0x31028; consume the pre-increment draw snapshot.
  const draw = cur.draw;
  const bank = draw ? draw.bank : (vis.type === 2 ? 1 : 0);
  const art = cursorBank(bank);
  if (!art) return null;
  const action = draw ? draw.action :
    (vis.motion + (bank === 0 && vis.hover ? 4 : 0));
  const cell = draw ? draw.cell : cursorDrawnCell(bank, action, vis.dir, vis.cells[bank]);
  const at = cursorScreenOriginRoP2(roomCursorPosition(held), view, camera, { x: camFx?.shakeX ?? 0, y: camFx?.shakeY ?? 0 });
  const frame = drawSpriteCell(art.record, [{ children: art.metas.map(/** @type {(m: any) => any} */ ((m) => ({ width: m.width, height: m.height }))) }], {
    action, dir: vis.dir, cell, x: at.x, y: at.y, flags: 0x12, firstFrame: false,
  });
  if (frame.skipped) return null;
  return {
    key: 'cursor', container: art.container, bank, action, dir: vis.dir, cell, x: at.x, y: at.y,
    parts: frame.parts.map((p) => ({ ...p, width: p.width ?? art.metas[p.child]?.width ?? null, height: p.height ?? art.metas[p.child]?.height ?? null })),
  };
}

/** Plan the cursor sprite parts at the live camera/shake (Cursor_drawCursor
 *  0x30ee8-0x30ff4: SP_drawSprite(bank, action, dir, cell, x, y, 0x12)).
 *  @param {RoP2BootHostState} S @param {any} view @param {any} camera @param {any} camFx
 *  @param {boolean} [frameOwnerHold] @param {any} [held] @returns {any} */
export function planRoomCursorImpl(S, view, camera, camFx, frameOwnerHold = false, held = null) {
  const resolved = resolveCursorForPlan(S, frameOwnerHold, held);
  if (!resolved) return null;
  const { cur, vis, game } = resolved;
  // Cursor type byte 1 (an armed item — the session's cursorType mirror of
  // [cursor+0x12]; the foot cursor's visual type 2 owns the byte when set):
  // Cursor_drawCursor @0x31130 draws ItemData_DrawItemIcon @0x56794 =
  // Gbm_DrawGbmImg(i/IMG_I, child = [cursor+0x16] item type, anchor 0x12)
  // at the cursor point, then (@0x31040) — only while the hotspot hover
  // flag _bCursorCheckPoint is set — _sprCursor[0] action 8, dir 0 on top
  // (@0x3105c..0x31090). The two containers ride one synthetic child list.
  const armedType = game?.useData?.[0];
  if (vis.type !== 2 && game?.cursorType === 1 && Number.isInteger(armedType) && armedType >= 0) {
    return planArmedItemCursor(S, { cur, vis, view, camera, camFx, held, armedType });
  }
  return planSpriteCursor(S, { cur, vis, view, camera, camFx, held });
}

/** @param {RoP2BootHostState} S @returns {any} */
export function roomCursorVisualImpl(S) {
  const { roomCursorLive, syncCursorType } = S;
  if (!roomCursorLive()) return null;
  syncCursorType(S.roomCursor.visual);
  return { ...S.roomCursor.visual };
}
