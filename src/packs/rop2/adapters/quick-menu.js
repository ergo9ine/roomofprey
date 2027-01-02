// @ts-check
/**
 * Pack-2 host quick item bag.
 *
 * The native element (QuickMenu_* @ 0x6e3d0..@ 0x710ac) in
 * `src/packs/rop2/presentation/ui/quick-menu.js` (Unicorn-vector exact: state, touch and
 * every draw leaf) painted by `src/packs/rop2/presentation/render/quick-menu.js`. The
 * element owns its bag/cursor/_useData image while open; rop2QmSync mirrors it
 * into the session after every step. Extracted from
 * `src/packs/rop2/index.js` lines 3175-3395; every ARM `@ 0x...` provenance
 * comment and dataset key is preserved.
 */

import { installRoP2DefaultFrameRate } from '../domain/cadence.js';
import { applyRoP2Patch } from '../domain/patches/policy.js';
import { describeRoP2AcquisitionDraw, paintRoP2Acquisition } from '../presentation/render/acquisition.js';
import { rop2Text } from '../presentation/render/menu.js';
import { paintRoP2QuickMenu } from '../presentation/render/quick-menu.js';
import { nativeBag } from '../presentation/ui/item-menu.js';
import {
  createRoP2QuickMenu,
  openRoP2QuickMenu,
  rop2QuickMenuFrame,
  rop2QuickMenuKey,
  rop2QuickMenuRender,
} from '../presentation/ui/quick-menu.js';
import { rop2NativeKeyForBrowserKey } from '../presentation/ui/keys.js';

const ROP2_QM_FALLBACK_POLICY = Object.freeze({ isEnabled: () => false, patchFired: () => {} });

/**
 * The QUICK ITEM BAG (QuickMenu_* @ 0x6e3d0..@ 0x710ac) — the native
 * element in src/packs/rop2/presentation/ui/quick-menu.js (Unicorn-vector exact: state,
 * touch and every draw leaf) painted by src/packs/rop2/presentation/render/quick-menu.js.
 * Native GameFrame_KeyProc '3' @ 0x44fbc runs TimerPause(1) + QuickMenu_OnMsgOpen(1)
 * at 0x7090c: the element replaces the GameFrame (the pump gate below runs
 * no GameSlice), keys go to QuickMenu_KeyPressed @ 0x70a84, a tap parks in
 * _tPoint until the next QuickMenu_Render @ 0x70bfc (one per 50 ms pump
 * frame) reaches checkTouchPoint, and the confirmed command runs inside
 * that Render. The element owns its bag/cursor/_useData image while open;
 * rop2QmSync mirrors it into the session after every step. ONE element
 * record for the session: `_quick` is never re-zeroed between openings.
 * @param {any} c
 * @param {any} [extra]
 * @returns {void}
 */
function rop2QmPublish(c, extra = {}) {
  const qm = c.state.qm.active;
  c.canvas.dataset.rop2QuickMenu = JSON.stringify({
    open: qm.open, state: qm.q[5], cursor: qm.q[1], partner: qm.q[0],
    cmdSel: qm.menu.sel, cmdTotal: qm.menu.total, loop: qm.loop, notify: qm.notifyItem,
    // Read-only mirrors for the native-canvas harness (never inputs).
    bag: [...qm.bag], useData: [...qm.useData], cursorType: qm.cursor.type,
    ...extra,
  });
}

/**
 * The native world the element reads: `_bag` (u8 types), the cursor record
 * (type byte = g.cursorType, item = _useData type, slot = the port's armed
 * slot), `_useData`, `_iCurPlayerIdx`, `_enAbledCharIdx`.
 * @param {any} c
 * @returns {any}
 */
