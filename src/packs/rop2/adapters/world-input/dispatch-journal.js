// @ts-check
/**
 * Pack-2 host world input — Post-dispatch drain journal and map-change finishing.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { rop2WorldNavStale, rop2ResetWorldNav } from './world-nav.js';

/**
 * @param {any} c
 * @returns {Promise<void>}
 */
export async function deliverRop2DrainIdlePickup(c) {
  const session = c.rop2.session;
  if (session.wait !== null || session.error || (session.funcQueue?.length ?? 0) > 0) return;
  const bag = session.game;
  if (!(bag?.pendingBagPickups?.length > 0) || (bag.itemSlots?.length ?? 0) >= 12) return;
  if (session.deliverPendingPickup?.() && session.wait !== null) {
    c.rop2PublishWaitState?.(session.snapshot());
    await Promise.resolve(c.rop2RepaintAfterTap?.());
  }
}

/**
 * The shared post-dispatch tail (op46 yield pump + map-mirror + repaint), the
 * keyboard OK mirror of handleRoP2WorldTap's dispatch block.
 *
 * S21-06: EventMgr_checkAndDoEvent @ 0x3f938 runs ONE initial
 * EventMgr_tickEvent @ 0x3f96c and installs EventMgr @ 0x3f980; the old
 * GameFrame_Render @ 0x45858 returns from Map_drawMap into its own UI tail and
 * never re-dispatches MainFrame_Render (GameFrame_Render @ 0x45850 ->
 * drawTimer @ 0x45880), so a cursor-tail dispatch (Cursor_drawCursor @ 0x31124
 * -> Cursor_doingOkKey @ 0x30dd4 -> OnEventMsgOkKey @ 0x3f9e8) leaves the new
 * owner's first Render for the NEXT timer callback. The port must not tick the
 * VM here: a public tick() steps MainFrame (@ 0x5bfb4) and charges 50 ms of play
 * time that no native frame ran. `destinationRender` covers the one
 * Process-phase owner swap (the '*' KeyProc arm dispatches synchronously at
 * at 0x44f94): that callback's Render IS EventMgr_Render, which services the wait
 * once — the same seam vm.js uses after a loader Process.
 * @param {any} c
 * @param {{ verbLabel: string, kind: any, trigger: any, eventId: any, mapBefore: number, effectsBefore: number, dispatched: any, okSeq?: number | null, destinationRender?: boolean }} args
 * @returns {Promise<void>}
 */
export async function rop2DrainWorldDispatch(c, args) {
  const { verbLabel, kind, trigger, eventId, mapBefore, effectsBefore, dispatched, okSeq = null, destinationRender = false } = args;
  const session = c.rop2.session;
  const d = c.canvas.dataset;
  if (destinationRender && dispatched === true) {
    // EventMgr_Render @ 0x3fb08 ticks the wait it inherited once in this
    // callback (EventMgr_tickEvent @ 0x3fa04); a rejected dispatch installs no
    // owner, so the old Render keeps the frame.
    try {
      if (session.skipping === true) c.rop2VmFn('tickSkipping').call(session);
      else c.rop2VmFn('tickNormal').call(session);
    } catch { /* expected: the render step never throws into the host */ }
  }
  // S21-13: a world dispatch that installs a dialogue/close-up arms the
  // synchronous-load gate before the host returns to input.
  try { c.rop2.noteDialogueArt?.(session.snapshot()); } catch { /* expected: art bookkeeping */ }
  try { c.rop2.primeFrameArt?.(); } catch { /* expected: art bookkeeping */ }
  const mapAfter = session.mapId;
  if (mapAfter !== mapBefore) {
    c.rop2.syncSceneFromVm();
    d.rop2Map = String(mapAfter);
  }
  d.rop2WorldVerb = verbLabel;
  d.rop2WorldDispatch = JSON.stringify({
    verb: verbLabel, kind, trigger, eventId,
    dispatched: dispatched === true,
    mapBefore, mapAfter,
    waitAfter: session.wait ?? null,
    effects: session.effects.slice(effectsBefore).map(/** @param {any} e */ (e) => e.type).slice(0, 24),
    okSeq,
  });
  c.state.world.pendingDispatch = (dispatched === true && mapAfter === mapBefore
    && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0))
    ? { verbLabel, kind, trigger, eventId, mapBefore, effectsBefore, okSeq }
    : null;
  if (!destinationRender) c.rop2.okDispatchRepainted = true;
  await Promise.resolve(c.rop2RepaintAfterTap?.());
  if (mapAfter !== mapBefore) rop2ResetWorldNav(c);
  await deliverRop2DrainIdlePickup(c);
}

/**
 * The pump runs a parked tap-dispatch chunk to completion (the player resolved
 * its last wait): re-publish rop2WorldDispatch with the FULL op journal.
 * @param {any} c
 * @returns {void}
 */
export function rop2FinishWorldDispatchJournal(c) {
  const pending = c.state.world.pendingDispatch;
  if (!pending) return;
  const session = c.rop2.session;
  if (session.error) { c.state.world.pendingDispatch = null; return; }
  if (session.mapId !== pending.mapBefore) {
    finishRop2WorldDispatchMapChange(c, pending, session);
    return;
  }
  if (session.wait !== null || (session.funcQueue?.length ?? 0) > 0) return;
  c.state.world.pendingDispatch = null;
  if (session.effects.length < pending.effectsBefore) return; // a load rebuilt the bank
  c.canvas.dataset.rop2WorldDispatch = JSON.stringify({
    verb: pending.verbLabel, kind: pending.kind, trigger: pending.trigger, eventId: pending.eventId,
    dispatched: true, mapBefore: pending.mapBefore, mapAfter: session.mapId,
    waitAfter: null, completed: true, okSeq: pending.okSeq ?? null,
    effects: session.effects.slice(pending.effectsBefore).map(/** @param {any} e */ (e) => e.type).slice(0, 48),
  });
}

/**
 * The parked chunk ended in op46 (e.g. a door whose transition waits out its
 * screen effect first): the dispatch DID change the room — close its journal
 * with the new map instead of dropping it.
 * @param {any} c
 * @param {any} pending
 * @param {any} session
 * @returns {void}
 */
export function finishRop2WorldDispatchMapChange(c, pending, session) {
  c.state.world.pendingDispatch = null;
  const rebuilt = session.effects.length < pending.effectsBefore;
  c.canvas.dataset.rop2WorldDispatch = JSON.stringify({
    verb: pending.verbLabel, kind: pending.kind, trigger: pending.trigger, eventId: pending.eventId,
    dispatched: true, mapBefore: pending.mapBefore, mapAfter: session.mapId,
    waitAfter: null, completed: true, okSeq: pending.okSeq ?? null,
    effects: session.effects.slice(rebuilt ? 0 : pending.effectsBefore).map(/** @param {any} e */ (e) => e.type).slice(0, 48),
  });
  if (rop2WorldNavStale(c)) rop2ResetWorldNav(c);
}
