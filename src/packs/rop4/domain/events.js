// @ts-check
/** GAME-PACK 4 (RoP4) evtIdx -> cond-chunk resolution: the tap-to-room joint.
 *
 * Native source (all `libroomofprey4.arm32`; addresses pin every step):
 * - hit: `Cursor::CheckObject 0x5ea0c` (doors kind 4 phase 1 0x5ea88, colAni
 *   kind 1 phase 2 0x5ec4c, zones kind 3 phase 3 0x5edf8) yields the placed
 *   object's trailing s8 evtIdx (`SetEvtIdx 0xbb1a4` / `AniObj::SetEvtIdx
 *   0xbb2b0`; -1 when the flag bit is clear).
 * - dispatch: `Cursor::DoingOkKey 0x5f38c` -> `EventMgr::OnEventMsgOkKey
 *   0x8a428` (trigger 2, `mov r1,#2 0x8a42c`) -> `EventMgr::CheckAndDoEvent
 *   0x88eb8` (trigger byte -> `[EventMgr+#0xc0]` via `strb r1,[r0,#0xc0]
 *   0x88ebc`) -> `Interpreter::DoEvent 0xa0010`.
 * - resolution: `DoEvent 0xa0010` does `Scripts::getToken 0x9fa74` on
 *   `interp+0x18` — the COND bank (`Scripts::init 0xa04f4` order in
 *   `Interpreter::open 0xa0e04`: +0x18 cond with w0, +0x4 func with w1,
 *   +0x2c strings) — with the sought id = evtIdx (`add r0,r0,#0x18 0xa003c`,
 *   `mov r2,r5 0xa0040`, `bl 0x9fa74 0xa0044`). THE evtIdx IS A COND
 *   INDEX (H1). The func bank (+0x4) is only touched to validate/queue func
 *   REFERENCES met inside the walk (`ldr r0,[sp,#4]` = sb+4 0x9fd24, bound
 *   `cmp r6,[sb,#4] 0x9fd1c`, `bl getToken 0x9fa74 0x9fd40`).
 * - getToken bounds (`0x9fa74-9fa9c`): evtIdx < 0 -> miss (the
 *   `orr r3,r3,r2,lsr #31 0x9fa88` keeps r3 != 0); evtIdx >= `[Scripts+0]`
 *   (cond count, `cmp r3,r2 0x9fa7c`) -> miss; empty chunk
 *   (`offsets[i] == offsets[i+1]`, `cmp r1,r2; beq miss 0x9fab8-9fa9c`)
 *   -> miss. A miss makes DoEvent return 0 and CheckAndDoEvent return
 *   without touching TickEvent: a dangling tap is a silent no-op.
 * - `Interpreter::doEvent 0x9fc94` prologue: `vtable+0x10` =
 *   `EventMgr::onEvent 0x7ddcc` (`mov r0,#1`, called 0x9fcbc) always lets
 *   the walk proceed; then `token.off += (u8)(interp+0x20)[evtIdx]`
 *   (`ldrb r2,[r2,r4] 0x9fcd0`, `strh r3,[r8,#6] 0x9fce0`). `interp+0x20`
 *   is `condScripts+8`, built per chunk by `Scripts::init 0xa04f4`
 *   (`0xa05a0-5b4`) calling `vtable+0xC` = `EventMgr::onInitEvent 0x7ddc4`
 *   (`mov r0,#0`) — EVERY BYTE IS 0, so the advance is a proven no-op.
 *   (Vtable slots confirmed live at 0xf1050: +0x08=0x7ddbc onInitScene,
 *   +0x0C=0x7ddc4 onInitEvent, +0x10=0x7ddcc onEvent, +0x14=0x8ba6c
 *   onCondition, +0x18=0x8add8 onFunction.)
 * - walk (`0x9fcec` end-check, `bl getNextByte 0x9f9f0 0x9fd08`): byte >= 0
 *   and < funcCount -> queue the func token into the FIFO at `interp+0x38`
 *   (`0x9fea0-9fcc`); byte == -1 (0xFF) -> branch table (`0x9fdb4+`,
 *   count > 0x1D aborts 0x9fdc8, first-true-window wins 0x9fe60-68);
 *   any other negative byte -> predicate `code = -2 - b = 254 - byte`
 *   (`mvn r1,#1; rsb r1,r6,r1 0x9fd80-84`) via `vtable+0x14` =
 *   `EventMgr::onCondition 0x8ba6c` (false stops the walk, queued funcs
 *   stay queued).
 * - trigger: tested ONLY by cond code 13 (`ldrsb r3,[r5,#0xc0] 0x8be4c`),
 *   which has ZERO corpus sites — no shipped chunk can tell trigger 2
 *   from any other trigger. Entry/edge flows reuse the same cond index
 *   space with their own trigger bytes.
 *
 * H1/H2 VERDICT (the fork this file closes): H1 (cond index) wins by code.
 * Scene 22's unbracketed extras (e.g. zones E27 with nc=3) hit getToken's
 * `count(3) <= 27` bound -> miss -> silent no-op; neither arm "wins". The
 * old H2 anecdote "scene-6 door#0 E13 -> func#13 -> op80 -> 27" is REFUTED:
 * E13 resolves to cond#13 (`ff020301fc012f21` = branch to func#47/func#33),
 * neither of which carries op80 — a native tap there queues dialogue-less
 * funcs and never transitions.
 *
 * CURSOR JOIN (D2 build): the native confirm is NOT at the finger —
 * `PressOkKey 0x5f178` hit-tests the stepped cursor cells (`[cursor+0xc]/
 * [cursor+0xe]`) only, after `MoveTouchXY 0x6030c` has applied one
 * press-anchored 1:1 delta step (a clean tap carries zero delta: a far tap
 * MISSES). `cursorTapAction4` below runs the release commit + the latch +
 * the cursor-cell scan; the touch cursor session state lives in
 * `./cursor4.js` (press re-bases the anchor, drags walk [8, bg-9], op14/
 * camera/scene-load recenter, op25/46/61 do not). The point-parameter
 * entry (`tapPlacement(decodedMap, cursorX, cursorY)`, input4's `tapAction4`)
 * is the DRAG-TO-TAP path: it answers at the point it is given, which the
 * native only ever is at the cursor.
 *
 * Pure decode + index math: no DOM, no images, no game-state change. Never
 * falls through to chunk 0: every miss is a named dangle.
 */
