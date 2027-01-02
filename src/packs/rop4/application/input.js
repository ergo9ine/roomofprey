// @ts-check
/** GAME-PACK 4 (RoP4) input layer: how a finger/key meets the room.
 *
 * Native source (all `libroomofprey4.arm32`; addresses pin every claim):
 *
 * CURSOR MODEL — stepped, never warped:
 * - The cursor is a persistent world point (`[cursor+#0xc]` X, `[cursor+#0xe]`
 *   Y). D-pad input steps it 5px per tick through `Cursor::MoveAndCheck
 *   0x5feac` (r1 = direction 0..3: +X / -Y / +Y / -X via `MoveX 0x5f890` /
 *   `MoveY 0x5f558`), clamped to X in [8, bgW-9] / Y in [8, bgH-9] (the
 *   `movlt r5,#8 0x5fa0c` floor and the `-9` ceiling `0x5f8e0/0x5f984`),
 *   re-anchored by `CheckMapEdge 0x5f254`, then re-scanned with
 *   `CheckObject 0x5ea0c` (`b 0x5ea0c 0x5f914` tail of MoveX).
 * - Touch does NOT warp the cursor to the tap point. Press/drag routes
 *   through `GameFrame::Touch_Proc 0x94ca8`: the press arm calls
 *   `MoveTouchX 0x6040c` + `MoveTouchY 0x5f7dc` (incremental delta steps
 *   into MoveX/MoveY), and the release arm calls `MoveTouchXY 0x6030c`
 *   (one combined delta step) and then `PressOkKey 0x5f178`. Every touch
 *   motion still flows through the stepped mover with its clamps.
 * - Touch points outside the game frame are ignored: `MoveTouchX/Y/XY`
 *   return 0 when the point falls outside the `[bg+#0x98]` rect band
 *   (`TouchCheckInsideGameFrame 0x5e284` gate + the `-9` gutter
 *   `0x6045c/0x5f82c`), and `GameFrame::Touch_Proc` itself gates on
 *   `Touch_IsInGameSelectable 0x97e78` / `Touch_IsInRegion 0x97e24`.
 * - The `X-8 / Y-12 / W18 / H22` rect (`GetCursorColX/Y/W/H
 *   0x5e648/5e65c/5e670/5e678`) is therefore NOT a tap radius: it is the
 *   hotspot slop around the stepped cursor point. The leading `-8/-12`
 *   biases the box up-left of the drawn cursor tip (the visible cursor
 *   sprite's hot pixel sits right/below the box origin), and 18x22 keeps
 *   finger-sized placements hittable under the inclusive-AABB test
 *   (`CheckCollision 0x5e468`, zero-size miss + `bge/ble` edges).
 *
 * OK / TAP DISPATCH:
 * - `IsOkKey 0x93dcc`: masks `0x10` / `0x1000` are OK.
 * - `PressOkKey 0x5f178`: runs `CheckObject 0x5ea0c`, latches
 *   `[cursor+#0x25] := 1`, parks the cursor pos to `+0x106/0x108`.
 * - `DoingOkKey 0x5f38c` -> `OnEventMsgOkKey 0x8a428` (`mov r1,#2
 *   0x8a42c`, trigger 2) -> `CheckAndDoEvent 0x88eb8`.
 * - `ProcCursor 0x5f418` gates DoingOkKey on cursor state
 *   `[cursor+#0x14] == 2` (with the `+0x15` sub-gate).
 *
 * DIRECTIONS:
 * - `IsDirectionKey 0x93d8c`: masks 1, 2, 4, 8, 0x200, 0x800, 0x2000,
 *   0x8000 are directions (face buttons + d-pad bits + repeats).
 * - `GameFrame::KeyProc 0x95fd8` polls the SDKCanvas key latch
 *   (`[canvas+#0x20]` vs `-(0x2700)-0xE` sentinel) through IsDirectionKey /
 *   IsOkKey; `BaseFrame::KeyPressed 0x49b70` maintains the latch.
 *
 * SKIP — what actually triggers it:
 * - The skip KEY is mask `0x40000` on key RELEASE: `EventMgr::KeyReleased
 *   0x861f0` compares `r6,#0x40000 0x86310` and, when skipping is allowed
 *   (`0x7e904` nonzero) and no text-box/popup owns the key, sets the skip
 *   flag `[evmgr+#0x7c5] := 1 0x86338`.
 * - The flag is cleared by `StopSkip 0x7e72c` (`strb 0,[r0,#0x7c5]`) and
 *   consumed per parked op by `MovieSkip 0x86758`: the `0x86968` arm
 *   releases with return 1, the `0x869f4` arm releases only when
 *   `[evmgr+#0x764] != 0` (via `0x7e0e0`), showTitle releases at case 81
 *   `-> 0x86a0c` (`0x80a28`), text fast-forward parks at `KeyPressedInTextBox
 *   0x85874`.
 * - Touch skip is the same flag through the UI path: `SetDefSkip 0x7f4ec`
 *   arms the skip button motion and `SetSkipButOutMot 0x7e900` is its
 *   (stub) out-motion; the polled region test is `Touch_IsInRegion 0x97e24`.
 *   The skip button's artwork/rect are data-driven (layout structs), so no
 *   immediate rect is pinned here — see CONTROLS_ROP4 / UNKNOWN notes.
 *
 * CANCEL / BACK: no dedicated back key was found in the audited path. Most
 * frame `KeyPressed/KeyReleased` overrides are 4-byte stubs (`bx lr`: e.g.
 * `Inventory::KeyPressed 0xa108c`, `Keyword::KeyPressed 0xa4630`,
 * `MenuFrame::KeyProc 0xabd44`), BigPopup close goes through
 * `Touch_Proc 0x4abec` + `CheckTouchPosition 0x4aae4`, and menu exit is a
 * `SelectMenu` index, not a key. Reported UNKNOWN in the notes.
 *
 * Pure mapping: no DOM, no VM import. The caller owns dispatch.
 */
