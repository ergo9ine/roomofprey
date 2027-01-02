// @ts-check
/**
 * Pack-3 (`검은방 3` / Room of Prey 3) host QuickMenu lane.
 *
 * Extracted additively from `src/packs/rop3/index.js` lines 1671-2052. The
 * native QuickMenu state machine lives in
 * `src/packs/rop3/presentation/render/quick-menu.js`; this lane runs its guest call trace
 * onto the I1 item drivers (`src/game/rop3/items3.js` via the session
 * confirm* seams) and the room cursor.
 *
 * Host contract:
 * - Every mutable host field is read/written through `c.state` (the canonical
 *   `createRop3HostState` schema in `./state.js`).
 * - The boot controller is `c.rop3` (`session`, `paintQuickMenu`,
 *   `captureQuickMenuSnapshot`); every cross-lane host method is called
 *   dynamically on `c`.
 *
 * Stage 3C-1b is ADDITIVE ONLY: `src/packs/rop3/index.js` keeps its local
 * copies until the follow-up extraction switches it onto this module.
 */

import { getSwitchPassCharRop3 } from '../domain/state.js';
import { rop3QmCount, rop3QmKey, rop3QmSetState, ROP3_QM_TD_PAGES } from '../presentation/render/quick-menu.js';
import {
  getCharJob, getCharName, getKeywordSubect, getProfileSubect, getRoP3ItemDsc, getRoP3ItemName,
} from '../domain/data/catalogs.js';

const ROP3_QM_DEFAULT_PERIOD_MS = 50;
const ROP3_QM_LEAF_EXTRA_RE = /^(use|passed|merged|disassembled|disasm-notice|pair-mismatch|transfer-notice)/;

/**
 * The one shell record shared by the host lanes (`{ menu, leaf, ... }`).
 * @param {any} c
 * @returns {any}
 */
function rop3QmShell(c) {
  return c.state.shell.shell;
}

/**
 * The current shell leaf (GameMenu child, notebook or item bag), if any.
 * @param {any} c
 * @returns {any}
 */
function rop3QmLeaf(c) {
  return rop3QmShell(c).leaf;
}

/**
 * The Pack-3 VM session owned by the boot controller.
 * @param {any} c
 * @returns {any}
 */
function rop3QmVm(c) {
  return c.rop3.session;
}

/**
 * The live MainFrame period (MyTimer default fps) with the 50 ms fallback.
 * @param {any} c
 * @returns {number}
 */
function rop3QmPeriodMs(c) {
  const period = c.state.frame.periodMs;
  return typeof period === 'number' && Number.isFinite(period) ? period : ROP3_QM_DEFAULT_PERIOD_MS;
}

/**
 * GameData_getCountEnableChar(0) 0x4c98c: pass-switch chars, the hero skipped.
 * @param {any} c
 * @returns {number[]}
 */
function rop3QmRoster(c) {
  const g = rop3QmVm(c).game;
  const out = [];
  for (let i = 0; i < 10; i += 1) {
    if (i === (g.heroChar ?? 0)) continue;
    let on = 0;
    try {
      on = getSwitchPassCharRop3(g, i);
    } catch {
      /* expected: an absent pass-char bank reads as off */
      on = 0;
    }
    if (on & 0xff) out.push(i);
  }
  return out;
}

/**
 * The native `_quick` record the first bag frame reads.
 * @param {any} c
 * @returns {any}
 */
function rop3QmFresh(c) {
  const g = rop3QmVm(c).game;
  const bag = Array.isArray(g.itemSlots) ? g.itemSlots : [];
  const roster = rop3QmRoster(c);
  return {
    bag: Array.from({ length: 16 }, (_, i) => (Number.isInteger(bag[i]) ? bag[i] : -1)),
    state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1, mergeItem: -1, partner: -1,
    menuCur: 0, chars: roster.length, passCur: 0, frame: 0, loop: 0, cursorItem: -1,
    cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster,
  };
}

/**
 * GameFrame_SetElementFunc's item tail. `_isItemEventOccur 0xbf24d` is set by
 * QuickMenu_changeItemOccurEvt 0x87e44, QuickMenu_MergeDisasmSuc 0x87dfc and
 * the PassKey arm 0x89384; its only reader GameFrame_SetElementFunc 0x50430
 * clears it and runs EventMgr_checkAndDoEvent(-1, 2) (0x50454) — the generic
 * trigger on the reserved SET_ELEMENT_FUNC chunk 2.
 * @param {any} c
 * @returns {void}
 */