function rop2QmWorld(c) {
  const g = c.rop2.session.game;
  const ud = Array.isArray(g.useData) ? g.useData : [-1, -1];
  const type = Number.isInteger(ud[0]) ? ud[0] : -1;
  const slot = Number.isInteger(ud[1]) ? ud[1] : -1;
  const vis = c.rop2.roomCursorVisual?.();
  const cursorType = vis && Number.isInteger(vis.type)
    ? vis.type
    : (Number.isInteger(g.cursorType) ? g.cursorType : 0);
  const shown = typeof c.rop2.roomCursorShown === 'function'
    ? (c.rop2.roomCursorShown() ? 1 : 0)
    : 1;
  // Cursor_getCursorItemIdx @ 0x30540 reads `[cursor,#0x16]`, NOT _useData+0:
  // the transfer picker writes _useData but leaves the cursor disarmed (-1),
  // and QuickMenu_OnMsgOpen @ 0x70974 tests that -1.
  const cursorItem = Number.isInteger(c.rop2.session?.cursorItem) ? c.rop2.session.cursorItem : -1;
  return {
    bag: nativeBag(g.itemSlots),
    roster: c.rop2.routeCharRoster(),
    content: c.rop2.content,
    cursor: { type: cursorType, mot: 0, itemType: cursorItem, slot, shown },
    useData: [type, slot, Number.isInteger(g.useDataChar) ? g.useDataChar : 0],
    hero: Number.isInteger(g.heroChar) ? g.heroChar : 0,
  };
}

/**
 * @param {any} c
 * @param {any} s
 * @param {any} g
 * @param {any} qm
 * @param {any} out
 * @returns {void}
 */
function syncRop2QmBag(c, s, g, qm, out) {
  if (!out.bag) return;
  g.itemSlots = qm.bag.filter(/** @param {any} t */ (t) => Number.isInteger(t) && t !== -1).map(/** @param {any} t */ (t) => t & 0xff);
  const b = out.bag;
  s.effects.push(b.verb === 'combine'
    ? { type: 'combine', mapId: s.mapId, consumed: [b.heldType, b.partnerType], result: b.results[0], via: 'quickMenu' }
    : { type: 'disassemble', mapId: s.mapId, disasmId: b.row, consumed: b.itemType, outputs: [...b.outputs], via: 'quickMenu' });
}

/**
 * Mirror the element's world back into the session after a step: the cursor
 * type byte and the whole _useData image (type, the +2 slot byte exactly as
 * native leaves it, the actor); each SM_PlayEff(0,0) of ItemMenu_setNotifyItem
 * plays the notify cue.
 * @param {any} c
 * @param {any} s
 * @param {any} g
 * @param {any} qm
 * @param {any} out
 * @returns {void}
 */
function syncRop2QmCursor(c, s, g, qm, out) {
  const before = [g.cursorType, g.useData?.[0], g.useData?.[1], g.useDataChar];
  if (!Array.isArray(g.useData)) g.useData = [-1, -1];
  g.cursorType = qm.cursor.type;
  s.cursorItem = Number.isInteger(qm.cursor.itemType) ? qm.cursor.itemType : -1; // Cursor_setItemCursor @ 0x3029c mirror
  if (typeof c.rop2.setRoomCursorType === 'function') c.rop2.setRoomCursorType(g.cursorType, { resetMot: !!out.resetMot });
  const nav = c.state.world.nav;
  if (nav?.cursor) {
    nav.cursor = { ...nav.cursor, type: g.cursorType, itemType: qm.useData[0], itemSlot: qm.useData[1] };
  }
  g.useData[0] = qm.useData[0];
  g.useData[1] = qm.useData[1]; // _useData+2: GameData_changeUseItem @ 0x4202c never writes it (only ItemPop_setUseItem @ 0x572a8 does); the cursor's own slot byte [0x18] has no reader (Cursor_getCursorSlot @ 0x30550 is uncalled)
  g.useDataChar = qm.useData[2];
  const after = [g.cursorType, g.useData[0], g.useData[1], g.useDataChar];
  if (before.some((v, i) => v !== after[i])) {
    s.effects.push({ type: 'cursorType', mapId: s.mapId, cursorType: g.cursorType, via: 'quickMenu', useDataChar: g.useDataChar });
  }
}

/**
 * @param {any} c
 * @param {any} out
 * @returns {void}
 */
function rop2QmSync(c, out) {
  const qm = c.state.qm.active;
  const s = c.rop2.session;
  const g = s.game;
  syncRop2QmBag(c, s, g, qm, out);
  syncRop2QmCursor(c, s, g, qm, out);
  if (qm.frame === 0) s.gameFrameCount = 0;
  for (let i = 0; i < (out.sfx | 0); i += 1) {
    try { c.state.session.host.audio.handle({ type: 'cue', cue: 'eventPopup' }); } catch { /* expected: reducer */ }
  }
}