import {
  cursorRect4,
  rectsOverlap4,
  doorsOf,
  zonesOf,
  colAniOf,
  CURSOR_COL_ROP4,
  CHECK_PHASES_ROP4,
  TRIGGER_OK_ROP4,
  NO_EVT_ROP4,
} from '../domain/map-file.js';
import { tapPlacement, resolveEvtIdx, TRIGGER_TAP_ROP4 } from '../domain/events.js';

/** Cursor hotspot slop (re-exported from the committed geometry). */
export const INPUT_CURSOR_ROP4 = CURSOR_COL_ROP4;
/** Tap trigger id (`mov r1,#2 0x8a42c`). */
export const INPUT_TRIGGER_TAP_ROP4 = TRIGGER_TAP_ROP4;
export { TRIGGER_OK_ROP4, NO_EVT_ROP4 };

/** Key masks read by the engine (`IsDirectionKey 0x93d8c`,
 * `IsOkKey 0x93dcc`, skip arm `cmp r6,#0x40000 0x86310`). */
export const KEY_ROP4 = Object.freeze({
  dirBits: Object.freeze([1, 2, 4, 8, 0x200, 0x800, 0x2000, 0x8000]),
  okBits: Object.freeze([0x10, 0x1000]),
  skipBit: 0x40000,
  addrs: Object.freeze({
    isDirectionKey: 0x93d8c,
    isOkKey: 0x93dcc,
    skipArm: 0x86310,
    keyReleased: 0x861f0,
    keyProc: 0x95fd8,
  }),
});

/** Cursor step model (`MoveAndCheck 0x5feac` -> `MoveX 0x5f890` /
 * `MoveY 0x5f558`, edge `CheckMapEdge 0x5f254`). */
export const CURSOR_STEP_ROP4 = Object.freeze({
  stepPx: 5,
  minX: 8,
  minY: 8,
  gutter: 9,
  addrs: Object.freeze({
    moveAndCheck: 0x5feac,
    moveX: 0x5f890,
    moveY: 0x5f558,
    moveTouchXY: 0x6030c,
    moveTouchX: 0x6040c,
    moveTouchY: 0x5f7dc,
    checkMapEdge: 0x5f254,
    pressOkKey: 0x5f178,
    doingOkKey: 0x5f38c,
    procCursor: 0x5f418,
  }),
});

