// @ts-check
/*
 * RoP3 QuickMenu — the HUD '3' item bag (GameFrame_KeyProc @0x5111c
 * QuickMenu_OnMsgOpen(1, 1)): the eight-state machine (_quick @0xbf2a0),
 * its key / touch handlers and the per-frame draw list, pinned to
 * guest3.arm32 and replayed against Unicorn vectors
 * (tools/rop-audit/rop3-quickmenu-cpu.py ->
 * tests/fixtures/rop3-parity-title-menu/quickmenu-vectors.json).
 *
 * States (_quick+9, QuickMenu_KeyPressed @0x89a4c / Render @0x89b6c):
 *   0 Main  — the 분해 / 조합 / 전달 strip under the bag (_quickMenu cursor)
 *   1 Inven — the bag carousel (open state)
 *   2 Merge — picking the merge partner (_quick+0 cursor, +6 the held slot)
 *   3 Pass  — the character list (_quickPassMenu, 6 rows per page)
 *   4..7    — notice pages (t/T_GM 9, 8, 10 / t/T_GAME 0xd); 4 returns to 2,
 *             the others to 0.
 * Field names follow the vectors: cur0 (+0), sel (+2), count4 (+4), held6
 * (+6), init8 (+8 the slide-in latch), state (+9), anim (+0xa), disasm
 * (+0xc), mergeItem (+0xe), partner (+0x10); menuCur = _quickMenu[0],
 * passCur = _quickPassMenu[0], loop = _iQuickLoopCnt, frame = the MainFrame
 * frame counter (MainFrame_InitFrame zeroes it on a full setState).
 * The item / cursor / game-data effects come back as the native call trace
 * ([name, ...args]); the host maps them onto the item drivers.
 *
 * _isTouchPhone = 1 (MainFrame_Initialize @0x6e6e0..0x6e6ec stores
 * MainFrame_IsTouchPhone() = `mov r0,#1` @0x6da7c): the touch carousel (5
 * slots, 0x24 apart, centre 2) and the touch GUI corner (i/MGR_GUI 0x1c).
 */

import { isRoP3PatchEnabled, fireRoP3Patch, applyRoP3Patch } from '../../domain/patches/policy.js';

const s8 = (/** @type {any} */ v) => (v << 24) >> 24;
const s16 = (/** @type {any} */ v) => (v << 16) >> 16;

export const /** @type {any} */ ROP3_QM_SPECIAL_ITEMS = Object.freeze([0, 0x36, 0x3b, 0x3c, 0x3d]); // @0x897a0..0x897c8 / @0x87e20..0x87e50
const BAG = 16;

/* Item_getItem @0x69560 (_bag[i]) / Item_getCountAll @0x69584 (dense until -1). */
const itemAt = (/** @type {any} */ q, /** @type {any} */ i) => (Number.isInteger(i) && i >= 0 && i < BAG ? q.bag[i] : -1);
export function rop3QmCount(/** @type {any} */ q) {
  let n = 0;
  while (n < BAG && q.bag[n] !== -1) n += 1;
  return n;
}
/* MenuFrame_shiftCurSel3 @0x772e8: '6' / -4 step +1, anything else -1, mod n. */
function shift3(/** @type {any} */ cur, /** @type {any} */ n, /** @type {any} */ key) {
  const v = key === 0x36 || key === -4 ? cur + 1 : cur - 1 + n;
  return s16(n === 0 ? v : v % n); // __aeabi_idivmod by 0 leaves the dividend (empty-bag Pass edge)
}
/* MenuFrame_shiftRow @0x7784c over a one-column menu (-1/'2' up, -2/'8' down). */
function shiftRow(/** @type {any} */ cur, /** @type {any} */ n, /** @type {any} */ key) {
  if (key === -1 || key === 0x32) return cur >= 1 ? cur - 1 : n - 1;
  if (key === -2 || key === 0x38) return cur < n - 1 ? cur + 1 : 0;
  return cur;
}

/* QuickMenu_getItemIdx @0x86414: base (_quick+0 in Merge, +2 otherwise),
 *  +1 while the carousel animates, one +-16 wrap. */
