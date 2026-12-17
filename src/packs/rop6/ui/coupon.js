/** RoP6 (grey-city 2) coupon + recommend surfaces: EpisodeMenu's coupon
 * strip (form 28) and the Recommend form (form 37) with its text field and
 * submit, as the device draws and routes them.
 *
 * [p6-EB step 2]. NATIVE GROUND (guest libmyst2.original.4a6c17d3.arm32,
 * THUMB; every address re-read this step, nothing inherited):
 * - EpisodeMenu::Create fires StartNetwork(0x13) @0x189ee4 (task 19 =
 *   episode/status, GET) for cashPoint/coupon; [EP+0x288] feeds the count
 *   panel m_pnlDiscountCouponCnt__OnDraw @0x186b54 (ldr @0x186b5a) and the
 *   cash panel m_pnlCashPointArea__OnDraw @0x186b74 (ldr @0x186b7a), both
 *   drawn by UIHelper_DiscountCouponViewer::Draw @0x19f001.
 * - m_sgDiscountCoupon_UseBtn__OnAction @0x187551: guards ([+0x254]==0
 *   @0x187560, index bounds @0x187566-78, count>0 @0x187584, entry[0]==2
 *   @0x18758e) then StartNetwork(0x14) @0x187630 (task 20 =
 *   episode/applyDiscountCoupon) -> NetCB_UseDiscountCoupon @0x18b455
 *   (r2==0 + bounds + type==2 -> bl @0x18a1ec @0x18b486).
 * - m_sgDiscountCoupon_AddBtn__OnAction @0x186cf9: bl RecommendMenu::Create
 *   @0x1725e8 (@0x186cfa, no guards). MainMenu m_sgInviteBtn__OnAction
 *   @0x190229: [+0x2e8]==0 -> bl Create @0x1725e8 (@0x190230).
 * - RecommendMenu::Create @0x1725e8: singleton @0x1725f2-5fc, form id
 *   0x25 = 37 (movs r1,#0x25 @0x172604).
 * - m_sgRecommendedID_InputBtn__OnAction @0x17110d: focuses the text field
 *   [RM+0x148] (null -> exit @0x171144), clears [field+0x20].
 * - m_sgSendToServer_Act__OnAction @0x171791: empty buffer ([r1-0xc]==0
 *   @0x17179c-a2) -> skip @0x17184c (returns 1, no network); else
 *   StartNetwork(0x30) @0x171848 (task 48 = referral/submit) ->
 *   NetCB_SendRecommendID @0x171e19.
 * - ServerData::GetCouponUrl @0x14f2cd builds the verify URL: sprintf
 *   "%s%s" @0x7b0c08 <- base @0x7b0c10 + params fmt @0x7b0c50 (pool
 *   @0x14f378-82), into ServerData+0x8c (300 B, memset 0x12c @0x14f2de).
 * - ShopMenu::WebViewCB_CloseCouponPage @0x174201 closes the coupon
 *   webviews ([+0x234]/[+0x22c], clears [+0x4d0]).
 *
 * FORM GEOMETRY (shipped bytes, probe-eb-cells.mjs over 0.bin + 1_27.bin /
 * 1_36.bin; offsets + author rects pinned by tests/rop6-coupon.test.js):
 * - Form 28 twins are tapped in design coords. The USE twin is
 *   header-panel-relative on-device (author x<0); the port adds
 *   opts.panelOffset (default 0,0 = as-authored). The ADD twin and the
 *   count panel are absolute. The USE twin overlaps the static Continue
 *   entry twin as-authored (screens.js ROP6_EPISODE_ENTRY_RECTS) — the
 *   device's panel visibility disambiguates (the header shows one of
 *   NewStart/Continue/Unlock/Preview/CouponUse per episode state); the
 *   app checks entry twins first (existing behavior preserved) and the
 *   coupon tap documents the overlap. Header-transform ownership: the UI
 *   lane (screens.js), noted as a handoff in EB-console.md S7.
 * - Form 37 = fullscreen BG + centered popup + footer strip, ALL anchored
 *   [P6-UI-17]: `mountRoP6Recommend` runs `rop6AdjustFormTree` over
 *   `1_36.bin` (the OnResize -> Anchor2 writeback, summary.js) and takes
 *   every twin rect from that tree. The author frame stays in
 *   `ROP6_RECOMMEND_CELLS.rect` for audit; author +
 *   `ROP6_RECOMMEND_POPUP_ORIGIN` (640,384) is the pre-anchor
 *   approximation of the skin (author -513,-305 -> design 127,79) and
 *   drifts <=1px from the anchored store. The old raw `'absolute'` footer
 *   strip put the cash/coupon pills bottom-left at (419,617)/(304,617)
 *   instead of the anchored top-right (792,117)/(974,117). Twin z =
 *   reverse blob order (submit covers the input/submit seam at anchored
 *   x=989).
 *
 * Pure: no canvas, no DOM. The text field's editor is the host's DOM input
 * (the device uses the OS text field: textFieldChanged @0x34af8 /
 * textFieldDismissed @0x34b3c in the bridge .so); this module holds the
 * buffer ([RM+0x14c] mirror) and the submit gate. Paint is the app hunk's
 * stand-in fills (flagged there), like the backlog overlay precedent.
 */
