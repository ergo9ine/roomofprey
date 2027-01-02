// @ts-check
/**
 * Pack-1 (`검은방`) audio lane — native BGM prepare seam and the native input hold.
 *
 * Extracted from `../audio.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { NATIVE_TITLE_FRAME_LOAD_OWNER, hostHandle, packIdOf, laneOwner, frameLoopOf } from './shared.js';

/* ------------------------------------------------------------------------- *
 * Native load-barrier audio seams.
 * ------------------------------------------------------------------------- */

/**
 * @param {any} c
 * @returns {any}
 */
export function nativeFrameLoadOwnerOf(c) {
  if (packIdOf(c) !== 1) return null;
  const screen = c?.state?.screen?.screen ?? null;
  if (screen === 'game') return c?.state?.session?.session ?? null;
  if (screen === 'title') return NATIVE_TITLE_FRAME_LOAD_OWNER;
  return null;
}

/**
 * Open (or reuse) the native input hold for a guest callback that is about
 * to reach PlayBgmSound.
 * @param {any} c
 * @param {any} frameLoop
 * @param {boolean} guestInput
 * @param {boolean} timerBusy
 * @returns {{ hold: any, createdHold: boolean }}
 */
export function openNativeInputHold(c, frameLoop, guestInput, timerBusy) {
  const frame = hostHandle(c, 'pack1FrameDelivery');
  const guestCallback = guestInput === true || frame?.delivering === 'key' || frame?.delivering === 'touch';
  let hold = timerBusy ? null : (frameLoop.nativeInputHold ?? null);
  if (hold && hold.frame !== frame) hold = null;
  if (timerBusy || hold) return { hold, createdHold: false };
  // No timer frame is open: only a native guest input callback
  // (nativeKeyHandleEvent 0x653d4 / nativeTouchHandleEvent 0x65378) holds
  // midas_mutex across PlayBgmSound. Host-only seams outside guest input
  // must not acquire pack1FrameDelivery.
  if (!guestCallback) return { hold: null, createdHold: false };
  if (!frame || frame.busy || frame.pauseRequested || frame.guestPaused) {
    return { hold: null, createdHold: false };
  }
  let holdOwner;
  try { holdOwner = frame.begin(); } catch { return { hold: null, createdHold: false }; }
  hold = { frame, owner: holdOwner, prepare: null };
  frameLoop.nativeInputHold = hold;
  return { hold, createdHold: true };
}

/**
 * Release the input hold when the active media preparation settles. A later
 * request in the same callback owns the release, so only the newest task
 * releases the frame.
 * @param {any} frameLoop
 * @param {any} hold
 * @param {any} mediaTask
 * @param {() => void} releaseHold
 * @returns {void}
 */
export function attachNativeInputHoldRelease(frameLoop, hold, mediaTask, releaseHold) {
  hold.prepare = mediaTask;
  const done = () => {
    if (frameLoop.nativeInputHold !== hold || hold.prepare !== mediaTask) return;
    releaseHold();
  };
  Promise.resolve(mediaTask).then(done, done);
}

/**
 * Resolve the barrier seams a Pack-1 BGM preparation needs.
 * @param {any} c
 * @returns {{ frameLoop: any, queueLoad: any, owner: any, ownerRef: any } | null}
 */
export function nativeBgmPrepareSeam(c) {
  if (packIdOf(c) !== 1) return null;
  const frameLoop = frameLoopOf(c);
  if (typeof frameLoop !== 'function') return null;
  const queueLoad = c?.api?.queueNativeFrameLoad;
  const owner = laneOwner(c);
  if (typeof queueLoad !== 'function' || !owner
    || typeof owner.nativeBgmPrepareProgress !== 'function') return null;
  const ownerRef = nativeFrameLoadOwnerOf(c);
  if (!ownerRef) return null;
  return { frameLoop, queueLoad, owner, ownerRef };
}

/** PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c music branch 0x62b9c ->
 *  clipPlayMusic 0x65ef4 -> AudioBridge.playMusic (classes.dex 0x3bbd4)
 *  builds a new MediaPlayer and runs prepare 0x3bc84/start 0x3bc8a inside the
 *  guest's JNI call, so the callback that requested a new clip cannot finish
 *  before the clip starts. The browser clip prepares asynchronously: add this
 *  attempt's settlement to the owning frame's load barrier. A refused autoplay
 *  settles as a failed attempt (never a stall).
 *
 *  pack1GuestInput (S16-V01): a key/touch callback reaches PlayBgmSound from
 *  its own guest entry (nativeKeyHandleEvent 0x653d4 takes midas_mutex at
 *  0x653f8, runs handleCletEvent 0x6540c, unlocks only at 0x65418), not from
 *  timerCB 0x56874. Outside the timer callback this function opens the same
 *  busy frame: later key-up/input stays queued and the next Process/Render
  * @param {any} c
  * @param {any} token
  * @param {any} [prepareAtStart]
  * @param {any} [guestInput]
 *  waits for the preparation, as the native mutex does. */
export function queueNativeBgmPrepare(c, token, prepareAtStart = undefined, guestInput = false) {
  const seam = nativeBgmPrepareSeam(c);
  if (!seam) return null;
  const { frameLoop, queueLoad, owner, ownerRef } = seam;
  const timerBusy = frameLoop?.nativeTimer?.busy === true;
  const gate = openNativeInputHold(c, frameLoop, guestInput, timerBusy);
  const hold = gate.hold;
  if (!timerBusy && !hold) return null;
  const releaseHold = () => {
    if (!hold) return;
    if (frameLoop.nativeInputHold === hold) frameLoop.nativeInputHold = null;
    try { hold.frame.finish(hold.owner); } catch { /* expected: frame teardown */ }
  };
  const prepare = owner.nativeBgmPrepareProgress();
  // A clip that was already preparing when this callback started is replayed
  // by MC_mdaPlay 0x62b5c's live-handle branch, not prepared again.
  const before = prepareAtStart !== undefined
    ? prepareAtStart
    : (c?.state?.screen?.nativeFramePrepareAtStart ?? null);
  if (!prepare || prepare === before) {
    if (gate.createdHold) releaseHold();
    return null;
  }
  // S21-01: media is attempt-scoped. A retry retires the cancelled attempt
  // from the barrier; only the active preparation blocks the owning frame.
  // The logical media task follows the newest attempt, so an input hold
  // opened for a play() suspended across Hide releases when the replacement
  // settles (not when the abandoned promise eventually does, if ever).
  const task = queueLoad(ownerRef, token, prepare, { media: true });
  const nativeFrameLoad = c?.state?.screen?.nativeFrameLoad ?? null;
  const mediaTask = nativeFrameLoad?.activeMedia?.task ? nativeFrameLoad.activeMedia.task : prepare;
  if (hold) attachNativeInputHoldRelease(frameLoop, hold, mediaTask, releaseHold);
  return task;
}

/** Release an input callback's busy frame without a settlement. Browser
 *  suspension can leave a play() promise pending forever (the queued
 *  HideNotify cannot run behind the held frame); the native mutex has no
  * @param {any} c
 *  such state. Called only at a real app-hide boundary. */
export function releaseNativeInputHold(c) {
  const frameLoop = frameLoopOf(c);
  if (typeof frameLoop !== 'function' || !frameLoop) return false;
  const hold = frameLoop.nativeInputHold;
  if (!hold) return false;
  frameLoop.nativeInputHold = null;
  try { hold.frame.finish(hold.owner); } catch { /* expected: frame teardown */ }
  return true;
}