function rop3GameFrameSetElement(c) {
  if (c.state.session.gameStarted) c.rop3SetElementFrameRate();
  // [P3-C23] GameFrame_SetElementFunc @0x503c8-@0x503f0 / @0x50484-@0x50488:
  // _isSituOn -> setSituDraw(1) (the slide restarts) BEFORE the item event
  // (@0x50454). GameMenu_Close over a parked select returns through
  // EventMgr_OnMsgEvent (@0x56724-@0x56748), never SetElementFunc: re-arm
  // only when the room is idle.
  try {
    const sess = rop3QmVm(c);
    if (c.state.session.gameStarted && sess.wait === null && (sess.funcQueue?.length ?? 0) === 0) {
      sess.situReenter();
      if (sess._world3Key !== undefined) sess._world3Key = null; // GameFrame_SetElementFunc @0x503d8..@0x503e8
    }
  } catch {
    /* expected: a blocked VM keeps its banner */
  }
  if (!c.state.qm.itemEventOccur) return;
  c.state.qm.itemEventOccur = false;
  c.canvas.dataset.rop3ItemEventOccur = '0';
  try {
    const sess = rop3QmVm(c);
    if (sess.wait === null && (sess.funcQueue?.length ?? 0) === 0) {
      sess.dispatchReserved(2);
      c.canvas.dataset.rop3ItemEventDispatch = 'chunk2';
    } else c.canvas.dataset.rop3ItemEventDispatch = `busy:${sess.wait}`;
  } catch (error) {
    c.canvas.dataset.rop3ItemEventDispatch = `error:${String(/** @type {any} */ (error)?.message ?? error).slice(0, 120)}`;
    /* expected: a dispatch seam failure is reported on the canvas, never thrown */
  }
}

/**
 * [P3-C23] TimerPause(1)'s banking half (accum += now - start
 * 0x5011c-0x50138) for an input-instant pause: charge the pump's
 * unconsumed room wall once onto the RUNNING clocks and consume it (the
 * sub-ms remainder carries). Same arithmetic as the quicksave seam's first
 * block (rop3Session.pauseRoP3Timers); that seam is left untouched because
 * tests/rop3-timer-map-faithful.test.js pins its text.
 * @param {any} c
 * @returns {void}
 */
function rop3BankRoomWall(c) {
  const frame = c.state.frame;
  // The pump's unconsumed room wall (the frame-loop lane owns the writer; the
  // canonical sub-ms remainder is `frame.roomWallFracMs` in host/state.js).
  const pendMs = typeof frame.roomWallPendingMs === 'number' && Number.isFinite(frame.roomWallPendingMs)
    ? frame.roomWallPendingMs : null;
  if (pendMs === null) return;
  const wholeMs = Math.floor(pendMs);
  frame.roomWallFracMs = pendMs - wholeMs;
  frame.roomWallPendingMs = undefined;
  if (wholeMs !== 0) rop3QmVm(c).bankRoP3Timers(wholeMs);
}

/**
 * [P3-C23] HUD '*' (T_D_IG act 15006 -> GameFrame_checkTouchPoint 0x4f880
 * `mov r0,#0x2a` -> MainFrame_KeyPressed) and the keypad '*': GameFrame_KeyProc
 * 0x2a 0x5106c. Only the GameFrame element's KeyProc owns it, so a shell
 * element (GameMenu, leaves, minigame, the in-room save notice) refuses it;
 * the VM seam applies the KeyProc entry gates, TimerPause(1)+RTimerPause(1)
 * and the _isSituOn-gated chunk-4 dispatch. Returns the verdict.
 * @param {any} c
 * @returns {string}
 */
function rop3SituationKey(c) {
  if (!c.state.session.gameStarted) return 'not-started';
  const shell = rop3QmShell(c);
  if (shell.menu || shell.leaf || c.state.mini.active || c.state.session.host?.saves?.quickSavePopup) return 'refused';
  let out;
  try {
    const sess = rop3QmVm(c);
    if (sess.wait === null && (sess.funcQueue?.length ?? 0) === 0 && sess.world3KeyGate().open) rop3BankRoomWall(c);
    out = sess.situKey();
  } catch (error) {
    /* expected: a blocked VM reports an error verdict instead of throwing */
    return `error:${String(/** @type {any} */ (error)?.message ?? error).slice(0, 120)}`;
  }
  if (out.fired) c.publishRoP3VmState();
  return out.verdict;
}