/**
 * QuickMenu_initFrame @ 0x6ee78 -> MainFrame_InitFrame @ 0x5bf94: the SAME
 * shared MainFrame word used by the room overlay animation (Objects_drawObject
 * at 0x6d97c-0x6d9a8 reads its bit 0) is zeroed on open/init.
 * @param {any} c
 * @returns {void}
 */
function rop2ResetMainFrame(c) {
  if (c.rop2.session) c.rop2.session.gameFrameCount = 0;
}

/**
 * @param {any} c
 * @returns {void}
 */
function ensureRop2QmMenuArt(c) {
  // The native GameFrame loader already obtained these banks
  // (GameFrame_loadRes @ 0x44cc8); start the browser fetch now so the
  // loader-style gate can hold the invisible selection.
  const pending = typeof c.ensureRoP2MenuArt === 'function' ? c.ensureRoP2MenuArt() : Promise.resolve(null);
  void pending.catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2MenuArtError = String(error?.message ?? error); });
}

/**
 * @param {any} c
 * @returns {string}
 */
function rop2OpenQuickMenu(c) {
  const qm = c.state.qm.active;
  if (qm.open) return 'quickmenu:open';
  if (!openRoP2QuickMenu(qm, rop2QmWorld(c), 1)) {
    rop2QmPublish(c, { verdict: 'refused' }); // hidden / foot cursor @ 0x70930-@ 0x7093c
    return 'quickmenu:refused';
  }
  // S07-01: QuickMenu_OnMsgOpen @ 0x7090c calls no MyTimer setter — the
  // gameplay default installed by GameFrame_SetElementFunc persists.
  rop2ResetMainFrame(c); // QuickMenu_setState(mode,1) @ 0x6eed4 -> initFrame
  if (!c.state.art.menuArt) ensureRop2QmMenuArt(c);
  c.state.qm.draws = [];
  rop2QmSync(c, {});
  // QuickMenu_initFrame @ 0x6ee78 calls MainFrame_InitFrame @ 0x5bf88, resetting mainFrame[0]
  if (c.rop2.session) c.rop2.session.gameFrameCount = 0;
  // S21-04: this opening runs inside GameFrame_Process, so the SAME timer
  // callback's MainFrame_Render @ 0x5b80c still reaches QuickMenu_Render
  // @ 0x70bfc — with MainFrame_InitFrame's counter 0 and the fade byte
  // q[4] = 1 (@ 0x6ee94), i.e. alpha u8(0*30+40) = 40 (@ 0x70ce4..@ 0x70cf4,
  // drawn by drawMainBack @ 0x70eec). Build that current-counter plan now;
  // rop2QmTick's MainFrame_Process increment belongs to the NEXT callback
  // (alpha 70 @ 0x70ce8 at counter 1, then 100, then the steady 90).
  c.state.qm.draws = rop2QuickMenuRender(qm).draws;
  rop2QmPublish(c, { verdict: 'open' });
  void Promise.resolve(c.rop2RepaintAfterTap?.()).catch(() => null);
  return 'quickmenu:open';
}

/**
 * @param {any} c
 * @returns {void}
 */
function handleRop2QmLeft(c) {
  // QuickMenu_PassKey / QuickMenu_Close @ 0x6f934/@ 0x6f990 return to GameFrame.
  c.state.world.firstDrawPending = true;
  // ... and both tail-call GameFrame_SetElementFunc @ 0x432f4, which re-arms
  // the situation badge (@ 0x4332c) when it is on.
  c.rop2.noteGameFrameSetElement?.();
  installRoP2DefaultFrameRate();
  try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
  const s = c.rop2.session;
  if (s && s.wait === null && !s.error && (s.funcQueue?.length ?? 0) === 0 && (s.queue?.length ?? 0) === 0
    && s.game?.pendingBagPickups?.length > 0 && (s.game.itemSlots?.length ?? 0) < 12
    && s.deliverPendingPickup?.() && s.wait !== null) {
    c.rop2PublishWaitState?.(s.snapshot());
  }
}

/**
 * @param {any} c
 * @param {any} out
 * @param {string} verdict
 * @returns {string}
 */
