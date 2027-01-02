// @ts-check
/**
 * Pack-2 host world input — Idle situ/OK edges: cursor reset, situ pause fold, OK latch/done dispatch and replay.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { ROP2_EDGE_NONE, ROP2_TRIGGER_ENTRY, ROP2_TRIGGER_OK, hitTestRoP2 } from '../../domain/cursor.js';
import { getEachMapSitu } from '../../domain/state.js';
import { readRop2WallMs } from '../state.js';
import { rop2DrainWorldDispatch } from './dispatch-journal.js';
import { ROP2_FALLBACK_POLICY, clampRop2WorldWallDelta, readRop2WorldClockAnchor } from './shared.js';
import {
  rop2WorldNavStale,
  rop2PublishRoomCursor,
  rop2PublishNavCursor,
  rop2ResetWorldNav,
  rop2WorldInputOpenAtIdle,
} from './world-nav.js';
import { rop2WorldData } from './world-objects.js';
import { rop2PublishWorldGate } from './world-tap.js';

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
export function rop2IdleCursorReset(c) {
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
export function rop2SituOn(c) {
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
export function foldRop2SituPause(c) {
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
export async function rop2IdleSituEvent(c) {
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
export function armRop2IdleOkEdge(c, nav, okSeq, edgeDir, world) {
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
export function armRop2IdleOkHotspot(c, nav, okSeq, hover) {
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
export async function rop2IdlePressOk(c) {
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
export function foldRop2OkDoneChapterClock(c, session) {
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
export async function dispatchRop2WorldOkDone(c, session, pending) {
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
export function rop2RunWorldOkDone(c) {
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
export function rop2ReplayLatchedWorldOk(c, snap) {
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