import { parseRoP4ConditionChunk } from './cond.js';
import { ROP4_GEOMETRY } from './opcode.js';
import {
  doorsOf,
  zonesOf,
  colAniOf,
  cursorRect4,
  rectsOverlap4,
  findOp80Targets,
  CHECK_PHASES_ROP4,
  TRIGGER_OK_ROP4,
  NO_EVT_ROP4,
} from './map-file.js';
import {
  CURSOR4_IMMEDIATES,
  pressOkKey4,
  releaseCursor4,
  worldPressConfirm4,
} from './cursor.js';

/** Hotspot trigger id (`mov r1,#2` in OnEventMsgOkKey 0x8a42c). */
export const TRIGGER_TAP_ROP4 = TRIGGER_OK_ROP4;

/** Native vtable slots read by the dispatch path (EventMgr table 0xf1050). */
export const EVT_VTABLE_ROP4 = Object.freeze({
  table: 0xf1050,
  onInitScene: 0x7ddbc,
  onInitEvent: 0x7ddc4,
  onEvent: 0x7ddcc,
  onCondition: 0x8ba6c,
  onFunction: 0x8add8,
});

/** Native struct offsets on the Interpreter/EventMgr object. */
export const EVT_LAYOUT_ROP4 = Object.freeze({
  funcScripts: 0x4,
  condScripts: 0x18,
  condAux: 0x20,
  strings: 0x2c,
  funcQueue: 0x38,
  busy: 0x3c,
  triggerByte: 0xc0,
});

