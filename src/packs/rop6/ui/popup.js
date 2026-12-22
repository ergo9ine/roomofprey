/** Pack-6 (회색도시 2) CommonPop popups (gap G1): form 3 state + taps.
 *
 * `ShowPopup_OnlyText @0x18f980` (47 callers) and its seven siblings share one
 * renderer (`CreateForm @0x18f7f0` builds form id 3, `movs r1,#3 @0x18f7f2`)
 * and one closer (`PressButton @0x18ead8`, `OnProc_BackButton @0x18e744`).
 * Every rect below is form 3's authored bytes (`blobs/gameui.png/1_2.bin`);
 * every transition cites its guest address. What stays unproven is REFUSED
 * BY NAME (see the record) and never crashes its caller.
 *
 * Taps land on the SPRITE members, not the `_pnlT*` twins: the binary carries
 * no twin handler (26 binds = 14 `_sg*` tap handlers + 7 OnDraws + 4
 * OnSpriteEnds + 1 OnProcess), nothing ever shows a button twin, and
 * `_pnlTOk` (-437,-105,865,297) swallows every button rect as a catch-all,
 * so binding it would misfire OK from dead space (record §5). Twins are
 * editor vestige: center-containment is asserted (pairing), but only
 * sprites are hit-tested.
 *
 * Cells come from form 3 (`1_2.bin`). Center-relative main-cluster
 * controls carry (0,0)-centered coordinates shifted by the host `origin`
 * while `ROP6_POPUP_ABSOLUTE` controls (dim backdrop, popup frame, X cancel,
 * cur-point pair, agree controls) stay anchored at screen coordinates via
 * `rop6PopupControlRect`. The point and medal cells `_sgPointBox`,
 * `_pnlPointNum`, `_sgMedalEff`, `_sgBronze`, `_sgSilver` and `_sgGold`
 * take only the origin x shift and keep their screen absolute y.
 *
 * Owned by P6-CA. Imports siblings, edits none. Browser-safe (no fs).
 */
import { rop6UiFormElements } from './binder.js';
import { PackError } from '../../../platform/primitives/errors.js';

/** Form 3 (`movs r1,#3` in `CreateForm @0x18f7f2`); blob `1_2.bin`. */
export const ROP6_POPUP_FORM_INDEX = 2;
export const ROP6_POPUP_FORM_ID = 3;

/** Button-mode short (`ShowButton` tbb `@0x18e304`, `cmp #4 / bhi`). */
export const ROP6_POPUP_SHORT = Object.freeze({
  OK: 0, YESNO: 1, RESTART: 2, AGREE: 3, POINT: 4,
});

/** Forced shorts: Restart `movs r2,#2 @0x18f8b6`, UseAgree `#3 @0x18f880`,
 *  LackPoint `movs r0,#4 @0x18e966`. Observed caller shorts: Point legs all
 *  pass 1, Medal passes 0, OnlyText passes 0 or 1 per caller (census §3). */
export const ROP6_POPUP_KIND_SHORT = Object.freeze({
  only: 0, small: 0, restart: 2, agree: 3, point: 1, medal: 0, shop: 4,
  withdraw: 0,
});

/** PressButton ids (`_sg*__OnAction @0x18eb70-@0x18ebce`) and the confirm bit
 *  (`rsbs r3,r1,#1` + `ite lo` clamp `@0x18ead8`: id<=1 ? 1-id : 0). */
export const ROP6_POPUP_BUTTONS = Object.freeze({
  ok: { id: 0, confirm: true },
  yes: { id: 0, confirm: true },
  restart: { id: 0, confirm: true },
  no: { id: 1, confirm: false },
  cancel: { id: 2, confirm: false },
  butcancel: { id: 2, confirm: false },
  buypoint: { id: 3, confirm: false },
  freepoint: { id: 4, confirm: false },
});

/** Mode -> sprite buttons (`ShowButton` cases `@0x18e31c/@0x18e33e/@0x18e378/
 *  @0x18e38a/@0x18e394`). Mode 4 always shows BuyPoint + Cancel
 *  (`@0x18e33e/@0x18e362`); `IsShowCPAButton @0x14f0f0` nonzero ADDS
 *  FreePoint (`@0x18e478`). */