/**
 * The context the pure QuickMenu machine reads: the item notice wait, the
 * descriptor-backed disasm row, the pass roster and the MainFrame reset seam.
 * @param {any} c
 * @param {any} q
 * @returns {any}
 */
function rop3QmCtx(c, q) {
  const sess = rop3QmVm(c);
  const itemData = c.state.art.itemData;
  return {
    // EventMgr_isNtPopup: the item notice over the bag (merge/disasm result).
    nt: sess?.wait === 'popup',
    policy: c.patchPolicy ?? null,
    // Item_checkGetItemList @0x69d2c: 1 while another result notice
    // follows. The descriptor, not the event wait, answers: the notice
    // OK clears it at key time and the EventMgr frame retires the wait
    // later (vm-rop3 dismissPopup).
    checkGetItemList: () => {
      try { sess.dismissPopup(); } catch { /* expected: the popup is already retired */ }
      return sess.popup !== null ? 1 : 0;
    },
    /** @param {any} item */
    disasmOf: (item) => {
      const v = itemData?.itemById.get(item)?.disAsm;
      return Number.isInteger(v) ? v : -1;
    },
    /** @param {any} i */
    charAt: (i) => q.roster?.[i] ?? -1,
    // QuickMenu_initFrame @0x87e6c -> MainFrame_InitFrame @0x6e4c4: the
    // full bag open resets the pack-3 global MainFrame word (S21-03).
    mainFrameReset: () => rop3QmVm(c).mainFrameReset(),
  };
}

/**
 * Apply the captured i/MGR_QUICK/i/MGR_I snapshot to the still-current leaf.
 * @param {any} c
 * @param {any} leaf
 * @param {any} snap
 * @returns {void}
 */
function rop3QmCaptureApply(c, leaf, snap) {
  if (rop3QmLeaf(c) !== leaf || !leaf) return;
  leaf.qmSnapshot = snap;
  if (leaf.qm?.firstPaint) {
    rop3QuickMenuSlice(c, 0);
  }
}

/**
 * Load the bag art once on open, then repaint the first frame when it lands.
 * @param {any} c
 * @returns {void}
 */
function rop3QmCapture(c) {
  const leaf = rop3QmLeaf(c);
  c.rop3.captureQuickMenuSnapshot()
    .then((/** @param {any} snap */ (snap) => rop3QmCaptureApply(c, leaf, snap)))
    .catch((/** @param {any} error */ (error) => {
      c.canvas.dataset.rop3MenuError = String(/** @type {any} */ (error)?.message ?? error);
      /* expected: a rejected art capture is reported, never thrown */
    }));
}

/**
 * Park a logical tap until the next QuickMenu_Render consumes it.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function rop3DeferQmTap(c, lx, ly) {
  const leaf = rop3QmLeaf(c);
  const q = leaf?.qm;
  if (!q) return 'none';
  // MainFrame_setTouchPoint @0x6e0f4: only latches when signed X <= 0 (uninitialized or 0);
  // positive X rejects subsequent coordinates.
  if (!leaf.touchCoords || leaf.touchCoords.x <= 0) {
    leaf.touchCoords = { x: lx, y: ly };
  }
  // stuOnEvent @0x8fc5c: every press overwrites stu_info+0x10 (@0x8fda4) with matched act,
  // or -1 (@0x8fd74) on miss.
  let act = -1;
  try {
    const ctx = rop3QmCtx(c, q);
    if (ctx.nt) {
      act = -1;
    } else {
      for (const p of /** @type {any} */ (ROP3_QM_TD_PAGES)[q.state] ?? []) {
        act = c.rop3BankAct('td/T_D_IG', p, lx, ly);
        if (act !== -1) break;
      }
    }
  } catch {
    /* expected: bank/touch layout unavailable in a minimal harness */
    act = -1;
  }
  leaf.touchAct = act;
  c.state.qm.pendingTap = { lx: leaf.touchCoords.x, ly: leaf.touchCoords.y };
  c.canvas.dataset.rop3MenuTap = `qm:queued:${leaf.touchCoords.x},${leaf.touchCoords.y}`;
  return 'queued';
}

/**
 * Advance the ONE global MainFrame word for this bag frame.
 * @param {any} c
 * @param {any} q
 * @returns {void}
 */
function rop3QmAdvanceFrame(c, q) {
  if (q.firstPaint) {
    q.firstPaint = false;
    q.frame = 0;
  } else {
    q.frame = rop3QmVm(c).mainFrameProcess();
  }
}

/**
 * Start the owner-paint tail when the lane provides it.
 * @param {any} c
 * @returns {void}
 */
