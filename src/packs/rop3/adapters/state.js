// @ts-check
/**
 * Pack-3 (`검은방 3` / Room of Prey 3) host state and top-level helpers.
 *
 * This module owns the explicit host state containers shared by the extracted
 * Wave-3 host modules (`createRop3HostState`) plus the pure host helpers and
 * shared frozen constants that used to sit at the top of
 * `src/packs/rop3/index.js` (lines 121-320, 6606-6616, 10432-10452). It
 * imports only Pack-3 core/render/resources modules plus the shared platform,
 * resource-map, and UI adapters, so the host layer stays above them in the
 * architecture graph.
 *
 * Stage 3C-2 switched `src/packs/rop3/index.js` onto this module; the host
 * stack/session now construct every container here.
 */

import { BoundedAssetCache } from '../../../platform/adapters/resource-scope.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../../../resources/maps.js';
import { createGestureGate } from '../../../ui/gesture-gate.js';
import { applyRoP3Patch, createRoP3PatchPolicy, getActiveRoP3PatchPolicy } from '../domain/patches/index.js';
import { createRoP3MissionPop, createRoP3PlayClock } from '../domain/saves.js';
import { ROP3_DESCRIPTOR } from '../descriptor.js';
import { rop3SkipZone } from '../domain/data/hud-descriptor.js';

/** Tab index -> in-game leaf (ROP3_GM_TABS order: Char/Keyword/TimeLine/Opt/Sys). */
export const ROP3_TAB_LEAF = Object.freeze(['char', 'keyword', 'timeline', 'opt', 'sys']);

/** In-game leaf -> native OnMsgOpen name (PAPER_OPEN_MOTIONS key). */
export const ROP3_LEAF_NATIVE = Object.freeze({
  char: 'CharMenu', keyword: 'KeywordMenu', timeline: 'TimeLine',
  opt: 'OptMainMenu', sys: 'SysMenu', mission: 'MissionMenu', minimap: 'MiniMap',
  item: 'QuickMenu', // '3' key 0x33 -> QuickMenu_OnMsgOpen(1,1) (spec shell-surfaces §HUD); paper motion unlocated => hidden
});

// GameMenu_closePaperMot @0x521f8: the settled in-menu papers close on the
// one-step-back motion (6->5, 7->4, 8->3, 13->12, 14->11, 16/17->16);
// any other motion returns without a store (@0x5227c).
export const ROP3_MENU_CLOSE_PAPER = Object.freeze({ 6: 5, 7: 4, 8: 3, 13: 12, 14: 11, 16: 16, 17: 16 });

/* HelpMenu_KeyPressed -16 @0x595e4: DetailMenu_Close @0x59224 ->
 * GameMenu_closePaperMot @0x521f8 (0xe -> 0xb, settling back to the
 * SysMenu sheet 0xd) then SysMenu_OnMsgOpen(0) @0x555cc (state 9,
 * changeCMCursorEff(0, 1)). */
export const ROP3_CLOSE_PAPER = Object.freeze({ 6: 5, 7: 4, 8: 3, 0x0d: 0x0c, 0x0e: 0x0b, 0x11: 0x10 });

/* T_D_GM pages the sub-pages set (stuSetPage: OptSndMenu @0x53bd4 0x11 —
 * the on/off page —, OptGrpMenu @0x52fe8 0x12, OptSpdMenu @0x52eb0 0x13). */
export const ROP3_OPT_TD_PAGE = Object.freeze({ snd: 0x11, grp: 0x12, spd: 0x13 });
export const ROP3_OPT_NATIVE_KEY = Object.freeze({ up: -1, down: -2, left: -3, right: -4, OK: -5, CLR: -16, 1: 0x31, 3: 0x33, 5: 0x35 });
export const ROP3_QM_NATIVE_KEY = Object.freeze({
  up: -1, down: -2, left: -3, right: -4, OK: -5, CLR: -16,
  0: 0x30, 1: 0x31, 2: 0x32, 3: 0x33, 4: 0x34, 5: 0x35, 6: 0x36, 7: 0x37, 8: 0x38, 9: 0x39,
  '*': 0x2a, '#': 0x23,
});
// ---- HUD notebook leaves (MissionMenu / MiniMap, src/packs/rop3/presentation/render/notebook.js) ----
export const ROP3_NB_NATIVE_KEY = Object.freeze({ up: -1, down: -2, left: -3, right: -4, OK: -5, CLR: -16, 0: 0x30, 1: 0x31, 2: 0x32, 3: 0x33, 4: 0x34, 5: 0x35, 6: 0x36, 7: 0x37, 8: 0x38, 9: 0x39, '*': 0x2a, '#': 0x23 });