/** Skip flag model (`KeyReleased 0x861f0` sets, `StopSkip 0x7e72c`
 * clears, `MovieSkip 0x86758` consumes). */
export const SKIP_ROP4 = Object.freeze({
  flagOffset: 0x7c5,
  gate: 0x7e904,
  addrs: Object.freeze({
    setArm: 0x86338,
    stopSkip: 0x7e72c,
    movieSkip: 0x86758,
    releaseArm: 0x86968,
    gatedArm: 0x869f4,
    setDefSkip: 0x7f4ec,
    setSkipButOutMot: 0x7e900,
  }),
});

/** Soft-menu dispatch (`GameFrame::SelectMenu 0x9727c`, `MenuFrame::SelectMenu
 * 0xac0b4`): r1 in 0..6 selects the entry; out-of-range returns 0.
 * Order pinned to slot words at 0x972a0+4*i (case3->0x973ec, case4->0x97364,
 * case5->0x973c4); a rotation here once shipped in this file. */
export const SELECT_MENU_ROP4 = Object.freeze([
  Object.freeze({ index: 0, effect: 'sound-bank switch', addr: 0x972d8 }),
  Object.freeze({ index: 1, effect: 'frame change (ChangeFrame 2,3)', addr: 0x97304 }),
  Object.freeze({ index: 2, effect: 'frame change (ChangeFrame 2,4)', addr: 0x97324 }),
  Object.freeze({ index: 3, effect: 'mission/switch gate then ChangeFrame', addr: 0x973ec }),
  Object.freeze({ index: 4, effect: 'frame change (ChangeFrame 2,15)', addr: 0x97364 }),
  Object.freeze({ index: 5, effect: 'menu confirm (CheckAndDoEvent evt 4, trigger 0xFF)', addr: 0x973c4 }),
  Object.freeze({ index: 6, effect: 'stop sound + dismiss (default arm)', addr: 0x97458 }),
]);

/** Every on-screen control the engine draws or polls, with the address that
 * draws or reads it. Rects for UI popups/buttons are data-driven layout
 * structs (no immediates pinned); the poll/draw address IS the contract. */
export const CONTROLS_ROP4 = Object.freeze([
  Object.freeze({ control: 'cursor-sprite', draws: 0x5e7d8, polls: 0x5ea0c, note: 'DrawCursor/DrawEffect 0x5e6a0; hit via CheckObject' }),
  Object.freeze({ control: 'room-hotspot', draws: null, polls: 0x5ea0c, note: 'doors->colAni->zones scan; tap via DoingOkKey 0x5f38c' }),
  Object.freeze({ control: 'touch-router', draws: null, polls: 0x94ca8, note: 'GameFrame::Touch_Proc; press/move/release via 0x97dd4/0x97dfc/0x97dac' }),
  Object.freeze({ control: 'touch-region-test', draws: null, polls: 0x97e24, note: 'Touch_IsInRegion; selectable gate 0x97e78' }),
  Object.freeze({ control: 'game-frame-hit-gate', draws: null, polls: 0x5e284, note: 'TouchCheckInsideGameFrame' }),
  Object.freeze({ control: 'soft-menu', draws: null, polls: 0x9727c, note: 'GameFrame::SelectMenu idx 0..6; frame menu 0xac0b4' }),
  Object.freeze({ control: 'submenu', draws: 0x94b88, polls: 0x94bec, note: 'UI_DrawSubMenu; dismiss FreeMenuLockPop' }),
  Object.freeze({ control: 'menu-lock-popup', draws: 0x950ec, polls: 0x94bec, note: 'DrawMenuLockPop' }),
  Object.freeze({ control: 'skip-button', draws: 0x7f4ec, polls: 0x97e24, note: 'SetDefSkip arms motion; rect data-driven (UNKNOWN immediates)' }),
  Object.freeze({ control: 'collect-popup', draws: 0x953f4, polls: 0x953f4, note: 'SkipCollectPopup (collect, not skip)' }),
  Object.freeze({ control: 'inventory', draws: 0xa1f04, polls: 0xa2e5c, note: 'PostRender; Touch_Proc; buttons SelectButton 0xa30f8, release 0xa31e4' }),
  Object.freeze({ control: 'keyword', draws: null, polls: 0xa4850, note: 'onPressedComponent; drag 0xa471c; page set 0xa4b48' }),
  Object.freeze({ control: 'qte', draws: null, polls: 0xc5154, note: 'QTE::Touch_Proc; key QTE::keyPressed 0xc5068' }),
  Object.freeze({ control: 'minigame', draws: null, polls: 0xb1cf4, note: 'MiniGame_checkTouchPoint; per-game KeyProcs 0xaceb4-0xad938' }),
  Object.freeze({ control: 'menu-frame', draws: null, polls: 0xac204, note: 'MenuFrame::Touch_Proc; select 0xac0b4' }),
  Object.freeze({ control: 'big-popup', draws: null, polls: 0x4abec, note: 'BigPopup::Touch_Proc; position 0x4aae4' }),
  Object.freeze({ control: 'title', draws: null, polls: 0xcdb34, note: 'TitleFrame::Touch_Proc' }),
  Object.freeze({ control: 'option', draws: null, polls: 0xbf7c4, note: 'Option::Touch_Proc' }),
  Object.freeze({ control: 'textbox-advance', draws: null, polls: 0x85874, note: 'KeyPressedInTextBox fast-forward' }),
]);

