// @ts-check
export const ROP3_CLOCK_STRIP_ALARM_THRESHOLD = 1000;
/* Contexts whose frame the room does NOT own (EventMgr draws instead of
 *  GameFrame_Render @0x51e00, so drawTimer never runs): the port's seam
 *  mirrors that suppression. 'minigame' is NOT in the set — the @0x7dff4
 *  tail polls drawTimer(1) and the paint block sits ABOVE the arg gate. */
export const ROP3_CLOCK_STRIP_SUPPRESSED_WAITS = Object.freeze(['dialogue', 'select', 'popup']);

/* The READER for the strip (effect vs state lives HERE, not in the paint):
 *  follow the native selector — `game.rTimerOn` (frame+0x58) points the
 *  poll at the R clock whose paint gate is the loaded byte alone; the
 *  chapter clock paints only armed (limit != 0) with style != 0 (@0x5131c).
 *  `wait` adds the frame-owner suppression (dialogue/select/popup: no
 *  drawTimer runs — the minigame PLAY frame DOES paint, arg-gate above).
 *  Returns { visible, mode, remainingMs, alarm } — mode '0' room-idle /
 *  '1' mid-minigame, both derived, nothing stored. */
/**
 * @param {any} game
 * @param {any} wait
 */
export function rop3ClockStripRead(game, wait = null) {
  if (!game || typeof game !== 'object') throw new TypeError('rop3 clock strip: needs the VM game state');
  const selectorOn = game.rTimerOn === true;
  const cell = selectorOn ? game.rTimer : game.timer2;
  if (!cell || typeof cell !== 'object') throw new TypeError('rop3 clock strip: the selected clock cell is missing');
  let visible = cell.loaded === true && cell.limitMs > 0;
  if (!selectorOn) visible = visible && cell.style !== 0; // chapter paints on STYLE (frame+0x29)
  if (ROP3_CLOCK_STRIP_SUPPRESSED_WAITS.includes(wait)) visible = false;
  // Signed like the native paint path: the argument-1 puzzle clock defers
  // expiry (@0x7dfc0-@0x7dff4) and draws negative minutes/seconds.
  // The strip paints the FIRST sample's remaining (getCurRemainTime @0x500b0,
  // stored [sp,#0x78] @0x512e4): drop the stored second-sample gap the port
  // holds inside elapsedMs between polls, or the previous draw leaks 1 ms
  // into this frame (59899 instead of 59900).
  const gap = Number.isFinite(cell._pollGapMs) ? cell._pollGapMs : 0;
  const remainingMs = cell.limitMs - (cell.elapsedMs - gap);
  // the @0x51334 block's own test: tickTimeS*1000 > remain (64-bit, strict).
  // The alarm fires under a SILENT style-0 clock too (the block sits below
  // the paint gate, not behind it), and it is a STATE flag only: while a
  // popup is up (@0x7dfc8-@0x7dfd0) or the room frame is replaced, the poll
  // that CONSUMES it does not run.
  const alarm = cell.loaded === true && cell.limitMs > 0
    && Number.isInteger(game.tickTimeS) && game.tickTimeS !== -1
    && game.tickTimeS * ROP3_CLOCK_STRIP_ALARM_THRESHOLD > remainingMs;
  return Object.freeze({
    visible,
    mode: wait === 'minigame' ? 1 : 0,
    clock: selectorOn ? 'r' : 'chapter',
    remainingMs,
    alarm,
  });
}