function rop3QmOwnerPaintStart(c) {
  if (typeof c.rop3OwnerPaintStart === 'function') c.rop3OwnerPaintStart();
}

/**
 * End the owner-paint tail when the lane provides it.
 * @param {any} c
 * @returns {void}
 */
function rop3QmOwnerPaintDone(c) {
  if (typeof c.rop3OwnerPaintDone === 'function') c.rop3OwnerPaintDone();
}

/**
 * Route the paint promise through the serialized active-paint tail, if owned.
 * @param {any} c
 * @param {any} paint
 * @returns {any}
 */
function rop3QmTrackPaint(c, paint) {
  return typeof c.rop3TrackActivePaint === 'function' ? c.rop3TrackActivePaint(paint) : paint;
}

/**
 * The QuickMenu_Render paint plan for one frame. QuickMenu_Render
 * 0x89cfc-0x89d00 draws the notice INSIDE the menu frame, before the action
 * label (drawCurStateStr 0x89d00).
 * @param {any} c
 * @param {any} leaf
 * @param {any} q
 * @param {any} ntPopup
 * @param {number} elapsedMs
 * @returns {any}
 */
function rop3QmRenderPaint(c, leaf, q, ntPopup, elapsedMs) {
  const gm = c.state.art.content?.textBanks?.['t/T_GM']?.entries ?? [];
  return c.rop3.paintQuickMenu({
    q, snapshot: leaf.qmSnapshot, nt: !!ntPopup, elapsedMs,
    // [P3-S21-13] a CLR during the bag's first i/MGR_QUICK/i/MGR_I load must
    // not repaint the retired bag over the restored room; the painter
    // re-checks this owner after every await and before any canvas write.
    isCurrent: () => rop3QmLeaf(c) === leaf && leaf.kind === 'item' && leaf.qm === q,
    popup: ntPopup,
    popupNames: {
      /** @param {any} id */
      item: (id) => c.rop3ShellCatalog(getRoP3ItemName, id),
      /** @param {any} id */
      char: (id) => c.rop3ShellCatalog(getCharName, id),
      /** @param {any} id */
      keyword: (id) => c.rop3ShellCatalog(getKeywordSubect, id),
      /** @param {any} id */
      profile: (id) => c.rop3ShellCatalog(getProfileSubect, id),
      /** @param {any} id */
      message: (id) => gm[id] ?? null,
    },
    // [P3-S21-V02 / S11-04 / S19-01] EventMgr_drawDnArrow @0x42204 reads the
    // ONE global MainFrame word (0x42214-0x4221c) and shows the arrow while
    // remainder %10 <= 4 (@0x42220-0x42244); QuickMenu_Render reads the
    // same word through q.frame (set from MainFrame_Process above).
    popupFrameNo: ntPopup ? q.frame : null,
    /** @param {any} bank @param {any} id */
    text: (bank, id) => c.rop3ShellText(bank === 3 ? 't/T_GAME' : 't/T_GM', id) ?? '',
    /** @param {any} it */
    itemName: (it) => c.rop3ShellCatalog(getRoP3ItemName, it) ?? '',
    /** @param {any} it */
    itemDsc: (it) => c.rop3ShellCatalog(getRoP3ItemDsc, it) ?? '',
    /** @param {any} i */
    charAt: (i) => q.roster?.[i] ?? -1,
    /** @param {any} ch */
    charName: (ch) => c.rop3ShellCatalog(getCharName, ch) ?? '',
    /** @param {any} ch */
    charJob: (ch) => c.rop3ShellCatalog(getCharJob, ch) ?? '',
  });
}

/**
 * Consume the finished paint: loop/scroll calls win over the queued tap.
 * @param {any} c
 * @param {any} leaf
 * @param {any} q
 * @param {boolean} loopBeforeRender
 * @param {any} r
 * @returns {void}
 */
function rop3QmSliceAfterPaint(c, leaf, q, loopBeforeRender, r) {
  if (rop3QmLeaf(c) !== leaf || leaf.qm !== q) return;
  const loopConsumed = r?.loopConsumed === true || loopBeforeRender || leaf.qm?.loop !== 0 || r.calls.length > 0;
  if (loopConsumed) {
    rop3QmConsumeLoop(c, leaf, r);
    return;
  }
  rop3QmConsumeTouch(c, leaf);
}

/**
 * Quick_checkLoop 0x867e0 (0x86824 / 0x86844) clears XY/act via
 * MainFrame_initTouchPoint and returns 1 even on the final +/-1 -> 0
 * step, so QuickMenu_Render returns at 0x89c04 without consuming the
 * queued touch at 0x89c94.
 * @param {any} c
 * @param {any} leaf
 * @param {any} r
 * @returns {void}
 */