/* ---------------- out-of-game collection (_bInGame 0) ----------------
 * CollMain_OnMsgOpen @0x8e05c and its leaves (CharMenu / CharInfoMenu /
 * CharDscMenu / KeywordMenu / KeywordDscMenu / MissionMenu / EndingMenu /
 * EndDscMenu) run their native state machines (src/packs/rop3/presentation/render/notebook.js,
 * Unicorn-pinned by tests/rop3-parity-notebook.test.js) over the start
 * menu's paper; rop3CollectionSlice paints one frame per title slice and
 * runs CollMain_Proc (the reward / save popups). */
export const ROP3_COLL_LCD = Object.freeze({ W: 240, H: 400, CX: 120, CY: 200 });
export const ROP3_COLL_VIEWS = Object.freeze({ 0: 'CharMenu', 1: 'KeywordMenu', 2: 'ending', 3: 'MissionMenu' });

/**
 * Fetch a Pack-3 served JSON document relative to the data base (`assets3/`).
 * @param {string} path
 * @returns {Promise<any>}
 */
export async function fetchJson(path) {
  const url = new URL(`${ROP3_DESCRIPTOR.dataBase}${path}`, location.href);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`자료를 불러오지 못했습니다: ${path}`);
  return response.json();
}

// v6 lambda188 @0x3cea8: readiness/pause is checked at guest delivery.
// This helper is also used inside queued input, not just at DOM ingress.
/**
 * @param {boolean} [hidden]
 * @param {boolean} [ready]
 * @returns {boolean}
 */
export function hostKeyDeliveryAllowed(hidden = false, ready = true) {
  return ready && !hidden && (typeof document === 'undefined' || document.hidden !== true);
}

/*
 * RoP3 in-event left-softkey SKIP zone on the 240x400 logical framebuffer
 * (EventMgr_checkTouchPoint @0x49878, inclusive on all four edges @0x6dd80:
 * x 0..51, y lcdH-20..lcdH-2 — DERIVED from the live LCD height, never the
 * baked 380..398 which is correct on exactly one 400-tall screen). A touch inside emits key 0x23 (SoftKey1 @0x6de58
 * -> checkEventSkipKey @0x6deec -> session.setSkipEvent(true)). This is NOT
 * the dead MainFrame_checkPointSoftKey @0x6df20 pair (zero native
 * references, deliberately not ported — errata §4) and NOT the in-room
 * T_D_IG page-0 act 15006 zone ((0,374)-(48,400) -> 0x2a): zone ownership
 * follows the input owner (event surface vs room), never a priority order.
 *
 * Canonical definition: `../resources/hud-descriptor.js` (imported above and
 * re-exported here, never duplicated).
 */
export { rop3SkipZone };

/**
 * @param {number} x
 * @param {number} y
 * @param {number} [lcdW]
 * @param {number} [lcdH]
 * @returns {boolean}
 */
export function isRoP3SkipPoint(x, y, lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const z = rop3SkipZone(lcdW, lcdH);
  return x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1;
}

/*
 * RoP3 skip-entry predicate (EventMgr_KeyPressed 0x49740 pair): true while a
 * skippable event wait owns input, so the SKIP-zone tap / '#' key may set
 * _bSkipEvent. Room idle, select/popup/minigame/terminal waits and an
 * already-held skip never enter here. Pure over inputs for host regressions.
 * The movie/title banner is NOT excluded: the native 0x23 arm at
 * 0x49740..0x49778 tests only the skip byte (@0x49664), the event step
 * ([em+0x503]==0xff @0x49754) and the battle-text byte (@0x49760); an op62
 * banner leaves all three passing, so the next tickMovie frees it
 * (EventMgr_movieSkip case 0x3e @0x49ba8..@0x49bbc stores -1 at [em+0x41c]).
 */
