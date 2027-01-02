// @ts-check
/* Pack-2 NetMenu game-data states (Options row 7, 게임데이터관리).
 *
 *  OptMenu row 7 opens NetMenu_OnStateMsgOpen @0x6c934 with state 4
 *  (`mov r1,#4` @0x476a8, `bl` @0x476ac) from both the title and the
 *  in-game Options. The browser port implements the full offline
 *  state chain 4 -> 5 -> 7 -> 8 plus 6/20/23/24:
 *
 *    4  drawBox(T_SKT[0]) + cancel — OK runs NetMenu_select @0x6ca30:
 *       GameData_isExistKGData @0x40cd0 present -> ChangeNetState(5)
 *       (@0x6ca98), absent -> state 6 (@0x6cbf4). State 5 OK Yes ->
 *       state 7 -> OK Yes -> state 8 (DSP upload), No -> back to 4.
 *       CLR exits to Options (OptMenu_OnMsgOpen(1,7) @0x6c8dc).
 *    6  drawBox(T_SKT[2]) + cancel — OK opens state 20
 *       (NetMenu_OnStateMsgOpen(1,0x14) @0x6cbf4); CLR exits to the menu
 *       root (NetMenu_FreeRes + MenuFrame_OnMsgOpen(1) @0x6c900).
 *    20 drawOkCancel(T_MAINM[32]) — L/R/'4'/'6' toggle the cursor
 *       (@0x6cdf8 -> @0x6d070), CLR is IGNORED (no CLR arm), OK tail-calls
 *       Network_SMS_Con_Agree @0x6a18c with the cursor byte; BOTH values
 *       take Network_Connect(0,0) -> ChangeNetState(24) (@0x6a1f8 /
 *       0x6a240 -> 0x6a230). The consent popup has no decline arm: even
 *       아니오 starts the connection (original bug).
 *    24 connecting strip (NetMenu_Render @0x6bcc0) — Network_CheckConnTime
 *       errors to state 23 (Network_Error mode-0 arm @0x6941c) only when
 *       elapsed > 60000 ms; that render still paints the strip.
 *    23 drawOk(T_MAINM[35]) — OK exits to the menu root (@0x6ce44);
 *       CLR is IGNORED (@0x6ce30 arm).
 *
 *  States 4/5/6/7/8/20/23/24 never call drawSubMenuTitle, and only 4/6 call
 *  drawCancel (drawOkCancel/drawOk @0x6ad74/@0x6ac60 paint no cancel
 *  corner). Touch: state-20 rows two-tap (select, then confirm — the
 *  shared NetMenu TwoSel convention); the state-23 OK row single-taps.
 *  Effects: 'none' | 'options' (close NetManage, stay in Options) |
 *  'exit-root' (leave NetMenu for the menu root).
 */

import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { secondaryCancelZoneAt } from './secondary.js';

/**
 * @typedef {Record<string, any>} NetManageState
 * @typedef {Record<string, any>} NetManageResult
 * @typedef {{ x: number, y: number, w: number, h: number }} NetManageZone
 */

export const ROP2_NETMANAGE_ENTRY = 4;
export const ROP2_NETMANAGE_STATES = Object.freeze([4, 5, 6, 7, 8, 20, 23, 24]);
export const ROP2_NETMANAGE_CONNECT_CELLS = 4;

/* Network menu cadence/timeout (MyTimer_setFrameRateNet @0x68b58: 5 fps =
 *  200 ms; Network_CheckConnTime @0x6978c: elapsed > 0xEA60 = 60000 ms ->
 *  Network_Error). The CONN cell byte is drawn first and advanced after the
 *  draw (NetMenu_Render state 24 @0x6bd44..0x6bd4c). */
export const ROP2_NETMANAGE_FRAME_MS = 200;
export const ROP2_NETMANAGE_TIMEOUT_MS = 60000;

/* Painted row rects double as the TwoSel touch zones (the NetMenu row
 *  zones sit exactly on the drawn rects, as in the cash arm @0x6a814). */
export const ROP2_NETMANAGE_TOUCH = Object.freeze({
  okcancel: Object.freeze([
    Object.freeze({ x: 42, y: 289, w: 66, h: 16 }),
    Object.freeze({ x: 132, y: 289, w: 66, h: 16 }),
  ]),
  ok: Object.freeze({ x: 87, y: 289, w: 66, h: 16 }),
});