function rop3QmConsumeLoop(c, leaf, r) {
  leaf.touchCoords = null;
  leaf.touchAct = -1;
  c.state.qm.pendingTap = null;
  if (r.calls.length) rop3QmExec(c, r.calls, 'loop');
}

/**
 * QuickMenu_Render 0x89c84/0x89d08: dispatch to QuickMenu_checkTouchPoint
 * 0x87af8 when stuExistActCode 0x8fdd8 is nonzero OR MainFrame_isTouchState
 * 0x6e198 is nonzero (touch-phone flag && pending signed X >= 0). A touch
 * whose stuOnEvent act latched -1 still dispatches while a valid point is
 * pending: checkTouchPoint tests EventMgr_isNtPopup 0x87b48/0x87c04 before
 * the act switch.
 * @param {any} c
 * @param {any} leaf
 * @returns {void}
 */
function rop3QmConsumeTouch(c, leaf) {
  const coords = leaf.touchCoords;
  const act = leaf.touchAct ?? -1;
  const pendingTap = c.state.qm.pendingTap;
  leaf.touchCoords = null;
  leaf.touchAct = -1;
  c.state.qm.pendingTap = null;
  if (act !== -1 || (coords && coords.x >= 0)) {
    const lx = coords?.x ?? pendingTap?.lx ?? 0;
    const ly = coords?.y ?? pendingTap?.ly ?? 0;
    const out = c.rop3LeafTap(lx, ly, act);
    c.canvas.dataset.rop3SoftkeyTap = `${lx},${ly}:shell:${out}`;
  } else if (pendingTap) {
    const out = c.rop3LeafTap(pendingTap.lx, pendingTap.ly);
    c.canvas.dataset.rop3SoftkeyTap = `${pendingTap.lx},${pendingTap.ly}:shell:${out}`;
  }
}

/**
 * QuickMenu_Render 0x89b6c, one 50 ms frame. MainFrame_Process 0x6e4d8
 * runs once per timer frame BEFORE the element render, so the bag page
 * reads the SAME global MainFrame_Get() word the room animation and the
 * Map_drawBgi parity gate read (S21-03): no bag-local counter.
 * @param {any} c
 * @param {number} [elapsedMs]
 * @returns {void}
 */
function rop3QuickMenuSlice(c, elapsedMs = rop3QmPeriodMs(c)) {
  const leaf = rop3QmLeaf(c);
  if (!leaf || leaf.kind !== 'item' || !leaf.qm || !leaf.qmSnapshot || c.state.qm.busy) return;
  const q = leaf.qm;
  rop3QmAdvanceFrame(c, q);
  c.canvas.dataset.rop3QmFrame = String(q.frame); // painted QuickMenu_Render frame (y = 5*frame-0x67)
  c.state.qm.busy = true;
  const loopBeforeRender = q.loop !== 0;
  const vm = rop3QmVm(c);
  const ntPopup = vm.wait === 'popup' ? (vm.popup ?? null) : null;
  rop3QmOwnerPaintStart(c);
  rop3QmTrackPaint(c, rop3QmRenderPaint(c, leaf, q, ntPopup, elapsedMs))
    .then((/** @param {any} r */ (r) => rop3QmSliceAfterPaint(c, leaf, q, loopBeforeRender, r)))
    .catch((/** @param {any} error */ (error) => {
      c.canvas.dataset.rop3MenuError = String(/** @type {any} */ (error)?.message ?? error);
      /* expected: a rejected guest paint is reported, never thrown */
    }))
    .finally(() => {
      c.state.qm.busy = false;
      rop3QmOwnerPaintDone(c);
    });
}

/**
 * Close the bag leaf and return the room element to GameFrame.
 * @param {any} c
 * @param {string} via
 * @returns {any}
 */
function rop3QmClose(c, via) {
  const leaf = rop3QmLeaf(c);
  if (leaf) {
    leaf.touchCoords = null;
    leaf.touchAct = -1;
  }
  c.state.qm.pendingTap = null;
  const out = c.rop3CloseLeaf(via);
  rop3GameFrameSetElement(c); // QuickMenu_Close -> GameFrame_SetElementFunc @0x503a8
  void c.rop3RenderRoomWithBand({ advance: false }).catch((/** @param {any} error */ (error) => {
    c.canvas.dataset.rop3HostError = String(/** @type {any} */ (error)?.message ?? error);
    /* expected: a rejected room repaint is reported, never thrown */
  }));
  return out;
}

