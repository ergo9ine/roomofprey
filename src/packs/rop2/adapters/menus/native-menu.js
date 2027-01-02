// @ts-check
/**
 * Pack-2 host menus — Tap-queue drain, native-menu instance, menu key queue and capture-phase key listener (session signal).
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { installRoP2DefaultFrameRate } from '../../domain/cadence.js';
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { keywordSwitchEnabled } from '../../domain/data/catalogs.js';
import { releaseRop2MenuSndCue } from '../state.js';
import { rop2TakeTouchPoint } from '../../presentation/ui/key-latch.js';
import { rop2BrowserKeyIntent } from '../../presentation/ui/keys.js';
import { createRoP2NativeMenu } from '../../presentation/ui/menu.js';
import { rop2ProfileSwitchOf, syncRop2MenuChrome } from './menu-chrome.js';
import { rop2SyncMenuOptLeaf, resyncRop2MenuOptSnapshot } from './opt-leaf.js';
import { readRop2MenuPolicy } from './shared.js';
import { rop2GetSmsCount, rop2KeywordSwitchOf, rop2SetSmsCount } from './sms-profile.js';

/**
 * @param {any} c
 * @returns {Promise<void>}
 */
export async function drainRop2MenuTapQueue(c) {
  if (c.state.menu.tapDraining) return;
  c.state.menu.tapDraining = true;
  try {
    while (c.state.menu.tapQueue.length) {
      const task = c.state.menu.tapQueue.shift();
      try { await task(); } catch (/** @type {any} */ error) {
        c.canvas.dataset.rop2SoftkeyError = String(error?.message ?? error);
      }
    }
  } finally {
    c.state.menu.tapDraining = false;
    // The whole key interval has been consumed: the next scheduled frame IS a
    // native Render boundary again (see renderRoP2MenuFrame's pen).
    if (c.state.menu.active) c.state.menu.active.keyBatchOpen = false;
  }
}

/**
 * The queue task of one captured menu key press.
 * @param {any} c
 * @param {string} map
 * @returns {Promise<void>}
 */