/**
 * Classify a raw engine key mask into its input kind.
 * Returns 'ok' | 'skip' | 'direction' | 'unknown'.
 * (`IsOkKey 0x93dcc`, skip arm `0x86310`, `IsDirectionKey 0x93d8c`.)
 */
/**
 * @param {any} mask
 * @returns {any}
 */
export function classifyKey4(mask) {
  if (!Number.isInteger(mask)) return 'unknown';
  if (KEY_ROP4.okBits.includes(mask)) return 'ok';
  if (mask === KEY_ROP4.skipBit) return 'skip';
  if (KEY_ROP4.dirBits.includes(mask)) return 'direction';
  return 'unknown';
}

/**
 * [p4-H3] Browser-boundary key map (the `no-keyboard-lane` fix).
 *
 * HOST CONVENTION (the user's standing decision, 2026-09-20 — proven series-
 * wide by `tests/keypad-numpad-convention.test.js`): the web digits follow
 * the MODERN numpad layout 789/456/123 — digit 2 = DOWN, digit 8 = UP —
 * while the INTERNAL codes stay native. The masks below are the native
 * phone-keypad cell bits of the mode-0 bit->code table
 * (`MiniGame_KeyPadKeyProc 0xad3ec`: 0x200='2', 0x800='4', 0x2000='6',
 * 0x8000='8', 0x40000='#', pinned by `tests/rop4-keypad.test.js`), all
 * members of the accepted set `IsDirectionKey 0x93d8c` tests
 * (`KEY_ROP4.dirBits`). The Korean feature-phone keypad the game ships with
 * has 2 = UP / 8 = DOWN (that is the very layout the browser convention
 * inverts), so UP carries the native '2' cell 0x200 and DOWN the native
 * '8' cell 0x8000; LEFT/RIGHT keep 0x800/0x2000. The mask->direction
 * conversion inside `GameFrame::KeyProc 0x95fd8` is itself unreversed
 * (reported, not invented): the compass readings here are the HOST
 * convention over the native cell bits, never a decoded native claim.
 * OK masks 0x10/0x1000 (`IsOkKey 0x93dcc`), skip is the RELEASE of 0x40000
 * (`EventMgr::KeyReleased 0x861f0` cmp arm `0x86310` -> set `0x86338`;
 * the '#' cell bit), cancel is 0x80000 (`Menu::IsCancelKey 0xabccc`) and
 * is honored ONLY in menu-class contexts (caller-gated).
 */