/**
 * `Cursor_changeItem` arm: the session driver owns the bag write.
 * @param {any} f
 * @param {any} a
 * @param {any} b
 * @returns {string | null}
 */
function rop3QmExecUse(f, a, b) {
  if (f.used || a < 0) return null; // changeItemOccurEvt + QuickMenu_Close both call it
  f.used = true;
  try {
    f.vm.confirmItemUseSlot(b);
    f.d.rop3LeafExtra = `use:${b}:type:${a}:armed:cursor1`;
  } catch (error) {
    f.d.rop3MenuKey = `leaf:item:refuse:use:${String(/** @type {any} */ (error)?.message ?? error).slice(0, 160)}`;
    /* expected: a refused use is reported on the canvas, never thrown */
  }
  return null;
}

/**
 * `GameData_setUseChar` arm: transfer the armed item to the target actor.
 * @param {any} f
 * @param {any} a
 * @returns {string | null}
 */
function rop3QmExecTransfer(f, a) {
  try {
    const r = f.vm.confirmItemTransfer(a);
    f.d.rop3LeafExtra = r.transferred
      ? `passed:${f.g.useData?.[0]}->char${a}:m2`
      : `transfer-notice:${r.notice}`;
  } catch (error) {
    f.d.rop3MenuKey = `leaf:item:refuse:transfer:${String(/** @type {any} */ (error)?.message ?? error).slice(0, 160)}`;
    /* expected: a refused transfer is reported on the canvas, never thrown */
  }
  return null;
}

/**
 * Item_processItemDisAsm 0x69dd4 (slot b): success -> the bag result
 * + item popup (QuickMenu_MergeDisasmSuc 0x87d94) and the room;
 * the negative-item sink -> setState(5, 0) 0x69e6c.
 * @param {any} c
 * @param {any} f
 * @param {any} b
 * @returns {string | null}
 */
function rop3QmExecDisasm(c, f, b) {
  const q = f.q;
  const itemData = c.state.art.itemData;
  const type = q.bag[b];
  const dis = itemData?.itemById.get(type)?.disAsm;
  const row = Number.isInteger(dis) && dis >= 0 ? itemData.disasmById.get(dis) : null;
  let ok = false;
  let selection = -1;
  try {
    const r = row
      ? f.vm.confirmItemDisassemble(
        b,
        { id: row.id, parentItem: type, outputs: [...row.outputs] },
        { policy: c.patchPolicy ?? null },
      )
      : null;
    ok = !!r?.disassembled;
    if (ok) selection = r.selection;
    f.d.rop3LeafExtra = ok ? `disassembled:${type}->${r.outputs.join('+')}:m1` : `disasm-notice:${r?.notice ?? 5}`;
  } catch (error) {
    f.d.rop3MenuKey = `leaf:item:refuse:disasm:${String(/** @type {any} */ (error)?.message ?? error).slice(0, 160)}`;
    /* expected: a refused disassembly is reported on the canvas, never thrown */
  }
  if (ok) {
    rop3QmMergeDisasmSuc(c, q, selection);
    return 'qm:disasm:notice';
  }
  rop3QmSetState(q, 5, 0, rop3QmCtx(c, q));
  return null;
}

/**
 * Item_processItemMerge 0x69e7c: no recipe -> setState(4, 0) 0x69edc.
 * @param {any} c
 * @param {any} f
 * @returns {string | null}
 */
function rop3QmExecMerge(c, f) {
  const q = f.q;
  const itemData = c.state.art.itemData;
  const heldType = q.bag[q.held6];
  const mix = itemData?.itemById.get(heldType)?.mix;
  const rows = Array.isArray(mix) ? mix.map((rid) => {
    const r = Number.isInteger(rid) && rid >= 0 ? itemData.recipeById.get(rid) : null;
    return r ? { in0: r.in0, in1: r.in1, results: [r.result0, r.result1] } : null;
  }) : null;
  let ok = false;
  let selection = -1;
  try {
    const r = rows ? f.vm.confirmItemMerge(q.held6, q.cur0, rows) : null;
    ok = !!r?.merged;
    if (ok) selection = r.selection;
    f.d.rop3LeafExtra = ok ? `merged:${r.held}+${r.partner}->${r.result}:m0` : `pair-mismatch:${q.held6}+${q.cur0}`;
  } catch (error) {
    f.d.rop3MenuKey = `leaf:item:refuse:merge:${String(/** @type {any} */ (error)?.message ?? error).slice(0, 160)}`;
    /* expected: a refused merge is reported on the canvas, never thrown */
  }
  if (ok) {
    rop3QmMergeDisasmSuc(c, q, selection, { resetFrame: true });
    return 'qm:merge:notice';
  }
  rop3QmSetState(q, 4, 0, rop3QmCtx(c, q));
  return null;
}