/**
 * @param {any} snap
 * @returns {boolean}
 */
export function rop3SkipEntryAllows(snap) {
  if (!snap || snap.error) return false;
  if (snap.skipping === true) return false;
  if (snap.wait === null || snap.wait === undefined) return false;
  switch (snap.wait) {
    case 'select':
    case 'popup':
    case 'minigame':
    case 'gameover':
    case 'credits':
    case 'blocked':
      return false;
    default:
      break;
  }
  return true;
}

/**
 * Resolve the patch policy a boot runs with: an explicit policy wins, then
 * `?patchMode=`, then an options-driven policy, then the process-wide active
 * Pack-3 policy.
 * @param {any} [options]
 * @returns {any}
 */
export function resolveBootPatchPolicy(options = {}) {
  if (options?.policy && typeof options.policy.isEnabled === 'function') return options.policy;
  let mode = options?.patchMode ?? null;
  if (!mode) {
    const search = options?.search ?? (typeof location !== 'undefined' ? location.search : '');
    if (typeof search === 'string' && search.length > 0) {
      const qs = new URLSearchParams(search);
      const param = qs.get('patchMode');
      if (param === 'strict-original' || param === 'patched') mode = param;
    }
  }
  if (mode || options?.overrides || options?.onPatchFired) {
    return createRoP3PatchPolicy({
      mode: mode ?? getActiveRoP3PatchPolicy().mode,
      overrides: options?.overrides ?? null,
      onPatchFired: options?.onPatchFired ?? null,
    });
  }
  return getActiveRoP3PatchPolicy();
}

/**
 * Bind a policy to the `patchOn(id, site, detail)` gate shape the host
 * adapters expect (telemetry is emitted only for enabled sites).
 * @param {any} policy
 * @returns {(id: string, site?: string, detail?: any) => boolean}
 */
export function createRoP3PatchGate(policy) {
  /**
   * @param {string} id
   * @param {string} [site]
   * @param {any} [detail]
   * @returns {boolean}
   */
  function rop3PatchEnabled(id, site, detail = null) {
    const enabled = policy.isEnabled(id);
    if (enabled && site) policy.patchFired({ id, site, detail });
    return enabled;
  }
  return rop3PatchEnabled;
}

/**
 * @param {any} [options]
 * @returns {{ policy: any, isOn: (id: string, site?: string, detail?: any) => boolean }}
 */
export function resolveBootPatchGate(options = {}) {
  const policy = resolveBootPatchPolicy(options);
  return { policy, isOn: createRoP3PatchGate(policy) };
}

/**
 * @param {any} session
 * @param {any} policy
 * @param {any} canvas
 * @returns {void}
 */
export function attachPolicyToRoP3Session(session, policy, canvas) {
  if (session) {
    session.patchPolicy = policy;
    if (session.world3) session.world3.policy = policy;
    if (session.evtFx) session.evtFx.policy = policy;
  }
  canvas.dataset.game = '3';
  canvas.dataset.rop3PatchMode = policy.mode;
}

/**
 * @param {any} host
 * @param {any} optionCells
 * @param {any} speedTable
 * @param {boolean} started
 * @param {number} currentMs
 * @returns {number}
 */
export function rop3ShowPeriodWithPolicy(host, optionCells, speedTable, started, currentMs) {
  if (!host?.patchOn?.('ROP3-B19', 'rop3OnAppShow:frameRate')) return 50;
  if (!started || typeof optionCells !== 'function' || !speedTable) return currentMs;
  return Math.trunc(1000 / (speedTable[optionCells()[6]] ?? 19));
}

/**
 * @param {any} host
 * @param {any} shell
 * @param {boolean} isMinigameLoading
 * @param {boolean} isCharMenu
 * @param {boolean} started
 * @returns {string}
 */
