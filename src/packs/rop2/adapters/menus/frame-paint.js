// @ts-check
/**
 * Pack-2 host menus — Scheduled menu frame: touch phase, frame plan/pen, map/main page paints and save-runner reset.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { getSwitchChar, getSwitchKeyword } from '../../../../platform/classic/state.js';
import { installRoP2DefaultFrameRate } from '../../domain/cadence.js';
import { keywordSwitchEnabled } from '../../domain/data/catalogs.js';
import { describeRoP2AcquisitionDraw, paintRoP2Acquisition } from '../../presentation/render/acquisition.js';
import {
  ROP2_DRAW_BACK,
  ROP2_MENU_BOTTOM,
  describeRoP2MenuDraw,
  paintRoP2Menu,
  rop2MenuBandAudit,
  validateRoP2MenuAssets,
} from '../../presentation/render/menu.js';
import { releaseRop2MenuSndCue } from '../state.js';
import { rop2TakeTouchPoint } from '../../presentation/ui/key-latch.js';
import { rop2ProfilePortraitAction } from '../../presentation/ui/menu.js';
import { ensureRop2MenuArt } from './menu-art.js';
import { publishRop2BandAudit, rop2MiniMapExtras, rop2ProfileSwitchOf, syncRop2MenuChrome } from './menu-chrome.js';
import { rop2MenuOptValues, rop2SyncMenuOptLeaf } from './opt-leaf.js';
import { readRop2MenuPolicy } from './shared.js';
import { rop2KeywordAccessBytes } from './sms-profile.js';

/**
 * @param {any} c
 * @param {any} res
 * @returns {Promise<void>}
 */
export async function consumeRop2MenuTouch(c, res) {
  if (!res) return;
  await c.executeRoP2MenuIntent(res.intent ?? null);
  rop2SyncMenuOptLeaf(c);
  syncRop2MenuChrome(c);
}

/**
 * @param {any} c
 * @param {{ scheduled?: boolean, touchSlot?: any }} opts
 * @returns {Promise<any>}
 */
export async function runRop2MenuRenderTouchPhase(c, opts) {
  const { scheduled = false, touchSlot = null } = opts;
  const menu = c.state.menu.active;
  if (!menu.isOpen()) return null;
  const menuOwnedInput = menu.isOpen();
  const overSelect = menu.snapshot?.()?.selectPopup === true;
  const menuPolicyOpt = readRop2MenuPolicy(c);
  const sndGuard = { released: false };
  let res = null;
  if (touchSlot && !touchSlot.consumed) {
    touchSlot.consumed = true;
    res = menu.touch(touchSlot.x, touchSlot.y, { policy: menuPolicyOpt });
    touchSlot.verdict = res?.verdict ?? 'none';
  } else if (scheduled) {
    const parked = rop2TakeTouchPoint(c.state.input.keyLatch);
    if (parked) {
      res = menu.touch(parked.x, parked.y, { policy: menuPolicyOpt });
      c.canvas.dataset.rop2SoftkeyTap = `${parked.x},${parked.y}:menu-${res?.verdict ?? 'none'}`;
    } else {
      res = menu.endRender?.({ policy: menuPolicyOpt }) ?? null;
    }
  }
  if (res?.releaseMenuSnd) releaseRop2MenuSndCue(c.state.session.host, c.canvas, sndGuard);
  await consumeRop2MenuTouch(c, res);
  // ORIGINAL-BUG P2-S10-R2-01: GameMenu_Close @ 0x49940 splits on
  // EventMgr_isSelectPopup @ 0x397d8; over a pending choice the live rate is kept.
  if (menuOwnedInput && !menu.isOpen() && c.state.session.gameStarted && !overSelect) {
    installRoP2DefaultFrameRate();
    try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
  }
  return res;
}

/**
 * @param {any} c
 * @returns {{ readKeywords: Set<number>, keywordSwitches: Map<number, number> | null }}
 */
export function readRop2MenuKeywordState(c) {
  const readKeywords = new Set();
  let keywordSwitches = null;
  try {
    keywordSwitches = new Map();
    for (const kw of c.rop2.content?.keywords ?? []) {
      const sw = getSwitchKeyword(c.rop2.session.game, kw.id);
      if (sw === 1) readKeywords.add(kw.id);
      // The native footer/badges read the FULL 0..3 access status.
      if (Number.isInteger(sw)) keywordSwitches.set(kw.id, sw);
    }
  } catch { /* expected: keyword bank not sized yet: rows render unknown */ }
  return { readKeywords, keywordSwitches };
}

/**
 * @param {any} c
 * @param {any} menuSnap
 * @returns {any}
 */
