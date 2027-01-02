// @ts-check
import { TOUCH_PRESS, createRoP3Stu } from '../resources/touch-layout.js';
import { ROP3_HUD_PAGE, ROP3_HUD_ACT_TO_KEY } from '../resources/hud-descriptor.js';

/** @type {any} act-to-key table (indexed by untyped runtime act codes). */
const HUD_ACT_TO_KEY = ROP3_HUD_ACT_TO_KEY;

/** The proven hit test for one in-room tap: bind a stu to T_D_IG, set page 0
 *  and press at (x,y). Returns {act, key, hit, zones, cursorMove} — `key` is
 *  the synthetic key `GameFrame_checkTouchPoint` would emit, `hit=false` means
 *  the tap falls through to the room cursor (Cursor_forTouchMove + key -5).
 *  `stu` may be an already-initialized runtime (the room's) or a decoded
 *  resource (this function wires it), matching the native single-owner rule. 
 * @param {any} stuOrDecoded
 * @param {any} x
 * @param {any} y
 * @param {any} arg1
 */
export function hudTapKey(stuOrDecoded, x, y, { event = TOUCH_PRESS } = {}) {
  let stu = stuOrDecoded;
  if (stu && typeof stu.onEvent === 'function' && typeof stu.page === 'function') {
    // already a live runtime (the room's); do NOT re-init or re-setPage — the
    // native single-owner rule says the room keeps T_D_IG page 0 attached.
  } else if (stu && Array.isArray(stu.pages)) {
    stu = createRoP3Stu();
    stu.initWithResource(stuOrDecoded);
    stu.setPage(ROP3_HUD_PAGE);
  } else {
    throw new TypeError('rop3 hud: hudTapKey needs a stu runtime or a decoded T_D_IG');
  }
  const act = stu.onEvent(event, x, y);
  const key = Object.prototype.hasOwnProperty.call(HUD_ACT_TO_KEY, act) ? HUD_ACT_TO_KEY[act] : null;
  const hit = act !== -1 && key !== null;
  const zones = hudZoneMapFromStu(stu);
  return {
    act,
    hit,
    key: hit ? key : (act === -1 ? -5 : null), // miss -> room cursor OK (-5); inert published act -> no key
    cursorMove: act === -1, // Cursor_forTouchMoveY/X runs before the -5 (room cursor model)
    zones,
  };
}

/**
 * @param {any} stu
 */
function hudZoneMapFromStu(stu) {
  try {
    const page = stu.page(ROP3_HUD_PAGE);
    return page.zones.map(/** @param {any} z */ (z) => Object.freeze({
      act: z.act,
      key: Object.prototype.hasOwnProperty.call(HUD_ACT_TO_KEY, z.act) ? HUD_ACT_TO_KEY[z.act] : null,
      x1: z.absX1, y1: z.absY1, x2: z.absX2, y2: z.absY2,
    }));
  } catch {
    return null;
  }
}
