// Inventory close-action dispatch for the play loop (Form 3 `cFormInven::CloseInven`).
//
// Native sequencing (@0x153fa8): the use leg reads the selected item's
// `SET_03` row `+0x08` event and calls `RunEventScript` (@0x1540fe-102);
// the pass-char leg reads `+0x0c` (@0x15407a) the same way, before the
// pass-char byte is stored. `RunEventScript` (@0x150ef6) skips `-1` and,
// for the ordinary (b3=0) call used here, adds the current map's
// `defOffset` (@0x150f0e) and queues the block through `FireScript` —
// so the host must pass the relative row id with `absolute=false` and
// never a pre-offset absolute id. The queued block runs on the next
// manager tick, after the host has finished equipping/passing, exactly
// as the native close tail (`SetCurSelItemSlotIdx` @0x154134) lands
// before the next `Proc`.
import { rop5InvenItemActionEventIds } from '../ui/inven.js';

export { rop5InvenItemActionEventIds };

/**
 * Whether the authoritative Item belt currently holds `itemIdx`.
 * @returns {boolean | null} `null` when no snapshot/slots lane is readable
 *   (unknown — the drawer result, built from that same snapshot at open,
 *   is then trusted), otherwise the belt membership verdict.
 */
export function rop5InvenItemHeld(rt, itemIdx) {
  try {
    const snap = typeof rt?.item?.snapshot === 'function' ? rt.item.snapshot() : null;
    if (!snap || !Array.isArray(snap.slots)) return null;
    return snap.slots.some((slot) => slot === itemIdx);
  } catch {
    return null;
  }
}

/**
 * Fire the `SET_03` close event for a drawer use/pass-char verdict.
 * Suppressed (never fired, never queued) when the item is the row-0
 * placeholder/no item (`itemIdx <= 0`), the row event is the `-1`
 * sentinel, the belt provably no longer holds the item, or the session
 * exposes no `runEventScript` lane. A session refusal is reported
 * through `rt.refuse` (mirroring the field-touch lane) and returned,
 * never thrown out of the touch handler and never retried — the
 * drawer close that produced this verdict happens exactly once.
 * @param {any} rt
 * @param {number} itemIdx
 * @param {'use' | 'pass-char'} kind
 * @param {{ tables?: any }} [opts]
 * @returns {{ fired: boolean, kind: string, itemIdx: number, eventId: number, reason?: string }}
 */
export function rop5FireInvenItemEvent(rt, itemIdx, kind, opts = {}) {
  const tables = opts && 'tables' in opts ? (opts.tables ?? null) : (rt?.tables ?? null);
  const events = rop5InvenItemActionEventIds(tables, itemIdx);
  const eventId = kind === 'pass-char' ? events.passEventId : events.useEventId;
  const suppressed = (reason) => Object.freeze({ fired: false, kind, itemIdx, eventId, reason });
  if (!Number.isInteger(itemIdx) || itemIdx <= 0) return suppressed('no-item');
  if (!Number.isInteger(eventId) || eventId < 0) return suppressed('no-event');
  if (rop5InvenItemHeld(rt, itemIdx) === false) return suppressed('not-held');
  if (typeof rt?.session?.runEventScript !== 'function') return suppressed('no-session');
  try {
    rt.session.runEventScript(eventId, false); // b3=0: session adds defOffset (@0x150f0e)
  } catch (err) {
    try { rt.refuse?.(`rop5-play-event:${String(err?.message ?? err)}`); } catch { /* expected: refusal lane unavailable in a headless host */ }
    return suppressed('refused');
  }
  return Object.freeze({ fired: true, kind, itemIdx, eventId });
}
