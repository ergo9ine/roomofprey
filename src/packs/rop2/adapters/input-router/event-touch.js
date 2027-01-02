// @ts-check
/**
 * Pack-2 host input router — Event/dialogue touch ownership and frame heads.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { isPointInRoP2Zone } from '../../../../platform/classic/native-hud.js';
import { rop2TakeTouchPoint } from '../../presentation/ui/key-latch.js';
import { syncRop2ScenePaintRetry } from '../state.js';
import { mapRop2DialogueTapVerdict } from './dialogue.js';
import { readRop2Hud } from './shared.js';

/**
 * An EventMgr-owned tap on the frame that consumes it: the press only stored
 * the point (MainFrame_setTouchPoint @ 0x5be18) and EventMgr_Render's
 * EventMgr_checkTouchPoint @ 0x3fcb8 reads it at the head of the NEXT frame.
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
export function rop2EventOwnsTouch(c, snap) {
  if (!snap || snap.error) return false;
  if (snap.wait === 'select' || snap.wait === 'popup' || snap.selectRetiredThisFrame === true) return true;
  if (snap.wait === 'loader'
    && (snap.pendingLoader?.reason ?? c.rop2.session?.pendingLoader?.reason) === 'minigame-exit') {
    return false;
  }
  if (snap.wait === 'minigame') return false;
  if (snap.wait === 'credits' || snap.wait === 'gameover') {
    return rop2TerminalOwnsTouch(c, snap);
  }
  return snap.skipping === true || snap.wait !== null || (snap.queue?.length ?? 0) > 0;
}

/**
 * S17-R3-02: the terminal adapters stage the logical resolve one frame; the
 * painted retirement frame still belongs to EventMgr (game-over ids 3..9 are
 * the exception: LoadFrame_SetElementFunc installs MainFrame_Null).
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
export function rop2TerminalOwnsTouch(c, snap) {
  if (snap.wait === 'credits') {
    const status = c.state.session.host?.credits?.status?.();
    return status?.inputRetired === true;
  }
  if (snap.wait !== 'gameover') return false;
  const st = c.state.session.host?.gameover?.status?.();
  if (st?.inputRetired !== true) return false;
  const id = st?.endingId;
  return !(Number.isInteger(id) && id >= 3 && id <= 9);
}

/**
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<string>}
 */
export async function rop2EventTouchFrame(c, lx, ly) {
  const session = c.rop2.session;
  let snap;
  try { snap = session.snapshot(); } catch { return 'event:touch-stale'; }
  // The frame is no longer an EventMgr frame (the event ended between the
  // press and this frame): the point is spent.
  if (!rop2EventOwnsTouch(c, snap)) return 'event:touch-stale';
  if (snap.wait === 'select') {
    // The op64/65 SELECT BOX owns input: real row hit-test + two-tap confirm
    // + back zone through the select adapter.
    return `select:${c.state.session.host.select.handlePointer(lx, ly) ?? 'none'}`;
  }
  if (snap.wait === 'popup') return touchRop2EventPopup(c, snap, lx, ly);
  if (snap.skipping === true) return 'consume-skipping';
  return touchRop2EventOwner(c, snap, lx, ly);
}

/**
 * ACQUISITION popup: its own gate dismisses; the left '*' softkey stays
 * rejected while it owns input (EventMgr 0x37914).
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<string>}
 */