const PEN_WHITE = '#ffffff';
const PEN_GREY = '#4c4c4c';

/**
 * @param {{ hasRunSave?: boolean, fontColor?: string, smsAgreeCount?: number, smsCount?: number | null, netState?: number, cursor?: number }} [options]
 * @returns {NetManageState}
 */
export function createRoP2NetManage({
  hasRunSave = false,
  fontColor = PEN_WHITE,
  smsAgreeCount = 0,
  smsCount = null,
  netState = ROP2_NETMANAGE_ENTRY,
  cursor = undefined,
} = {}) {
  if (smsCount !== null && smsCount !== undefined) smsAgreeCount = smsCount;
  const initState = Number.isInteger(netState) ? netState : ROP2_NETMANAGE_ENTRY;
  const initCursor = Number.isInteger(cursor) ? cursor : (initState === ROP2_NETMANAGE_ENTRY ? 1 : 0);
  /** @type {NetManageState} */
  const s = { netState: initState, cursor: initCursor, connCell: 0, connStartedMs: null, paintConn: null };
  if (hasRunSave) s.hasRunSave = true;
  // HF_SetColor @0x52c50 keeps ONE process-wide HFont pen. The entry screen
  // inherits the pen the preceding Options render left; that live pen (not the
  // cursor) is what drawBox/drawOk carry into later NetMenu states.
  const entryPen = fontColor || PEN_WHITE;
  if (entryPen !== PEN_WHITE) { s.fontColor = entryPen; s.pen = entryPen; }
  if (Number.isInteger(smsAgreeCount) && smsAgreeCount > 0) s.smsAgreeCount = smsAgreeCount & 0xff;
  return s;
}

/* S18-17: deadline-only state-24 poll for an owner whose Render draws and
 *  then increments the SPR_CONN cell (the in-game GameMenu element, which
 *  paints through describeRoP2MenuDraw/paintRoP2Menu rather than the title
 *  overlay's tick-before-paint path). The timeout render still reports the
 *  pre-change cell through paintConn; the next render paints state 23. */
/**
 * @param {NetManageState} s
 * @param {number} nowMs
 * @returns {NetManageResult}
 */
export function netManageConnectingTimeout(s, nowMs) {
  if (s.netState !== 24) return { state: s, effect: 'none' };
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const started = Number.isFinite(s.connStartedMs) ? s.connStartedMs : now;
  if (now - started > 60000) {
    return { state: { ...s, netState: 23, paintConn: { cell: Number.isInteger(s.connCell) ? s.connCell : 0 } }, effect: 'net-timeout' };
  }
  return { state: s, effect: 'none' };
}

/**
 * @param {NetManageState} s
 * @param {Record<string, any>} [patch]
 * @returns {NetManageState}
 */
function same(s, patch) {
  const res = { ...s };
  if (patch) Object.assign(res, patch);
  if (!res.hasRunSave) delete res.hasRunSave;
  if (res.fontColor === PEN_WHITE) delete res.fontColor;
  // `pen` is the live HFont pen, not the immutable entry colour: a white pen
  // left by a rendered No/OK label must survive later state changes even when
  // the entry fontColor was grey.
  if (!res.smsAgreeCount) delete res.smsAgreeCount;
  return res;
}

/**
 * @param {NetManageState} s
 * @param {string} key
 * @param {any} opts
 * @returns {NetManageResult}
 */
function netManageState6Key(s, key, opts) {
  if (key === 'CLR') return { state: same(s), effect: 'exit-root' }; // NetMenu_clearKey 0x6c900
  if (key === 'OK') {
    // NetMenu_select state 6 @0x6cac4: read _iDidAgreeSmsCnt signed;
    // <= 2 calls MenuFrame_Initialize(1) + NetMenu_OnStateMsgOpen(1, 20)
    // (@0x6cbdc..@0x6cbf0), > 2 closes to the menu (@0x6cae8).
    const count = Number.isInteger(s.smsAgreeCount) ? s.smsAgreeCount : 0;
    if ((count & 0x80 ? count - 0x100 : count) <= 2) {
      return opts?.inGame
        ? { state: same(s), effect: 'state-20' }
        : { state: same(s, { netState: 20, cursor: 0 }), effect: 'none' };
    }
    return { state: same(s), effect: 'exit-root' };
  }
  return { state: same(s), effect: 'none' };
}