import { parseRoP6Form } from './forms.js';
import { rop6UiFormElements } from './binder.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from './summary.js';

export const ROP6_COUPON_FORM = 28;
export const ROP6_RECOMMEND_FORM = 37;

/** Form-37 author-frame origin (design ~ author + origin; the convention the
 *  pre-anchor cells used). Kept for audit/callers — the mount resolves its
 *  runtime twins from `rop6AdjustFormTree` (exact anchored store) [P6-UI-17]. */
export const ROP6_RECOMMEND_POPUP_ORIGIN = Object.freeze({ x: 640, y: 384 });

/** Form-28 coupon cells: [name, blob offset, author rect, frame]. */
export const ROP6_COUPON_CELLS = Object.freeze([
  Object.freeze({ name: 'm_pnlTouch_DiscountCoupon_AddBtn', blob: 4368, rect: Object.freeze({ x: 13, y: 324, w: 188, h: 53 }), frame: 'absolute', role: 'add-touch' }),
  Object.freeze({ name: 'm_sgDiscountCoupon_AddBtn', blob: 3640, rect: Object.freeze({ x: 143, y: 318, w: 66, h: 66 }), frame: 'absolute', role: 'add-sprite' }),
  // sic: the shipped twin name is "UsnBtn", kept verbatim.
  Object.freeze({ name: 'm_pnlTouch_DiscountCoupon_UsnBtn', blob: 4208, rect: Object.freeze({ x: -135, y: 59, w: 277, h: 74 }), frame: 'header', role: 'use-touch' }),
  Object.freeze({ name: 'm_sgDiscountCoupon_UseBtn', blob: 2636, rect: Object.freeze({ x: -146, y: 23, w: 280, h: 101 }), frame: 'header', role: 'use-sprite' }),
  Object.freeze({ name: 'm_pnlDiscountCouponCnt', blob: 3572, rect: Object.freeze({ x: 61, y: 338, w: 88, h: 24 }), frame: 'absolute', role: 'count' }),
  Object.freeze({ name: 'm_pnlCashPointArea', blob: 3172, rect: Object.freeze({ x: -133, y: 338, w: 88, h: 24 }), frame: 'header', role: 'cash' }),
  Object.freeze({ name: 'm_pnlCashPointArea_OtherCase', blob: 3372, rect: Object.freeze({ x: -33, y: 338, w: 88, h: 24 }), frame: 'header', role: 'cash-other' }),
]);

/** Form-37 cells: [name, blob offset, authored rect, author frame, tap
 *  role]. `rect`/`frame` are cite-only (the pre-anchor blob values);
 *  `mountRoP6Recommend` resolves every runtime twin from
 *  `rop6AdjustFormTree` over `1_36.bin` [P6-UI-17]. */