function rop2QmAfter(c, out, verdict) {
  if (out.mainFrameInit === true) rop2ResetMainFrame(c); // MainKey OK / setState(mode,1) re-init
  rop2QmSync(c, out);
  // Read-only live bank refresh for the native-canvas harness: the QuickMenu
  // close syncs the session outside a pump wait publish.
  try { c.canvas.dataset.rop2LiveBank = JSON.stringify(c.rop2.bankView()); } catch { /* expected: observation only */ }
  if (out.left) handleRop2QmLeft(c);
  rop2QmPublish(c, { verdict: out.left ? 'close' : verdict });
  void Promise.resolve(c.rop2RepaintAfterTap?.()).catch(() => null);
  return out.left ? 'quickmenu:close' : `quickmenu:${verdict}`;
}

/**
 * @param {any} c
 * @param {number} nativeKey
 * @returns {Promise<string>}
 */
async function rop2QmKey(c, nativeKey) {
  if (!c.state.qm.active.open) return 'quickmenu:stale';
  return rop2QmAfter(c, rop2QuickMenuKey(c.state.qm.active, nativeKey), 'key');
}

/**
 * One MainFrame tick of the element (the pump's 50 ms slice).
 * @param {any} c
 * @returns {void}
 */
function rop2QmTick(c) {
  const qm = c.state.qm.active;
  if (!qm.open) return;
  const out = rop2QuickMenuFrame(qm);
  c.state.qm.draws = out.draws;
  if (c.rop2.session) c.rop2.session.gameFrameCount = qm.frame;
  rop2QmAfter(c, out, 'frame');
}

/**
 * Browser event → native QuickMenu key code (host convention: the browser
 * 2/8 pair is DOWN/UP, resolved through the same mapped directions as the
 * F1 idle branch — keypad-numpad-convention). Unrouted keys return null
 * (the element's tables consume them; @ 0x70b20).
 *
 * The ONE key table (src/packs/rop2/presentation/ui/keys.js ← MainActivity.toWipiKey):
 * arrows → -1..-4, Enter → -5, Escape/Backspace → -16, digits are the
 * LITERAL phone codes (QuickMenu_KeyPressed tells '4' 0x34 from the -3
 * arrow, @ 0x6f8cc), with the host numpad convention (user 2026-09-20:
 * browser 8 = UP → phone '2' 0x32, browser 2 = DOWN → phone '8' 0x38).
 * @param {any} c
 * @param {any} event
 * @returns {number | null}
 */
function rop2QmNativeKeyForEvent(c, event) {
  return rop2NativeKeyForBrowserKey(event.key, { numpad: true });
}

/**
 * ORIGINAL-BUG P2-S06-R4-01: QuickMenu_drawItemName leaves HF pen 0xcea32d,
 * inherited by unpainted NetMenu. ROP2-B21 resets the global pen at the
 * render boundary.
 * @param {any} c
 * @param {any} pen
 * @param {string | null} finalColor
 * @param {any} auditObj
 * @returns {void}
 */
function applyQuickMenuBoundaryPen(c, pen, finalColor, auditObj) {
  const policy = c.patchPolicy;
  const reset = finalColor !== null && finalColor !== '#ffffff' && policy
    && applyRoP2Patch(policy, 'ROP2-B21', 'QuickMenu_Render:reset-global-pen-boundary', { prevPen: finalColor });
  const outColor = reset ? '#ffffff' : finalColor;
  if (pen && finalColor) pen.color = outColor;
  if (finalColor && auditObj) auditObj.penColor = outColor;
}

/**
 * @param {any} content
 * @returns {(token: string) => string}
 */
function makeRop2QuickMenuText(content) {
  return (token) => {
    const [kind, a, b] = String(token).split(':');
    if (kind === 'T') return rop2Text(content, Number(a), Number(b)) ?? '';
    const id = Number(a);
    if (kind === 'N') return content?.itemById?.get(id)?.name ?? '';
    const ch = content?.charById?.get?.(id) ?? null;
    return (kind === 'C' ? ch?.name : ch?.job) ?? '';
  };
}

/**
 * EventMgr_drawEvtPopup(pct) @ 0x70c98/@ 0x70ff0: the item notify over the panel
 * (same painter as the item leaf, frame at the op percent).
 * @param {any} c
 * @param {any} audit
 * @param {any} art
 * @param {any} pen
 * @param {any} policyOpt
 * @returns {string | null}
 */
