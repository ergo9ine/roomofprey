// @ts-check
/**
 * Pack-1 native title loader owners: deferred dismiss (loader4) and continue (loader6) input ownership.
 */

import { TITLE_CADENCE_MS } from '../../presentation/render/title.js';
import { decideCheckpointContinue } from '../../presentation/ui/native-title-transaction.js';
import {
  stateOf,
  titleBucket,
  timersBucket,
  syncChromeTitle,
  packIdOf,
  patchOn,
  firePatch,
  requestOf,
  gateOf,
  screenOf,
  audioOwnerOf,
  callTitleApi,
  titleApi,
  titleNextTickAnchor,
  titleWiring,
  paintOwnerOf,
  refreshTitleMount,
} from './shared.js';

// ---------------------------------------------------------------------------
// Title native loader owners (dismiss / continue)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {boolean}
 */
export function nativeTitleDismissOwnsInput(c) {
  const owner = titleBucket(c)?.pendingNativeTitleDismiss;
  return packIdOf(c) === 1 && !!owner && screenOf(c) === 'title'
    && owner.menu === titleBucket(c)?.titleMenu && owner.request === requestOf(c)
    && gateOf(c)?.isCurrent(owner.request) === true;
}

/**
 * TitleFrame_KeyPressed reserves loader4; its callback never installs main.
 * @param {any} c
 * @returns {void}
 */
export function reserveNativeTitleDismiss(c) {
  const title = titleBucket(c);
  if (packIdOf(c) !== 1 || !title?.titleMenu || screenOf(c) !== 'title' || nativeTitleDismissOwnsInput(c)) return;
  title.pendingNativeTitleDismiss = { menu: title.titleMenu, request: requestOf(c) };
  // Retire an asynchronous old title draw without changing the visible frame.
  c?.renderer?.invalidate?.();
  if (patchOn(c, 'ROP1-B109')) {
    // Approved ROP1-B109 (S16-03, round 9): TitleFrame_KeyPressed 0x5e208 and TitleFrame_Finalize 0x5e1dc stop and free BG08 before MenuFrame reloads it at 0x51f24; pack 1 keeps a live BG08 playing across title dismissal.
    firePatch(c, 'ROP1-B109', 'title-front:reserve-dismiss', null, true);
  } else {
    // Native: TitleFrame_KeyPressed 0x5e208 stops and frees BG08 before loader4.
    stopTitleBgm(c);
  }
  refreshTitleMount(c);
}

/**
 * @param {any} c
 * @returns {void}
 */
function stopTitleBgm(c) {
  try {
    audioOwnerOf(c)?.stopBgm?.();
    const audio = stateOf(c)?.audio;
    if (audio) {
      audio.playingBgmKey = 'stop';
      audio.bgmPlayOk = true;
    }
  } catch {
    /* expected: detached audio owner teardown */
  }
}

/**
 * Patched B109 branch: keep a live BG08 playing across title dismissal.
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
function ensureTitleDismissBgm(c, snap) {
  const ensure = titleApi(c, 'ensureTrack');
  if (!ensure) return true;
  if (snap?.bgmKey === 'bgm:8' && (snap.ok === true || snap.pending === true)) return true;
  if (snap?.bgmKey === 'bgm:8' && snap.held === true) {
    ensure('bgm:8', requestOf(c), { retry: true, nativeShow: true });
    return true;
  }
  if (snap?.bgmKey === 'bgm:8' && snap.blocked === true) {
    ensure('bgm:8', requestOf(c), { retry: true });
    return true;
  }
  ensure('bgm:8', requestOf(c));
  return true;
}

/**
 * LoadFrame_Process case4 installs MenuFrame before this tick's Render.
 * @param {any} c
 * @returns {boolean}
 */