export function readRop2ProfilePortraitAction(c, menuSnap) {
  try {
    if (menuSnap.sub !== 'char-info') return undefined;
    const charId = Number.isInteger(menuSnap.charId) ? menuSnap.charId : (c.rop2.routeGameMenuCharRoster(true)?.[menuSnap.sel | 0] ?? 0);
    const game = c.rop2.session.game;
    const showHero = charId === 0 ? ((game.showHero | 0) & 0xff) : charId === 4 ? (((game.showHero | 0) >>> 8) & 0xff) : 0;
    return rop2ProfilePortraitAction({ inGame: true, charId, switchChar: getSwitchCharForMenu(game, charId), showHero });
  } catch { return undefined; }
}

/**
 * @param {any} game
 * @param {number} id
 * @returns {number}
 */
export function getSwitchCharForMenu(game, id) {
  try {
    return getSwitchChar(game, id);
  } catch { return 0; }
}

/**
 * @param {any} c
 * @param {any} art
 * @param {any} menuSnap
 * @param {any} sessionSnap
 * @param {any} keywordSwitches
 * @param {any} profileAction
 * @returns {any}
 */
export function describeRop2MenuFramePlan(c, art, menuSnap, sessionSnap, keywordSwitches, profileAction) {
  const { readKeywords } = readRop2MenuKeywordState(c);
  if (!keywordSwitches) keywordSwitches = new Map();
  const common = {
    rosterIds: c.rop2.routeGameMenuCharRoster(true),
    seen: readKeywords,
    inGame: true,
    charSwitch: /** @param {any} id */ (id) => getSwitchCharForMenu(c.rop2.session?.game, id),
    kwAccess: rop2KeywordAccessBytes(c),
    mapIndex: c.rop2.session.rop2RoomId ?? sessionSnap?.mapId,
    optValues: rop2MenuOptValues(c),
    ...rop2MiniMapExtras(c, art),
    profileEnabled: /** @param {any} id */ (id) => rop2ProfileSwitchOf(c, id) !== 0,
    profileSwitch: /** @param {any} id */ (id) => rop2ProfileSwitchOf(c, id),
    charAction: profileAction,
    globalFrame: c.rop2.session?.gameFrameCount,
    activePen: c.state.menu.active.hfPen.color,
  };
  const ext = keywordSwitches === null
    ? { ...common, kwEnabled: () => false }
    : { ...common, kwSwitch: keywordSwitches, kwEnabled: /** @param {any} id */ (id) => keywordSwitchEnabled(keywordSwitches.get(id)) };
  return describeRoP2MenuDraw(menuSnap, sessionSnap, c.rop2.content, ext);
}

/**
 * @param {any} c
 * @param {any} audit
 * @returns {void}
 */
export function applyRop2MenuFramePen(c, audit) {
  const framePen = typeof audit.pen === 'string' ? audit.pen : null;
  if (framePen !== null && !c.state.menu.active.keyBatchOpen) c.state.menu.active.hfPen.color = framePen;
}

/**
 * @param {any} c
 * @param {any} audit
 * @returns {void}
 */
export function applyRop2MenuResolvedCell(c, audit) {
  const resolvedCell = audit.title?.cell ?? audit.subTitle?.cell;
  c.state.menu.lastResolvedCell = resolvedCell ?? null;
  if (resolvedCell === undefined || resolvedCell === null) return;
  c.state.menu.active.stepAnim?.(resolvedCell);
}

/**
 * ItemMenu_Render @ 0x587b0: EventMgr_drawEvtPopup(0x3c) — the item notify
 * over the leaf, frame alpha 0x3c, arrow blink on the MainFrame counter.
 * @param {any} c
 * @param {any} drawOps
 * @param {any} menuArt
 * @param {any} outAudit
 * @returns {void}
 */
export function paintRop2MenuEvtPopup(c, drawOps, menuArt, outAudit) {
  const evtOp = drawOps.draws.find(/** @param {any} d */ (d) => d.kind === 'evt-popup');
  if (!evtOp) return;
  try {
    const framePolicyOpt = readRop2MenuPolicy(c);
    const plan = describeRoP2AcquisitionDraw({ type: 0, itemId: evtOp.itemId }, {
      ...c.rop2.content, itemById: /** @param {any} id */ (id) => c.rop2.content?.itemById?.get(id) ?? null,
    }, c.rop2.session?.gameFrameCount ?? ROP2_DRAW_BACK.frame, /** @type {any} */ ({ policy: framePolicyOpt }));
    plan.draws = plan.draws.map(/** @param {any} d */ (d) => (d.kind === 'popup-frame' ? { ...d, alphaPct: evtOp.alphaPct } : d));
    outAudit.evtPopup = paintRoP2Acquisition(c.renderer.ctx, plan, { banks: menuArt.banks, font: menuArt.font, policy: framePolicyOpt });
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2MenuError = String(error?.message ?? error);
  }
}