function getItemIdx(/** @type {any} */ q, /** @type {any} */ off) {
  let base = q.state === 2 ? q.cur0 : q.sel;
  if (q.anim === -1 || q.anim === 1) base += 1;
  let idx = s16(base + off);
  if (idx < 0) idx += 16;
  else if (idx > 15) idx -= 16;
  return idx;
}

/* QuickMenu_setState @0x87ef0. `ctx.disasmOf(item)` = ItemData_getDisAsmIdx
 *  (d/ item row column 6). Returns the call trace. */
export function rop3QmSetState(/** @type {any} */ q, /** @type {any} */ state, /** @type {any} */ full, /** @type {any} */ ctx, /** @type {any} */ calls = []) {
  q.loop = 0;
  q.state = state;
  let held;
  if (full) {
    // QuickMenu_initFrame @0x87e64: @0x87e6c bl MainFrame_InitFrame @0x6e4c4
    // resets the ONE global MainFrame_Get() word this page's frame counter
    // reads, then @0x87e80 sets _quick+8 = 1.
    ctx?.mainFrameReset?.();
    q.init8 = 1;
    q.frame = 0;
    q.firstPaint = true;
    q.cur0 = 0;
    held = q.cursorItem;
    q.sel = s16(rop3QmCount(q) - 1);
    if (q.sel < 0 && applyRoP3Patch(ctx?.policy ?? q?.policy ?? null, 'ROP3-B27', 'quickmenu:emptyBagSel', {})) q.sel = 0;
  } else {
    held = itemAt(q, q.sel);
  }
  q.anim = 0;
  if (state <= 2 && full) q.count4 = rop3QmCount(q);
  if (state === 2) { // @0x8809c
    q.cur0 = q.sel;
    q.held6 = q.sel;
    q.mergeItem = itemAt(q, q.sel);
    q.partner = -1;
    calls.push(['Item_setMergedItem', held]);
  } else if (state === 0) { // @0x88080
    calls.push(['Item_setQuickSelectItemIndex']);
    q.disasm = ctx.disasmOf(held);
  } else if (state === 3) { // @0x87fb4: pass list (countOnChar rows, 6 per page), CMEff(1, 5)
    q.passCur = 0;
    q.pages = q.chars > 0 ? Math.trunc((q.chars - 1) / 6) + 1 : 1;
    q.cm[1] = [5, 0];
  }
  return calls;
}

/* QuickMenu_OnMsgOpen(a0, a1) @0x89dbc (the room cursor must be visible
 *  and not in type 2 — @0x89de0..0x89df4). */
export function rop3QmOpen(/** @type {any} */ q, /** @type {any} */ a0, /** @type {any} */ a1, /** @type {any} */ ctx) {
  const /** @type {any} */ calls = [];
  if (a0) {
    calls.push(['GameData_incInvenCnt'], ['Item_InitTemp']);
    if (q.cursorItem === -1) {
      calls.push(['Cursor_setItemCursor', itemAt(q, 0), 0]);
      q.sel = 0;
    }
    q.cm[0] = [7, 0];
    calls.push(['GameFrame_TimerPause', 1], ['GameFrame_RTimerPause', 1]);
  }
  calls.push(['EventMgr_closeEvtPopup']);
  q.menuCur = 1; // MenuFrame_setSelMenu(_quickMenu, 3, 1, 3, 1) @0x89e38
  calls.push(['Cursor_setShow', 0]);
  rop3QmSetState(q, a1, a0, ctx, calls);
  return calls;
}

/* QuickMenu_Close @0x87e90: the selected item becomes the cursor item. */
function close(/** @type {any} */ q, /** @type {any} */ calls) {
  if (rop3QmCount(q) > 0 && itemAt(q, q.sel) !== -1) calls.push(['Cursor_changeItem', itemAt(q, q.sel), q.sel]);
  calls.push(['GameFrame_SetElementFunc']);
}

