/** GAME-PACK 3 (RoP3) shell frame machinery — the LoadFrame state machine, the
 *  shared key vocabulary, the GM_DrawEffect ANCHOR resolution the shell's own
 *  art needs, and the CURSOR-TAP rule every list/popup surface reuses.
 *
 *  Pure (no DOM, no I/O, no timers). Forked in shape from src/render/rop2/
 *  title.js / src/ui/rop2/menu.js, but every number below is proven against
 *  RoP3's own binary (`.analysis/rop3/spec-port/shell-surfaces.md` steps 3/4,
 *  `_unk-anchor-gameover.md` §1, `_ERRATA.md` §2). Where the spec prose and the
 *  errata disagree the errata wins; the one place that matters here is the GM
 *  ANCHOR (§2): RoP2's "0x12 is a no-op top-left" is WRONG for RoP3.
 *
 *  ---------------------------------------------------------------------------
 *  LoadFrame (LoadFrame_Initialize @0x6d54c / _Process @0x6d8cc / _Finalize
 *  @0x6d7e0). loadWhat -> nextFrame {1,2,4,4,3,5}; nextFrame -> element handoff
 *  {1 EA828, 2 Title, 3 MAIN MENU, 4 map-loaded, 5 minigame}.
 *  *** loadWhat 5 = MAIN MENU *** (RoP2 used 5 for EXIT — the meaning changed,
 *  per the brief and spec line 9/23; do NOT carry RoP2's semantics). Title
 *  always exits via setLoadWhat(5); the KG/NetMenu branch at 0x3fef8 is DEAD
 *  (0x3fef4 is an unconditional `b`).
 */

/* ============================ key vocabulary =============================== */
/** GameFrame_isOkKey @0x4f780, MenuFrame_isOkKey @0x773c8, MenuFrame_isCancelKey
 *  @0x773dc, GameFrame_isDirectionKey @0x4f740 (spec step 3). Soft-keys arrive
 *  as NEGATIVE codes; the phone keypad digits arrive as ASCII. */
export const ROP3_KEYS = Object.freeze({
  OK: -5, OK_ALT: 0x35, // '5'
  CANCEL: -16,
  UP: -1, UP_ALT: 0x32, // '2'
  DOWN: -2, DOWN_ALT: 0x38, // '8'
  LEFT: -3, LEFT_ALT: 0x34, // '4'
  RIGHT: -4, RIGHT_ALT: 0x36, // '6'
});

/** Synthetic touch keys the shell maps act codes to (spec step 3): HUD digits
 *  0x31/0x33/0x37/0x39, legacy left softkey 0x2a, legacy right/survey 0x23. */
export const ROP3_TOUCH_KEYS = Object.freeze({
  CHAR_RESET: 0x31, QUICK: 0x33, MISSION: 0x37, MINIMAP: 0x39,
  LEGACY_LEFT: 0x2a, LEGACY_RIGHT_SURVEY: 0x23,
});

/** Cursor directions handed to Cursor_moveAndCheck (GameFrame_KeyProc @0x50ed8). */
export const ROP3_CURSOR_DIR = Object.freeze({ UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 });

/** MenuFrame shift codes (MenuFrame_keyUpDownRow @0x77920): UP key -> -3,
 *  DOWN key -> -4. These are the codes shiftRow sees, not the raw keys. */
export const ROP3_SHIFT_CODE = Object.freeze({ UP: -3, DOWN: -4 });