/**
 * @param {NetManageState} s
 * @param {string} key
 * @param {any} opts
 * @returns {NetManageResult}
 */
function netManageState8Key(s, key, opts) {
  // ORIGINAL-BUG P2-S23-02: DSP upload state 8 never times out and ignores
  // every key/touch; _bNetConnecting stays 0 so Hide cannot Network_Error.
  if (key === 'CLR' && applyRoP2Patch(opts?.policy, 'ROP2-B10', 'NetMenu_KeyPressed:state8-clr-escape')) {
    return { state: same(s, { netState: 4, cursor: 1, connElapsedMs: 0, connStartedMs: null }), effect: 'none' };
  }
  return { state: same(s), effect: 'none' };
}

/**
 * @param {NetManageState} s
 * @param {string} key
 * @param {boolean} hasRunSave
 * @returns {NetManageResult}
 */
function netManageState4Key(s, key, hasRunSave) {
  if (key === 'CLR') return { state: same(s), effect: 'options' }; // NetMenu_clearKey 0x6c8e4
  if (key === 'OK') {
    // NetMenu_select @0x6ca30 state 4: GameData_isExistKGData @0x40cd0;
    // present -> ChangeNetState(5) (@0x6ca98), absent -> 6 (@0x6cbf4).
    return hasRunSave
      ? { state: same(s, { netState: 5, cursor: 1, hasRunSave }), effect: 'none' }
      : { state: same(s, { netState: 6, cursor: 0, hasRunSave }), effect: 'none' };
  }
  return { state: same(s), effect: 'none' };
}

/**
 * @param {NetManageState} s
 * @param {string} key
 * @returns {NetManageResult}
 */
function netManageState5Key(s, key) {
  // 6cfd8: '4'/'6' (and arrows) toggle _isAskConn; -5/'5' -> select;
  // CLR (-16) has no arm.
  if (key === 'left' || key === 'right') return { state: same(s, { cursor: s.cursor === 1 ? 0 : 1 }), effect: 'none' };
  if (key === 'OK') {
    return s.cursor === 1
      ? { state: same(s, { netState: 7, cursor: 0 }), effect: 'none' } // 0x6caa4 -> ChangeNetState(7)
      : { state: same(s, { netState: 4, cursor: 1 }), effect: 'none' }; // 0x6cbd0 -> ChangeNetState(4)
  }
  return { state: same(s), effect: 'none' };
}

/**
 * @param {NetManageState} s
 * @param {string} key
 * @param {number} nowMs
 * @returns {NetManageResult}
 */
function netManageState7Key(s, key, nowMs) {
  // 6cfd8: toggle; OK Yes -> ChangeNetState(8) + DSP_Connect @0x6cb24,
  // No -> ChangeNetState(4) @0x6cbd0. CLR ignored.
  if (key === 'left' || key === 'right') return { state: same(s, { cursor: s.cursor === 1 ? 0 : 1 }), effect: 'none' };
  if (key === 'OK') {
    return s.cursor === 1
      ? { state: same(s, { netState: 8, cursor: 0, connStartedMs: nowMs ?? 0, connElapsedMs: 0 }), effect: 'none' }
      : { state: same(s, { netState: 4, cursor: 1 }), effect: 'none' };
  }
  return { state: same(s), effect: 'none' };
}

/**
 * @param {NetManageState} s
 * @param {string} key
 * @param {number} nowMs
 * @returns {NetManageResult}
 */
function netManageState20Key(s, key, nowMs) {
  if (key === 'left' || key === 'right') return { state: same(s, { cursor: s.cursor === 1 ? 0 : 1 }), effect: 'none' };
  if (key === 'OK') {
    // NetMenu_KeyPressed @0x6cc3c state 20 @0x6cdf8: -5/'5' calls
    // Network_SMS_Con_Agree(_isAskConn) @0x6ce2c. BOTH answers build the
    // refusal/agreement SMS request and Network_Connect(0,0) -> state 24.
    // NetMenu_select/KeyPressed only changes _iNetMenuState here; it never
    // calls HF_SetColor. The pen left by the last RENDERED state-20 frame is
    // therefore what state 23 inherits even when the cursor moved since.
    return {
      state: same(s, {
        netState: 24, cursor: s.cursor,
        connStartedMs: nowMs ?? 0,
        connCell: 0, drawConnCell: 0, connAccumMs: 0, connElapsedMs: 0,
      }),
      effect: 'none',
    };
  }
  return { state: same(s), effect: 'none' }; // CLR + the rest ignored
}