export const ROP6_RECOMMEND_CELLS = Object.freeze([
  Object.freeze({ name: 'm_pnlBGArea', blob: 80, rect: Object.freeze({ x: 0, y: 0, w: 1281, h: 769 }), frame: 'absolute', role: 'bg' }),
  Object.freeze({ name: 'm_pnlTouch_Recommend_InputBtn', blob: 1784, rect: Object.freeze({ x: -149, y: -196, w: 500, h: 73 }), frame: 'popup', role: 'input-touch' }),
  Object.freeze({ name: 'm_sgRecommendedID_InputBtn', blob: 812, rect: Object.freeze({ x: 220, y: -201, w: 135, h: 84 }), frame: 'popup', role: 'input-sprite' }),
  Object.freeze({ name: 'm_pnlRecommendedID', blob: 744, rect: Object.freeze({ x: -131, y: -177, w: 330, h: 35 }), frame: 'popup', role: 'field' }),
  Object.freeze({ name: 'm_pnlTouch_SendToServerBtn', blob: 1816, rect: Object.freeze({ x: 350, y: -196, w: 125, h: 73 }), frame: 'popup', role: 'submit-touch' }),
  Object.freeze({ name: 'm_sgSendToServer_Act', blob: 980, rect: Object.freeze({ x: 345, y: -201, w: 135, h: 84 }), frame: 'popup', role: 'submit-act' }),
  Object.freeze({ name: 'm_sgSendToServer_NoAct', blob: 896, rect: Object.freeze({ x: 345, y: -201, w: 135, h: 84 }), frame: 'popup', role: 'submit-noact' }),
  Object.freeze({ name: 'm_pnlTouch_RecommendingID_CopyBtn', blob: 1848, rect: Object.freeze({ x: 350, y: -46, w: 124, h: 72 }), frame: 'popup', role: 'copy-touch' }),
  Object.freeze({ name: 'm_pnlTouch_SNS_Link0', blob: 1880, rect: Object.freeze({ x: -160, y: 92, w: 130, h: 130 }), frame: 'popup', role: 'sns0-touch' }),
  Object.freeze({ name: 'm_pnlTouch_SNS_Link1', blob: 1912, rect: Object.freeze({ x: -16, y: 92, w: 130, h: 130 }), frame: 'popup', role: 'sns1-touch' }),
  Object.freeze({ name: 'm_pnlTouch_SNS_Link2', blob: 1944, rect: Object.freeze({ x: 127, y: 92, w: 130, h: 130 }), frame: 'popup', role: 'sns2-touch' }),
  Object.freeze({ name: 'm_pnlTouch_CloseBtn', blob: 1720, rect: Object.freeze({ x: -523, y: -315, w: 123, h: 123 }), frame: 'popup', role: 'close-touch' }),
  Object.freeze({ name: 'm_pnlTouch_HelpBtn', blob: 1752, rect: Object.freeze({ x: 411, y: -295, w: 84, h: 83 }), frame: 'popup', role: 'help-touch' }),
  // Pre-anchor footer pins (the old 'absolute' twins): the anchored mount
  // lands them top-right at (974,117)/(792,117) with 0px drift [P6-UI-17].
  Object.freeze({ name: 'm_pnlDiscountCouponArea', blob: 596, rect: Object.freeze({ x: 304, y: 617, w: 39, h: 24 }), frame: 'absolute', role: 'coupon-area' }),
  Object.freeze({ name: 'm_pnlCashPointArea', blob: 480, rect: Object.freeze({ x: 419, y: 617, w: 103, h: 24 }), frame: 'absolute', role: 'cash-area' }),
]);

function inRect(rect, px, py) {
  return px >= rect.x && px < rect.x + rect.w && py >= rect.y && py < rect.y + rect.h;
}

function shiftRect(rect, dx, dy) {
  return { x: rect.x + dx, y: rect.y + dy, w: rect.w, h: rect.h };
}

function mountCells(cells, formBytes, infoBytes, formId, opts = {}) {
  let rawForm;
  try {
    rawForm = parseRoP6Form(formBytes, { formIndex: formId - 1 });
  } catch (err) {
    return { refusal: `rop6-coupon-bad-blob (form ${formId}: ${err?.message ?? err})` };
  }
  let form = rawForm;
  if (opts.adjusted) {
    try {
      // The form's own OnResize -> Anchor2 writeback (summary.js); keeps
      // every child rect at its runtime design position [P6-UI-17].
      form = rop6CloneFormAdjusted(rawForm, rop6AdjustFormTree(rawForm, formBytes));
    } catch (err) {
      return { refusal: `rop6-coupon-bad-anchor (form ${formId}: ${err?.message ?? err})` };
    }
  }
  let elements;
  try {
    elements = rop6UiFormElements(formBytes, infoBytes, form);
  } catch (err) {
    return { refusal: `rop6-coupon-bad-names (form ${formId}: ${err?.message ?? err})` };
  }
  const byName = new Map();
  for (const el of elements) byName.set(el.name, el);
  for (const c of cells) {
    if (!byName.has(c.name)) {
      return { refusal: `rop6-coupon-cell-absent:${c.name} (form ${formId} @${c.blob})` };
    }
  }
  return { form, elements, byName };
}