/** MenuFrame_isOkKey @0x773c8 verbatim: cmn r0,#5 / cmpne r0,#0x35 / moveq 1. */
export function isOkKey(key) { return key === ROP3_KEYS.OK || key === ROP3_KEYS.OK_ALT; }
/** MenuFrame_isCancelKey @0x773dc: cmn r0,#0x10. */
export function isCancelKey(key) { return key === ROP3_KEYS.CANCEL; }
/** GameFrame_isDirectionKey @0x4f740: {-1,-2,-3,-4} U {0x32,0x34,0x36,0x38}. */
export function isDirectionKey(key) {
  return key === -1 || key === -2 || key === -3 || key === -4
    || key === 0x32 || key === 0x34 || key === 0x36 || key === 0x38;
}
/** GameFrame_KeyProc pairing: -1/'2'->UP, -2/'8'->DOWN, -3/'4'->LEFT, -4/'6'->RIGHT. */
export function cursorDirForKey(key) {
  if (key === -1 || key === 0x32) return ROP3_CURSOR_DIR.UP;
  if (key === -2 || key === 0x38) return ROP3_CURSOR_DIR.DOWN;
  if (key === -3 || key === 0x34) return ROP3_CURSOR_DIR.LEFT;
  if (key === -4 || key === 0x36) return ROP3_CURSOR_DIR.RIGHT;
  return -1;
}
/** Map a raw UP/DOWN key to its MenuFrame shift code (or null). */
export function shiftCodeForUpDownKey(key) {
  if (key === ROP3_KEYS.UP || key === ROP3_KEYS.UP_ALT) return ROP3_SHIFT_CODE.UP;
  if (key === ROP3_KEYS.DOWN || key === ROP3_KEYS.DOWN_ALT) return ROP3_SHIFT_CODE.DOWN;
  return null;
}

/* =============================== GM anchor ================================ */
/** RoP3's GM_DrawEffect anchor table (`_ERRATA.md` §2 / `_unk-anchor-gameover.md`
 *  §1.4), NOT RoP2's. GM_CalcAnchorR @0x5add8 converts anchor->CENTRE, then
 *  every rotate wrapper hands that centre to the 565 blitter with a hardcoded
 *  0x12 which GM_CalcAnchor @0x5ad74 converts centre->top-left (x-=w>>1,y-=h>>1).
 *  The NET (dx,dy) applied to the caller's (x,y):
 *
 *    9    (LEFT|TOP)        -> (0, 0)                 [top-left]
 *    0x11 (HCENTER|TOP)     -> (-(w>>1), 0)           [centred on x]
 *    0x21 (RIGHT|TOP)       -> (-2*(w>>1), 0)         [right-aligned to x; the
 *                              `>>1` applies TWICE, so odd w gives -(w-1), not -w]
 *    0x12 (HCENTER|VCENTER) -> (-(w>>1), -(h>>1))     [DEAD CENTRE — the spec's
 *                              "0x12 = no-op top-left" is RoP2's rule and is WRONG]
 *
 *  Safe for the shell's OWN GM_DrawEffect art (title, gameover, logos). Do NOT
 *  apply this to the sprite part-anchor question — sprite.js owns that. */
export function gmAnchorTopLeft(x, y, width, height, anchor) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(anchor)) {
    throw new TypeError('rop3 frames: gmAnchorTopLeft needs integer x,y,anchor');
  }
  if (!Number.isInteger(width) || width < 0 || !Number.isInteger(height) || height < 0) {
    throw new RangeError('rop3 frames: gm anchor needs non-negative integer w,h');
  }
  // horizontal: LEFT(8) wins (no shift); else RIGHT(0x20) shifts -2*(w>>1);
  // else HCENTER (implicit, 0x10) shifts -(w>>1).
  let left;
  if (anchor & 0x08) left = x;
  else if (anchor & 0x20) left = x - 2 * (width >> 1);
  else left = x - (width >> 1);
  // vertical: TOP(1) wins; else BOTTOM(4) shifts -2*(h>>1); else VCENTER shifts -(h>>1).
  let top;
  if (anchor & 0x01) top = y;
  else if (anchor & 0x04) top = y - 2 * (height >> 1);
  else top = y - (height >> 1);
  return [left, top];
}