/** Dangle reasons, each a named native miss path in getToken 0x9fa74. */
export const DANGLE_ROP4 = Object.freeze({
  NOT_INTEGER: 'not-integer',
  NEGATIVE: 'negative',
  OUT_OF_RANGE: 'out-of-range',
  EMPTY_CHUNK: 'empty-chunk',
  MISSING_CHUNK: 'missing-chunk',
  MISSING_BANK: 'missing-bank',
});

/**
 * @param {any} sceneRecord
 * @returns {any}
 */
function bankOf(sceneRecord) {
  const bank = sceneRecord?.conditions;
  if (!bank || !Number.isInteger(bank.count) || !Array.isArray(bank.chunks)) return null;
  return bank;
}

/**
 * @param {any} bank
 * @param {any} condId
 * @returns {any}
 */
function chunkById(bank, condId) {
  return bank.chunks.find((/** @type {any} */ c) => c?.id === condId) ?? null;
}

/**
 * Resolve one placement evtIdx to a cond chunk id per `DoEvent 0xa0010` ->
 * `getToken(condScripts @ +0x18) 0x9fa74`.
 *
 * Returns `{ status: 'chunk', condId }` or `{ status: 'dangle', reason }`.
 * Fail-closed: non-integer/negative/out-of-range/empty/missing all dangle
 * with a named reason; nothing ever resolves to chunk 0 by default.
 */
/**
 * @param {any} sceneRecord
 * @param {any} evtIdx
 * @returns {any}
 */
export function resolveEvtIdx(sceneRecord, evtIdx) {
  const bank = bankOf(sceneRecord);
  if (bank === null) {
    throw new TypeError('rop4 events: scene record needs conditions {count, chunks}');
  }
  if (!Number.isInteger(evtIdx)) return Object.freeze({ status: 'dangle', reason: DANGLE_ROP4.NOT_INTEGER });
  if (evtIdx < 0) return Object.freeze({ status: 'dangle', reason: DANGLE_ROP4.NEGATIVE });
  if (evtIdx >= bank.count) return Object.freeze({ status: 'dangle', reason: DANGLE_ROP4.OUT_OF_RANGE });
  const chunk = chunkById(bank, evtIdx);
  if (chunk === null) return Object.freeze({ status: 'dangle', reason: DANGLE_ROP4.MISSING_CHUNK });
  if (typeof chunk.hex !== 'string' || chunk.hex.length === 0) {
    return Object.freeze({ status: 'dangle', reason: DANGLE_ROP4.EMPTY_CHUNK });
  }
  return Object.freeze({ status: 'chunk', condId: evtIdx });
}

/**
 * Parse a resolved cond chunk into its func references with branch-arm
 * paths (`null` arm = top-level sequence, otherwise `i.j...` per the
 * `doEvent 0x9fc94` first-true-wins walk). Throws fail-closed on a decode
 * failure (corpus has zero: every non-negative byte is < funcCount).
 */
/**
 * @param {any} sceneRecord
 * @param {any} condId
 * @returns {any}
 */
export function condFuncRefs(sceneRecord, condId) {
  const bank = bankOf(sceneRecord);
  if (bank === null) {
    throw new TypeError('rop4 events: scene record needs conditions {count, chunks}');
  }
  const chunk = chunkById(bank, condId);
  if (chunk === null || typeof chunk.hex !== 'string' || chunk.hex.length === 0) {
    throw new RangeError(`rop4 events: cond ${condId} is not a runnable chunk`);
  }
  const bytes = hexToBytes(chunk.hex);
  const functionCount = (sceneRecord.functions?.chunks ?? []).length;
  const nodes = parseRoP4ConditionChunk(bytes, functionCount, { mapId: sceneRecord.id ?? null, chunkId: condId }, ROP4_GEOMETRY);
  /** @type {any} */
  const out = [];
  /**
   * @param {any} list
   * @param {any} arm
   * @returns {any}
   */
  const visit = (list, arm) => {
    for (const node of list) {
      if (node.kind === 'func') {
        out.push(Object.freeze({ func: node.id, arm, offset: node.offset }));
      } else if (node.kind === 'branch') {
        node.branches.forEach((/** @type {any} */ armNodes, /** @type {any} */ i) => {
          visit(armNodes, arm === null ? String(i) : `${arm}.${i}`);
        });
      }
    }
  };
  visit(nodes, null);
  return Object.freeze(out);
}

