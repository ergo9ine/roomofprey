// @ts-check
/** RoP4 select countdown: the clock of the choice box, `EventMgr::DrawSTimer 0x85a3c` of libroomofprey4.arm32.
 *
 *  The clock is the EventMgr STimer: +0x734 limit (ms), +0x738 base (the app clock when it last started), +0x73c the milliseconds it
 *  ran before that, +0x740 paused, +0x741 the variant byte. `SetSelect 0x874e4` arms it (STimerOn 0x80488 from 0x875c8 / 0x876f0:
 *  limit = seconds * 1000, base = now, variant = the stimMode byte of ops 106 / 107, 0 for 104 / 105, then STimerPause(0) 0x804b0)
 *  and pauses it at once (STimerPause(1) 0x875d4 / 0x876fc; run time := 0 0x875e0 / 0x87704). Only a highlighted bar starts it:
 *  DrawSelect 0x85f54 calls STimerPause(0) 0x86104 when the cursor is not -1 and the clock is paused (0x85f9c-0x85fb4). A box
 *  nobody touched shows its full limit, frozen, and never runs out; moving the highlight does not restart the clock (the release arm
 *  calls STimerPause only while the cursor stays -1, 0x865e4-0x865f0 / 0x86734-0x86748, which no bar can cause: Menu::SetCurSel
 *  0xab6fc accepts every collision frame of the bar components).
 *
 *  DrawSTimer runs once per frame from DrawSelect only (bl 0x85fc0, its sole caller), i.e. only while the choice box is up:
 *  - elapsed / remaining ms (0x85a54-0x85a74 paused, 0x85b3c-0x85b68 running), u32;
 *  - MM / SS / CC of the remaining time, all 0 once elapsed >= limit (`cmp r6,r3; movhs` 0x85a78-0x85a88);
 *  - drawn only in EvtPopup state 1 or 2 (0x85afc-0x85b0c) with the variant byte set (0x85b70-0x85b78): ops 106 / 107 with
 *    stimMode 1; ops 104 / 105 run the same clock without drawing it;
 *  - eight GrpMgr::DrawImageClip 0x9adb4 cells from the df2120 strip (getGbm 0x85bc4; 108 x 14, 12 columns: the digits 0..9, ':'
 *    = column 10 `mov ip,#0xa` 0x85cd0, '.' = column 11 `mov ip,#0xb` 0x85df0): MM tens / units, ':', SS tens / units, '.', CC tens /
 *    units (0x85c64, 0x85ccc, 0x85d18, 0x85d88, 0x85dec, 0x85e3c, 0x85ea0, 0x85f00); a digit advances one cell (strip width /
 *    12, 0x85be8-0x85bfc), a separator 7 px (`add r7,r7,#7` 0x85d2c / 0x85e58); anchored at (d2 - 0x1c + (d6 >> 1), d4 + 0x13) of
 *    the view struct [mgr+0x98] (0x85b84-0x85b98, u16);
 *  - the expiry: elapsed >= limit while the box waits for an answer (state 1, 0x85b10-0x85b28) -> SetSelectOkKey 0x85f10, the same
 *    answer an OK release gives the highlighted bar.
 *
 *  Pure: numbers in, numbers out. The box (src/game/rop4/select4.js) draws the cells and runs the expiry; nothing else paints a
 *  select clock.
 */

const u16 = /** @param {any} v */ (v) => v & 0xffff;
const s16 = /** @param {any} v */ (v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
const u32 = /** @param {any} v */ (v) => v >>> 0;

/** df2120 digit strip (GrpMgr::getGbm(df2120, 0) 0x85bc4): 12 columns of 9 px (digits 0..9, ':' = 10, '.' = 11), 14 px high. */
export const SEL_TIMER_STRIP = Object.freeze({ rec: 'df2120_0', child: 0, w: 108, h: 14, cols: 12 });
/** The ':' and '.' columns (`mov ip,#0xa` 0x85cd0, `mov ip,#0xb` 0x85df0). */
export const STIMER_COLON = 10;
export const STIMER_DOT = 11;
/** A separator advances 7 px (`add r7,r7,#7` 0x85d2c / 0x85e58). */
export const STIMER_SEP_STEP = 7;

/** Elapsed (r6) and remaining (r7) ms of the clock cells at `now` (0x85a54-0x85a74 paused, 0x85b3c-0x85b68 running). */
/** @param {{limit: any, base: any, acc: any, paused: any}} arg0 @param {any} now */
export function stimerRead4({ limit, base, acc, paused }, now) {
  if (paused) return { elapsed: u32(acc), remain: u32(limit - acc) };
  return { elapsed: u32(acc + (now - base)), remain: u32(base + limit - acc - now) };
}

/** MM / SS / CC of the remaining time; all 0 once elapsed >= limit (0x85a78-0x85af0). */
/** @param {{elapsed: any, remain: any}} arg0 @param {any} limit */
export function stimerFields4({ elapsed, remain }, limit) {
  if (!(elapsed < u32(limit))) return { mm: 0, ss: 0, cs: 0 };
  let ms = remain;
  ms -= 3600000 * Math.floor(ms / 3600000);
  const mm = Math.floor(ms / 60000);
  ms -= 60000 * mm;
  const ss = Math.floor(ms / 1000);
  ms -= 1000 * ss;
  return { mm, ss, cs: Math.floor(ms / 10) };
}

/** Drawn only in EvtPopup state 1 or 2 with the variant byte set (0x85afc-0x85b0c, 0x85b70-0x85b78). */
/** @param {any} state @param {any} variant */
export function stimerShown4(state, variant) {
  return (state === 1 || state === 2) && variant !== 0;
}

/** The expiry answer: elapsed >= limit while the box waits (state 1) (0x85b10-0x85b28 -> SetSelectOkKey 0x85f10). */
/** @param {{elapsed: any}} arg0 @param {any} limit @param {any} state */
export function stimerExpired4({ elapsed }, limit, state) {
  return elapsed >= u32(limit) && state === 1;
}

/** The eight cells { col, x, y } of MM:SS.CC at the view struct's anchor (0x85b84-0x85f00). */
/** @param {{mm: any, ss: any, cs: any}} arg0 @param {any} view @param {any} cellW */
export function stimerCells4({ mm, ss, cs }, view, cellW = Math.trunc(SEL_TIMER_STRIP.w / SEL_TIMER_STRIP.cols)) {
  const y = u16(view.s4 + 0x13);
  const cols = [Math.floor(mm / 10), mm % 10, STIMER_COLON, Math.floor(ss / 10), ss % 10, STIMER_DOT, Math.floor(cs / 10), cs % 10];
  const cells = [];
  let x = u16(view.s2 - 0x1c + (s16(view.s6) >> 1));
  for (let i = 0; i < cols.length; i += 1) {
    cells.push(Object.freeze({ col: cols[i], x, y }));
    x += (i === 2 || i === 5) ? STIMER_SEP_STEP : cellW;
  }
  return cells;
}