function pushQmNoticeTail(/** @type {any} */ q, /** @type {any} */ ctx, /** @type {any} */ calls) {
  // ORIGINAL-BUG P3-S06-06: the high-id disassembly path reads bag[-1]
  // through the signed ItemData_getItemIdxDisAsm result, then the final
  // notice tail unconditionally re-arms bag[count-1].
  // QuickMenu_KeyPressed @0x89b18-@0x89b54: after the last notice the
  // APK re-arms bag[count-1] (Item_getItem(count-1)), regardless of the
  // transient MergeDisasmSuc selection (-1 after the signed result
  // wraps). Reproduce that tail selection.
  const count = rop3QmCount(q);
  const last = count - 1;
  if (isRoP3PatchEnabled('ROP3-B15', ctx.policy)) {
    const safeIdx = q.sel >= 0 && q.sel < count ? q.sel : (last >= 0 ? last : -1);
    fireRoP3Patch('ROP3-B15', 'rop3QmKey:noticeTail', { sel: q.sel, count, safeIdx }, ctx.policy);
    if (safeIdx >= 0 && itemAt(q, safeIdx) !== -1) {
      calls.push(['Cursor_setItemCursor', itemAt(q, safeIdx), safeIdx]);
    }
    calls.push(['EventMgr_closeEvtPopup'], ['GameFrame_SetElementFunc']);
    return;
  }
  calls.push(['Cursor_setItemCursor', itemAt(q, last), last], ['EventMgr_closeEvtPopup'], ['GameFrame_SetElementFunc']);
}

/* QuickMenu_PassKey @0x8919c (case 3 extracted from rop3QmKey). */
function rop3QmPassKey(/** @type {any} */ q, /** @type {any} */ key, /** @type {any} */ ctx, /** @type {any} */ calls) {
  const lr = key === -4 || key === -3 || key === 0x34 || key === 0x36;
  if (key === -16) rop3QmSetState(q, 0, 0, ctx, calls);
  else if (key === -1 || key === -2 || key === 0x32 || key === 0x38) {
    if (q.chars > 1) { q.passCur = shiftRow(q.passCur, q.chars, key); q.cm[1] = [4, 0]; }
  } else if (lr) {
    q.sel = shift3(q.sel, q.count4, key === -3 || key === 0x34 ? -3 : -4);
  } else if (key === -5 || key === 0x35) {
    const it = itemAt(q, q.sel);
    if (ROP3_QM_SPECIAL_ITEMS.includes(it) && applyRoP3Patch(ctx?.policy ?? q?.policy ?? null, 'ROP3-B27', 'quickmenu:passBlocklist', { item: it, sel: q.sel })) {
      rop3QmSetState(q, 6, 0, ctx, calls);
    } else {
      calls.push(['Cursor_changeItem', it, q.sel], ['GameData_setUseChar', ctx.charAt(q.passCur)],
        ['Item_setUseItemMode'], ['GameData_setMissionSwitch', 2, 1], ['_isItemEventOccur', 1], ['GameFrame_SetElementFunc']);
    }
  }
}

/**
 * @param {any} arg
 * @returns {any}
 */
function rop3QmKeyNotice(arg) {
  const { q, key, ctx, calls } = arg;
  // @0x89aa0: OK / -16 under the notice popup -> Item_checkGetItemList; when
  // the get-list is drained (0) the last bag item becomes the cursor item,
  // the popup closes and the room resumes (@0x89b18..0x89b60).
  if (key === -5 || key === 0x35 || key === -16) {
    calls.push(['Item_checkGetItemList']);
    if (!(ctx.checkGetItemList?.() ?? 0)) pushQmNoticeTail(q, ctx, calls);
  }
}

/**
 * @param {any} arg
 * @returns {any}
 */
function rop3QmKeyState0(arg) {
  const { q, key, ctx, calls, lr } = arg;
  if (key === -16 || key === -1 || key === 0x32) rop3QmSetState(q, 1, 0, ctx, calls);
  else if (lr) q.menuCur = shift3(q.menuCur, 3, key === -3 || key === 0x34 ? -3 : -4);
  else if (key === -5 || key === 0x35) {
    if (q.menuCur === 0) calls.push(['Item_processItemDisAsm', q.disasm, q.sel]);
    else if (q.menuCur === 1) { if (itemAt(q, q.sel) !== -1) rop3QmSetState(q, 2, 0, ctx, calls); }
    else if (q.menuCur === 2) {
      const it = itemAt(q, q.sel);
      if (q.chars === 0) rop3QmSetState(q, 7, 0, ctx, calls);
      else if (ROP3_QM_SPECIAL_ITEMS.includes(it)) rop3QmSetState(q, 6, 0, ctx, calls);
      else rop3QmSetState(q, 3, 0, ctx, calls);
    }
  }
}