export function rop3ShowCallbackWithPolicy(host, shell, isMinigameLoading, isCharMenu, started) {
  if (isMinigameLoading) return 'null';
  if (!started && isCharMenu && host?.patchOn?.('ROP3-B25', 'index:charMenuShowSilent')) return 'null';
  const leafKind = shell?.titleLeaf?.kind;
  const outGameResume = !started && (leafKind === 'help' || leafKind === 'opt')
    && Boolean(host?.patchOn?.('ROP3-B22', 'rop3OnAppShow:outGameBgm'));
  if (isCharMenu || outGameResume) return 'sm';
  return started ? 'gamesm' : 'null';
}

/**
 * Attach the policy-aware show/period and notebook touch-bank seams to the
 * boot adapter. The frame-clock accessors travel in `frameEnv` to keep the
 * helper inside the six-parameter ceiling.
 * @param {any} rop3Host
 * @param {(id: string, site: string, detail?: any) => boolean} patchOn
 * @param {() => any[]} getOptCells
 * @param {any} speedTable
 * @param {() => any} getShell
 * @param {{ getStarted: () => boolean, getFramePeriod: () => number }} frameEnv
 * @returns {void}
 */
export function attachRoP3HostPolicyHelpers(rop3Host, patchOn, getOptCells, speedTable, getShell, frameEnv) {
  /** @returns {number} */
  const showFramePeriodMs = () => rop3ShowPeriodWithPolicy(
    rop3Host, getOptCells, speedTable, frameEnv.getStarted(), frameEnv.getFramePeriod(),
  );
  /**
   * @param {boolean} isMinigameLoading
   * @param {boolean} isCharMenu
   * @returns {string}
   */
  const showAudioCallback = (isMinigameLoading, isCharMenu) => rop3ShowCallbackWithPolicy(
    rop3Host, getShell(), isMinigameLoading, isCharMenu, frameEnv.getStarted(),
  );
  /**
   * @param {any} nb
   * @returns {string}
   */
  const nbTouchBank = (nb) => {
    const outOfGame = !frameEnv.getStarted() || (!getShell()?.menu && !nb?.tl?.quick);
    if (outOfGame && !patchOn('ROP3-B08', 'rop3NbTap', { view: nb?.view })) return 'td/T_D_MM';
    return 'td/T_D_GM';
  };
  rop3Host.patchOn = patchOn;
  rop3Host.showFramePeriodMs = showFramePeriodMs;
  rop3Host.showAudioCallback = showAudioCallback;
  rop3Host.nbTouchBank = nbTouchBank;
}

/**
 * @param {any} delta
 * @param {any} policy
 * @returns {any}
 */
export function clampRoP3ClockDelta(delta, policy) {
  if (!Number.isFinite(delta)) return delta;
  if (delta >= 0) return delta;
  return applyRoP3Patch(policy, 'ROP3-B24', 'index:monotonicClockClamp', { delta }) ? 0 : delta;
}

/**
 * @param {any[]} calls
 * @returns {number}
 */
export function countRop3OptPlayBg(calls) {
  let n = 0;
  for (const c of calls) {
    if (c && c[0] === 'SM_PlayBg') n += 1;
  }
  return n;
}

/**
 * @param {any} saves
 * @param {any} policy
 * @returns {string}
 */
export function handleBlockedSaveTouch(saves, policy) {
  if (applyRoP3Patch(policy, 'ROP3-B29', 'index:blockedSaveTapDismiss', {})) {
    try {
      const r = saves.handleKey('OK');
      if (r && r.closed === true) return 'quicksave:ok-close';
    } catch { /* expected: quick-save key seam may reject a blocked dismissal */ return 'quicksave:blocked-ignore'; }
    return 'quicksave:ok-close';
  }
  return 'quicksave:blocked-ignore';
}

/**
 * @param {number} type
 * @param {any} wait
 * @param {any} policy
 * @returns {boolean}
 */
export function shouldSkipRop3CleanupFrame(type, wait, policy) {
  if (type !== 4) return false;
  if (wait === 'gameover') return false;
  return applyRoP3Patch(policy, 'ROP3-B29', 'index:skipNonDeathCleanupFrame', { wait: wait ?? null });
}

/**
 * @param {any} clock
 * @param {any} policy
 * @returns {void}
 */
export function resetRop3PlayClockPause(clock, policy) {
  if (!applyRoP3Patch(policy, 'ROP3-B29', 'index:resetPlayClockPauseOnLoad', {})) return;
  clock.paused = 0;
}