export function rop6PopupModeButtons(short) {
  switch (short) {
    case 0: return ['ok'];
    case 1: return ['yes', 'no'];
    case 2: return ['restart'];
    case 3: return [];
    case 4: return ['buypoint', 'butcancel'];
    default: return [];
  }
}

/** Button -> form-3 sprite member (blob order; lookup member `+0xa4+i*4`). */
export const ROP6_POPUP_BUTTON_SPRITE = Object.freeze({
  ok: '_sgButOk',
  yes: '_sgButYes',
  no: '_sgButNo',
  restart: '_sgRestart',
  cancel: '_sgCancel',
  butcancel: '_sgButCancel',
  buypoint: '_sgButBuyPoint',
  freepoint: '_sgButFreePoint',
});

/** Fade step (`adds/subs #0xa`, clamp `[0..100]`, `_cusAfterProc__OnProcess
 *  @0x18de34`). */
export const ROP6_POPUP_FADE_STEP = 10;
export const ROP6_POPUP_FADE_MAX = 100;

const ROP6_POPUP_KINDS = Object.freeze([
  'only', 'small', 'restart', 'agree', 'point', 'medal', 'shop', 'withdraw',
]);

function fail(kind, message, detail) {
  throw new PackError('ROP6_POPUP', `rop6-popup:${kind}: ${message}`, { pack: 'rop6', kind, detail });
}

/**
 * Mount form 3: name -> absolute rect over the supplied parsed form.
 * `formBytes`/`infoBytes` are the raw `1_2.bin` / `0.bin` (binder inputs).
 * Pure: the caller owns loading (browser-safe, no fs here).
 */
export function mountRoP6Popup(form, formBytes, infoBytes) {
  if (!form || !Array.isArray(form.children)) fail('mount', 'a parsed form 3 is required', {});
  const els = rop6UiFormElements(formBytes, infoBytes, form);
  const cells = {};
  for (const el of els) {
    if (!el.name) continue;
    cells[el.name] = {
      x: el.rect.x, y: el.rect.y, w: el.rect.w, h: el.rect.h, offset: el.offset,
    };
  }
  return { formId: ROP6_POPUP_FORM_ID, cells };
}

function resolveSlot(value, id, resolveText, slot) {
  if (value !== undefined && value !== null) return String(value);
  if (id === undefined || id === null) return '';
  if (typeof resolveText !== 'function') {
    fail('text', `slot ${slot} needs text or resolveText(id)`, { slot, id });
  }
  const out = resolveText(id);
  return out === undefined || out === null ? '' : String(out);
}

/**
 * One-call popup constructor (G1 router API).
 * `mount` = `mountRoP6Popup(...)`; `kind` selects the wrapper's text slots
 * (A main / B small / C title) and forced short; `textId/titleId/smallId`
 * resolve through `resolveText` (host injects `getRoP6Text`). `short`
 * overrides the kind default (OnlyText callers pass 0 or 1; Point 1; Medal
 * 0). `hideCancel` = bool `[0x184]` (X shown iff false). `grade`/`point`/
 * `curPoint` default to absent (-1). `pointFree` adds the CPA FreePoint
 * leg of mode 4. `draw` = SmallText/WithDraw custom-draw callback.
 * `origin` = host form position added to cluster-relative controls (default 0,0;
 * `ROP6_POPUP_ABSOLUTE` controls stay anchored at screen coordinates).
 */