/**
 * @param {any} arg
 * @returns {any}
 */
function rop3QmKeyState1(arg) {
  const { q, key, ctx, calls, lr } = arg;
  if (key === -16 || key === 0x33) calls.push(['Cursor_changeHandCursor'], ['GameFrame_SetElementFunc']);
  else if (lr) {
    q.anim = key === -3 || key === 0x34 ? -1 : 1;
    q.sel = shift3(q.sel, 16, key);
  } else if (key === -5 || key === 0x35) {
    const it = itemAt(q, q.sel);
    if (rop3QmCount(q) > 0 && it !== -1) {
      calls.push(['Cursor_changeItem', it, q.sel]); // QuickMenu_changeItemOccurEvt @0x87e10
      if (ROP3_QM_SPECIAL_ITEMS.includes(it)) calls.push(['_isItemEventOccur', 1]);
    } else {
      calls.push(['GameData_initUseChar'], ['Cursor_setCursorMot', 0, 0, 0], ['Cursor_setItemCursor', -1, 0]);
    }
    close(q, calls);
  } else if (key === -2 || key === 0x38) {
    if (rop3QmCount(q) > 0 && itemAt(q, q.sel) !== -1) rop3QmSetState(q, 0, 0, ctx, calls);
  }
}

/**
 * @param {any} arg
 * @returns {any}
 */
function rop3QmKeyState2(arg) {
  const { q, key, ctx, calls, lr } = arg;
  if (key === -16 || key === -1 || key === 0x32) rop3QmSetState(q, 0, 0, ctx, calls);
  else if (lr) {
    q.anim = key === -3 || key === 0x34 ? -1 : 1;
    q.cur0 = shift3(q.cur0, 16, key);
  } else if (key === -5 || key === 0x35) {
    if (q.held6 !== q.cur0 && itemAt(q, q.cur0) !== -1) {
      q.partner = itemAt(q, q.cur0);
      calls.push(['Item_processItemMerge', itemAt(q, q.cur0)]);
    }
  }
}

/* QuickMenu_KeyPressed @0x89a4c. `nt` = EventMgr_isNtPopup (the item notice
 *  popup over the bag). */
export function rop3QmKey(/** @type {any} */ q, /** @type {any} */ key, /** @type {any} */ ctx) {
  const /** @type {any} */ calls = [];
  if (ctx.nt) {
    rop3QmKeyNotice({ q, key, ctx, calls });
    return calls;
  }
  const lr = key === -4 || key === -3 || key === 0x34 || key === 0x36;
  switch (q.state) {
    case 0: // QuickMenu_MainKey @0x895b4
      rop3QmKeyState0({ q, key, ctx, calls, lr });
      return calls;
    case 1: // QuickMenu_InvenKey @0x897fc
      rop3QmKeyState1({ q, key, ctx, calls, lr });
      return calls;
    case 2: // QuickMenu_MergeKey @0x893c8
      rop3QmKeyState2({ q, key, ctx, calls, lr });
      return calls;
    case 3: // QuickMenu_PassKey @0x8919c
      rop3QmPassKey(q, key, ctx, calls);
      return calls;
    case 4: rop3QmSetState(q, 2, 0, ctx, calls); return calls;
    default: rop3QmSetState(q, 0, 0, ctx, calls); return calls;
  }
}

/* The T_D_IG act bands of QuickMenu_checkTouchPoint @0x87af8 (pages set by
 *  setState @0x87f80: 0 -> 3+5, 1 -> 1+2, 2 -> 4+6, 3 -> 8+9, 4..7 -> 7). */
export const /** @type {any} */ ROP3_QM_TD_PAGES = Object.freeze({ 0: [3, 5], 1: [1, 2], 2: [4, 6], 3: [8, 9], 4: [7], 5: [7], 6: [7], 7: [7] });

/** One tap act. Returns the trace: ['MainFrame_KeyPressed', key] injections
 *  or the direct cursor writes. */