export async function touchRop2EventPopup(c, snap, lx, ly) {
  const hudEvent = readRop2EventHud(c);
  if (isPointInRoP2Zone(hudEvent.left, lx, ly)) return 'consume-left';
  const verdict = `popup:${c.state.session.host.acquisition.handlePointer(lx, ly) ?? 'none'}`;
  await c.rop2RepaintAfterTap();
  return verdict;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function readRop2EventHud(c) {
  const rop2Hud = readRop2Hud(c);
  return typeof rop2Hud.eventZonesOf === 'function'
    ? rop2Hud.eventZonesOf(c.canvas.width, c.canvas.height)
    : rop2Hud.eventZones;
}

/**
 * A queued-script frame (wait===null, funcQueue non-empty) still belongs to
 * the EventMgr owner (EventMgr_tickEvent @ 0x3fa3c returns BUSY).
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<string>}
 */
export async function touchRop2EventOwner(c, snap, lx, ly) {
  const hudEvent = readRop2EventHud(c);
  const eventOwned = snap.wait !== null || (snap.queue?.length ?? 0) > 0 || snap.selectRetiredThisFrame === true;
  if (!eventOwned) return 'consume-fade';
  if (isPointInRoP2Zone(hudEvent.right, lx, ly)) {
    // MainFrame_checkPointSoftKey2 @ 0x5bb80 posts '#' (0x23) — the same
    // EventMgr_KeyPressed arm the '#' phone key takes.
    return c.rop2MovieSkipArm(snap);
  }
  if (isPointInRoP2Zone(hudEvent.left, lx, ly)) return 'consume-left'; // '*' rejected under an event
  return touchRop2EventCenter(c, snap, lx, ly);
}

/**
 * OK tap outside both zones (-5 @ 0x39b74): advance ONE dialogue PAGE.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<string>}
 */
export async function touchRop2EventCenter(c, snap, lx, ly) {
  const session = c.rop2.session;
  if (snap.wait === 'dialogue') {
    // [p2-F5] F2 hunk: 'reveal' = the OK was swallowed by the typing.
    const verdict = mapRop2DialogueTapVerdict(c.rop2AdvanceDialogueTap());
    await c.rop2RepaintAfterTap();
    return verdict;
  }
  if (snap.dialogue?.fromSelect === true && snap.dialogue?.closed !== true) {
    const verdict = mapRop2DialogueTapVerdict(c.rop2.keyRetainedSelectBox?.({ afterProcess: true }));
    await c.rop2RepaintAfterTap();
    return verdict;
  }
  if (snap.wait === 'delay') {
    // EventMgr_KeyPressed @ 0x3d3f8-0x3d410 zeroes a running op10 delay.
    session.cutDelay();
    return 'cut-delay';
  }
  if (snap.wait === 'title') {
    // [S05-07] During the op48 title wait a tap off the softkeys posts OK (-5),
    // which does nothing in EventMgr_KeyPressed; record the refusal.
    c.rop2PublishWorldGate('banner');
    c.canvas.dataset.rop2WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-gated', reason: 'banner', mapId: session.mapId });
    c.canvas.dataset.rop2WorldVerb = 'refused:banner';
    return 'consume-gated:banner';
  }
  // Any other event wait (fade/camera/queued frame): the posted OK finds no
  // talk box, popup or delay — nothing changes; the pump drives the fade.
  return 'consume-fade';
}

/**
 * The pump's frame head: consume the pending EventMgr touch.
 * @param {any} c
 * @returns {void}
 */
export function rop2EventTouchFrameHead(c) {
  // S17-R3-04: QuikSave_Render @ 0x465e4 runs ProcessSave @ 0x465f0 BEFORE its
  // EventMgr_Render @ 0x4667c head consumes the parked point (@ 0x3fcb8), so a
  // collection-save point must survive this generic head.
  if (!c.state.session.gameStarted || c.state.mini.active || c.state.menu.active.isOpen()) return;
  if (c.state.qm.active?.open || c.state.save.worldSaveStep !== 0 || c.state.save.collSaveStep !== 0) return;
  if (c.rop2.menuLoading) return;
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return; }
  if (!rop2EventOwnsTouch(c, snap)) return;
  if (syncRop2ScenePaintRetry(c, snap)) return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  // S21-V02: timerCB @ 0x68c80 runs MainFrame_Process @ 0x5bf9c before
  // EventMgr_Render consumes pending touches @ 0x3fcb8.
  try { c.rop2.session?.preStepMainFrameForEventSlice?.(); } catch { /* expected: observation-only counter */ }
  void c.rop2EventTouchFrame(t.x, t.y)
    .then(/** @param {any} v */ (v) => {
      c.canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:${v}`;
      c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
    })
    .catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
}