function paintRop2QuickMenuNotify(c, audit, art, pen, policyOpt) {
  const qm = c.state.qm.active;
  if (audit.evt === null || qm.notifyItem === null) return null;
  const content = c.rop2.content;
  const plan = describeRoP2AcquisitionDraw({ type: 0, itemId: qm.notifyItem }, {
    ...content, itemById: /** @param {any} id */ (id) => content?.itemById?.get(id) ?? null,
  }, qm.frame, /** @type {any} */ ({ policy: policyOpt }));
  plan.draws = plan.draws.map(/** @param {any} d */ (d) => (d.kind === 'popup-frame' ? { ...d, alphaPct: audit.evt } : d));
  const acqAudit = paintRoP2Acquisition(c.renderer.ctx, plan, { banks: art.banks, font: art.font, pen, policy: policyOpt });
  return acqAudit?.penColor ?? null;
}

/**
 * @param {any} c
 * @returns {void}
 */
function ensureRop2QuickMenuPanelArt(c) {
  // QuickMenu_Render @ 0x70bfc draws the icons and text in the SAME first
  // render (bl drawInven @ 0x70e30, drawCommandLine @ 0x70e68, drawMain @ 0x70e70):
  // hold the panel until the banks/font land and repaint the moment they do —
  // never a fills-only first frame.
  const pending = typeof c.ensureRoP2MenuArt === 'function' ? c.ensureRoP2MenuArt() : Promise.resolve(null);
  void pending
    .then(() => { if (c.state.qm.active?.open) void Promise.resolve(c.rop2RepaintAfterTap?.()).catch(() => null); })
    .catch(() => null);
}

/**
 * @param {any} c
 * @returns {void}
 */
function paintRop2QuickMenuPanel(c) {
  const qm = c.state.qm.active;
  if (!qm.open || c.state.qm.draws.length === 0) return;
  const art = c.state.art.menuArt;
  if (!art) {
    ensureRop2QuickMenuPanelArt(c);
    return;
  }
  try {
    const content = c.rop2.content;
    const text = makeRop2QuickMenuText(content);
    const pen = c.state.session.hfPen;
    const policyOpt = c.patchPolicy ?? ROP2_QM_FALLBACK_POLICY;
    let finalPenColor = null;
    const audit = paintRoP2QuickMenu(c.renderer.ctx, c.state.qm.draws, {
      banks: art.banks, font: art.font, text,
      iconOf: /** @param {any} type */ (type) => content?.itemById?.get(type)?.iconIdx ?? type,
      pen,
      policy: policyOpt,
    });
    if (/** @type {any} */ (audit)?.penColor) finalPenColor = /** @type {any} */ (audit).penColor;
    const notifyPen = paintRop2QuickMenuNotify(c, audit, art, pen, policyOpt);
    if (notifyPen) finalPenColor = notifyPen;
    applyQuickMenuBoundaryPen(c, pen, finalPenColor, audit);
    c.canvas.dataset.rop2QuickMenuPaint = JSON.stringify({ state: qm.q[5], draws: c.state.qm.draws.length, ...audit });
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2QuickMenuError = String(error?.message ?? error);
  }
}

/**
 * Install the quick-menu lane on the shared host context `c`. The element
 * record is a session singleton: `_quick` is never re-zeroed between openings.
 * @param {any} c
 * @returns {any}
 */
export function createRop2QuickMenuHost(c) {
  if (!c.state.qm.active) c.state.qm.active = createRoP2QuickMenu({ policy: c.patchPolicy });
  const api = {
    rop2QmPublish: /** @param {any} extra */ (extra) => rop2QmPublish(c, extra),
    rop2QmWorld: () => rop2QmWorld(c),
    rop2QmSync: /** @param {any} out */ (out) => rop2QmSync(c, out),
    rop2ResetMainFrame: () => rop2ResetMainFrame(c),
    rop2OpenQuickMenu: () => rop2OpenQuickMenu(c),
    rop2QmAfter: /** @param {any} out @param {any} verdict */ (out, verdict) => rop2QmAfter(c, out, verdict),
    rop2QmKey: /** @param {any} nativeKey */ (nativeKey) => rop2QmKey(c, nativeKey),
    rop2QmTick: () => rop2QmTick(c),
    rop2QmNativeKeyForEvent: /** @param {any} event */ (event) => rop2QmNativeKeyForEvent(c, event),
    paintRop2QuickMenuPanel: () => paintRop2QuickMenuPanel(c),
  };
  Object.assign(c, api);
  return api;
}

export { rop2QmKey };