/** ROP3-B27 Pass carousel taps: 15009/15010 arrows, 15011..15015 slots (2=center). */
function passCarouselTap(/** @type {any} */ q, /** @type {any} */ act, /** @type {any} */ key) {
  if (act === 15009) { key(-3); return; }
  if (act === 15010) { key(-4); return; }
  const pos = act - 15011;
  if (pos === 2) key(-5);
  else q.loop = pos - 2;
}

/** QuickMenu pass tap (state 3 extracted from rop3QmTap). */
function rop3QmPassTap(/** @type {any} */ q, /** @type {any} */ act, /** @type {any} */ key, /** @type {any} */ ctx) {
  if (act >= 15001 && act <= 15006) {
    const lines = 6;
    const row = s8(((q.passCur < lines ? 0 : lines) + ((act + 0x67) & 0xff)) & 0xff);
    if (q.chars > row) {
      if (row === q.passCur) key(-5);
      else { q.passCur = row; q.cm[1] = [4, 0]; }
    }
  } else if (act === 15007) key(-1);
  else if (act === 15008) key(-2);
  else if (act === 15000) key(-16);
  else if (act >= 15009 && act <= 15015) {
    if (applyRoP3Patch(ctx?.policy ?? q?.policy ?? null, 'ROP3-B27', 'quickmenu:passCarouselTouch', { act })) passCarouselTap(q, act, key);
  }
}

/**
 * @param {any} arg
 * @returns {any}
 */
function rop3QmTapBag(arg) {
  const { q, act, ctx, key } = arg;
  const st = q.state;
  if (ctx.nt) { key(-5); return true; }
  if (act >= 15004 && act <= 15008) { // the five carousel slots
    const pos = (act + 0x64) & 0xff;
    if (pos === 2) key(-5);
    else q.loop = pos - 2; // _iQuickLoopCnt: Quick_checkLoop steps one slot per frame
    return true;
  }
  if (act === 15000) key(-3);
  else if (act === 15001) key(-4);
  else if (act === 15002) key(st === 1 ? -2 : -1);
  else if (act === 15010) key(-16);
  return true;
}

/**
 * @param {any} arg
 * @returns {any}
 */
function rop3QmTapMain(arg) {
  const { q, act, ctx, key } = arg;
  if (ctx.nt) { key(-5); return; }
  if (act === 15000) key(-1);
  else if (act >= 15001 && act <= 15003) {
    const row = s8((act + 0x67) & 0xff);
    if (q.menuCur !== row) q.menuCur = row; else key(-5);
  } else if (act === 15004) key(-16);
}

export function rop3QmTap(/** @type {any} */ q, /** @type {any} */ act, /** @type {any} */ ctx) {
  const /** @type {any} */ calls = [];
  const key = (/** @type {any} */ k) => calls.push(['MainFrame_KeyPressed', k]);
  const st = q.state;
  if (st === 1 || st === 2) {
    rop3QmTapBag({ q, act, ctx, calls, key });
    return calls;
  }
  if (st === 0) {
    rop3QmTapMain({ q, act, ctx, key });
    return calls;
  }
  if (st === 3) {
    rop3QmPassTap(q, act, key, ctx);
    return calls;
  }
  if (act === 15000) key(-5);
  return calls;
}

/* ------------------------------------------------------------- drawing -- */

const ICON = (/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ item, /** @type {any} */ pct) => (item < 0 ? null : {
  kind: 'gbm', record: 'i/MGR_I', child: item, x, y, anchor: 0x12, flip: 0x10, blend: 0, alpha255: rop3Change255Alpha(pct), icon: pct,
});
/* DM_change255Alpha @0x3a074: pct*255/100 (smulbb + the /100 magic). */
export function rop3Change255Alpha(/** @type {any} */ pct) { return Math.trunc((pct * 255) / 100) & 0xff; }

function cmEff(/** @type {any} */ q, /** @type {any} */ slot, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ maxFrame, /** @type {any} */ draws) {
  const [action, cell] = q.cm[slot];
  const max = s8(maxFrame('CMEFF', action));
  const drawn = s8(cell) < 0 || s8(cell) > max ? 0 : cell;
  draws.push({ kind: 'sprite', sprite: 'CMEFF', action, dir: 0, cell: drawn, x, y, flags: 0x12, slot });
  q.cm[slot] = [action, max > s8(drawn) ? drawn + 1 : drawn];
}