/**
 * Run one guest call of the QuickMenu trace. A returned string ends the exec
 * (the caller owns that result); null continues the trace.
 * @param {any} c
 * @param {any} f
 * @param {string} name
 * @param {any} a
 * @param {any} b
 * @returns {string | null}
 */
function rop3QmExecCall(c, f, name, a, b) {
  const d = f.d;
  switch (name) {
    case 'MainFrame_KeyPressed':
      return rop3QmKeyNative(c, a, `${f.via}>key:${a}`);
    case 'Cursor_changeItem':
      return rop3QmExecUse(f, a, b);
    case 'Cursor_changeHandCursor':
      // [P3-C11/QM-004] @0x361ac: initUseChar + ITEM:=-1 + TYPE:=0 (NOT the KeyProc '1' rotation).
      if (c.state.session.gameStarted) {
        try { c.rop3ChangeHandCursor(); } catch { /* expected: geometry pending */ }
      }
      return null;
    case 'GameData_initUseChar':
      // [P3-C11/PC-04] bag-OK-empty @0x89a20: actor := hero only; the
      // Cursor_setCursorMot(0,0,0) + Cursor_setItemCursor(-1,0) traces follow.
      if (c.state.session.gameStarted) {
        try { f.vm.initUseChar(); } catch { /* expected: seam best-effort */ }
      }
      return null;
    case 'Cursor_setCursorMot':
      // [SB-04 mfix A-04] @0x34e20 full reset (TYPE@[+0x12] @0x34e40 +
      // DIR@[+0x14] @0x34e4c + MOT@[+0x13] @0x34e64 + sprFrame[bank]:=0
      // @0x34e68) through the VM seam, not a TYPE-only poke; the trace
      // shape is ['Cursor_setCursorMot', 0, 0, 0] (@0x89a24-0x89a30).
      if (c.state.session.gameStarted && a === 0) {
        try { f.vm.setCursorMot(0, 0, 0); } catch { /* expected: seam best-effort */ }
      }
      return null;
    case 'GameData_setUseChar':
      return rop3QmExecTransfer(f, a);
    case 'Item_processItemDisAsm':
      return rop3QmExecDisasm(c, f, b);
    case 'Item_processItemMerge':
      return rop3QmExecMerge(c, f);
    case '_isItemEventOccur':
      c.state.qm.itemEventOccur = a !== 0;
      d.rop3ItemEventOccur = String(a);
      return null;
    case 'Cursor_setItemCursor':
      try { f.vm.setItemCursor(a, b); } catch { /* expected: VM seam best-effort */ }
      return null;
    case 'GameFrame_SetElementFunc':
      return rop3QmClose(c, `qm:${f.via}`);
    default:
      return null;
  }
}

/**
 * Publish the committed bag state after a trace.
 * @param {any} c
 * @param {any} leaf
 * @param {any} q
 * @param {string} via
 * @returns {void}
 */
function rop3QmExecCommit(c, leaf, q, via) {
  const d = c.canvas.dataset;
  leaf.cursor = q.sel;
  d.rop3QmState = String(q.state);
  d.rop3LeafExtra = d.rop3LeafExtra && ROP3_QM_LEAF_EXTRA_RE.test(d.rop3LeafExtra)
    ? d.rop3LeafExtra : `cursor:${q.sel}:bag:${rop3QmCount(q)}:state:${q.state}`;
  d.rop3MenuKey = `leaf:item:${via}`;
}

/**
 * Run the guest call trace returned by the QuickMenu state machine.
 * @param {any} c
 * @param {any[]} calls
 * @param {string} via
 * @returns {string}
 */
function rop3QmExec(c, calls, via) {
  const leaf = rop3QmLeaf(c);
  const q = leaf?.qm;
  if (!q) return 'none';
  const vm = rop3QmVm(c);
  const f = { d: c.canvas.dataset, q, g: vm.game, vm, via, used: false };
  for (const call of calls) {
    const [name, a, b] = call;
    const out = rop3QmExecCall(c, f, name, a, b);
    if (out !== null) return out;
  }
  // Item_setMergedItem / Item_setQuickSelectItemIndex / Item_InitTemp /
  // Cursor_setShow / timer pauses /
  // EventMgr_closeEvtPopup / Item_checkGetItemList / Cursor_setItemCursor /
  // Cursor_setCursorMot / Item_setUseItemMode / GameData_setMissionSwitch:
  // ride the drivers above (named, no separate port cell).
  rop3QmExecCommit(c, leaf, q, via);
  return `qm:${via}`;
}