/* ============================ cursor-tap rule ============================= */
/** RoP3 CURSOR MODEL (MainMenu_checkTouchPoint @0x70bf0, QuitMenu_checkTouchPoint
 *  @0x6f6ac, StartMenuCommon_checkTouchPoint @0x8c268 — identical shape, proven
 *  byte-for-byte and REUSED from RoP2). `cmp r1,r3 / bne(set curSel) / mvn r0,#4
 *  (OK)`: a tap on a row that is NOT the cursor MOVES the cursor; a tap on the
 *  CURSOR row RESOLVES (fires key -5). A tap on nothing is inert.
 *  Shared by every list row (main menu rows, start-menu rows) AND the Yes/No
 *  two-state pair (row index == side index). Returns { outcome:'none'|'move'|
 *  'activate', row }. */
export function cursorTapOutcome(tapRow, currentSel) {
  if (!Number.isInteger(tapRow)) return { outcome: 'none', row: -1 };
  if (tapRow < 0) return { outcome: 'none', row: -1 };
  if (tapRow === currentSel) return { outcome: 'activate', row: tapRow };
  return { outcome: 'move', row: tapRow };
}

/* ============================== LoadFrame ================================= */
/** loadWhat ids (semantic labels from the brief: 1 EA splash, 2 Title, 3 new
 *  game, 4 map change, 5 MAIN MENU, 6 minigame). */
export const ROP3_LOADWHAT = Object.freeze({
  EA_SPLASH: 1, TITLE: 2, NEW_GAME: 3, MAP_CHANGE: 4, MAIN_MENU: 5, MINIGAME: 6,
});

/** LoadFrame_Initialize @0x6d54c addls table (base 0x6d580 = loadWhat 1):
 *  lw -> nextFrame. Anything outside 1..6 leaves nextFrame UNCHANGED
 *  (0x6d57c is the out-of-range default, no nextFrame write). */
export const ROP3_LOADWHAT_TO_NEXTFRAME = Object.freeze({ 1: 1, 2: 2, 3: 4, 4: 4, 5: 3, 6: 5 });

/** LoadFrame_Finalize @0x6d7e0 nextFrame -> element handoff. nf3 IS the main
 *  menu (RoP3's renumbering vs RoP2's exit). */
export const ROP3_NEXTFRAME_ELEMENT = Object.freeze({
  1: 'EA828', 2: 'TITLE', 3: 'MAIN_MENU', 4: 'MAP_LOADED', 5: 'MINIGAME',
});

/** The resource work each loadWhat performs (LoadFrame_Process @0x6d8cc). */
export const ROP3_LOADWHAT_PROCESS = Object.freeze({
  1: Object.freeze(['EA828Frame_loadRes']),
  2: Object.freeze(['Title_Initialize']),
  3: Object.freeze(['MainMenu_freeRes', 'GameFrame_PlaytimeStart', 'GameFrame_loadRes']),
  4: Object.freeze(['GameFrame_changeFreeRes', 'GameFrame_changeLoadRes']),
  5: Object.freeze(['__LW5_BRANCH__']), // _isTitleToMenu ? clear : ReleaseRes+changeFreeRes
  6: Object.freeze(['MiniGame_LoadRes']),
});

function require(cond, msg) { if (!cond) throw new Error(`rop3 frames: ${msg}`); }

/** LoadFrame frame record. `nextFrame` survives an out-of-range setLoadWhat
 *  (matching the native default arm that never writes nextFrame). */
export function createLoadFrame() {
  return { loadWhat: 0, nextFrame: 0, loadStep: 0, element: null, _loadWhatSeen: 0 };
}

/** LoadFrame_setLoadWhat @0x6d750 + Initialize @0x6d54c: _loadWhat=n,
 *  _loadStep=0, nextFrame = table[n] if in 1..6 else UNCHANGED. */
export function setLoadWhat(state, n) {
  const next = ROP3_LOADWHAT_TO_NEXTFRAME[n];
  return {
    ...state,
    loadWhat: n,
    loadStep: 0,
    nextFrame: next === undefined ? state.nextFrame : next,
  };
}