/**
 * Mount the EpisodeMenu coupon strip (form 28).
 *
 * @param {Uint8Array} formBytes28 — 1_27.bin bytes.
 * @param {Uint8Array} infoBytes — gameui 0.bin bytes (the name pool).
 * @param {object} [opts]
 * @param {number} [opts.count] — the [EP+0x288] coupon count (panel + Use
 *   guard; the port reads net sd.couponCount).
 * @param {number} [opts.selected] — the [EP+0x3b4] episode index (-1 none).
 * @param {number} [opts.indexCount] — the [0x3a8/0x3ac] vector length.
 * @param {number} [opts.entryType] — the selected entry's s16 type (2 = use).
 * @param {number} [opts.busy254] — the [EP+0x254] busy word (nonzero blocks).
 * @param {{x:number,y:number}} [opts.panelOffset] — the header-panel origin
 *   added to header-frame cells (default 0,0 = as-authored; the runtime
 *   transform is the screens.js lane's).
 *
 * Intents (the app host routes them): coupon-add {}, coupon-use {index},
 * coupon-use-empty {}, coupon-use-blocked {why}.
 */
export function mountRoP6CouponPanel(formBytes28, infoBytes, opts = {}) {
  const mounted = mountCells(ROP6_COUPON_CELLS, formBytes28, infoBytes, ROP6_COUPON_FORM);
  if (mounted.refusal) return mounted;
  const count = Number.isInteger(opts.count) ? opts.count : 0;
  const selected = Number.isInteger(opts.selected) ? opts.selected : -1;
  const indexCount = Number.isInteger(opts.indexCount) ? opts.indexCount : 0;
  const entryType = Number.isInteger(opts.entryType) ? opts.entryType : -1;
  const busy254 = opts.busy254 | 0;
  const panelOffset = {
    x: Number.isInteger(opts.panelOffset?.x) ? opts.panelOffset.x : 0,
    y: Number.isInteger(opts.panelOffset?.y) ? opts.panelOffset.y : 0,
  };
  const effective = (cell) => (
    cell.frame === 'header' ? shiftRect(cell.rect, panelOffset.x, panelOffset.y) : { ...cell.rect }
  );
  const twins = {};
  for (const c of ROP6_COUPON_CELLS) twins[c.role] = effective(c);

  /** One completed tap in design coords: coupon twins only (reverse blob
   *  order = z); anything else yields no coupon intent and the host falls
   *  through to the entry/row lanes. */
  function tap(x, y) {
    const px = Math.trunc(x);
    const py = Math.trunc(y);
    const ordered = [...ROP6_COUPON_CELLS]
      .filter((c) => c.role === 'add-touch' || c.role === 'use-touch')
      .sort((a, b) => b.blob - a.blob);
    for (const c of ordered) {
      if (!inRect(effective(c), px, py)) continue;
      if (c.role === 'add-touch') {
        return {
          hit: c.name,
          rect: effective(c),
          intents: [{
            type: 'coupon-add',
            cite: 'm_sgDiscountCoupon_AddBtn__OnAction @0x186cf9: bl RecommendMenu::Create @0x1725e8 @0x186cfa',
          }],
        };
      }
      // The UseBtn guard chain (@0x187551): busy, index bounds, count>0
      // (ble @0x187584 -> the @0x187636 legs), entry type 2 (@0x18758e).
      if (busy254 !== 0) {
        return { hit: c.name, rect: effective(c), intents: [{ type: 'coupon-use-blocked', why: 'busy254', cite: 'cbnz [EP+0x254] @0x187560' }] };
      }
      if (!(selected >= 0) || selected >= indexCount) {
        return { hit: c.name, rect: effective(c), intents: [{ type: 'coupon-use-blocked', why: 'index', cite: 'index bounds @0x187566-78' }] };
      }
      if (!(count > 0)) {
        return { hit: c.name, rect: effective(c), intents: [{ type: 'coupon-use-empty', cite: 'ble count @0x187584 -> @0x187636 legs' }] };
      }
      if (entryType !== 2) {
        return { hit: c.name, rect: effective(c), intents: [{ type: 'coupon-use-blocked', why: 'entry-type', cite: 'cmp entry,#2 @0x18758e' }] };
      }
      return {
        hit: c.name,
        rect: effective(c),
        intents: [{
          type: 'coupon-use',
          index: selected,
          cite: 'StartNetwork(0x14) @0x187630 -> NetCB_UseDiscountCoupon @0x18b455',
        }],
      };
    }
    return { hit: null, intents: [] };
  }

  return {
    formId: ROP6_COUPON_FORM,
    form: mounted.form,
    count,
    panelOffset: { ...panelOffset },
    twins,
    tap,
  };
}