/* QuickMenu_drawMainBack @0x88f1c (paper y; -0x5d = settled). */
function mainBack(/** @type {any} */ q, /** @type {any} */ y, /** @type {any} */ c, /** @type {any} */ draws) {
  const { W, H, CX } = c.lcd;
  const item = itemAt(q, q.state === 2 ? q.cur0 : q.sel);
  draws.push({ kind: 'fillAlpha', x: 0, y: 0, w: W, h: H, pct: 0x1e, color: 0 });
  draws.push({ kind: 'sprite', sprite: 'GMP', action: 0x11, dir: 0, cell: 0, x: CX, y, flags: 0x12 });
  if (c.nt || q.state > 2 || y !== -0x5d) return;
  const by = H - 0x47;
  draws.push({ kind: 'fillBlendAlpha', x: 0, y: by, w: W, h: 0x47, mode: 3, alpha: 0xff, color: 0x8d8c8d });
  draws.push({ kind: 'gbm', record: 'i/MGR_GUI', child: 0x1c, x: W, y: H, anchor: 0x24 });
  if (rop3QmCount(q) > 0 && item !== -1) {
    draws.push({ kind: 'hftext', text: c.itemName(item), x: CX, y: by + 6, color: 0xb4aca1, outline: 0x383629, anchor: 1, item: true });
    draws.push({ kind: 'hfpage', text: c.itemDsc(item), x: 0xa, y: by + 0x1a, w: W - 0x14, from: 0, lines: 99, color: 0xffffff, item: true });
  } else {
    draws.push({ kind: 'hftext', text: c.text(1, 7), x: CX, y: by + 6, color: 0xb4aca1, outline: 0x383629, anchor: 1 });
  }
}

/* QuickMenu_drawInven @0x88a08 (touch arm) + drawItem / drawEmptyCircle. */
function inven(/** @type {any} */ q, /** @type {any} */ y, /** @type {any} */ mark, /** @type {any} */ c, /** @type {any} */ draws) {
  const { W, CX } = c.lcd;
  const half = 0x12; const step = 0x24; const centre = 2; const n = 5;
  const x0 = CX - 0x48 - half - 2;
  draws.push({ kind: 'fillBlendAlpha', x: 0, y: 5, w: W, h: 0x17, mode: 3, alpha: 0xff, color: 0xc9c6c4 });
  draws.push({ kind: 'gbm', record: 'i/MGR_CM', child: 0xb, x: CX - 0x70, y: y - 6, anchor: 9, flip: 0x10, blend: 3, alpha255: 0xff });
  draws.push({ kind: 'gbm', record: 'i/MGR_CM', child: 0xc, x: CX + 0x70, y: y - 6, anchor: 0x21, flip: 0x10, blend: 3, alpha255: 0xff });
  const animating = q.anim !== 0;
  const c0 = animating ? (n + 1) >> 1 : centre;
  const xs = !animating ? x0 : q.anim === -1 ? x0 - half : x0 + half;
  for (let i = 0; i < n; i += 1) {
    const x = xs + step * i;
    const idx = getItemIdx(q, i - c0);
    const item = itemAt(q, idx);
    const pct = i === centre ? 100 : 60;
    if (item === -1) { // QuickMenu_drawEmptyCircle @0x868f0 (fg 0x5a544b)
      draws.push({ kind: 'rect', x: x + half, y: y + 1, w: 6, h: 4, color: 0x5a544b, fg: true });
      draws.push({ kind: 'rect', x: x + half + 1, y, w: 4, h: 6, color: 0x5a544b, fg: true });
    } else {
      draws.push(ICON(x + half, y, item, pct));
    }
    if (mark === idx) draws.push({ kind: 'gbm', record: 'i/MGR_QUICK', child: 4, x: x + half, y, anchor: 0x12, flip: 0x10, blend: 4, alpha255: 0xff, gm: true });
  }
  cmEff(q, 0, CX - 0xf, y - 0xf, c.maxFrame, draws);
  let counterIdx = q.sel;
  if (q.state === 2 && applyRoP3Patch(c?.policy ?? q?.policy ?? null, 'ROP3-B27', 'quickmenu:mergeCounter', { cur0: q.cur0, sel: q.sel })) counterIdx = Math.max(0, q.cur0);
  draws.push({ kind: 'hftext', text: String(counterIdx + 1).padStart(2, '0'), x: CX - 0x6e, y: 0x24, color: 0xffffff, anchor: 0 });
  draws.push({ kind: 'hftext', text: '/16', x: CX - 0x62, y: 0x24, color: 0x59534a, anchor: 0 });
  if (q.anim !== 0) q.anim = 0; // @0x88ea4: one shifted frame per step
}