export function showRoP6Popup(opts = {}) {
  const { mount } = opts;
  if (!mount || !mount.cells || !mount.cells._sgPopBack) {
    fail('mount', 'showRoP6Popup needs mountRoP6Popup() cells', {});
  }
  const kind = opts.kind || 'only';
  if (!ROP6_POPUP_KINDS.includes(kind)) fail('kind', `unknown kind ${kind}`, { kind });
  const forced = ROP6_POPUP_KIND_SHORT[kind];
  const short = opts.short === undefined ? forced : opts.short;
  if (!Number.isInteger(short)) fail('short', `short must be an int, got ${opts.short}`, {});
  const hideCancel = opts.hideCancel === true;
  const main = resolveSlot(opts.text, opts.textId, opts.resolveText, 'main');
  const title = resolveSlot(opts.title, opts.titleId, opts.resolveText, 'title');
  const small = resolveSlot(opts.small, opts.smallId, opts.resolveText, 'small');
  const grade = opts.grade === undefined ? -1 : opts.grade;
  const point = opts.point === undefined ? -1 : opts.point;
  const curPoint = opts.curPoint === undefined ? -1 : opts.curPoint;
  const draw = opts.draw === undefined ? null : opts.draw;
  if (draw !== null && typeof draw !== 'function') fail('draw', 'draw must be a function', {});
  const origin = {
    x: opts.origin && Number.isInteger(opts.origin.x) ? opts.origin.x : 0,
    y: opts.origin && Number.isInteger(opts.origin.y) ? opts.origin.y : 0,
  };
  const state = {
    mount, kind, short, hideCancel, grade, point, curPoint, draw, origin,
    pointFree: opts.pointFree === true,
    texts: { main, small, title },
    // The device clears [0x1f2]/[0x1f3] when short==3 (`cmp r5,#3 @0x18e892`
    // + `bne @0x18e8a4` over the `movs r3,#0` stores `@0x18e8a6`), so agree
    // starts un-flipped however the caller pre-sets it; the opts are ignored.
    agree: { l: false, r: false },
    phase: 'opening',
    fade: 0,
    ageTicks: 0,
    pressed: 0,
    confirm: false,
    done: false,
  };
  state.buttons = visibleRoP6PopupButtons(state);
  state.hits = hitsRoP6Popup(state);
  state.visible = visibleRoP6PopupCells(state);
  return state;
}

/** Mode buttons + the X (`ShowButton @0x18e304`; X iff `[0x184]==0`,
 *  `SetState @0x18e70a`). CPA leg ADDS FreePoint between Buy and Cancel
 *  (`@0x18e478`; `IsShowCPAButton @0x14f0f0` via `pointFree`). */
export function visibleRoP6PopupButtons(state) {
  const out = [...rop6PopupModeButtons(state.short)];
  if (state.short === 4 && state.pointFree) out.splice(1, 0, 'freepoint');
  if (!state.hideCancel) out.push('cancel');
  return out;
}

/** Form-3 screen-absolute controls anchored independently of the centered cluster
 *  (`popupPaintOps` and `hitsRoP6Popup` skip host `origin` for these). */
export const ROP6_POPUP_ABSOLUTE = new Set([
  '_pnlBlack',
  '_sgPopBack', '_sgCancel', '_sgCurPoint', '_pnlCurPoint',
  '_sgAgreeShadow', '_sgLReadBut', '_sgRReadBut',
  '_sgLAgree', '_sgRAgree', '_sgLNAgree', '_sgRNAgree',
]);

/** Form-3 point and medal cells with center-relative x and screen absolute
 *  y. These cells take only the origin x shift in `rop6PopupControlRect`
 *  while every other cluster-relative cell keeps the full origin shift. */
const ROP6_POPUP_X_ONLY_ORIGIN = new Set([
  '_sgPointBox', '_pnlPointNum',
  '_sgMedalEff', '_sgBronze', '_sgSilver', '_sgGold',
]);

/** Resolve one popup control screen rect. `ROP6_POPUP_ABSOLUTE` cells stay
 *  unshifted and cluster-relative cells shift by `origin`. The cells in
 *  `ROP6_POPUP_X_ONLY_ORIGIN` shift only by origin x and keep their screen
 *  absolute y. */
export function rop6PopupControlRect(cells, name, origin) {
  const c = cells && cells[name];
  if (!c) return null;
  const abs = ROP6_POPUP_ABSOLUTE.has(name);
  const xOnly = ROP6_POPUP_X_ONLY_ORIGIN.has(name);
  const ox = !abs && origin && Number.isInteger(origin.x) ? origin.x : 0;
  const oy = !abs && !xOnly && origin && Number.isInteger(origin.y) ? origin.y : 0;
  return { x: c.x + ox, y: c.y + oy, w: c.w, h: c.h };
}

/** Hit list over SPRITE rects (record §5), form order: screen-absolute controls
 *  stay anchored while center-relative cluster controls take `state.origin`.
 *  Agree toggles and read buttons are always hittable in mode 3
 *  (shown by `ShowButton` case 3 `@0x18e394` + `PushAgreeBut @0x18ebd0`). */