export function processNativeTitleDismiss(c) {
  const title = titleBucket(c);
  if (!title?.pendingNativeTitleDismiss) return false;
  const current = nativeTitleDismissOwnsInput(c);
  if (!current) {
    title.pendingNativeTitleDismiss = null;
    return false;
  }
  // S07-V01: keep the loader4 NullKey/NullPoint ownership until the first
  // main-menu frame has been presented (the native LoadFrame_Process case4
  // 0x4d768 + MenuFrame_Render 0x5208c flush inside one timerCB); the frame
  // Loop clears this only after that paint settles.
  if (title.pendingNativeTitleDismiss.loading) return false;
  title.pendingNativeTitleDismiss.loading = true;
  // Loader4 installs MenuFrame and plays BG08 at0x51f24..0x51f30,
  // before its Render; the retired TitleFrame's Show hold no longer owns it.
  const audio = audioOwnerOf(c);
  const snap = audio && typeof audio.snapshot === 'function' ? audio.snapshot() : null;
  const resumeBgm = snap ? snap.nativeRenderIntent : null;
  if (resumeBgm && typeof audio.finishBgmRender === 'function') audio.finishBgmRender(resumeBgm);
  title.titleMenu.completeTitleDismiss();
  refreshTitleMount(c);
  syncChromeTitle(c);
  if (packIdOf(c) === 1 && patchOn(c, 'ROP1-B109')) {
    // Approved ROP1-B109 (S16-03, round 9): TitleFrame_KeyPressed 0x5e208 and TitleFrame_Finalize 0x5e1dc stop and free BG08 before MenuFrame reloads it at 0x51f24; pack 1 keeps a live BG08 playing across title dismissal.
    firePatch(c, 'ROP1-B109', 'title-front:process-dismiss', null, true);
    return ensureTitleDismissBgm(c, snap);
  }
  // Native: TitleFrame_Finalize frees BG08; MenuFrame_SetElementFunc reloads it.
  stopTitleBgm(c);
  callTitleApi(c, 'ensureTrack', 'bgm:8', requestOf(c));
  return true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function nativeTitleContinueOwnsInput(c) {
  const owner = titleBucket(c)?.pendingNativeTitleContinue;
  return packIdOf(c) === 1 && !!owner && screenOf(c) === 'title'
    && owner.menu === titleBucket(c)?.titleMenu && owner.request === requestOf(c)
    && gateOf(c)?.isCurrent(owner.request) === true;
}

/**
 * NewGameSub_KeyPressed installs loader6/null input, not the saved room.
 * @param {any} c
 * @param {any} slot
 * @returns {void}
 */
export function reserveNativeTitleContinue(c, slot) {
  const title = titleBucket(c);
  if (packIdOf(c) !== 1 || !title?.titleMenu || screenOf(c) !== 'title' || nativeTitleContinueOwnsInput(c)) return;
  title.pendingNativeTitleContinue = {
    menu: title.titleMenu,
    request: requestOf(c),
    slot,
    checkpoint: title.titleCheckpoint,
  };
  c?.renderer?.invalidate?.();
  refreshTitleMount(c);
  // The native callback changes neither the menu cadence nor its clock anchor,
  // and releases title audio only when the following loader Process runs.
}

/**
 * Consume loader6 on the existing title cadence, with one frame-zero paint.
 * @param {any} c
 * @param {number} now
/**
 * @param {any} c
 * @param {any} title
 * @param {number} now
 * @param {any} admit
 * @returns {'skip' | 'wait' | 'ready'}
 */
function continueGateStatus(c, title, now, admit) {
  if (!title?.pendingNativeTitleContinue) return 'skip';
  if (!nativeTitleContinueOwnsInput(c)) {
    title.pendingNativeTitleContinue = null;
    return 'skip';
  }
  if (title.pendingNativeTitleContinue.loading || title.titlePaintBusy || paintOwnerOf(c)?.busy?.()) {
    return 'wait';
  }
  const timers = timersBucket(c);
  if (!timers.lastTick) timers.lastTick = now;
  const due = admit ? Boolean(admit(timers.lastTick, TITLE_CADENCE_MS)) : now - timers.lastTick >= TITLE_CADENCE_MS;
  return due ? 'ready' : 'wait';
}

/**
 * @param {any} c
 * @param {number} now
 * @param {any} [admit]
 * @param {any} [paint]
 * @returns {boolean}
 */
export function processNativeTitleContinue(c, now, admit = null, paint = null) {
  const title = titleBucket(c);
  const status = continueGateStatus(c, title, now, admit);
  if (status === 'skip') return false;
  if (status === 'wait') return true;
  const timers = timersBucket(c);
  const owner = title.pendingNativeTitleContinue;
  timers.lastTick = titleNextTickAnchor(timers.lastTick, now, TITLE_CADENCE_MS);
  // Keep the existing frozen-checkpoint protection across the newly deferred
  // callback/Process gap: a changed record needs confirmation again.
  const decision = decideCheckpointContinue(owner.checkpoint, () => localStorage, /** @type {any} */ ({
    fingerprint: stateOf(c)?.assets?.fingerprint, nativeReadFailure: packIdOf(c) === 1,
  }));
  if (decision.type === 'refresh') {
    title.pendingNativeTitleContinue = null;
    titleWiring.titleContinueRefresh?.(c, decision, true);
    return true;
  }
  // LoadFrame_SetElementFunc 0x4d4ec keeps NullKey installed throughout
  // loader6, including GameFrame_loadTimer's image load (0x3d184).
  owner.loading = true;
  const release = () => {
    if (title.pendingNativeTitleContinue !== owner) return;
    title.pendingNativeTitleContinue = null;
    if (screenOf(c) === 'title') refreshTitleMount(c);
  };
  let loading;
  try {
    loading = c?.api?.loadFromSlot?.(owner.slot, {
      deferLoader: true,
      isCurrent: () => title.pendingNativeTitleContinue === owner && nativeTitleContinueOwnsInput(c),
    });
  } catch (error) {
    release();
    throw error;
  }
  if (loading?.then) loading = loading.finally(release);
  else release();
  paint?.(loading);
  if (screenOf(c) === 'title') refreshTitleMount(c);
  return true;
}