/** LoadFrame_Process @0x6d8cc one loadWhat worth of resource work, then
 *  _loadWhat=0 + Finalize @0x6d7e0. `flags` = { isTitleToMenu, bInGame,
 *  countOnChar }. Returns { state, actions, finalized, renderBlack, loadStep }.
 *
 *  loadWhat 5 semantics (spec step 4): if _isTitleToMenu, JUST clear that flag
 *  (skip GameFrame_ReleaseRes); otherwise ReleaseRes + changeFreeRes. Finalize
 *  nf3 (main menu) opens the menu only when NOT in-game OR more than 2
 *  characters are on (the _bInGame / _countOnChar<=2 guard). */
export function processLoadFrame(state, flags = {}) {
  require(state.loadWhat >= 0, 'bad LoadFrame state');
  const lw = state.loadWhat;
  const actions = [];
  if (lw === ROP3_LOADWHAT.MAIN_MENU) {
    if (flags.isTitleToMenu) {
      actions.push('clear_isTitleToMenu'); // title->menu transition keeps game frame resources
    } else {
      actions.push('GameFrame_ReleaseRes', 'GameFrame_changeFreeRes');
    }
  } else {
    for (const a of (ROP3_LOADWHAT_PROCESS[lw] || [])) actions.push(a);
  }
  const finalized = finalizeLoadFrame(state, flags);
  // Process ALWAYS ends by clearing _loadWhat and calling Finalize (0x6d954..),
  // which sets _loadStep = -1. Render during loading is a black fill.
  return {
    actions,
    finalized,
    renderBlack: true, // LoadFrame_Render @0x6d77c = DM_FillRectRGB(0,0,W,H,0)
    state: { ...state, loadWhat: 0, loadStep: -1 },
  };
}

/** LoadFrame_Finalize @0x6d7e0: pick the next element from nextFrame. nf3 is
 *  the guarded main-menu open. Returns { element, opened, guarded, actions }. */
export function finalizeLoadFrame(state, flags = {}) {
  const nf = state.nextFrame;
  const element = ROP3_NEXTFRAME_ELEMENT[nf] ?? null;
  const actions = [];
  let opened = true;
  let guarded = false;
  if (nf === 3) {
    guarded = true;
    const bInGame = !!flags.bInGame;
    const countOnChar = Number.isInteger(flags.countOnChar) ? flags.countOnChar : 0;
    // MainMenu_OnMsgOpen(1) + SM_PlayBg(1), guarded by _bInGame / _countOnChar<=2.
    const allowed = !bInGame || countOnChar > 2;
    if (allowed) actions.push('MainMenu_OnMsgOpen(1)', 'SM_PlayBg(1)');
    else { opened = false; actions.push('mainMenuOpen-suppressed'); }
  } else if (nf === 1) actions.push('EA828Frame_SetElementFunc');
  else if (nf === 2) actions.push('Title_SetElementFunc');
  else if (nf === 4) actions.push('EventMgr_onMsgMapLoaded');
  else if (nf === 5) actions.push('MiniGame_SetElementFunc');
  return { element, opened, guarded, actions };
}

/* ======================= element-stack (MainFrame) ======================== */
/** MainFrame_ElementAt @0x6dcb8 — one owner of Render/KeyPressed at a time.
 *  (process, render, keyPressed, keyReleased, hideNotify, showNotify) replace
 *  the six nBASE_* slots at once. A press runs stuOnEvent BEFORE the touch
 *  handler; every checkTouchPoint ends with initTouchPoint (the port models the
 *  slot handoff only — the stu walk itself lives in touch-layout.js). */
export function createElementStack() {
  let slots = {
    process: null, render: null, keyPressed: null, keyReleased: null,
    hideNotify: null, showNotify: null,
  };
  return {
    elementAt(next = {}) {
      slots = {
        process: next.process ?? null,
        render: next.render ?? null,
        keyPressed: next.keyPressed ?? null,
        keyReleased: next.keyReleased ?? null,
        hideNotify: next.hideNotify ?? null,
        showNotify: next.showNotify ?? null,
      };
      return { ...slots };
    },
    current: () => ({ ...slots }),
    invoke(name, ...args) {
      const fn = slots[name];
      if (typeof fn !== 'function') return undefined;
      return fn(...args);
    },
  };
}