export async function runRop2MenuKeyTask(c, map) {
  if (!c.rop2InputLive()) return; // queued key delivery, lambda188
  const menu = c.state.menu.active;
  const menuOwnedInput = menu.isOpen();
  const overSelect = menu.snapshot?.()?.selectPopup === true;
  const keyPolicyOpt = readRop2MenuPolicy(c);
  const res = menu.key(map, { policy: keyPolicyOpt });
  await c.executeRoP2MenuIntent(res.intent ?? null);
  if (!menu.isOpen() && c.rop2?.menuLoading) {
    c.rop2.menuLoading = null;
    c.rop2FlushDeferredInputs?.();
  }
  rop2SyncMenuOptLeaf(c);
  // ORIGINAL-BUG P2-S10-R2-01: a notebook closed over a pending choice tails
  // EventMgr_OnMsgEvent only and never reaches GameFrame_SetElementFunc
  // @ 0x432f4, so the 50 ms rate left by ShowNotify stays.
  if (menuOwnedInput && !menu.isOpen() && c.state.session.gameStarted && !overSelect) {
    installRoP2DefaultFrameRate();
    try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
  }
  syncRop2MenuChrome(c);
  c.canvas.dataset.rop2SoftkeyTap = `key:${map}:${res.verdict}`;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {string} map
 * @returns {boolean}
 */
export function queueRop2MenuKeyTask(c, event, map) {
  // F9c: this keypress is CONSUMED by the menu owner even when the intent
  // closes the menu synchronously inside the queue's first step.
  c.state.menu.keyConsumed = true;
  // Keys of this interval are still queued: a scheduled frame painted before
  // the drain ends is not a native Render boundary.
  c.state.menu.active.keyBatchOpen = true;
  c.state.menu.tapQueue.push(() => runRop2MenuKeyTask(c, map));
  void c.drainRoP2MenuTapQueue();
  event.preventDefault();
  return true;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean} true when the event was consumed as deferred input
 */
export function deferRop2MenuKey(c, event) {
  const deferred = rop2BrowserKeyIntent(event.key);
  if (!deferred) return false;
  event.preventDefault();
  event.stopPropagation();
  c.rop2DeferInput?.({ kind: 'key', event });
  return true;
}

/**
 * GameMenu_Close @ 0x49940 tail-calls GameFrame_SetElementFunc @ 0x432f4
 * (@ 0x4997c) on the ordinary in-game close; that function re-arms the
 * situation badge whenever _isSituOn is set (@ 0x43320-0x43330), even when not
 * a single GameMenu_Render frame ran. ROP2-B21 resets the one global HF pen at
 * this boundary (HF_SetColor @ 0x52c50 / HF_Initialize @ 0x53074).
 * @param {any} c
 * @returns {void}
 */
export function onRop2NativeMenuClose(c) {
  const hfPen = c.state.session.hfPen;
  const prevPen = hfPen?.color;
  if (prevPen !== undefined && prevPen !== '#ffffff'
    && applyRoP2Patch(readRop2MenuPolicy(c), 'ROP2-B21', 'GameMenu_Close:reset-global-pen-boundary', { prevPen })) {
    hfPen.color = '#ffffff';
  }
  c.rop2?.noteGameFrameSetElement?.();
  syncRop2MenuChrome(c);
}

/**
 * The native notebook element bound to the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function createRop2NativeMenuInstance(c) {
  return createRoP2NativeMenu({
    policy: readRop2MenuPolicy(c),
    getSnapshot: () => {
      try { return c.rop2.session.snapshot(); } catch { return { inventory: [] }; }
    },
    getRoster: () => c.rop2.routeCharRoster(),
    getCharRoster: (inGame = true) => c.rop2.routeGameMenuCharRoster(inGame),
    getContent: () => c.rop2.content,
    getSmsCount: () => rop2GetSmsCount(c),
    onSmsCount: /** @param {any} val */ (val) => rop2SetSmsCount(c, val),
    getKeywordCountByCat: /** @param {any} cat */ (cat) => (c.rop2.content?.keywords ?? []).filter(
      /** @param {any} k */ (k) => k.category === cat && keywordSwitchEnabled(rop2KeywordSwitchOf(c, k.id)),
    ).length,
    isKeywordEnabled: /** @param {any} id */ (id) => keywordSwitchEnabled(rop2KeywordSwitchOf(c, id)),
    getKeywordSwitch: /** @param {any} id */ (id) => rop2KeywordSwitchOf(c, id),
    getProfileSwitch: /** @param {any} id */ (id) => rop2ProfileSwitchOf(c, id),
    hasRunSave: () => {
      const saves = c.state.session.host.saves;
      return saves.isExistKGData ? saves.isExistKGData() : saves.hasRunSave();
    },
    smsAgreeCount: () => c.state.session.host.saves.readSmsAgreeCount(),
    onSmsAck: /** @param {any} count */ (count) => {
      if (c.state.menu.optLeaf) c.state.menu.optLeaf.smsAck = true;
      return c.state.session.host.saves.saveSmsAgreeCount(count, c.rop2.session?.exportProfile?.() ?? null);
    },
    onOpen: () => syncRop2MenuChrome(c),
    onClose: () => onRop2NativeMenuClose(c),
    onChange: () => syncRop2MenuChrome(c),
    onNetManageOptionsResync: () => resyncRop2MenuOptSnapshot(c),
    releaseMenuSnd: () => releaseRop2MenuSndCue(c.state.session.host, c.canvas),
    hfPen: c.state.session.hfPen,
    getActivePen: () => c.state.session.hfPen.color,
    keyLatch: c.state.input.keyLatch,
    onClearTouchPoint: () => {
      if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
    },
    networkCadence: /** @param {any} on */ (on) => c.rop2ApplyNetworkCadence(on),
  });
}

/**
 * The capture-phase menu key listener (line 7577-7665).
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {void}
 */
export function handleRop2MenuKeydown(c, event) {
  if (!c.rop2InputLive()) return;
  // keydown IS an autoplay gesture (sweep-audio D-F).
  try { c.state.session.host.audio.noteGesture(); } catch { /* expected: autoplay retry is best-effort */ }
  if (!c.state.input.softkeyStarted || !c.state.menu.active.isOpen()) return;
  if (c.state.frame.resumeFrameActive) {
    // S23-R4-02: queue key arriving during the resumed GL frame FIFO.
    if (!deferRop2MenuKey(c, event)) return;
    c.canvas.dataset.rop2SoftkeyTap = `key:${rop2BrowserKeyIntent(event.key)}:defer-resume-menu`;
    return;
  }
  if (c.rop2?.menuLoading?.origin === 'room') {
    // Room-origin opening: a key arriving during the browser's cold art fetch
    // waits on the first menu Render/flush (the GL FIFO).
    if (!deferRop2MenuKey(c, event)) return;
    c.canvas.dataset.rop2SoftkeyTap = `key:${rop2BrowserKeyIntent(event.key)}:defer-menu-first-frame`;
    return;
  }
  // The phone keys through the one table (src/packs/rop2/presentation/ui/keys.js; host
  // convention PC numpad 789/456/123, user 2026-09-20).
  const map = rop2BrowserKeyIntent(event.key);
  if (!map) return;
  queueRop2MenuKeyTask(c, event, map);
}

/**
 * Capture-phase `document` keydown for the open notebook.
 * @param {any} c
 * @returns {void}
 */
export function installRop2MenuKeyListener(c) {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  const signal = c.sessionSignal ?? new AbortController().signal;
  try {
    document.addEventListener('keydown', (event) => handleRop2MenuKeydown(c, event), {
      capture: true,
      signal,
    });
  } catch {
    /* expected: non-browser host */
  }
}