/**
 * @param {any} nb
 * @param {any} cs
 * @param {any} policy
 * @param {string} out
 * @returns {boolean}
 */
export function syncRoP3CharTouchPage(nb, cs, policy, out) {
  if (out !== 'move') return false;
  if (!applyRoP3Patch(policy, 'ROP3-B28', 'index:syncCharTouchPage', {})) return false;
  if (nb && nb.char && nb.char.mm) nb.charTouchPage = nb.char.mm.cur >= nb.char.mm.perPage ? 5 : 4;
  if (cs && cs.char && cs.char.mm) cs.charTouchPage = cs.char.mm.cur >= cs.char.mm.perPage ? 0x11 : 0x10;
  return true;
}

/**
 * @param {any} nb
 * @param {any} cs
 * @param {any} policy
 * @param {string} out
 * @returns {boolean}
 */
export function syncRoP3KdscTouchPage(nb, cs, policy, out) {
  if (out !== 'imgclose') return false;
  if (!applyRoP3Patch(policy, 'ROP3-B28', 'index:syncKdscTouchPage', {})) return false;
  if (nb) nb.kdscTouchPage = 0xa;
  if (cs) cs.kdscTouchPage = 0xb;
  return true;
}

/**
 * @param {any} nb
 * @param {any} policy
 * @returns {void}
 */
export function guardKdscAct15000Pages(nb, policy) {
  if (!nb || nb.view !== 'keyword') return;
  if (nb.kdscTouchPage === 0xb) {
    nb.kwTouchPages = [0xa];
    return;
  }
  if (!applyRoP3Patch(policy, 'ROP3-B28', 'index:kdscAct15000PageGuard', { page: nb.kdscTouchPage })) nb.kwTouchPages = [0xa];
}

/**
 * @param {string} out
 * @param {any} session
 * @param {any} policy
 * @returns {void}
 */
export function recoverGatedItemPause(out, session, policy) {
  if (out !== 'gated') return;
  if (!applyRoP3Patch(policy, 'ROP3-B26', 'index:key33GatedSkipPause', {})) return;
  try { session?.pauseRoP3Timers?.(false); } catch { /* expected: session pause seam optional in minimal harnesses */ }
}

/**
 * @param {any} host
 * @returns {void}
 */
export function rop3SeedNetSurveyAnswers(host) {
  if (!host?.net?.globals || typeof host.saves?.loadCashData !== 'function') return;
  try {
    host.net.globals.svAnswers = [...host.saves.loadCashData().svAnswers];
  } catch {
    /* expected: uninitialized or mocked save storage keeps default survey answers */
  }
}

// [S18-07] MC_knlCurrentTime @0x9a78c is ftime's signed SECONDS*1000 +
// integer milliseconds (the shipped bridge resolves it to CLOCK_REALTIME);
// it is not rAF/performance.now. Pack 3 samples this integer wall clock at
// the native points (frame slices, input latches, pause boundaries) so a
// system time correction moves the countdowns exactly as the APK's do.
// ORIGINAL-BUG P3-S18-07: the original's elapsed-time arithmetic follows
// the non-monotonic wall clock, so a clock correction jumps countdowns.
/**
 * Read the host's integer wall clock (preferring an injected `c.nowMs` test
 * clock). `Math.trunc` preserves the native signed-integer contract.
 * @param {any} c
 * @returns {number}
 */
export function readRop3WallMs(c) {
  return Math.trunc(typeof c?.nowMs === 'function' ? c.nowMs() : Date.now());
}

// Monotonic companion used ONLY to measure the between-rAF tail at a pause
// boundary (S18-06). The native pause reads the wall clock; the interval
// since the last pump is the same in either domain, and rAF timestamps
// share performance.now's origin.
/**
 * @param {any} c
 * @returns {number}
 */
export function readRop3MonotonicMs(c) {
  if (typeof c?.perfNowMs === 'function') return c.perfNowMs();
  try {
    if (typeof globalThis !== 'undefined' && typeof globalThis.performance?.now === 'function') return globalThis.performance.now();
  } catch { /* expected: monotonic clock unavailable in minimal harnesses */ }
  return Date.now();
}