/**
 * @param {NetManageState} s
 * @param {string} key
 * @returns {NetManageResult}
 */
function netManageState23Key(s, key) {
  // 0x6d118..0x6d128: acknowledge increments _iDidAgreeSmsCnt as a byte,
  // then OptMenu_saveFile @0x46690 -> MenuFrame_OnMsgOpen(1) @0x6ce44.
  if (key === 'OK') {
    const current = Number.isInteger(s.smsAgreeCount) ? s.smsAgreeCount : (Number.isInteger(s.smsCount) ? s.smsCount : 0);
    const count = (current + 1) & 0xff;
    return {
      state: same(s, { smsAgreeCount: count, smsCount: count }),
      effect: 'exit-root',
      ack: true,
      nextSmsCount: count,
    };
  }
  return { state: same(s), effect: 'none' }; // CLR ignored
}

/* Key machine. `key` is 'OK' | 'CLR' | 'left' | 'right' (digits pre-mapped
 *  by the host: '1' acts as OK on states 4/6, '4'/'6' toggle on 5/7/20). */
/**
 * @param {NetManageState} s
 * @param {string} key
 * @param {any} opts
 * @returns {NetManageResult}
 */
export function netManageKey(s, key, opts) {
  const nowMs = typeof opts === 'number' ? opts : (Number.isFinite(opts?.nowMs) ? opts.nowMs : null);
  const hasRunSave = Boolean(opts?.hasRunSave ?? s.hasRunSave);
  const st = s.netState;
  if (st === 4) return netManageState4Key(s, key, hasRunSave);
  if (st === 5) return netManageState5Key(s, key);
  if (st === 6) return netManageState6Key(s, key, opts);
  if (st === 7) return netManageState7Key(s, key, nowMs);
  if (st === 8) return netManageState8Key(s, key, opts);
  if (st === 20) return netManageState20Key(s, key, nowMs);
  if (st === 23) return netManageState23Key(s, key);
  // States 24 (0x6ccc8 -> 0x6cd78: ignores all keys, including OK / -5)
  // and every other state keep the current state unchanged.
  return { state: same(s), effect: 'none' };
}

/* One host SLICE of the SMS connecting state 24. Network_CheckConnTime
 *  @0x6978c runs at the top of NetMenu_Render: elapsed > 60000 ms selects
 *  Network_Error (state 23), while NetMenu_Render @0x6bcc0..0x6bd4c finishes
 *  painting the final connecting frame (@0x6bd00 popup + @0x6bd40 current
 *  SPR_CONN cell, incremented @0x6bd44-0x6bd48; state-23 text appears one
 *  Render later at @0x6bd50). Otherwise the CONN cell is drawn for this
 *  interval and advanced after it (5 fps = 200 ms, @0x6bd44..0x6bd4c). */
/**
 * @param {NetManageState} s
 * @param {number} [dtMs]
 * @param {number} [nowMs]
 * @param {any} [opts]
 * @returns {NetManageResult}
 */