export const KEY_ROP4_BROWSER = Object.freeze({
  dirs: Object.freeze({
    up: 0x200, down: 0x8000, left: 0x800, right: 0x2000,
  }),
  ok: 0x10,
  // [P4-C15 qte-003] the phone's '5' key: SDKCanvas::translateCode 0x61824 reads 0x1000 from the shipped table 0xe4bb4 (index
  // '5' + 0x10 = 0x45; the fire key -5 reads 0x10 at index 0x0b). GameFrame::IsOkKey 0x93dcc, EventMgr::KeyRouteSel 0x82dec and
  // QuickSave::KeyReleased 0xc5b2c take it as OK; only QTE::isPressRightKey 0xc49ec reads it as the numeral 5.
  five: 0x1000,
  skip: 0x40000,
  cancel: 0x80000,
  addrs: Object.freeze({
    keypadBitMap: 0xad3ec, isDirectionKey: 0x93d8c, isOkKey: 0x93dcc,
    skipArm: 0x86310, isCancelKey: 0xabccc, keyProc: 0x95fd8,
  }),
});

/**
 * Map one `KeyboardEvent` (shape: {key, code}) to the native input it
 * stands for AT THE BROWSER BOUNDARY. Returns
 * `{kind:'direction', dir, mask} | {kind:'ok', mask} | {kind:'skip', mask}
 *  | {kind:'cancel', mask} | null` (null = not a game key — the caller
 * leaves it to the DOM). Direction carries the COMPASS action; the mask is
 * the native cell bit it synthesizes. Digits follow the host convention
 * (2 = DOWN, 8 = UP); Numpad and Digit codes agree with the bare keys.
 */
/**
 * @param {any} event
 * @returns {any}
 */
export function keyFromEvent4(event) {
  if (!event || typeof event !== 'object') return null;
  const key = event.key;
  const code = event.code;
  /**
   * @param {any} d
   * @returns {any}
   */
  const digit = (d) => key === d || code === `Digit${d}` || code === `Numpad${d}`;
  if (key === 'ArrowUp' || digit('8')) {
    return { kind: 'direction', dir: 'up', mask: KEY_ROP4_BROWSER.dirs.up };
  }
  if (key === 'ArrowDown' || digit('2')) {
    return { kind: 'direction', dir: 'down', mask: KEY_ROP4_BROWSER.dirs.down };
  }
  if (key === 'ArrowLeft' || digit('4')) {
    return { kind: 'direction', dir: 'left', mask: KEY_ROP4_BROWSER.dirs.left };
  }
  if (key === 'ArrowRight' || digit('6')) {
    return { kind: 'direction', dir: 'right', mask: KEY_ROP4_BROWSER.dirs.right };
  }
  if (key === 'Enter' || key === ' ') {
    return { kind: 'ok', mask: KEY_ROP4_BROWSER.ok };
  }
  // [P4-C15 qte-003] '5' stays an OK key for the page (the room's OK, IsOkKey 0x93dcc) but keeps its own native mask 0x1000: the event
  // frame hands it to QTE::keyPressed 0xc5068 as the numeral 5 (UM_getKeyValue(0x1000) - 7 == 5, 0xc4a54-0xc4a78), never as the
  // touch-mode OK 0x10 that wins every QTE (0xc4a00-0xc4a04).
  if (digit('5')) {
    return { kind: 'ok', mask: KEY_ROP4_BROWSER.five };
  }
  // '#' = the phone skip cell (bit 0x40000 == KEY_ROP4.skipBit): native
  // arms the flag on key RELEASE only (0x86310 in KeyReleased).
  if (key === '#') {
    return { kind: 'skip', mask: KEY_ROP4_BROWSER.skip };
  }
  if (key === 'Escape' || key === 'Backspace' || key === 'CLR' || key === 'Clear') {
    return { kind: 'cancel', mask: KEY_ROP4_BROWSER.cancel };
  }
  return null;
}