// ---- state-field provenance preserved verbatim from `startRoP3` ----
//
// session.mnMap:
// [P3-C31] _iMnMapFloor @0xbf240 / _iMnMapMotIdx @0xbf2cc (.bss 0): the minimap
// leaf's floor/motion, rewritten ONLY by MiniMap_OnMsgOpen's shown arm
// (@0x86ebc/@0x86ecc); the popup arm (map off, or SCR[5] = 255) keeps them stale.
//
// session.nativeFaulted:
// CSV_getByte @0x6a6e0 is `ldrsb r0, [r0, r3]`. A null _pItemData[6] faults
// the guest. Later keys, pointers and frames do not run until reload.
//
// frame.periodMs:
// [rop3-parity-title-menu] MyTimer frame period. onStartApp @0x84efc /
// MainFrame_ShowNotify @0x6e5c4 -> MyTimer_setTimer -> setFrameRateMenu
// @0x7e934 (20 fps = 50 ms); GameFrame_SetElementFunc @0x503b8 ->
// MyTimer_setFrameRateDefault @0x7e914 -> period = 1000 / default fps
// (MyTimer_setFrameRate @0x7e8d4 64-bit divide), the default fps being
// _iOptionSpeed[_iOptionSel[6]] stored by MyTimer_changeDefaultFps
// @0x7e8f4 (OptMainMenu_setValue case 6 @0x53d00) — it only takes effect
// at the NEXT SetElementFunc. Nothing else lowers it back to 50 ms.
//
// art.worldObjCache / world.nav:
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

/**
 * Native banner cell zero words (`createRoP3TitleBannerCellState` in
 * `../render/hud.js`): `step` -1 = no banner, `next`/`drawn` are the
 * sequential SP_drawSprite cells. The render factory is injected by the host
 * stack so this module never pulls the render graph into strict TS.
 */
const ROP3_TITLE_BANNER_ZERO = Object.freeze({ step: -1, next: 0, drawn: 0 });

/**
 * Create the explicit Pack-3 host state containers shared by the extracted
 * host modules. All mutable session/art/shell/quick-menu/notebook/minigame/
 * frame/world/dialogue/input fields have one named owner here instead of
 * loose closure lets inside `startRoP3`.
 *
 * Accepts an options bag `{ patchPolicy, BoundedAssetCache, createTitleBannerState }`
 * so harnesses can inject the process-wide policy seam, an asset-cache
 * implementation and the render-owned banner cell factory.
 * @param {any} [options]
 * @returns {any}
 */