/**
 * Mount the Recommend form (form 37) with its text field and submit.
 *
 * The mount runs `rop6AdjustFormTree` over `1_36.bin` (the OnResize ->
 * Anchor2 writeback) and derives EVERY twin rect from the adjusted tree
 * [P6-UI-17]: the cash/coupon pills resolve top-right at (792,117) /
 * (974,117), never the authored bottom-left (419,617) / (304,617).
 *
 * @param {Uint8Array} formBytes37 — 1_36.bin bytes.
 * @param {Uint8Array} infoBytes — gameui 0.bin bytes.
 * @param {object} [opts]
 * @param {string} [opts.id] — the initial [RM+0x14c] buffer text.
 *
 * Intents: recommend-focus {}, recommend-submit {id}, recommend-submit-empty
 * {}, recommend-copy {}, recommend-close {}, recommend-help {},
 * recommend-refused {name}. tap() tests the anchored twins in design coords,
 * reverse blob order (submit wins the input/submit seam).
 */
export function mountRoP6Recommend(formBytes37, infoBytes, opts = {}) {
  const mounted = mountCells(ROP6_RECOMMEND_CELLS, formBytes37, infoBytes, ROP6_RECOMMEND_FORM, { adjusted: true });
  if (mounted.refusal) return mounted;
  const field = { text: typeof opts.id === 'string' ? opts.id : '' };
  const rectOf = (cell) => ({ ...mounted.byName.get(cell.name).rect });
  const twins = {};
  for (const c of ROP6_RECOMMEND_CELLS) twins[c.role] = rectOf(c);

  function submit() {
    // The empty gate (@0x17179c-a2 -> @0x17184c skip, no StartNetwork).
    if (field.text.length === 0) {
      return { hit: 'm_pnlTouch_SendToServerBtn', rect: twins['submit-touch'], intents: [{ type: 'recommend-submit-empty', cite: 'empty buffer -> skip @0x17184c' }] };
    }
    return {
      hit: 'm_pnlTouch_SendToServerBtn',
      rect: twins['submit-touch'],
      intents: [{
        type: 'recommend-submit',
        id: field.text,
        task: 0x30,
        cite: 'StartNetwork(0x30) @0x171848 -> NetCB_SendRecommendID @0x171e19',
      }],
    };
  }

  function tap(x, y) {
    const px = Math.trunc(x);
    const py = Math.trunc(y);
    const ordered = [...ROP6_RECOMMEND_CELLS]
      .filter((c) => /-touch$/.test(c.role))
      .sort((a, b) => b.blob - a.blob);
    for (const c of ordered) {
      const rect = rectOf(c);
      if (!inRect(rect, px, py)) continue;
      switch (c.role) {
        case 'submit-touch':
          return submit();
        case 'input-touch':
          return { hit: c.name, rect, intents: [{ type: 'recommend-focus', cite: 'm_sgRecommendedID_InputBtn__OnAction @0x17110d ([RM+0x148], null -> @0x171144)' }] };
        case 'copy-touch':
          return { hit: c.name, rect, intents: [{ type: 'recommend-copy', cite: 'm_sgRecommendingID_CopyBtn twin (handler body unreversed; host copies the recommending ID)' }] };
        case 'close-touch':
          return { hit: c.name, rect, intents: [{ type: 'recommend-close', cite: 'm_sgCloseBtn twin (standard form close)' }] };
        case 'help-touch':
          return { hit: c.name, rect, intents: [{ type: 'recommend-help', cite: 'm_sgHelpBtn twin (help popup; host shows)' }] };
        case 'sns0-touch':
        case 'sns1-touch':
        case 'sns2-touch': {
          const name = `recommend-sns-link${c.role.charAt(3)}`;
          return { hit: c.name, rect, intents: [{ type: 'recommend-refused', name, cite: 'SNS/Kakao share lane: cKakaoAccessor @0x1cfd85 + KakaoCB_Succeeded @0x17189d (JNI/SDK, unservable offline)' }] };
        }
        default:
          return { hit: c.name, rect, intents: [] };
      }
    }
    return { hit: null, intents: [] };
  }

  return {
    formId: ROP6_RECOMMEND_FORM,
    form: mounted.form,
    field,
    twins,
    tap,
    /** Replace the [RM+0x14c] buffer (the host's DOM input is the editor;
     *  the device's OS field reports via textFieldChanged @0x34af8). */
    type(text) {
      field.text = typeof text === 'string' ? text : '';
      return { text: field.text, empty: field.text.length === 0 };
    },
    submit,
  };
}