/**
 * Full static link for one evtIdx: resolution + per-ref func op80 targets
 * (`findOp80Targets`, op80 = the transition `0x8b32c`, s16 operand).
 * Dangles pass through as `{ status: 'dangle', reason }` — never chunk 0.
 */
/**
 * @param {any} sceneRecord
 * @param {any} evtIdx
 * @returns {any}
 */
export function reachableTransitions(sceneRecord, evtIdx) {
  const resolution = resolveEvtIdx(sceneRecord, evtIdx);
  if (resolution.status !== 'chunk') return resolution;
  const refs = condFuncRefs(sceneRecord, resolution.condId);
  const funcById = new Map((sceneRecord.functions?.chunks ?? []).map((/** @type {any} */ c) => [c?.id, c]));
  const detailed = refs.map((/** @type {any} */ ref) => {
    const func = funcById.get(ref.func) ?? null;
    const targets = func && typeof func.hex === 'string' && func.hex.length > 0
      ? findOp80Targets(func.hex)
      : Object.freeze([]);
    return Object.freeze({ func: ref.func, arm: ref.arm, offset: ref.offset, targets });
  });
  return Object.freeze({ status: 'chunk', condId: resolution.condId, refs: detailed });
}

/**
 * Hit-test one tap in CheckObject phase order (doors -> colAni -> zones,
 * `CHECK_PHASES_ROP4` from `0x5ea88/0x5ec4c/0x5edf8`): first overlap wins,
 * exactly like the native early return to the `0x5ea80` epilogue.
 * Returns `{ kind, index, rect, evtIdx }` or null on a clean miss.
 *
 * Col-Ani arm (phase 2 `0x5ec4c`): the native hit rect is the placement
 * PLUS the live sprite collision cell (`0xbc424/0xbc46c` via `SP_GetCol*
 * 0xc9940-0xc99d4`, action switch-driven via `ObjectAutoSet 0xa7ba0` —
 * ROP4_UNKNOWN_SPRITE_CELL, not modelled). The port tests the committed
 * placement anchor against the committed cursor slop rect (inclusive):
 * a character whose anchor sits under the cursor resolves the character,
 * never the floor beneath it. Fail-closed approximation: where the live
 * cell extends beyond the slop the port misses (no dispatch) instead of
 * resolving the wrong event. Hidden records (show gate `GetObjShow
 * 0xbb10c`) are not filtered here — the tap path carries no live show
 * state, same limitation as the doors/zones arms.
 */
/**
 * @param {any} decodedMap
 * @param {any} cursorX
 * @param {any} cursorY
 * @returns {any}
 */