/**
 * QuickMenu_MergeDisasmSuc 0x87d94: the driver already selected the
 * first result slot and ran changeUseItem before opening the notice.
 * Mirror that selection (including -1), then raise the event flag.
 * @param {any} c
 * @param {any} q
 * @param {number} selection
 * @param {{ resetFrame?: boolean }} [opts]
 * @returns {void}
 */
function rop3QmMergeDisasmSuc(c, q, selection, { resetFrame = false } = {}) {
  const g = rop3QmVm(c).game;
  const bag = Array.isArray(g.itemSlots) ? g.itemSlots : [];
  for (let i = 0; i < 16; i += 1) q.bag[i] = Number.isInteger(bag[i]) ? bag[i] : -1;
  q.sel = selection;
  if (resetFrame) {
    // Item_processItemMerge success tail @0x69fd0 bl QuickMenu_initFrame
    // @0x87e64 -> MainFrame_InitFrame @0x6e4c4: merge success resets the
    // global MainFrame word and re-arms the init latch (@0x87e80).
    // Item_processItemDisAsm @0x69e3c calls MergeDisasmSuc WITHOUT it.
    rop3QmVm(c).mainFrameReset();
    q.frame = 0;
    q.init8 = 1;
  }
  rop3QmLeaf(c).cursor = selection;
  c.state.qm.itemEventOccur = true;
  c.canvas.dataset.rop3ItemEventOccur = '1';
}

/**
 * Route a native key to the QuickMenu state machine and run its trace.
 * @param {any} c
 * @param {number} key
 * @param {string} via
 * @returns {string}
 */
function rop3QmKeyNative(c, key, via) {
  const leaf = rop3QmLeaf(c);
  const q = leaf?.kind === 'item' ? leaf.qm : null;
  if (!q) return 'none';
  const prevState = q.state;
  const out = rop3QmExec(c, rop3QmKey(q, key, rop3QmCtx(c, q)), via);
  // stuSetPage @0x90154: state change clears stu action and touch point (@0x8fe3c, @0x6e298)
  if (leaf && q.state !== prevState) {
    leaf.touchCoords = null;
    leaf.touchAct = -1;
  }
  return out;
}

/**
 * Install the QuickMenu lane on the shared host context `c`.
 * @param {any} c
 * @returns {any}
 */
export function createRop3QuickMenuHost(c) {
  const api = {
    /** @returns {number[]} */
    rop3QmRoster: () => rop3QmRoster(c),
    /** @returns {any} */
    rop3QmFresh: () => rop3QmFresh(c),
    /** @returns {void} */
    rop3GameFrameSetElement: () => rop3GameFrameSetElement(c),
    /** @returns {void} */
    rop3BankRoomWall: () => rop3BankRoomWall(c),
    /** @returns {string} */
    rop3SituationKey: () => rop3SituationKey(c),
    /** @param {any} q @returns {any} */
    rop3QmCtx: (q) => rop3QmCtx(c, q),
    /** @returns {void} */
    rop3QmCapture: () => rop3QmCapture(c),
    /** @param {number} lx @param {number} ly @returns {string} */
    rop3DeferQmTap: (lx, ly) => rop3DeferQmTap(c, lx, ly),
    /** @param {number} [elapsedMs] @returns {void} */
    rop3QuickMenuSlice: (elapsedMs) => rop3QuickMenuSlice(c, elapsedMs),
    /** @param {string} via @returns {any} */
    rop3QmClose: (via) => rop3QmClose(c, via),
    /** @param {any[]} calls @param {string} via @returns {string} */
    rop3QmExec: (calls, via) => rop3QmExec(c, calls, via),
    /** @param {any} q @param {number} selection @param {{ resetFrame?: boolean }} [opts] @returns {void} */
    rop3QmMergeDisasmSuc: (q, selection, opts) => rop3QmMergeDisasmSuc(c, q, selection, opts),
    /** @param {number} key @param {string} via @returns {string} */
    rop3QmKeyNative: (key, via) => rop3QmKeyNative(c, key, via),
  };
  Object.assign(c, api);
  return api;
}