export function createRop3HostState(options = {}) {
  const isOptionsBag = Boolean(options) && typeof options === 'object'
    && (Object.prototype.hasOwnProperty.call(options, 'patchPolicy')
      || Object.prototype.hasOwnProperty.call(options, 'BoundedAssetCache')
      || Object.prototype.hasOwnProperty.call(options, 'createTitleBannerState'));
  const opts = isOptionsBag ? options : { patchPolicy: options };
  const patchPolicy = opts.patchPolicy ?? null;
  void patchPolicy;
  const AssetCache = typeof opts.BoundedAssetCache === 'function' ? opts.BoundedAssetCache : BoundedAssetCache;
  const createTitleBannerState = typeof opts.createTitleBannerState === 'function'
    ? opts.createTitleBannerState
    : () => ({ ...ROP3_TITLE_BANNER_ZERO });
  return {
    session: {
      gameStarted: false,
      loadingRes: false,
      loadAccruedMs: 0,
      pendingLoadWhat5: false,
      titleRead: { hasKg: false, floor: 0, timeText: '00:00:00' }, // _isExistKGData/_iMnMapFloor/_chTime
      titleObserved: null, // [P3-C49] the last titleOnPhase phase (start-cancel -> menu is MainMenu_OnMsgOpen(0))
      pendingMainMenuAudio: false,
      mnMap: { floor: 0, mot: 0 },
      startInFlight: false,
      pendingOpening: null,
      host: null,
      hostCtx: null,
      sessionObj: null,
      runDriver: null,
      display: null,
      pendingMainMenuHandoff: null,
      fx: { seen: 0, lastMap: undefined },
      leaveFxSeen: 0,
      nativeFaulted: false,
      collResLoaded: false,
    },
    art: {
      touchLayouts: null,
      content: null,
      catalogs: null,
      itemData: null,
      hostArt: null,
      hostArtPromise: null,
      stimerArt: null,
      stimerArtLoading: false,
      miniTexts: null,
      worldObjCache: null,
      spriteDefCache: new AssetCache({ maxBytes: 4 * 1024 * 1024 }), // sno def name -> parsed record|null
    },
    shell: {
      shell: { menu: null, leaf: null, collection: null, titleLeaf: null, front: null },
      gameMenu: { cur: 0, count: 0 }, // single persistent native _gameMenu MenuFrame @0xbcbe4
      gameMenuBusy: false,
      shellPendingTap: null,
      optCells: null,
      optSms: 0, // _iDidAgreeSmsCnt (o_g byte 10, carried untouched)
      titleLeafPendingTap: null,
      titleLeafBusy: false,
      titleLeafPending: null,
      preGameTimeLineBusy: false,
      preGameSysBusy: false,
      frontPending: null,
      collGlobals: null, // CollMain_initGlobal @0x8bac4: the flags + counters live for the process
      collTapPending: null,
      collHold: null,
      collPending: null,
    },
    qm: { itemEventOccur: false, busy: false, pendingTap: null },
    nb: { busy: false, pendingTap: null, hold: null },
    mini: { active: null }, // { slot, state, art, stu, clockMs, env, sfxSent }
    frame: {
      pumpLastTs: 0,
      pumpRaf: 0,
      paintFrameDue: true,
      pumpWallLastMs: 0, // MC_knlCurrentTime of the last pump/pause sample
      pumpPerfLastMs: 0, // rAF/performance sample of the last pump
      hiddenWallMs: 0, // wall ms when the app was hidden (minigame/particle gap)
      periodMs: 50,
      sliceBusy: false,
      appHidden: false, // [p3-G3] no-hide-show-lifecycle-pack3: the pack-3 lifecycle owner (GameFrame_HideNotify @0x50180 shape)
      hiddenEventOwner: false, // the element that was current at hide time
      hiddenLoadPlayPaused: false,
      hiddenEventPlayPaused: false,
      hiddenSelectPaused: false,
      selectFrameNo: 0, // [p3-G3] MainFrame 50 ms-slice twin for the select clock blink (@0x420d0 frameNo%10<=4)
      dialogueBlinkFrame: 0, // MainFrame-parity 50 ms slice twin for the next-page marker blink
      titleBanner: createTitleBannerState(),
      playClock: createRoP3PlayClock(),
      missionPop: createRoP3MissionPop(),
      activePaintTail: Promise.resolve(),
      waitFrameRepainted: false,
      waitOverlayPop: null, // latest MissionData_drawBase ops while a wait owns the frame
      waitOverlayLaid: false,
      missionPopBusy: false,
      missionPopShown: false,
      missionPopOps: null,
      missionPopOwnerPaints: 0,
      quickSaveBusy: false,
      quickSaveShown: false,
      playWallCreditMs: 0, // load ms already folded, still inside the pending wall delta
      roomWallFracMs: 0, // sub-ms remainder carried to the next slice
      roomWallPendingMs: undefined, // unconsumed pump window owned by the room-clock bank seam
      playWallPendingMs: undefined, // unconsumed pump window owned by the playtime bank seam
      showRoomAnchorMs: null, // GameFrame_ShowNotify TimerPause(0) restamp (@0x50114/@0x4fe1c)
      bannerRenderBusy: false, // [p3-G2] one banner repaint in flight at a time
      bannerPaintTail: null, // the in-flight banner repaint promise (timer flush tail)
      selectTouchPending: null,
      dialogueTouchPending: null,
      eventTouchPending: null,
    },
    world: { nav: null, pendingDispatch: null, touchSeen: 0, seenSeq: 0 }, // nav: {mapId, view, cursor, camera}
    dialogue: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    input: { gesture: createGestureGate(), hostBoundary: null, resumePending: false, skipTaps: 0, softkeyTapBusy: false },
  };
}