export function tapPlacement(decodedMap, cursorX, cursorY) {
  if (!decodedMap || typeof decodedMap !== 'object') {
    throw new TypeError('rop4 events: decoded map required');
  }
  if (!Number.isFinite(cursorX) || !Number.isFinite(cursorY)) {
    throw new TypeError('rop4 events: cursor position must be finite');
  }
  const cur = cursorRect4(cursorX, cursorY);
  const tables = { doors: doorsOf(decodedMap), colAni: colAniOf(decodedMap), zones: zonesOf(decodedMap) };
  for (const phase of CHECK_PHASES_ROP4) {
    if (phase.name === 'colAni') {
      const list = tables.colAni;
      for (let i = 0; i < list.length; i += 1) {
        const p = list[i];
        if (p.x >= cur.x && p.x <= cur.x + cur.w && p.y >= cur.y && p.y <= cur.y + cur.h) {
          return Object.freeze({
            kind: phase.name, index: i,
            // Point placement: no committed extents (live cell UNKNOWN), so
            // a zero-size rect — honest about what tapPlacement knows.
            rect: Object.freeze({ x: p.x, y: p.y, w: 0, h: 0 }),
            evtIdx: p.evtIdx ?? NO_EVT_ROP4,
          });
        }
      }
      continue;
    }
    const list = tables[phase.name] ?? [];
    for (let i = 0; i < list.length; i += 1) {
      const p = list[i];
      if (rectsOverlap4({ x: p.x, y: p.y, w: p.w, h: p.h }, cur)) {
        return Object.freeze({
          kind: phase.name, index: i,
          rect: Object.freeze({ x: p.x, y: p.y, w: p.w, h: p.h }),
          evtIdx: p.evtIdx ?? NO_EVT_ROP4,
        });
      }
    }
  }
  return null;
}

/**
 * One tap all the way to the resolution: placement (or miss) + the evtIdx
 * resolution against the scene's own cond bank. A miss or a dangle stops
 * here with its reason named.
 */
/**
 * @param {any} decodedMap
 * @param {any} sceneRecord
 * @param {any} cursorX
 * @param {any} cursorY
 * @returns {any}
 */
export function tapToResolution(decodedMap, sceneRecord, cursorX, cursorY) {
  const placement = tapPlacement(decodedMap, cursorX, cursorY);
  if (placement === null) return Object.freeze({ placement: null, resolution: null });
  const resolution = resolveEvtIdx(sceneRecord, placement.evtIdx);
  return Object.freeze({ placement, resolution });
}

/**
 * CURSOR-AWARE tap action (D2): `PressOkKey 0x5f178` at the END of the
 * release arm (`0x9504c`/`0x95088`). Runs `releaseCursor4` (the
 * `MoveTouchXY 0x6030c` full-frame gates + ONE press-anchored 1:1 delta
 * step — never `cursor := tap`), then hit-tests the CURSOR CELL with the
 * pinned slop (`cursorRect4`, -8/-12/18x22) in the native D1 phase order
 * (`tapPlacement`: doors 0x5ea88 -> colAni 0x5ec4c -> zones 0x5edf8) and
 * the `+0x22 == 100` scan gate (0x5ea64). A tap that lands away from the
 * cursor MISSES (confirm at the stale cursor); the `+0x25` latch
 * early-returns without scanning or parking (0x5f190); a hit parks the
 * cursor to `+0x106/+0x108` and resolves its evtIdx against the scene cond
 * bank. Pure placement+state: the caller owns dispatch (trigger 2 —
 * `doingOkKey4` in `./cursor4.js`).
 */
/**
 * @param {any} session
 * @param {any} decodedMap
 * @param {any} sceneRecord
 * @param {any} releasePoint
 * @returns {any}
 */
export function cursorTapAction4(session, decodedMap, sceneRecord, releasePoint) {
  const step = releaseCursor4(session, releasePoint);
  if (step.kind === 'dropped') {
    return Object.freeze({
      kind: 'dropped', why: step.why, tap: null, resolution: null,
      cursor: Object.freeze({ x: session.cursor.x, y: session.cursor.y }),
    });
  }
  if (session.world) return worldTapConfirm4(session, sceneRecord);
  const scanned = session.scanGate === CURSOR4_IMMEDIATES.gateOpen
    ? tapPlacement(decodedMap, session.cursor.x, session.cursor.y)
    : null;
  const confirm = pressOkKey4(session, scanned, scanned?.evtIdx ?? null);
  const cursor = Object.freeze({ x: session.cursor.x, y: session.cursor.y });
  if (confirm.repeat) {
    return Object.freeze({ kind: 'confirm', repeat: true, tap: null, resolution: null, cursor });
  }
  if (scanned === null) {
    return Object.freeze({ kind: 'confirm', repeat: false, tap: Object.freeze({ kind: 'miss' }), resolution: null, cursor });
  }
  const hit = Object.freeze({ kind: scanned.kind, index: scanned.index, evtIdx: scanned.evtIdx, rect: scanned.rect });
  const resolution = resolveEvtIdx(sceneRecord, scanned.evtIdx);
  return Object.freeze({ kind: 'confirm', repeat: false, tap: Object.freeze({ kind: 'hit', hit }), resolution, cursor });
}