export function netManageFrame(s, dtMs = 50, nowMs, opts = null) {
  if (!Number.isInteger(dtMs) || dtMs < 0) throw new RangeError(`netManageFrame: dt ${dtMs}`);
  if (s.netState === 8) {
    const useWall = Number.isFinite(nowMs);
    const started = useWall ? (Number.isFinite(s.connStartedMs) ? s.connStartedMs : nowMs) : null;
    const elapsed = useWall
      ? Math.max(0, /** @type {number} */ (nowMs) - started)
      : (Number.isInteger(s.connElapsedMs) ? s.connElapsedMs : 0) + dtMs;
    if (elapsed > ROP2_NETMANAGE_TIMEOUT_MS
      && applyRoP2Patch(opts?.policy, 'ROP2-B10', 'NetMenu_Render:state8-timeout-escape', { elapsed })) {
      return {
        state: same(s, { netState: 4, cursor: 1, connElapsedMs: 0, connStartedMs: null }),
        effect: 'none',
        changed: true,
        failed: true,
      };
    }
    return {
      state: same(s, { ...(useWall ? { connStartedMs: started } : {}), connElapsedMs: elapsed }),
      effect: 'none',
      changed: false,
    };
  }
  if (s.netState !== 24) return { state: same(s), effect: 'none', changed: false };
  const useWall = Number.isFinite(nowMs);
  const started = useWall ? (Number.isFinite(s.connStartedMs) ? s.connStartedMs : nowMs) : null;
  const elapsed = useWall
    ? Math.max(0, /** @type {number} */ (nowMs) - started)
    : (Number.isInteger(s.connElapsedMs) ? s.connElapsedMs : 0) + dtMs;
  const drawConnCell = Number.isInteger(s.connCell) ? s.connCell : 0;
  if (elapsed > ROP2_NETMANAGE_TIMEOUT_MS) {
    // Network_Error map for network type 0 (SMS) selects state 23;
    // NetMenu_Render @0x6bcc0..0x6bd4c still draws this final connecting frame.
    const connCell = (drawConnCell + 1) % ROP2_NETMANAGE_CONNECT_CELLS;
    return {
      state: same(s, {
        netState: 23,
        cursor: 1,
        connElapsedMs: 0,
        connAccumMs: 0,
        drawConnCell,
        connCell,
        paintConn: { cell: drawConnCell },
      }),
      effect: 'none',
      changed: true,
      failed: true,
    };
  }
  const accum = (Number.isInteger(s.connAccumMs) ? s.connAccumMs : 0) + dtMs;
  let connCell = drawConnCell;
  let rest = accum;
  while (rest >= ROP2_NETMANAGE_FRAME_MS) {
    rest -= ROP2_NETMANAGE_FRAME_MS;
    connCell = (connCell + 1) % ROP2_NETMANAGE_CONNECT_CELLS;
  }
  return {
    state: same(s, {
      ...(useWall ? { connStartedMs: started } : {}),
      connElapsedMs: elapsed,
      connAccumMs: rest,
      drawConnCell,
      connCell,
    }),
    effect: 'none',
    changed: false,
  };
}

/**
 * @param {number} x
 * @param {number} y
 * @param {NetManageZone} z
 * @returns {boolean}
 */
function inZone(x, y, z) {
  return x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
}

/* Tap machine over logical 240x400 pixels. */
/**
 * @param {NetManageState} s
 * @param {number} x
 * @param {number} y
 * @param {any} opts
 * @returns {NetManageResult}
 */
export function netManageTap(s, x, y, opts) {
  const st = s.netState;
  const tapOpts = typeof opts === 'number' ? { nowMs: opts } : opts;
  if (st === 4 || st === 6 || st === 23) {
    // ORIGINAL-BUG P2-S23-07: NetMenu_checkTouchPoint @0x6a368 states 4/6/23
    // jump to 0x6a654, unconditionally posting OK (-5) through
    // MainFrame_KeyPressed @0x6a658 — even on the drawn cancel corner.
    if ((st === 4 || st === 6) && secondaryCancelZoneAt(x, y) !== -1
      && applyRoP2Patch(tapOpts?.policy, 'ROP2-B10', 'NetMenu_checkTouchPoint:cancel-corner-clr', { netState: st, x, y })) {
      return netManageKey(s, 'CLR', tapOpts);
    }
    return netManageKey(s, 'OK', tapOpts);
  }
  if (st === 8) {
    if (secondaryCancelZoneAt(x, y) !== -1
      && applyRoP2Patch(tapOpts?.policy, 'ROP2-B10', 'NetMenu_checkTouchPoint:state8-cancel-escape', { x, y })) {
      return netManageKey(s, 'CLR', tapOpts);
    }
    return { state: same(s), effect: 'none' };
  }
  if (st === 5 || st === 7 || st === 20) {
    // 6a660: the two sel-rect zones at (CX-0x4e,CY+0x59)/(CX+0xc,CY+0x59);
    // a tap on the non-cursor row only moves _isAskConn, the equal tap is -5.
    const zones = ROP2_NETMANAGE_TOUCH.okcancel;
    for (let i = 0; i < zones.length; i += 1) {
      if (!inZone(x, y, zones[i])) continue;
      const want = i === 0 ? 1 : 0; // row 0 is 예 (cursor 1), row 1 아니오
      if (s.cursor !== want) return { state: same(s, { cursor: want }), effect: 'none' };
      return netManageKey(same(s, { cursor: want }), 'OK', opts);
    }
    return { state: same(s), effect: 'none' };
  }
  // States 8/24: checkTouchPoint returns at 0x6a568 (no point is read).
  return { state: same(s), effect: 'none' };
}