/**
 * @param {any} c
 * @param {any} audit
 * @returns {void}
 */
export function publishRop2MenuPaint(c, audit) {
  c.canvas.dataset.rop2MenuPaint = JSON.stringify({ ...audit, ...audit.leaf, text: audit.text });
  // Honest ownership: the HUD band has exactly one owner (the menu).
  c.canvas.dataset.rop2Band = JSON.stringify(rop2MenuBandAudit(true, null));
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function rop2MenuSkipHolding(c) {
  const s = c.rop2.session;
  return (s?.pendingMinigame ?? null) != null && s?.skipping === true;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function resetRop2MenuSaveRunner(c) {
  c.state.menu.saveRunner = null;
  c.state.menu.lastResolvedCell = null;
}

/**
 * @param {any} c
 * @param {boolean} menuWasOpen
 * @param {any} room
 * @returns {Promise<boolean>} true when the caller must return
 */
export async function closeRop2MenuEarlyIfStale(c, menuWasOpen, room) {
  if (c.state.menu.active.isOpen()) return false;
  if (rop2MenuSkipHolding(c)) {
    syncRop2MenuChrome(c);
    resetRop2MenuSaveRunner(c);
    return true;
  }
  const closedRoom = menuWasOpen ? await c.rop2.renderRoom() : room;
  publishRop2BandAudit(c, closedRoom);
  syncRop2MenuChrome(c);
  resetRop2MenuSaveRunner(c);
  return true;
}

/**
 * The map-page split Render (MiniMap_Render @ 0x495a8 drawCancel precedes the
 * touch check @ 0x497f0 -> MiniMap_checkTouchPoint @ 0x47704).
 * @param {any} c
 * @param {{ ops: any, art: any, scheduled: boolean, touchSlot: any }} frame
 * @returns {Promise<void>}
 */
export async function paintRop2MenuMapPage(c, frame) {
  const { ops, art, scheduled, touchSlot } = frame;
  let splitAt = ops.draws.length;
  for (let i = ops.draws.length - 1; i >= 0; i -= 1) {
    if (ops.draws[i].kind === 'cancel-label' || ops.draws[i].kind === 'cancel-band') {
      splitAt = i + 1;
      break;
    }
  }
  const preDraws = ops.draws.slice(0, splitAt);
  const postDraws = ops.draws.slice(splitAt);
  const framePolicyOpt = readRop2MenuPolicy(c);
  const audit = paintRoP2Menu(c.renderer.ctx, { ...ops, draws: preDraws }, { ...art, tick: ops.anim, policy: framePolicyOpt });
  const mapResolvedCell = audit.title?.cell ?? audit.subTitle?.cell;
  c.state.menu.lastResolvedCell = mapResolvedCell ?? null;
  if (scheduled && mapResolvedCell !== undefined && mapResolvedCell !== null) {
    c.state.menu.active.stepAnim?.(mapResolvedCell);
  }
  c.state.menu.active.consumeNetManagePaint?.();
  await runRop2MenuRenderTouchPhase(c, { scheduled, touchSlot });
  await paintRop2MenuMapPostDraws(c, { ops, art, audit, scheduled, postDraws });
  publishRop2MenuPaint(c, audit);
  syncRop2MenuChrome(c);
}

/**
 * @param {any} c
 * @param {{ ops: any, art: any, audit: any, scheduled: boolean, postDraws: any[] }} frame
 * @returns {Promise<void>}
 */
export async function paintRop2MenuMapPostDraws(c, frame) {
  const { ops, art, audit, scheduled, postDraws } = frame;
  const menu = c.state.menu.active;
  const afterMap = menu.snapshot();
  const mapStillResident = afterMap.open && !afterMap.overview && (afterMap.installed ?? afterMap.tab) === 3;
  let mapPen = typeof audit.pen === 'string' ? audit.pen : null;
  if (mapStillResident && postDraws.length > 0) {
    const postAudit = paintRoP2Menu(c.renderer.ctx, { ...ops, draws: postDraws }, { ...art, tick: ops.anim, policy: readRop2MenuPolicy(c) });
    audit.sprites.push(...postAudit.sprites);
    if (typeof postAudit.pen === 'string') mapPen = postAudit.pen;
  }
  // A scheduled Render leaves the HF pen at the last colour it painted text
  // with; a frame painted while more keys of the interval are queued is not a
  // native Render boundary.
  if (!scheduled || mapPen === null) return;
  if (menu.keyBatchOpen) return;
  menu.hfPen.color = mapPen;
}

/**
 * The ordinary menu frame Render body (after the underlay).
 * @param {any} c
 * @param {{ ops: any, art: any, scheduled: boolean, touchSlot: any }} frame
 * @returns {Promise<void>}
 */
export async function paintRop2MenuMainPage(c, frame) {
  const { ops, art, scheduled, touchSlot } = frame;
  const menu = c.state.menu.active;
  const audit = paintRoP2Menu(c.renderer.ctx, ops, { ...art, tick: ops.anim, policy: readRop2MenuPolicy(c) });
  // Only a frame whose input batch is complete leaves the pen for the next
  // owner (quit-to-title -> fast Restart -> ResReQ inherits it).
  if (scheduled && !menu.keyBatchOpen) applyRop2MenuFramePen(c, audit);
  if (scheduled) applyRop2MenuResolvedCell(c, audit);
  // S18-17: NetMenu_Render draws the SPR_CONN cell then increments it.
  menu.consumeNetManagePaint?.();
  paintRop2MenuEvtPopup(c, ops, art, audit);
  // HYBRID contract (sweep-menu-leaves S9.3): rop2-native-menu-leaves reads
  // the FLAT shape while rop2-quit-to-main-menu reads p.leaf.meta + p.text.
  publishRop2MenuPaint(c, audit);
  syncRop2MenuChrome(c);
  if (scheduled || touchSlot) await runRop2MenuRenderTouchPhase(c, { scheduled, touchSlot });
}

/**
 * @param {any} c
 * @param {{ scheduled?: boolean, touchSlot?: any }} [opts]
 * @returns {Promise<void>}
 */
export async function renderRoP2MenuFrame(c, opts = {}) {
  const { scheduled = false, touchSlot = null } = opts;
  rop2SyncMenuOptLeaf(c);
  if (!c.state.session.gameStarted) {
    syncRop2MenuChrome(c);
    resetRop2MenuSaveRunner(c);
    return;
  }
  // GameMenu_drawBack @ 0x47fd4 in-game arm calls Map_drawMap @ 0x48048.
  const menuWasOpen = c.state.menu.active.isOpen();
  if (!menuWasOpen && rop2MenuSkipHolding(c)) {
    syncRop2MenuChrome(c);
    resetRop2MenuSaveRunner(c);
    return;
  }
  const room = await c.rop2.renderRoom(menuWasOpen ? { gameFrame: false } : undefined);
  if (await closeRop2MenuEarlyIfStale(c, menuWasOpen, room)) return;
  try {
    if (c.state.menu.active.snapshot().saveStep === 0) c.state.menu.saveRunner = null;
  } catch { /* expected: save runner reset best effort */ }
  const art = await ensureRop2MenuArt(c);
  if (await closeRop2MenuEarlyIfStale(c, true, null)) return;
  // The menu frame owns the screen: drop the GameFrame band UI.
  const erase = ROP2_MENU_BOTTOM.eraseBottom;
  const ctx = c.renderer.ctx;
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.fillRect(erase.x, erase.y, erase.w, erase.h);
  const frame = beginRop2MenuFramePlan(c, art, scheduled, touchSlot);
  if (!frame) { syncRop2MenuChrome(c); return; }
  if (frame.ops.tabKey === 'map' && (scheduled || touchSlot)) {
    await paintRop2MenuMapPage(c, frame);
    return;
  }
  await paintRop2MenuMainPage(c, frame);
}

/**
 * @param {any} c
 * @param {any} art
 * @param {boolean} scheduled
 * @param {any} touchSlot
 * @returns {any | null}
 */
export function beginRop2MenuFramePlan(c, art, scheduled, touchSlot) {
  if (!c.state.menu.active.isOpen()) return null;
  const sessionSnap = c.rop2.session.snapshot();
  const { keywordSwitches } = readRop2MenuKeywordState(c);
  const menuPolicyOpt = readRop2MenuPolicy(c);
  // the element Render prologue (KeywordMenu_Render @ 0x5a84c clears _keyWordTab)
  c.state.menu.active.beginRender({ scheduled }, { policy: menuPolicyOpt });
  const menuSnap = c.state.menu.active.snapshot();
  const profileAction = readRop2ProfilePortraitAction(c, menuSnap);
  if (menuSnap?.netmanage) menuSnap.netmanage.paintPen = c.state.menu.active.netManagePaintPen(scheduled);
  // S11-R3-02: state.anim holds _cSprGMenu+0x40 (next request), while
  // lastResolvedCell caches the current drawn cell so working paints stay read-only.
  const lastCell = c.state.menu.lastResolvedCell;
  const renderSnap = !scheduled && lastCell !== null && lastCell !== undefined
    ? { ...menuSnap, anim: lastCell }
    : menuSnap;
  const ops = describeRop2MenuFramePlan(c, art, renderSnap, sessionSnap, keywordSwitches, profileAction);
  if (!ops) return null;
  validateRoP2MenuAssets(ops, art);
  return { ops, art, scheduled, touchSlot };
}