export function hitsRoP6Popup(state) {
  const { cells } = state.mount;
  const hits = [];
  const push = (name, role, extra = {}) => {
    const r = rop6PopupControlRect(cells, name, state.origin);
    if (!r) return;
    hits.push({ name, ...r, role, ...extra });
  };
  for (const b of state.buttons) push(ROP6_POPUP_BUTTON_SPRITE[b], 'button', { button: b });
  if (state.short === 3) {
    // Toggle pairs are co-located; only the shown twin is hittable (the
    // device hit-test respects visibility — record §5).
    push(state.agree.l ? '_sgLAgree' : '_sgLNAgree', 'agree',
      { side: 'l', value: !state.agree.l });
    push(state.agree.r ? '_sgRAgree' : '_sgRNAgree', 'agree',
      { side: 'r', value: !state.agree.r });
    push('_sgLReadBut', 'read', { side: 'l' });
    push('_sgRReadBut', 'read', { side: 'r' });
  }
  return hits;
}

/** Visible art/text cells (`SetState(0) @0x18e58e-@0x18e65a` legs):
 *  back always; X iff !hideCancel; texts iff their slot is nonempty
 *  (SText iff B nonempty `@0x18e61c`; SQuest iff B && (draw || point!=-1);
 *  Text forced iff A || draw); medal eff iff grade != -1, grade sprite
 *  iff 0/1/2 (`ShowMedal @0x18e48c`); point box+num iff point!=-1
 *  (`ShowPoint @0x18e514` gate `adds #1; beq @0x18e518`; num leg
 *  `@0x18e608`; SQuest leg `@0x18e726`); cur-point iff curPoint!=-1
 *  (`ShowCurPoint @0x18e54c`-gate `@0x18e54e`). */
export function visibleRoP6PopupCells(state) {
  const vis = ['_sgPopBack'];
  if (!state.hideCancel) vis.push('_sgCancel');
  const { main, small, title } = state.texts;
  if (main || state.draw) vis.push('_pnlText');
  if (title) vis.push('_pnlTitleText');
  if (small) vis.push('_pnlSText');
  if (small && (state.draw || state.point !== -1)) vis.push('_pnlSQuest');
  if (state.grade !== -1) vis.push('_sgMedalEff');
  if (state.grade === 0) vis.push('_sgBronze');
  else if (state.grade === 1) vis.push('_sgSilver');
  else if (state.grade === 2) vis.push('_sgGold');
  if (state.point !== -1) vis.push('_sgPointBox', '_pnlPointNum');
  if (state.curPoint !== -1) vis.push('_sgCurPoint', '_pnlCurPoint');
  if (state.short === 3) {
    vis.push(
      '_sgAgreeShadow', '_sgLReadBut', '_sgRReadBut',
      state.agree.l ? '_sgLAgree' : '_sgLNAgree',
      state.agree.r ? '_sgRAgree' : '_sgRNAgree',
    );
  }
  for (const b of state.buttons) {
    if (b === 'cancel') continue;
    const spr = ROP6_POPUP_BUTTON_SPRITE[b];
    if (spr && !vis.includes(spr)) vis.push(spr);
  }
  return vis;
}

/** Advance the fade (`_cusAfterProc__OnProcess @0x18de34`): opening +10 to
 *  100 then shown; closing -10 to 0 then closed (callbacks fire via
 *  `closeRoP6Popup`). The sprite-end tick (`@0x18e7c2`) is keyed on the
 *  fade reaching its bound (record §7). Every nonclosed step advances
 *  `ageTicks` by one and the count stays independent of the fade so
 *  sprite entrance timing follows popup age rather than a host tick. */
export function stepRoP6Popup(state) {
  if (state.phase !== 'closed') state.ageTicks = (state.ageTicks ?? 0) + 1;
  if (state.phase === 'opening') {
    state.fade = Math.min(ROP6_POPUP_FADE_MAX, state.fade + ROP6_POPUP_FADE_STEP);
    if (state.fade >= ROP6_POPUP_FADE_MAX) state.phase = 'shown';
  } else if (state.phase === 'closing') {
    state.fade = Math.max(0, state.fade - ROP6_POPUP_FADE_STEP);
    if (state.fade <= 0) {
      state.phase = 'closed';
      state.done = true;
      state.visible = visibleRoP6PopupCells(state);
    }
  }
  return state;
}