/* HF_SetColor @0x52c50 stores one process-wide HFont pen; every later text
 *  draw uses it until another SetColor. One call per RENDERED NetMenu frame:
 *  returns the body pen this frame inherits and advances the live pen to what
 *  the frame leaves for the next owner.
 *
 *  - NetMenu_drawBox @0x6abb8 / NetMenu_drawOk @0x6acbc draw their body with
 *    no preceding HF_SetColor. drawBox leaves the pen untouched; drawOk then
 *    sets white for its OK label (@0x6ad20).
 *  - NetMenu_drawOkCancel @0x6ad74 sets white before the body (@0x6add4),
 *    then colours 예 and 아니오 (@0x6ae90..@0x6af24). The LAST label drawn is
 *    아니오, so the frame leaves #4c4c4c when 예 is selected (cursor 1) and
 *    white when 아니오 is selected (cursor 0).
 *  - Moving a cursor or confirming a state does NOT repaint: the pen only
 *    changes on a rendered frame that actually runs these calls.
 *
 *  ORIGINAL-BUG P2-S23-R3-02: the game never restores the body pen, so
 *  NetMenu state 4 after a rendered state-5/7/20 아니오 and the first state-23
 *  body inherit whatever label the previous frame drew last, not the entry
 *  colour. (NetMenu_drawBox 0x6abb8, drawOk 0x6acbc, drawOkCancel 0x6ad74.)
 *  ORIGINAL-BUG P2-S09-37: NetMenu_drawOk's body precedes its white label. */
// ORIGINAL-BUG P2-S23-R3-02: drawBox/drawOk bodies inherit the last rendered label's global HFont pen (HF_SetColor 0x52c50); state-6 drawOk leaves white for fast unrendered SMS.
/**
 * @param {NetManageState} state
 * @returns {string}
 */
export function netManageBodyPen(state) {
  if (!state) return PEN_WHITE;
  const pen = state.pen ?? state.fontColor ?? PEN_WHITE;
  switch (state.netState) {
    case 4: // NetMenu_drawBox @0x6abb8: body inherits, no SetColor at all
    case 8: // same drawBox body (upload state)
    case 24: // connecting frame draws no text
      state.pen = pen; // materialise the inherited pen (may be white)
      return pen;
    case 5: // NetMenu_drawOkCancel @0x6ad74
    case 7:
    case 20:
      state.pen = state.cursor === 1 ? PEN_GREY : PEN_WHITE;
      return PEN_WHITE; // @0x6add4 sets white before the body
    case 6: // NetMenu_drawOk @0x6be14 (T_SKT[2] body inherits, OK label @0x6ad20 sets white)
    case 23: // NetMenu_drawOk @0x6acbc
      state.pen = PEN_WHITE; // OK label @0x6ad20
      return pen;
    default:
      return PEN_WHITE;
  }
}


/* S18-17: Network_SMS_Con_Agree @0x6a18c -> Network_Connect(0,0) ->
 *  ChangeNetState(0x18=24) with the 5 FPS net cadence and the same strict
 *  60 s wall deadline; Network_CheckConnTime (0x6bcc0) errors to state 23
 *  on the first render whose elapsed is > 60000 ms, but that render still
 *  paints the connecting strip (the next paints state 23). The sprite cell
 *  is drawn then incremented (@0x6bd48). */
/**
 * @param {NetManageState} s
 * @param {number} nowMs
 * @returns {NetManageResult}
 */
export function netManageConnectingTick(s, nowMs) {
  if (!s || s.netState !== 24) return { state: s, effect: 'none' };
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const started = Number.isFinite(s.connStartedMs) ? s.connStartedMs : now;
  const cell = Number.isInteger(s.connCell) ? s.connCell : 0;
  const paintConn = { cell };
  const next = { ...s, paintConn, connCell: (cell + 1) % ROP2_NETMANAGE_CONNECT_CELLS, connStartedMs: started };
  if (now - started > 60000) return { state: { ...next, netState: 23, paintConn }, effect: 'net-timeout' };
  return { state: next, effect: 'none' };
}