export {
  makeCursor4,
  pressCursor4,
  dragCursor4,
  releaseCursor4,
  pressOkKey4,
  doingOkKey4,
  unlatchCursor4,
  setCursorArt4,
  resetCursor4,
  resetCursorForSceneLoad4,
  resetCursorForOp4,
  resetCursorForCamera4,
  cursorCenter4,
  cursorCell4,
  inFullFrame4,
  inPressBand4,
  clampCursor4,
  stepCursorAxis4,
  CURSOR4_LAYOUT,
  CURSOR4_TOUCH_LAYOUT,
  CURSOR4_IMMEDIATES,
  CURSOR4_ADDRS,
  CURSOR4_RESET_OPS,
  CURSOR4_RESET_CAMERA_PROCS,
} from './cursor.js';

/**
 * @param {any} hex
 * @returns {any}
 */
function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0) {
    throw new RangeError('rop4 events: chunk hex must be an even-length string');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    const v = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (!Number.isInteger(v)) throw new RangeError('rop4 events: chunk hex has non-hex bytes');
    out[i] = v;
  }
  return out;
}

/** World cursor confirm (`PressOkKey 0x5f178` + `DoingOkKey 0x5f38c`, cursor4.js
 *  `worldPressConfirm4`): the event comes from the latched `[cursor+0x20]` cell the real
 *  `CheckObject` wrote, never from a re-scan. */
/**
 * @param {any} session
 * @param {any} sceneRecord
 * @returns {any}
 */
export function worldTapConfirm4(session, sceneRecord) {
  const cursor = Object.freeze({ x: session.cursor.x, y: session.cursor.y });
  const r = worldPressConfirm4(session);
  return worldTapResult4(session, sceneRecord, r, cursor);
}

/** Shape a PressOkKey / ProcCursor result ({ repeat, edge, dir, evtIdx, scan, pending }) like the tap handlers consume it. */
/**
 * @param {any} session
 * @param {any} sceneRecord
 * @param {any} r
 * @param {any} cursor
 * @returns {any}
 */
export function worldTapResult4(session, sceneRecord, r, cursor = Object.freeze({ x: session.cursor.x, y: session.cursor.y })) {
  if (r.repeat) return Object.freeze({ kind: 'confirm', repeat: true, tap: null, resolution: null, cursor });
  if (r.pending) return Object.freeze({ kind: 'pending', repeat: false, tap: null, resolution: null, cursor });
  if (r.edge) {
    session.latched = false; // DoingOkKey 0x5f408
    return Object.freeze({ kind: 'edge', repeat: false, dir: r.dir, tap: null, resolution: null, cursor });
  }
  if (r.evtIdx === null) {
    return Object.freeze({ kind: 'confirm', repeat: false, tap: Object.freeze({ kind: 'miss' }), resolution: null, cursor });
  }
  const s = r.scan ?? {};
  const hit = Object.freeze({
    kind: s.kind ?? 'zone', index: s.index ?? 0, evtIdx: r.evtIdx, rect: Object.freeze({ x: 0, y: 0, w: 0, h: 0 }),
  });
  const resolution = resolveEvtIdx(sceneRecord, r.evtIdx);
  return Object.freeze({ kind: 'confirm', repeat: false, tap: Object.freeze({ kind: 'hit', hit }), resolution, cursor });
}