/**
 * Map a pointer release at cursor position (x, y) to a resolved action
 * using the committed `tapPlacement` (doors -> colAni -> zones, CheckObject
 * 0x5ea0c phase order; the colAni arm tests the placement anchor against
 * the cursor slop rect since the live sprite cell is switch-driven and
 * unmodelled — see tapPlacement) and the cursor geometry.
 *
 * Returns `{ kind: 'hit', hit: { kind, index, evtIdx, rect } }` or
 * `{ kind: 'miss' }`. Pure: the caller dispatches (trigger 2 when a hit
 * should fire, via DoingOkKey 0x5f38c).
 */
/**
 * @param {any} decodedMap
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
export function pointerTap4(decodedMap, x, y) {
  const hit = tapPlacement(decodedMap, x, y);
  if (hit === null) return Object.freeze({ kind: 'miss' });
  return Object.freeze({
    kind: 'hit',
    hit: Object.freeze({
      kind: hit.kind,
      index: hit.index,
      evtIdx: hit.evtIdx,
      rect: hit.rect,
    }),
  });
}

/**
 * Full tap-to-resolution: placement plus the evtIdx -> cond-chunk
 * resolution (`resolveEvtIdx`, `DoEvent 0xa0010` / `getToken 0x9fa74`).
 * Misses and dangles stop here with their reason named; never chunk 0.
 */
/**
 * @param {any} decodedMap
 * @param {any} sceneRecord
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
export function tapAction4(decodedMap, sceneRecord, x, y) {
  const tap = pointerTap4(decodedMap, x, y);
  if (tap.kind === 'miss') return Object.freeze({ tap, resolution: null });
  const resolution = resolveEvtIdx(sceneRecord, tap.hit.evtIdx);
  return Object.freeze({ tap, resolution });
}

/**
 * Map a touch phase to what the engine does with it
 * (`GameFrame::Touch_Proc 0x94ca8` arms):
 * - 'press'/'move' inside the game frame: the cursor tracks by delta
 *   (`MoveTouchX 0x6040c` / `MoveTouchY 0x5f7dc`), no dispatch yet.
 * - 'release': one final `MoveTouchXY 0x6030c` step, then `PressOkKey
 *   0x5f178` — the caller runs `pointerTap4` at the (possibly clamped)
 *   cursor point and dispatches on a hit.
 * - anything outside the frame: ignored (`0x5e284` / `0x97e24` gates).
 */
/**
 * @param {any} phase
 * @param {any} insideFrame
 * @returns {any}
 */
export function touchPhase4(phase, insideFrame) {
  if (insideFrame !== true) return Object.freeze({ kind: 'ignored', why: 'outside-game-frame' });
  if (phase === 'press' || phase === 'move') return Object.freeze({ kind: 'cursor-track' });
  if (phase === 'release') return Object.freeze({ kind: 'confirm-tap' });
  return Object.freeze({ kind: 'ignored', why: 'unknown-phase' });
}

/**
 * Unit form of the live colAni hit rect: placement + sprite collision cell
 * (`0xbc424/0xbc46c` via `SP_GetCol*`), tested with the committed cursor
 * geometry. The LIVE cell is switch-driven (`ObjectAutoSet 0xa7ba0`) and
 * is not modelled by `tapPlacement` (colAni-silent); this helper exists so
 * a host that knows the live cell can still test it exactly.
 */
/**
 * @param {any} placementX
 * @param {any} placementY
 * @param {any} cellBox
 * @param {any} cursorX
 * @param {any} cursorY
 * @returns {any}
 */
export function colAniHit4(placementX, placementY, cellBox, cursorX, cursorY) {
  const armed = Object.freeze({
    x: placementX + cellBox.x,
    y: placementY + cellBox.y,
    w: cellBox.w,
    h: cellBox.h,
  });
  const cur = cursorRect4(cursorX, cursorY);
  return Object.freeze({ armed, hit: rectsOverlap4(armed, cur) });
}

export { cursorRect4, rectsOverlap4, doorsOf, zonesOf, colAniOf, CHECK_PHASES_ROP4 };