/* QuickMenu_drawArrow @0x88520. */
function arrow(/** @type {any} */ q, /** @type {any} */ c, /** @type {any} */ draws) {
  if (c.nt) return;
  const { CX } = c.lcd;
  if (q.state === 1) {
    if (rop3QmCount(q) > 0 && itemAt(q, q.sel) !== -1) draws.push({ kind: 'gbm', record: 'i/MGR_QUICK', child: 5, x: CX, y: 0x23, anchor: 0x11, flip: 4, blend: 0, alpha255: 0xff });
  } else if (q.state === 0 || q.state === 2) {
    draws.push({ kind: 'gbm', record: 'i/MGR_QUICK', child: 5, x: CX, y: 0x23, anchor: 0x11 });
  }
}

/* QuickMenu_drawDownMenu @0x88650. */
function downMenu(/** @type {any} */ q, /** @type {any} */ cur, /** @type {any} */ c, /** @type {any} */ draws) {
  if (c.nt) return;
  const { CX } = c.lcd;
  const /** @type {any} */ xs = [CX - 0x31, CX - 2, CX + 0x2d];
  for (const x of xs) draws.push({ kind: 'gbm', record: 'i/MGR_QUICK', child: 3, x, y: 0x49, anchor: 0x12 });
  draws.push({ kind: 'gbm', record: 'i/MGR_QUICK', child: 3, x: xs[cur], y: 0x49, anchor: 0x12, flip: 0x10, blend: 7, alpha255: 0xff });
  if (q.state !== 0) {
    const a = ICON(xs[0], 0x49, q.mergeItem, 100); if (a) draws.push(a);
    draws.push({ kind: 'gbm', record: 'i/MGR_QUICK', child: 1, x: xs[1], y: 0x49, anchor: 0x12, flip: 0x10, blend: 0, alpha255: 0xff });
    if (q.cur0 !== q.sel) { const b = ICON(xs[2], 0x49, itemAt(q, q.cur0), 100); if (b) draws.push(b); }
  } else {
    for (let i = 0; i < 3; i += 1) {
      draws.push({ kind: 'gbm', record: 'i/MGR_QUICK', child: i, x: xs[i], y: 0x49, anchor: 0x12, flip: 0x10, blend: 0, alpha255: rop3Change255Alpha(i === cur ? 100 : 0x1e) });
    }
  }
}

function curStateStr(/** @type {any} */ q, /** @type {any} */ c, /** @type {any} */ draws) {
  draws.push({ kind: 'hftext', text: c.text(1, q.menuCur + 0xf), x: c.lcd.W - 5, y: 0x24, color: 0xffffff, anchor: 2 });
}
function errorText(/** @type {any} */ text, /** @type {any} */ c, /** @type {any} */ draws) {
  draws.push({ kind: 'fillBlendAlpha', x: 0, y: 0x39, w: c.lcd.W, h: 0x17, mode: 3, alpha: 100, color: 0x8d8c8d });
  draws.push({ kind: 'hftext', text, x: c.lcd.CX, y: 0x3e, color: 0xc0b8ac, anchor: 1 });
}