function closeIntent(state) {
  return {
    type: 'rop6-popup-close', kind: state.kind, confirm: state.confirm, pressed: state.pressed,
  };
}

function beginClose(state, pressed, confirm) {
  state.pressed = pressed;
  state.confirm = confirm;
  if (state.phase !== 'closed') state.phase = 'closing';
  state.buttons = [];
  state.hits = [];
  // Keep the displayed cells through closing so button sprites can animate
  // their native closing frames while no buttons remain interactive.
}

/** Tap (device `OnAction` has no phase gate; taps live in opening+shown).
 *  Buttons close (`PressButton @0x18ead8`); agree toggles flip
 *  (`PushAgreeBut @0x18ebd0`, both-on auto-closes via `DoAgree @0x18eccc`);
 *  reads expose an intent (web content refused). Returns `{intent}` or
 *  `{intent: null}`; the close pair follows from `closeRoP6Popup`. */
export function tapRoP6Popup(state, x, y) {
  if (state.phase !== 'opening' && state.phase !== 'shown') return { intent: null };
  const hit = [...state.hits].reverse().find(
    (h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h,
  );
  if (!hit) return { intent: null };
  if (hit.role === 'agree') {
    state.agree[hit.side] = hit.value;
    state.visible = visibleRoP6PopupCells(state);
    state.hits = hitsRoP6Popup(state);
    const agreed = state.agree.l && state.agree.r;
    const intent = {
      type: 'rop6-popup-agree', side: hit.side, value: hit.value, agreed,
    };
    if (agreed) beginClose(state, 0, true);
    return { intent };
  }
  if (hit.role === 'read') {
    return { intent: { type: 'rop6-popup-read', side: hit.side } };
  }
  const spec = ROP6_POPUP_BUTTONS[hit.button];
  if (!spec) return { intent: null };
  beginClose(state, spec.id, spec.confirm);
  return {
    intent: {
      type: 'rop6-popup', kind: state.kind, button: hit.button,
      pressed: spec.id, confirm: spec.confirm,
    },
  };
}

/** Back button (`OnProc_BackButton @0x18e744`): mode 3 propagates (returns
 *  0); a non-shown popup swallows (returns 1); an X-carrying popup presses
 *  Cancel; otherwise the mode default (0 Ok, 1 No, 2 Restart, 4 Cancel).
 *  Shorts >4 take the `bhi @0x18e77e` leg `@0x18e7a6`: pressed stays
 *  `[0x1f0]` (fresh 0), confirm = (pressed<=1 ? 1-pressed : 0) via
 *  `rsbs`+`it lo`, then `SetState(2)` closes — no button is involved, so
 *  the intent labels none. */
export function backRoP6Popup(state) {
  if (state.short === 3) return { propagate: true, intent: null };
  if (state.phase !== 'shown') return { propagate: false, intent: null };
  let button = 'cancel';
  if (state.hideCancel) {
    if (state.short === 0) button = 'ok';
    else if (state.short === 1) button = 'no';
    else if (state.short === 2) button = 'restart';
    else if (state.short !== 4) {
      const pressed = state.pressed;
      const confirm = pressed <= 1 ? 1 - pressed : 0;
      beginClose(state, pressed, confirm === 1);
      return {
        propagate: false,
        intent: {
          type: 'rop6-popup', kind: state.kind, button: null, pressed,
          confirm: confirm === 1, via: 'back',
        },
      };
    }
  }
  const spec = ROP6_POPUP_BUTTONS[button];
  beginClose(state, spec.id, spec.confirm);
  return {
    propagate: false,
    intent: {
      type: 'rop6-popup', kind: state.kind, button, pressed: spec.id,
      confirm: spec.confirm, via: 'back',
    },
  };
}

/** Run the close to its end and emit the callback pair (`[0x220]` bool +
 *  `[0x224]` id fired by `_sgPopBack__OnSpriteEnd @0x18e7b4`). Ticks the
 *  fade like the device; safe to call on an open popup (no-op intent). */
export function closeRoP6Popup(state) {
  if (state.phase === 'closing' || state.phase === 'closed') {
    while (state.phase !== 'closed') stepRoP6Popup(state);
    return { intent: closeIntent(state) };
  }
  return { intent: null };
}