/* QuickMenu_drawPass @0x88184 (rows of 6 per page, up to index 0xb). */
function pass(/** @type {any} */ q, /** @type {any} */ c, /** @type {any} */ draws) {
  const { H, CX } = c.lcd;
  const top = H - 0xd9;
  draws.push({ kind: 'sprite', sprite: 'GMP', action: 0x11, dir: 0, cell: 0, x: CX, y: H - 0x77, flags: 0x12 });
  draws.push({ kind: 'gbm', record: 'i/MGR_GUI', child: 0xb, x: CX - 0x71, y: top + 0x1d, anchor: 9 });
  const lines = 6;
  const pages = q.chars > 0 ? Math.trunc((q.chars - 1) / lines) + 1 : 1;
  const page = Math.trunc(q.passCur / lines) + 1;
  const n = pages > page ? lines : ((q.chars - 1) % lines) + 1;
  const start = (page - 1) * lines;
  for (let k = 0; k < n && start + k <= 0xb; k += 1) {
    const idx = start + k;
    const y = top + 0x42 + 0x15 * k;
    const ch = c.charAt(idx);
    if (idx === q.passCur) {
      draws.push({ kind: 'hftext', text: c.charName(ch), x: CX - 0x64, y, color: 0xffffff, outline: 0x4e4842, anchor: 0, item: true });
      draws.push({ kind: 'hftext', text: c.charJob(ch), x: CX - 0x3a, y, color: 0xffffff, outline: 0x4e4842, anchor: 0, item: true });
      cmEff(q, 1, CX - 0x64 - 9, y - 8, c.maxFrame, draws);
    } else {
      draws.push({ kind: 'hftext', text: c.charName(ch), x: CX - 0x64, y, color: 0x5f5b54, anchor: 0, item: true });
      draws.push({ kind: 'hftext', text: c.charJob(ch), x: CX - 0x3a, y, color: 0x5f5b54, anchor: 0, item: true });
    }
  }
  if (pages > 1) draws.push({ kind: 'scrollbar', x: CX + 0x2c, y: top + 0x4d, count: pages, index: page, h: 0x65 }); // MenuFrame_drawScrollBar @0x884f0
}

/**
 * @param {any} q
 * @param {any} calls
 * @returns {any}
 */
function quickMenuLoopStep(q, calls) {
  if (q.loop > 0) { calls.push(['MainFrame_KeyPressed', -4]); q.loop -= 1; return true; } // Quick_checkLoop @0x867e0
  if (q.loop < 0) { calls.push(['MainFrame_KeyPressed', -3]); q.loop += 1; return true; }
  return false;
}

/*
 * QuickMenu_Render @0x89b6c over the room (Map_drawMap(0)). `c` = { lcd,
 * nt, maxFrame, text(bank, id), itemName, itemDsc, charAt(i), charName,
 * charJob }. Mutates q (anim, init8, loop, CMEff cells) and returns
 * { draws, calls } (calls = the Quick_checkLoop key injections).
 */
export function describeRoP3QuickMenu(/** @type {any} */ q, /** @type {any} */ c) {
  const /** @type {any} */ draws = [];
  const /** @type {any} */ calls = [];
  const st = q.state;
  if (st === 1) {
    let y = -0x5d;
    if (q.init8 && 2 - q.frame >= 0) y = 5 * q.frame - 0x67; // the three-frame slide-in @0x89d2c
    mainBack(q, y, c, draws);
    if (y === -0x5d) { inven(q, 0xf, -2, c, draws); arrow(q, c, draws); }
  } else if (st === 0 || st === 2) {
    mainBack(q, -0x5d, c, draws);
    inven(q, 0xf, st === 2 && !c.nt ? q.held6 : -2, c, draws);
    arrow(q, c, draws);
    downMenu(q, q.menuCur, c, draws);
    if (c.nt) draws.push({ kind: 'evtPopup' });
    curStateStr(q, c, draws);
  } else if (st === 3) {
    mainBack(q, -0x5d, c, draws);
    inven(q, 0xf, -2, c, draws);
    curStateStr(q, c, draws);
    pass(q, c, draws);
  } else {
    let /** @type {any} */ text;
    if (st === 4) text = c.text(1, 9);
    else if (st === 5) text = c.text(1, 8);
    else if (st === 7) text = c.text(3, 0xd);
    else text = c.text(1, 0xa);
    mainBack(q, -0x5d, c, draws);
    inven(q, 0xf, -2, c, draws);
    errorText(text, c, draws);
    curStateStr(q, c, draws);
  }
  if (q.init8 && q.frame > 2) q.init8 = 0;
  const loopConsumed = quickMenuLoopStep(q, calls);
  return { draws, calls, loopConsumed };
}
