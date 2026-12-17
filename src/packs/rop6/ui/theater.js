// RoP6 theater-mode UI (P6-TM, round 10 phase 2).
//
// Forms 43-56 via the existing forms/binder/hittest machinery (imported
// read-only). Form census (bytes/top/total/reg) from DT3 S1a, re-verified
// by tests/rop6-theater.test.js against the shipped blobs. Entry chain:
// hub theater twin -> code 50 theater/status -> MainMenu::__Disappear(7)
// @T+0x1e3aa8 -> TheaterMenuState -> StoryMenu form 43 (DT3 S1).
//
// Navigation: a runtime opener stack (push on forward navigate, pop on
// Cancel/Close) — the back map is a port choice (G13), not a device
// claim. P6-C36 (P6-B007): the five live item lists (43/44/48/49/54) are
// backed by ONE native scroll container (`ThUiHelper_SContainer`) and the
// anchored runtime tree; each container row is hit-tested in list-local
// coordinates and dispatched to its template twin (OnKeyPress_ItemList).
// The ScrollBtn twins move the window via SetAlignBaseValue_byItemIdx and
// the list value survives navigation through the per-class statics.
// P6-C37 (P6-B016): ScriptEditer (form 55) is a SceneEditer sub-form
// (__Init @0x23497e, HitTestImpl @0x230af4); the category/tab/default/Confirm
// model comes from theater-editor-schema.js (P6-B014); S.screen === 55 is kept
// as the port's marker for "ScriptEditer shown", for paint and the oracle.
// P6-C37 (P6-B018): parameter controls, the ParamSelecter (form 56) and the
// touch timing (Cancel on DOWN, hold repeat, 1-pump appear, 3-pump close)
// follow ScriptEditer/ParamSelecter in the THEATER guest; `back()` is the
// port's navigation verb, `backKey()` the native hardware key.

import { parseRoP6Form, ROP6_ID_HIDDEN } from './forms.js';
import { rop6UiFormElements, rop6UiElementName } from './binder.js';
import { formHitAt } from './hittest.js';
import { rop6ShownIdWord } from './screens.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from './summary.js';
import { applyRoP6Patch,
  resolveRoP6PatchPolicy } from '../core/patches/policy.js';
import {
  buildRoP6TheaterParamLists, buildRoP6TheaterStrings, roP6TheaterString,
  buildRoP6TheaterTextRule, roP6TheaterAtoi, decodeRoP6TheaterScript, roP6TheaterCheckText,
} from './theater-editor-schema.js';
import { buildTheaterLists, buildEd55Meta, buildPk56Meta,
  createInitialTheaterState, newScriptEditer } from './theater-setup.js';
import { installTheaterLists } from './theater-lists.js';
import { installTheaterScreens } from './theater-screens.js';
import { installTheaterEditor } from './theater-editor.js';
import { installTheaterPicker } from './theater-picker.js';

/** P6-UI-13: the host's DOM text mirror (`#rop6-thm-field`, created by the app)
 *  is the device keyboard. A MOUSE release on `만들기`/`검색` arrives with
 *  `text === undefined`; read the live field value instead of discarding the
 *  typed name. Headless/Node has no document -> null (empty confirm). */
function theaterDomFieldText() {
  try {
    const field = globalThis.document?.getElementById?.('rop6-thm-field');
    if (!field) return null;
    if (field.style && field.style.display === 'none') return null; // stale hidden mirror
    return String(field.value ?? '');
  } catch {
    /* expected: DOM may be absent in headless/Node */
    return null;
  }
}

function theaterPopupText(text) {
  if (text !== undefined && text !== null) return String(text);
  return theaterDomFieldText() ?? '';
}

function optPolicy(p) {
  if (!p) return null;
  if (typeof p.isEnabled === 'function') return p;
  if (p.patchPolicy || typeof p.patchMode === 'string') return resolveRoP6PatchPolicy(p);
  return null;
}

/** Live 54 bottom-bar twin for category `cat` (1 BG .. 7 Talk) in item-edit mode `mode`
 *  (__ChangeItemEditMode @0x231a3c cases + __BottomBar_Normal_Direction @0x231924). */
export function roP6TheaterBarTwinLive(cat, mode) {
  if (mode === 0) return cat !== 1; // BG twin Show(0) @0x231c1c
  if (mode === 1) return cat === 1; // twins 0x1e0..0x1f4 Show(0) @0x231cd6-0x231d12
  if (mode === 2) return false; // all seven Show(0) @0x231dc0-0x231e08
  return cat !== 1 && cat !== mode - 1; // modes 3..8: BG + the active twin hidden
}

/** GameUtil_UIHelper_DeltaFrame (THEATER): Init @0x1f23c8 -> @0x1f2398 (v = from; step = (to-from)/n when
 *  n > 1, else to-from), Update @0x1f23e4 (v += step, clamped at `to`). Readers store (int)(v + 0.5f):
 *  ScriptEditer [0x360] @0x229854-0x229858, ParamSelecter [0x20c] @0x22eef2-0x22eef6. */
export function roP6DeltaFrame(from, to, n) {
  const f = Math.fround;
  const d = f(to - from);
  return { v: f(from), to: f(to), step: n > 1 ? f(d / n) : d };
}
export function roP6DeltaFrameUpdate(df) {
  const f = Math.fround;
  const v = f(df.v + df.step);
  if (df.step > 0) df.v = v < df.to ? v : df.to;
  else if (df.step < 0) df.v = v > df.to ? v : df.to;
  else df.v = v;
  return Math.trunc(f(df.v + 0.5));
}

/** One-shot sprite lengths in guest pumps (sum(duration+1) of the slot data; the touch test re-derives them).
 *  Form 55 (1_54.bin): every twin-linked sprite's state 0 = 1 pump (830/37 Confirm, 831/9 Help, 830/44/60/67/85
 *  lines); m_sgBGSkin @84 state 2 (830/2) = 3. Form 56 (1_55.bin): m_sgLeftBtn @208 / m_sgRightBtn @292 /
 *  m_sgCloseBtn @376 state 0 = 1 and state 2 = 3; m_sgBGSkin @124 state 2 (829/2) = 3. */
export const ROP6_THEATER_EDITOR_ANIM = Object.freeze({ appear: 1, close: 3 });
export const ROP6_THEATER_PICKER_ANIM = Object.freeze({ appear: 1, hide: 3, close: 3 });

/** ParamSelecter paging: tap first-3 / first+3 (OnAction_ScrollBtn @0x22f31c/@0x22f32c); hold arms when the
 *  counter passes 5 (@0x22efd4), then first-3 / first+4 every tick (@0x22f03a / @0x22ef68). */
export const ROP6_THEATER_PICKER_PAGE = Object.freeze({ tap: 3, holdLeft: -3, holdRight: 4, arm: 5 });

/** UIHelper_ScrollContainer config ParamSelecter::OnConstruct writes after Init @0x22ea46: the row SE
 *  (container+0x28, literal 0x85f734) and the drag dead zone (container+0x38 = [0x1d8]). */
export const ROP6_THEATER_PICKER_SE = 'theater_scrollpage_common';
export const ROP6_THEATER_PICKER_DEADZONE = 10;

/** Theater Play transport controls (canonical hit rects for the play screen). */
export const ROP6_THEATER_PLAY_CONTROLS = Object.freeze({
  prev: Object.freeze({ x: 40, y: 700, w: 160, h: 56 }),
  pause: Object.freeze({ x: 220, y: 700, w: 160, h: 56 }),
  next: Object.freeze({ x: 400, y: 700, w: 160, h: 56 }),
  close: Object.freeze({ x: 1100, y: 700, w: 160, h: 56 }),
});

/** Form 51 spoiler limit keys (SET_28): none + episodes 1..6 (7 levels). */
export const ROP6_THEATER_SPOILER_KEYS = Object.freeze([
  'spoiler_limit_type_none',
  'spoiler_limit_type_ep1',
  'spoiler_limit_type_ep2',
  'spoiler_limit_type_ep3',
  'spoiler_limit_type_ep4',
  'spoiler_limit_type_ep5',
  'spoiler_limit_type_ep6',
]);

/** Virtual confirm CTA of Form 56 (the native picker auto-confirms on a card
 *  release; the audit requires an explicit confirm/cancel affordance). Sits in
 *  the list's top band (above the card row, clear of the mouth toggle). */
export function rop6TheaterPickerConfirmRect(m) {
  const list = m?.elements?.find?.((e) => e.name === 'm_pnlListArea')?.rect;
  if (!list) return null;
  return { x: list.x + list.w - 168, y: list.y + 4, w: 160, h: 40 };
}

// The 14 theater forms (DT3 S1a: id/class/Create/ShowForm/blob/census).
export const ROP6_THEATER_FORMS = Object.freeze([
  { id: 43, cls: 'StoryMenu', blob: '1_42', create: 0x239998, show: 0x23993c, bytes: 5716, top: 6, total: 145, reg: 88, role: 'my-story list' },
  { id: 44, cls: 'SceneMenu', blob: '1_43', create: 0x22dd54, show: 0x22dcf8, bytes: 5508, top: 6, total: 140, reg: 87, role: 'my-scene list' },
  { id: 45, cls: 'StorageMenu', blob: '1_44', create: 0x227cb8, show: 0x22746c, bytes: 5616, top: 7, total: 143, reg: 88, role: 'my-box storage' },
  { id: 46, cls: 'BoardMenu', blob: '1_45', create: 0x2084a4, show: 0x208448, bytes: 4888, top: 14, total: 122, reg: 72, role: 'board' },
  { id: 47, cls: 'OtherMenu', blob: '1_46', create: 0x20afa8, show: 0x20af4c, bytes: 2592, top: 9, total: 65, reg: 34, role: 'links' },
  { id: 48, cls: 'SceneInStoryMenu', blob: '1_47', create: 0x2206f4, show: 0x220698, bytes: 5784, top: 6, total: 147, reg: 91, role: 'story scenes' },
  { id: 49, cls: 'SceneListEditMenu', blob: '1_48', create: 0x20c9d4, show: 0x20c978, bytes: 2444, top: 5, total: 63, reg: 40, role: 'link picker' },
  { id: 50, cls: 'NameEditPopup', blob: '1_49', create: 0x22302c, show: 0x222fd0, bytes: 972, top: 13, total: 24, reg: 16, role: 'text input' },
  { id: 51, cls: 'UploadPopup', blob: '1_50', create: 0x22469c, show: 0x224178, bytes: 2112, top: 27, total: 53, reg: 38, role: 'upload form' },
  { id: 52, cls: 'DeclarePopup', blob: '1_51', create: 0x2222d0, show: 0x222274, bytes: 1176, top: 17, total: 30, reg: 22, role: 'report abuse' },
  { id: 53, cls: 'BoardItemDetail', blob: '1_52', create: 0x20ddb0, show: 0x20dd54, bytes: 1760, top: 22, total: 44, reg: 32, role: 'post detail' },
  { id: 54, cls: 'SceneEditer', blob: '1_53', create: 0x2361d8, show: 0x23617c, bytes: 6120, top: 6, total: 156, reg: 104, role: 'script lines' },
  { id: 55, cls: 'ScriptEditer', blob: '1_54', create: 0x22ae40, show: 'CreateForm@0x22ad64', bytes: 8844, top: 9, total: 223, reg: 153, role: 'param editor' },
  { id: 56, cls: 'ParamSelecter', blob: '1_55', create: 0x230840, show: 0x22ff0c, bytes: 6288, top: 13, total: 157, reg: 39, role: 'value picker' },
]);

/** Hub theater twin rect (form 25 m_pnlTouch_MistTheaterBtn @3708 twin,
 *  ANCHORED — [p6-VPF] F1: authored (25,396,551,99) al=0x80 right-anchors
 *  to (704,396,551,99) via the base OnResize cascade @0x243f9c; the hub
 *  routes taps there, so the precedence rect follows). */
export const ROP6_THEATER_HUB_TWIN = Object.freeze({ x: 704, y: 396, w: 551, h: 99 });

// ---------------------------------------------------------------------------
// P6-C36 / P6-B007: the native theater list model.
//
// All five live theater lists (43 StoryMenu, 44 SceneMenu, 48 SceneInStoryMenu,
// 49 SceneListEditMenu, 54 SceneEditer) are backed by ONE scroll container
// class, `ThUiHelper_SContainer`, in the THEATER guest build. The port used to
// stamp the single authored row template and hit-test the blob geometry, so
// only row 0 answered and the list could not scroll. This section ports the
// container (below) and the per-form composition/geometry/menu dispatch
// (inside `mountRoP6Theater`).
//
// Native cites (THEATER `libmyst2.theater.5579f076.arm32`, THUMB):
//   ctor 0x208d49, Init 0x20973c, SetCurrentValue 0x208fa4,
//   __GetAlignBaseValue 0x208de8, GetItemPos 0x208f68, GetItemSize 0x208f48,
//   __SetMaxValue 0x2091f0, UpdateTotalSize 0x209248, ClearItemSizeList
//   0x2092a4, AddItemSize 0x209c60, SetFirstItem 0x2091c4,
//   SetAlignBaseValue_byItemIdx 0x2093c0, Update 0x2093a4, IsScrolling
//   0x2093dc, __ItemAlignProc 0x209154, __FlickMoveProc 0x209320,
//   __InputProc_TouchDown 0x208e68, __InputProc_TouchUp 0x208e98,
//   __InputProc_TouchMove 0x209080, __InputProc_TouchFlick 0x208f08,
//   __SetFlickTargetValue 0x208eb4.
// ---------------------------------------------------------------------------

/** `vcvt.s32.f32` (round toward zero; NaN -> 0, saturating). */
function roP6TheaterVcvtS32(v) {
  if (Number.isNaN(v)) return 0;
  if (v >= 2147483647) return 2147483647;
  if (v <= -2147483648) return -2147483648;
  return Math.trunc(v);
}

/** One `UIHelper_VScrollBarBase` (the `ThUiHelper_VSBar1` each list menu owns;
 *  P6-B011 mfix A-02). Ports the field map and the methods one-to-one:
 *  ctor @0x1f2610 (cur/max/page/len/maxPos/pos 0, min length [+0x20] = 1),
 *  SetPageLength @0x1f2708, SetMaxValue @0x1f2738, SetCurValue @0x1f2768,
 *  __CalculateThumbLength @0x1f2654, __CalculateThumbMaxPos @0x1f2644 and
 *  __CalculateThumbCurPos @0x1f26a4 (f32 math, the VMLA product rounded
 *  before the add, vcvt.s32 truncation). `track` = Body.h (VSBar1::Init
 *  @0x208cb4 stores body[+0x28] at [+0x18]). `shown` mirrors the frame
 *  `m_pnlScrollbar` (Show via vtbl+0x5c); the thumb panel is the frame's
 *  SIBLING and VSBar1::Draw @0x208870 fills it whenever enable [+0x2c] is set,
 *  so a list that shrinks to fit keeps drawing the last thumb length at
 *  pos 0 until the menu instance is rebuilt (native quirk, reproduced). */
export function createRoP6TheaterScrollBar({ track = 0, patchPolicy = null, patchMode = undefined } = {}) {
  const policy = optPolicy({ patchPolicy, patchMode });
  const f = Math.fround;
  const s = {
    cur: 0, // +0x08
    max: 0, // +0x0c
    page: 0, // +0x10
    shown: true, // the frame panel (blob id word 0x1 = shown until hidden)
    track: track | 0, // +0x18
    len: 0, // +0x1c
    minLen: 1, // +0x20
    maxPos: 0, // +0x24
    pos: 0, // +0x28
  };

  function hideFit() {
    s.shown = false;
    if ((s.len !== 0 || s.pos !== 0 || s.maxPos !== 0)
      && applyRoP6Patch(policy, 'ROP6-B22', 'theater.scrollBarZeroOnFit', { max: s.max, page: s.page, prevLen: s.len })) {
      s.len = 0;
      s.pos = 0;
      s.maxPos = 0;
    }
  }

  // __CalculateThumbMaxPos @0x1f2644: max(0, track - len).
  function calcMaxPos() {
    s.maxPos = Math.max(0, s.track - s.len);
  }

  // __CalculateThumbLength @0x1f2654.
  function calcLength() {
    if (!(s.page < s.max)) {
      s.len = s.track;
    } else {
      const len = roP6TheaterVcvtS32(f(0.5 + f(f(s.track) * f(f(s.page) / f(s.max)))));
      s.len = Math.max(len, s.minLen);
    }
    calcMaxPos();
  }

  // __CalculateThumbCurPos @0x1f26a4: r = cur / (max - page) clamped to
  // [0, 1] (a NaN ratio passes both compares), pos = trunc(0.5 + r * maxPos).
  function calcCurPos() {
    let r = f(f(s.cur) / f(s.max - s.page));
    if (r < 0) r = 0;
    else if (r > 1) r = 1;
    s.pos = roP6TheaterVcvtS32(f(0.5 + f(r * f(s.maxPos))));
  }

  // SetPageLength @0x1f2708: page >= max hides the frame (and zeroes thumb under ROP6-B22).
  function setPageLength(p) {
    s.page = p | 0;
    if (!(s.page < s.max)) { hideFit(); return; }
    calcLength();
    calcCurPos();
    s.shown = true;
  }

  // SetMaxValue @0x1f2738: max <= page hides the frame (and zeroes thumb under ROP6-B22).
  function setMaxValue(m) {
    s.max = m | 0;
    if (!(s.max > s.page)) { hideFit(); return; }
    calcLength();
    calcCurPos();
    s.shown = true;
  }

  // SetCurValue @0x1f2768: clamp to [0, max], then always the position.
  function setCurValue(v) {
    const c = v | 0;
    s.cur = c < 0 ? 0 : (c >= s.max ? s.max : c);
    calcCurPos();
  }

  return { state: s, setPageLength, setMaxValue, setCurValue };
}

/** One `ThUiHelper_SContainer` (vertical; all theater lists set gap 0).
 *  Ports the field map and every method one-to-one; integer math throughout.
 *  The doc comment above carries the address for each method. `barTrack`
 *  (> 0) attaches the menu's VSBar1 (`[+0x38]`): Init @0x20973c calls its
 *  SetPageLength(viewport), __SetMaxValue @0x209226-0x20922e its
 *  SetMaxValue(span) before the SetCurrentValue, and SetCurrentValue
 *  @0x20903e-0x209048 its SetCurValue(value) on every call. */
function containerStarts(s) {
  const half = s.gap >> 1;
  const out = [0];
  for (let i = 0; i < s.sizes.length; i += 1) out.push(out[i] + s.sizes[i] + half);
  return out;
}

function containerUpdateVisibleLast(s, st, value, n, policy) {
  if (s.first + 1 < n) {
    const limit = value + s.viewport;
    let j = s.first + 1;
    let found = -1;
    while (j < n && st[j] <= limit) { found = j; j += 1; }
    if (found >= 0) { s.last = found; return; }
    if (s.last !== s.first
      && applyRoP6Patch(policy, 'ROP6-B22', 'theater.containerLastSmallList', { n, first: s.first, prevLast: s.last })) {
      s.last = s.first;
    }
    return;
  }
  const nextLast = n > 0 ? Math.max(s.first, Math.min(n - 1, s.first)) : -1;
  if (s.last !== nextLast
    && applyRoP6Patch(policy, 'ROP6-B22', 'theater.containerLastSmallList', { n, first: s.first, prevLast: s.last, nextLast })) {
    s.last = nextLast;
  }
}

function containerAlignBase(s, v) {
  const n = s.sizes.length;
  if (n <= 0) return 0;
  const half = s.gap >> 1;
  if (v + (s.sizes[n - 1] >> 2) >= s.max) return s.max;
  const st = containerStarts(s);
  for (let i = 0; i < n; i += 1) {
    if (v >= st[i] && v < st[i + 1]) {
      const thresh = st[i] + ((s.sizes[i] + half) >> 1);
      return v > thresh ? st[i + 1] : st[i];
    }
  }
  return 0;
}

function containerItemPos(s, i) {
  if (i < 0) return 0;
  const m = Math.min(i, s.sizes.length);
  let sum = 0;
  for (let k = 0; k < m; k += 1) sum += s.sizes[k] + s.gap;
  return Math.min(sum, s.max);
}

function containerStepTo(s, target, speed) {
  const d = target - s.value;
  if (d === 0) return s.value;
  const mag = Math.trunc(Math.fround(0.5 + Math.fround(((Math.abs(d) >> 2) + 4) * speed)));
  const step = mag < 1 ? 1 : mag;
  return d > 0 ? Math.min(s.value + step, target) : Math.max(s.value - step, target);
}

function createContainerState(viewport, gap) {
  return {
    viewport: viewport | 0, gap: gap | 0, sizes: [], total: 0, pitch: 0,
    max: 0, value: 0, first: 0, last: 0, offset: 0, latched: false,
    dragging: false, flicking: false, flickDiv: 10, flickTarget: 0,
    deadzone: 0, lastX: 0, lastY: 0, alignOn: true, alignTarget: 0,
    speedFlick: 1, speedAlign: 1,
  };
}

export function createRoP6TheaterContainer({ viewport, gap = 0, barTrack = 0, patchPolicy = null, patchMode = undefined } = {}) {
  const policy = optPolicy({ patchPolicy, patchMode });
  const s = createContainerState(viewport, gap);
  let bar = null;
  function newBar() {
    bar = barTrack > 0 ? createRoP6TheaterScrollBar({ track: barTrack, patchPolicy: policy }) : null;
    if (bar) bar.setPageLength(s.viewport);
    return bar;
  }
  function alignBase(v) { return containerAlignBase(s, v); }
  function itemPos(i) { return containerItemPos(s, i); }
  function itemSize(i) { return (i < 0 || i >= s.sizes.length) ? 0 : s.sizes[i]; }
  function setCurrentValue(v, notify, resetAlign) {
    const value = v < 0 ? 0 : Math.min(v, s.max);
    s.value = value;
    const n = s.sizes.length;
    const st = containerStarts(s);
    for (let i = 0; i < n; i += 1) {
      if (value >= st[i] && value < st[i + 1]) { s.first = i; s.offset = st[i] - value; break; }
    }
    containerUpdateVisibleLast(s, st, value, n, policy);
    if (bar) bar.setCurValue(value);
    if (resetAlign) { s.flicking = false; s.alignTarget = value; }
    return notify;
  }
  function setMaxValue() {
    const n = s.sizes.length;
    s.pitch = n > 0 ? Math.trunc((s.gap * (n - 1) + s.total) / n) : 0;
    s.max = s.total > s.viewport ? s.total - s.viewport : 0;
    if (bar) bar.setMaxValue(n > 0 ? s.gap * (n - 1) + s.total : s.total);
    setCurrentValue(s.value, false, false);
    s.alignTarget = alignBase(s.value);
  }
  function clear() { s.sizes = []; s.total = 0; setMaxValue(); }
  function updateTotal() {
    let total = 0;
    for (const sz of s.sizes) total += sz;
    s.total = total;
    setMaxValue();
  }
  function add(size, notify = false) { s.sizes.push(size); if (notify) { s.total += size; setMaxValue(); } }
  function setSizes(list) { clear(); for (const sz of list) add(sz, false); updateTotal(); }
  function setAlignBaseValueByItemIdx(i) { s.flicking = false; s.alignTarget = alignBase(itemPos(i)); }
  function setFirstItem(i) {
    setCurrentValue(itemPos(i), false, false);
    s.flicking = false; s.flickTarget = s.value; s.alignTarget = alignBase(s.value);
  }
  function update() {
    if (s.latched) return;
    if (s.flicking) {
      if (s.value === s.flickTarget) { s.flicking = false; if (s.alignOn) s.alignTarget = alignBase(s.value); return; }
      setCurrentValue(containerStepTo(s, s.flickTarget, s.speedFlick), true, false);
    } else if (s.alignOn && s.value !== s.alignTarget) {
      setCurrentValue(containerStepTo(s, s.alignTarget, s.speedAlign), true, false);
    }
  }
  function isScrolling() { return s.dragging || s.flicking || (s.alignOn && s.value !== s.alignTarget); }
  function touchDown(x, y) { s.latched = true; s.flicking = false; s.lastX = x | 0; s.lastY = y | 0; }
  function touchUp() { s.latched = false; s.dragging = false; if (s.alignOn && !s.flicking) s.alignTarget = alignBase(s.value); }
  function touchMove(x, y) {
    if (!s.latched) return;
    let d = (y | 0) - s.lastY;
    if (!s.dragging) {
      if (Math.abs(d) < s.deadzone) return;
      s.dragging = true;
      if (d > 0) d -= s.deadzone; else d += s.deadzone;
    }
    setCurrentValue(s.value - d, true, false);
    s.lastX = x | 0; s.lastY = y | 0;
  }
  function touchFlick(dir, speed) {
    if (!s.latched) return;
    const n = Math.trunc((speed | 0) / s.flickDiv);
    if (dir === 0 || n <= 0) { s.flicking = false; return; }
    const target = alignBase(dir > 0 ? s.value + n * s.pitch : s.value - n * s.pitch);
    s.flickTarget = target; s.flicking = target !== s.value;
  }
  newBar();
  return {
    state: s, get bar() { return bar; }, newBar, count: () => s.sizes.length,
    clear, add, updateTotal, setSizes, setMaxValue, setCurrentValue,
    itemPos, itemSize, alignBase, setAlignBaseValueByItemIdx, setFirstItem,
    update, isScrolling, touchDown, touchUp, touchMove, touchFlick,
  };
}

/** Per-form list composition (native table §1.3 of the P6-B007 design).
 *  `base` = row template for every kind except 54's `talk`; `header` = the
 *  real-child header name (48/49) or null; `walkFrom` = the first container
 *  index the touch proc tests; `editable` = false for 49 (no edit mode);
 *  `backup` = where the scroll value is stored on leave ('close' 43/44/48,
 *  'play' 54, 'none' 49); `playGate` = the per-row gate on the Play twin. */
export const ROP6_THEATER_LISTS = Object.freeze({
  43: Object.freeze({
    id: 43, cls: 'StoryMenu', cite: 'OnKeyPress_ItemList @0x237fcc; __TouchProcSceneItem_NormalMode @0x237d54; OnAction_ScrollBtn @0x238b04',
    base: 'm_pnlStoryItemBase', talk: null, header: null, walkFrom: 0, editable: true, backup: 'close',
    slots: 'storySlots',
    steps: Object.freeze({ up: -3, down: 3, holdUp: -3, holdDown: 4 }),
    playGate: (d) => ((d && d.scene_slot_count) || 0) > 0,
    twins: Object.freeze({
      item: Object.freeze({
        normal: Object.freeze([['m_pnlStoryItem_Touch_EditBtn', 'edit'], ['m_pnlStoryItem_Touch_PlayBtn', 'play'], ['m_pnlStoryItem_Touch_UploadBtn', 'upload']]),
        edit: Object.freeze([['m_pnlStoryItem_Touch_SelectBtn', 'select']]),
      }),
      create: Object.freeze({ normal: Object.freeze([['m_pnlStoryItem_Touch_CreateBtn', 'create']]), edit: Object.freeze([]) }),
    }),
  }),
  44: Object.freeze({
    id: 44, cls: 'SceneMenu', cite: 'OnKeyPress_ItemList @0x22c3f8; touch procs @0x22c1a4/@0x22c2f8; OnAction_ScrollBtn @0x22cec4',
    base: 'm_pnlSceneItemBase', talk: null, header: null, walkFrom: 0, editable: true, backup: 'close',
    slots: 'sceneSlots',
    steps: Object.freeze({ up: -3, down: 3, holdUp: -3, holdDown: 4 }),
    playGate: (d) => ((d && d.script_slot_count) || 0) > 0,
    twins: Object.freeze({
      item: Object.freeze({
        normal: Object.freeze([['m_pnlSceneItem_Touch_EditBtn', 'edit'], ['m_pnlSceneItem_Touch_PlayBtn', 'play']]),
        edit: Object.freeze([['m_pnlSceneItem_Touch_SelectBtn', 'select']]),
      }),
      create: Object.freeze({ normal: Object.freeze([['m_pnlSceneItem_Touch_CreateBtn', 'create']]), edit: Object.freeze([]) }),
    }),
  }),
  48: Object.freeze({
    id: 48, cls: 'SceneInStoryMenu', cite: 'OnKeyPress_ItemList @0x21ef48; touch procs @0x21ecf4/@0x21ee48; header @0x21e378; OnAction_ScrollBtn @0x21fac8',
    base: 'm_pnlSceneItemBase', talk: null, header: 'm_pnlStoryNameItem', walkFrom: 1, editable: true, backup: 'close',
    slots: 'sceneSlots',
    steps: Object.freeze({ up: -3, down: 3, holdUp: -3, holdDown: 4 }),
    playGate: (d) => ((d && d.script_slot_count) || 0) > 0,
    twins: Object.freeze({
      item: Object.freeze({
        normal: Object.freeze([['m_pnlSceneItem_Touch_EditBtn', 'edit'], ['m_pnlSceneItem_Touch_PlayBtn', 'play']]),
        edit: Object.freeze([['m_pnlSceneItem_Touch_SelectBtn', 'select']]),
      }),
      add: Object.freeze({ normal: Object.freeze([['m_pnlSceneItem_Touch_AddBtn', 'add']]), edit: Object.freeze([]) }),
    }),
  }),
  49: Object.freeze({
    id: 49, cls: 'SceneListEditMenu', cite: 'OnKeyPress_ItemList @0x20c0f0; single touch proc @0x20c018; header @0x20bee6; OnAction_ScrollBtn @0x20c624',
    base: 'm_pnlSceneItemBase', talk: null, header: 'm_pnlNoticeTextArea', walkFrom: 1, editable: false, backup: 'none',
    slots: null,
    steps: Object.freeze({ up: -3, down: 3, holdUp: -3, holdDown: 4 }),
    playGate: () => false,
    twins: Object.freeze({
      item: Object.freeze({
        normal: Object.freeze([['m_pnlSceneItem_Touch_SelectBtn', 'select']]),
        edit: Object.freeze([]),
      }),
    }),
  }),
  54: Object.freeze({
    id: 54, cls: 'SceneEditer', cite: 'OnKeyPress_ItemList @0x234bc4; touch procs @0x234a1c/@0x234af0; __BuildItemList @0x234668; OnAction_ScrollBtn @0x235470',
    base: 'm_pnlNormalItemBase', talk: 'm_pnlTalkItemBase', header: null, walkFrom: 0, editable: true, backup: 'play',
    slots: 'scriptSlots',
    steps: Object.freeze({ up: -5, down: 5, holdUp: -5, holdDown: 6 }),
    playGate: () => true,
    twins: Object.freeze({
      header: Object.freeze({ normal: Object.freeze([['m_pnlNormalItem_Touch_EditBtn', 'edit-header']]), edit: Object.freeze([]) }),
      // __TouchProcItem_EditMode @0x234af0 tests only [item+0x20] (cbz @0x234b78), set only on type-2 rows (@0x234306).
      bg: Object.freeze({
        normal: Object.freeze([['m_pnlNormalItem_Touch_EditBtn', 'edit-script']]),
        edit: Object.freeze([]),
      }),
      script: Object.freeze({
        normal: Object.freeze([['m_pnlNormalItem_Touch_EditBtn', 'edit-script']]),
        edit: Object.freeze([['m_pnlNormalItem_Touch_SelBtn', 'select']]),
      }),
      talk: Object.freeze({
        normal: Object.freeze([['m_pnlTalkItem_Touch_EditBtn', 'edit-script']]),
        edit: Object.freeze([['m_pnlTalkItem_Touch_SelBtn', 'select']]),
      }),
    }),
  }),
});

/** The four ScrollBtn touch twins (children of the scroll root panel). */
const ROP6_THEATER_SCROLL_TWINS = Object.freeze([
  'm_pnlTouch_ScrollBtn_Top', 'm_pnlTouch_ScrollBtn_Up',
  'm_pnlTouch_ScrollBtn_Down', 'm_pnlTouch_ScrollBtn_Bottom',
]);

function countControls(form) {
  let n = 0;
  const walk = (c) => { n += 1; for (const k of c.children) walk(k); };
  for (const c of form.children) walk(c);
  return n;
}

/** R11 bottom dock, applied on the anchor map before the adjusted clone is
 *  built. The native lays the whole `m_pnlBottomBar(_Normal|_Edit)?` panel
 *  bottom on 768 and lets its children ride the docked panel (`SceneBtn.y`
 *  = 658 on Form 43; the Form 54 category touch twins sit at
 *  `ScreenEff`/`Camera`/`Sound`/`Delay` = 433/641..). `rop6AdjustFormTree`
 *  is the OnResize cascade for every other subtree; inside the bottom bar
 *  its per-child bottom anchoring would add a second offset (+17 y, −2 x)
 *  on top of the dock, so replace only that subtree's map entries with the
 *  docked runtime rects. Both `adj` and the clone returned by
 *  `parseRoP6TheaterForm` see the same numbers, keeping Paint/hit/oracle in
 *  one coordinate model. */
function dockTheaterBottomBarsR11(rawForm, adj, bytes, infoBytes) {
  const unanchor = (node, parentX, parentY) => {
    const x = parentX + node.runtimeX;
    const y = parentY + node.runtimeY;
    const a = adj.get(node.offset);
    if (a) Object.assign(a, { x, y, w: node.runtimeW, h: node.runtimeH });
    for (const k of node.children) unanchor(k, x, y);
  };
  for (const c of rawForm.children) {
    const nm = rop6UiElementName(bytes, infoBytes, c);
    if (!/^m_pnlBottomBar(_Normal|_Edit)?$/.test(nm ?? '')) continue;
    // `768 - (c.runtimeY + c.runtimeH)` — the exact native R11 dock.
    unanchor(c, 0, 768 - (c.runtimeY + c.runtimeH));
  }
}

/** Parse + census one theater form blob (bytes = gameui 1_{id-1}.bin).
 *
 *  P6-UI-R2 / P6-UI-14: the canonical anchored tree is built HERE, once, for
 *  every Theater form 43..56 (`rop6AdjustFormTree`, the same OnResize cascade
 *  the native uses). `form` is the adjusted clone (`runtimeX/Y/W/H` relative to
 *  the adjusted parent, so `formHitAt` folds the anchored absolute); `elements`
 *  is the binder walk over that same tree, so paint and hit-testing can never
 *  drift back to authored coordinates. The raw parse is kept as `rawForm` for
 *  the callers that re-derive the anchor map. Form 50's `m_pnlTouch_CloseBtn`
 *  stays at {119, 88, 124, 123} under this adjustment (0px diff). */
export function parseRoP6TheaterForm(formId, bytes, infoBytes) {
  const desc = ROP6_THEATER_FORMS.find((f) => f.id === formId);
  if (!desc) throw new Error(`rop6-theater-no-form:${formId}`);
  const rawForm = parseRoP6Form(bytes, { formIndex: formId - 1 });
  const adj = rop6AdjustFormTree(rawForm, bytes);
  dockTheaterBottomBarsR11(rawForm, adj, bytes, infoBytes);
  const form = rop6CloneFormAdjusted(rawForm, adj);
  if (formId === 48) {
    // P6-UI-12: keep the story-name edit affordance inside the header strip
    // but out of the SceneItem AddBtn cell (center 1125,160) — see the
    // ROP6_THEATER_FORM48_EDIT note below. Applied at PARSE so paint, hit
    // tests, and the published oracle all see the same separated rects.
    const r = ROP6_THEATER_FORM48_EDIT;
    placeTheaterNode({ form, bytes }, infoBytes, 'm_sgStoryNameItem_Touch_EditBtn', r.x, r.y);
    placeTheaterNode({ form, bytes }, infoBytes, 'm_sgStoryNameItem_EditBtn', r.x, r.y);
  }
  const elements = rop6UiFormElements(bytes, infoBytes, form);
  return {
    desc, form, rawForm, adj, elements, bytes,
    census: { bytes: bytes.length, top: form.children.length, total: countControls(form), reg: elements.length },
  };
}

function hitName(mounted, x, y, idWordOf) {
  // Same shown-view hit test as screens.js mountRoP6Screen.hitAt.
  const hit = formHitAt(mounted.form, Math.trunc(x), Math.trunc(y), { idWordOf: idWordOf ?? rop6ShownIdWord });
  if (!hit || !hit.control) return null;
  const row = mounted.elements.find((e) => e.offset === hit.control.offset);
  return row ? row.name : null;
}

function rowRect(mounted, name) {
  const row = mounted.elements.find((e) => e.name === name);
  return row ? row.rect : null;
}

function parseBody(res) {
  try {
    return JSON.parse(res);
  } catch {
    return { result_code: -1, message_desc: 'bad-json' };
  }
}

function finiteOr(v, def) {
  return Number.isFinite(v) ? v : def;
}

function movePair(order, a, delta) {
  // Order pairs are (move a after b); express a positional move.
  const at = order.indexOf(a);
  if (at < 0) return null;
  const to = Math.max(0, Math.min(order.length - 1, at + delta));
  if (to === at) return null;
  if (to === 0) return [a, 0];
  const without = order.filter((x) => x !== a);
  const anchor = without[to - 1] ?? without[to];
  if (anchor === undefined || anchor === a) return [a, 0];
  return [a, anchor];
}

function scriptMovePair(scripts, a, dirName) {
  const order = (scripts ?? []).map((r) => r.script_idx);
  const hasBg = order.length > 0 && scripts[0].cmd_idx === 57;
  const movable = hasBg ? order.slice(1) : order;
  const deltas = { Up: -1, '10Up': -10, Top: -movable.length, Bottom: movable.length, '10Down': 10, Down: 1 };
  const pair = movePair(movable, a, deltas[dirName]);
  if (!pair) return null;
  if (hasBg && pair[1] === 0 && order[0] > 0) return [pair[0], order[0]];
  return pair;
}

function applyListFlick(c, flick) {
  if (!flick) return;
  if (Number.isFinite(flick.dir) && Number.isFinite(flick.speed)) {
    c.touchFlick(flick.dir, flick.speed);
    return;
  }
  if (flick.down && flick.cur) {
    c.touchFlick(flick.cur.y <= flick.down.y ? 1 : -1, flick.speedY ?? 0);
  }
}

function canAddSceneInStory(detail, policy) {
  const slotCount = finiteOr(detail.scene_slot_count, (detail.scene_order ?? []).length);
  const slotMax = finiteOr(detail.scene_slot_max, Infinity);
  const slotOk = slotCount < slotMax;
  const totalOk = finiteOr(detail.scene_total_count, 0) < finiteOr(detail.scene_total_max, Infinity);
  if (slotOk !== totalOk) {
    return applyRoP6Patch(policy, 'ROP6-B23', 'theater.form48AddSlotGate', {
      slotCount, slotMax, totalCount: detail.scene_total_count, totalMax: detail.scene_total_max,
    }) ? slotOk : totalOk;
  }
  return slotOk;
}

function placeTestPlayAfterSlotBuy(L, testPlayRow, slotBuyRow, realByName, policy) {
  const useSlotBuySize = applyRoP6Patch(policy, 'ROP6-B23', 'theater.form54TestPlayOffset', {
    slotBuyY: slotBuyRow.rowY, slotBuySize: slotBuyRow.size, testPlaySize: testPlayRow.size,
  });
  testPlayRow.rowY = slotBuyRow.rowY + (useSlotBuySize ? slotBuyRow.size : testPlayRow.size);
  testPlayRow.rect.y = L.listRect.y + testPlayRow.rowY;
  const tpRc = realByName.get('m_pnlTestPlay');
  if (tpRc) {
    tpRc.rowY = testPlayRow.rowY;
    tpRc.node.runtimeY = testPlayRow.rowY + tpRc.relY;
  }
}

function clearTabArmOnMiss(SE, policy) {
  if (SE.tabArm >= 0 && applyRoP6Patch(policy, 'ROP6-B23', 'theater.tabUpClearArmOnMiss', { tabArm: SE.tabArm })) {
    SE.tabArm = -1;
  }
}

function inRect(r, x, y) {
  return !!r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h; // BeenHit [X,X+W)
}

function buildTheaterCatalogs(ctx) {
  const { tables, gate, S } = ctx;
  if (!tables) { ctx.edCat = null; return; }
  const strings = buildRoP6TheaterStrings(tables);
  const bgm = roP6TheaterString(strings, 'theater_menu_bgm');
  ctx.edCat = {
    lists: buildRoP6TheaterParamLists(tables, gate),
    strings,
    textRule: buildRoP6TheaterTextRule(tables, strings),
    menuBgm: bgm ? roP6TheaterAtoi(bgm) : 0, // TheaterMenuState::Initialize @0x2218fa-0x221916 (482 shipped)
  };
  S.strings = strings; // paint projection: localized titles/labels (43..56, play)
  S.paramLists = ctx.edCat.lists;
}

function enterTheater(ctx) {
  const { S, policy } = ctx;
  buildTheaterCatalogs(ctx);
  S.editor = null;
  S.picker = null;
  S.capture = null;
  ctx.fn.clearEditState();
  S.scriptEditer = newScriptEditer(policy);
  ctx.outAudio = [];
  ctx.outEvents = [];
  S.itemEditMode = 0;
  const body = ctx.request('/theater/status', {});
  const p = ctx.fn.note('status', body);
  if (p.result_code !== 0) return body;
  S.keys = Number.isFinite(p.result_point) ? p.result_point : 0;
  ctx.fn.refreshStories();
  ctx.fn.refreshScenes();
  S.screen = 43;
  S.stack = [];
  ctx.fn.listEnter(43, 'reset'); // Theater entry: StoryMenu::Create(0,1)
  return body;
}

function theaterOnEditorScreens(ctx) {
  const S = ctx.S;
  return !S.popup && ((S.screen === 55 && !!S.editor) || (S.screen === 56 && !!S.picker));
}

function theaterInputDown(ctx, x, y) {
  return ctx.S.screen === 56 ? ctx.fn.pickerDown(x, y) : ctx.fn.editorDown(x, y);
}

function theaterInputMove(ctx, x, y) {
  return ctx.S.screen === 56 ? ctx.fn.pickerMove(x, y) : ctx.fn.editorMove(x, y);
}

function theaterInputUp(ctx, x, y, flick) {
  return ctx.S.screen === 56 ? ctx.fn.pickerUp(x, y, flick) : ctx.fn.editorUp(x, y);
}

function tickScrollBars(ctx, L) {
  const c = L.container;
  const h = L.hold;
  if (!h.dir) return;
  if (!h.armed) {
    h.counter += 1;
    if (h.counter > 5) h.armed = true;
    return;
  }
  const d = L.desc.steps;
  c.setAlignBaseValueByItemIdx(c.state.first + (h.dir === 1 ? d.holdUp : d.holdDown));
}

function tickEditorAndPicker(ctx) {
  const { S } = ctx;
  if (S.editor || S.scriptEditer.hold.state.k >= 0) ctx.fn.tickEditor();
  if (S.picker) ctx.fn.tickPicker();
}

function pickerTickMoving(ctx, P) {
  const { sgMoving } = ctx.fn;
  return P.alpha !== 100 || !!P.closing || sgMoving(P.left) || sgMoving(P.right)
    || sgMoving(P.close) || P.sc.isScrolling() || P.page.dir !== 0 || P.selected != null;
}

function tickMoving(ctx) {
  const { S } = ctx;
  const P = S.picker;
  if (P) return pickerTickMoving(ctx, P);
  const E = S.editor;
  return !!E && (E.appear > 0 || !!E.closing || S.scriptEditer.hold.state.k >= 0);
}

function tickTheater(ctx) {
  const { S, lists } = ctx;
  ctx.outEvents = [];
  tickEditorAndPicker(ctx);
  const onEd = S.screen === 55 || S.screen === 56;
  const L = lists.get(onEd ? 54 : S.screen); // 54's SContainer::Update keeps running under 55 and 56 (@0x23691c)
  if (!L || S.popup) {
    const out = { form: S.screen, value: 0, scrolling: false };
    if (ctx.outEvents.length) out.events = ctx.outEvents;
    return ctx.withAudio(out);
  }
  ctx.fn.syncList(L);
  const c = L.container;
  c.update();
  tickScrollBars(ctx, L);
  ctx.fn.syncList(L);
  const P = S.picker;
  const out = {
    form: onEd ? S.screen : L.id,
    value: P ? P.sc.state.value : c.state.value,
    scrolling: c.isScrolling() || tickMoving(ctx),
  };
  if (ctx.outEvents.length) out.events = ctx.outEvents;
  return ctx.withAudio(out);
}

function tapBaseHidden(row, control) {
  // [p6-THM] F1: a nameless touchable LEAF can never route (hitName
  // needs the binder row), so it must not swallow the named twin
  // beneath. Leaf-only: containers keep their subtrees.
  return !row && control.offset !== undefined && (control.children ?? []).length === 0;
}

function tapBarHidden(ctx, id, nm, isConfirm, isCancelEdit) {
  const { S } = ctx;
  if (!S.editMode && nm.indexOf('BottomBar_Edit') >= 0) return true;
  if (S.editMode && nm.indexOf('m_pnlBottomBar_Touch_') === 0) return true;
  if (!S.editMode && isConfirm) return true;
  // Form 45 (non-list) follows the same top-bar modes as the list forms:
  // Help only in edit mode, and Cancel stays reachable to leave it.
  if (id === 45 && !S.editMode && nm === 'm_pnlTopBar_Touch_HelpBtn') return true;
  if (S.editMode && isCancelEdit && nm.indexOf('TopBar') >= 0
    && !(id === 45 && nm === 'm_pnlTopBar_Touch_CancelBtn')) return true;
  return false;
}

function makeTapIdWordOf(ctx, id) {
  const els = ctx.mounted.get(id).elements;
  return (control) => {
    let w = rop6ShownIdWord(control);
    const row = els.find((e) => e.offset === control.offset);
    const nm = row ? row.name : '';
    if (tapBaseHidden(row, control)) w |= ROP6_ID_HIDDEN;
    // Topbar slot states (R12): EditConfirm only in edit mode.
    const isConfirm = nm.endsWith('EditConfirmBtn');
    const isCancelEdit = nm.endsWith('CancelBtn') || (nm.endsWith('EditBtn') && !isConfirm);
    if (tapBarHidden(ctx, id, nm, isConfirm, isCancelEdit)) w |= ROP6_ID_HIDDEN;
    return w;
  };
}

function tapTheater(ctx, x, y, text) {
  const { S, mounted, lists } = ctx;
  if (S.screen === 0) return { hit: null, intent: 'theater-closed' };
  if (S.screen === 'play') return ctx.fn.tapPlay(x, y);
  if (theaterOnEditorScreens(ctx)) { // DOWN then UP at one point (cflUi::ProcessInputEvent_Touch capture)
    const d = theaterInputDown(ctx, x, y);
    const u = theaterInputUp(ctx, x, y);
    return ctx.withAudio(u ?? d ?? { hit: null, intent: 'theater-miss' });
  }
  const id = S.popup ? S.popup.form : S.screen;
  // P6-C36: live list forms route through the native container model.
  if (!S.popup && lists.has(id)) return ctx.fn.tapListForm(id, x, y, text);
  // The engine shows exactly one bottom bar (normal vs edit mode);
  // the blob stacks both, so hide the inactive bar for hit-testing.
  const name = hitName(mounted.get(id), x, y, makeTapIdWordOf(ctx, id));
  if (!name) return { hit: null, intent: 'theater-miss' };
  if (S.popup) return ctx.fn.tapPopup(name, text);
  return ctx.fn.tapScreen(id, name, x, y);
}

function theaterTouchRect(ctx, name) {
  const { S, mounted, lists } = ctx;
  const { pickTouchRect, ed55TouchRect, syncList } = ctx.fn;
  if (S.screen === 56 && S.picker && !S.popup) return pickTouchRect(name);
  if (S.screen === 55 && S.editor && !S.popup) return ed55TouchRect(name);
  const id = S.popup ? S.popup.form : S.screen;
  if (id === 'play' || id === 0) return null;
  const L = lists.get(id);
  if (L && !S.popup) {
    syncList(L);
    const e = L.absMap.get(name);
    if (e) return (e.hidden && !e.template) ? null : e.rect;
  }
  return rowRect(mounted.get(id), name);
}

function theaterItemRect(ctx, templateName, listName, row) {
  const { S, mounted, lists } = ctx;
  const { syncList } = ctx.fn;
  const id = S.popup ? S.popup.form : S.screen;
  if (id === 'play' || id === 0) return null;
  const L = lists.get(id);
  if (L && !S.popup) {
    syncList(L);
    const dataKinds = ['item', 'create', 'add', 'bg', 'script', 'talk'];
    const items = L.rows.filter((r) => dataKinds.includes(r.kind) && r.tpl === templateName);
    const r = items[row];
    return r ? { ...r.rect } : null;
  }
  const m = mounted.get(id);
  const tpl = rowRect(m, templateName);
  const list = rowRect(m, listName);
  if (!tpl || !list) return null;
  return { x: list.x, y: list.y + row * tpl.h, w: list.w, h: tpl.h };
}

function theaterRowTouchRect(ctx, twin, index) {
  const { S, lists } = ctx;
  const { syncList, currentListMode, twinsFor, listBaseName, listTwinRect } = ctx.fn;
  const id = S.popup ? S.popup.form : S.screen;
  const L = lists.get(id);
  if (!L || S.popup) return null;
  syncList(L);
  const row = L.rows[index];
  if (!row || !row.visible) return null;
  const mode = currentListMode(L);
  const match = twinsFor(L, row, mode).find(([n]) => n === twin);
  if (!match) return null;
  if (match[1] === 'play' && !L.desc.playGate(row.data)) return null;
  const base = listBaseName(L, row.kind);
  const off = listTwinRect(L, base, twin);
  if (!off) return null;
  return { x: L.listRect.x + off.x, y: L.listRect.y + row.rowY + off.y, w: off.w, h: off.h };
}

function theaterListView(ctx) {
  const { S, lists } = ctx;
  const L = lists.get(S.screen);
  if (!L || S.popup) return null;
  return ctx.fn.syncList(L);
}

function theaterTouchDown(ctx, x, y) {
  const { S, lists } = ctx;
  if (theaterOnEditorScreens(ctx)) {
    return ctx.withAudio(theaterInputDown(ctx, x, y) ?? { hit: null, intent: 'theater-press' });
  }
  const L = !S.popup ? lists.get(S.screen) : null;
  if (L) return ctx.fn.listTouchDown(L, x, y);
  S.capture = { form: 'tap' }; // other screens keep the atomic UP model
  return { hit: null, intent: 'theater-press-deferred' };
}

function theaterTouchMove(ctx, x, y) {
  const { S } = ctx;
  if (theaterOnEditorScreens(ctx)) {
    return ctx.withAudio(theaterInputMove(ctx, x, y) ?? { intent: 'theater-move' });
  }
  const c = S.capture;
  if (c && (c.kind === 'list' || c.kind === 'scroll-btn')) return ctx.fn.listTouchMove(c, x, y);
  return { intent: 'theater-move' };
}

function theaterTouchUp(ctx, x, y, opts = {}) {
  const { S } = ctx;
  const c = S.capture;
  if (c && c.form === 'tap') { S.capture = null; return ctx.api.tap(x, y); }
  if (c && (c.kind === 'list' || c.kind === 'scroll-btn')) {
    S.capture = null;
    return ctx.fn.listTouchUp(c, x, y, opts);
  }
  if (!theaterOnEditorScreens(ctx)) { S.capture = null; return { hit: null, intent: 'theater-capture-lost' }; }
  return ctx.withAudio(theaterInputUp(ctx, x, y, opts.flick ?? null) ?? { hit: null, intent: 'theater-release' });
}

function theaterSetDraft(ctx, ci, params) {
  const { S, edCat, policy } = ctx;
  if (!edCat) return { refusal: 'theater-editor-no-tables' };
  if (!S.editor) return { refusal: 'theater-editor-closed' };
  const d = decodeRoP6TheaterScript(
    { ci, params: params.map(String) },
    { lists: edCat.lists, scripts: S.scripts ?? [], at: null, patchPolicy: policy },
  );
  if (!d) return { refusal: 'theater-draft-noedit' };
  Object.assign(S.editor, { cat: d.cat, tab: d.tab, content: d.content, draft: d });
  ctx.fn.refreshEditor();
  return { content: d.content, complete: S.editor.complete };
}

function theaterParamText(ctx, text, ok = true) {
  const { S, edCat } = ctx;
  const SE = S.scriptEditer;
  const E = S.editor;
  const k = SE.textK;
  SE.textK = -1; // @0x22959e-0x2295a2 (both legs)
  if (!ok || !E || k < 0 || k >= E.draft.params.length) return { changed: false };
  const p = E.draft.params[k];
  p.text = roP6TheaterCheckText(String(text ?? ''), edCat.textRule); // assign @0x2295bc + CheckString(..,64) @0x2295ca
  ctx.fn.refreshEditor(); // __IsSetValueComplete(this, 0) @0x2295d2
  return { changed: true, k, text: p.text, complete: S.editor.complete };
}

function theaterPreviewEnded(ctx, list) {
  const { S, edCat, outAudio } = ctx;
  const SE = S.scriptEditer;
  if (!SE.play || SE.play.list !== list) return { resumed: false };
  if (list === 10) outAudio.push({ op: 'play', bus: 0, slot: 0, id: edCat.menuBgm, loop: -1 }); // no ChStopSound
  SE.play = null;
  if (S.editor) ctx.fn.refreshEditor();
  return ctx.withAudio({ resumed: list === 10 });
}

function theaterImportBundle(ctx, text, parseBundle, importInto) {
  const r = parseBundle(text);
  if (r.refusal) return { refusal: r.refusal };
  const made = importInto(ctx.server.state, r.bundle);
  ctx.fn.refreshStories();
  ctx.fn.refreshScenes();
  return made;
}

function buildTheaterApi(ctx) {
  const { S, mounted, policy } = ctx;
  return {
    state: S,
    mounted,
    patchPolicy: policy,
    get catalogs() { return ctx.edCat; },
    /** Entry chain: code 50 status, then form 43. Returns the status body. */
    enter() { return enterTheater(ctx); },
    back: ctx.fn.back,
    touchRect(name) { return theaterTouchRect(ctx, name); },
    itemRect(templateName, listName, row) { return theaterItemRect(ctx, templateName, listName, row); },
    rowTouchRect(twin, index) { return theaterRowTouchRect(ctx, twin, index); },
    listView() { return theaterListView(ctx); },
    tick() { return tickTheater(ctx); },
    pressScroll(dir) { ctx.fn.pressScroll(dir === 'up' ? 1 : 2); },
    releaseScroll(inside) { ctx.fn.releaseScroll(!!inside); },
    tap(x, y, text) { return tapTheater(ctx, x, y, text); },
    touchDown(x, y) { return theaterTouchDown(ctx, x, y); },
    touchMove(x, y) { return theaterTouchMove(ctx, x, y); },
    touchUp(x, y, opts = {}) { return theaterTouchUp(ctx, x, y, opts); },
    backKey() { return { handled: false, intent: 'theater-backkey-unhandled' }; },
    setDraft(ci, params) { return theaterSetDraft(ctx, ci, params); },
    paramText(text, ok = true) { return theaterParamText(ctx, text, ok); },
    previewEnded(list) { return theaterPreviewEnded(ctx, list); },
    setUpload(patch) { Object.assign(S.upload, patch); },
    importBundle(text, parseBundle, importInto) {
      return theaterImportBundle(ctx, text, parseBundle, importInto);
    },
  };
}

function createTheaterContext({ blobs, infoBytes, server, play, tables, gate, policy }) {
  const mounted = buildTheaterMountedForms(blobs, infoBytes);
  const ctx = {
    policy, optPolicy, tables, gate, server, play, infoBytes, mounted,
    rop6CatalogFns: {
      buildRoP6TheaterStrings, buildRoP6TheaterParamLists,
      buildRoP6TheaterTextRule, roP6TheaterString, roP6TheaterAtoi,
    },
    edCat: null, outAudio: [], outEvents: [],
    lists: null, ed55: null, ed55Linked: null, pk56: null, S: null, api: null,
    ROP6_THEATER_LISTS, ROP6_THEATER_EDITOR_ANIM, ROP6_THEATER_PICKER_ANIM,
    ROP6_THEATER_PICKER_PAGE, ROP6_THEATER_PICKER_SE, ROP6_THEATER_PICKER_DEADZONE,
    ROP6_THEATER_PLAY_CONTROLS, ROP6_THEATER_SCROLL_TWINS,
    createRoP6TheaterContainer, roP6DeltaFrame, roP6DeltaFrameUpdate,
    theaterBarTwinLive: roP6TheaterBarTwinLive,
    h: {
      theaterPopupText, hitName, rowRect, parseBody, finiteOr, movePair,
      scriptMovePair, applyListFlick, canAddSceneInStory,
      placeTestPlayAfterSlotBuy, clearTabArmOnMiss,
    },
    fn: {},
  };
  ctx.lists = buildTheaterLists(ctx);
  ctx.ed55 = buildEd55Meta(mounted);
  ctx.ed55Linked = new Set(
    mounted.get(55).elements.filter((e) => e.kind === 4 && e.linkName).map((e) => e.linkName),
  );
  ctx.pk56 = buildPk56Meta(mounted);
  ctx.S = createInitialTheaterState(policy);
  ctx.request = (url, params) => server.request(url, params);
  ctx.withAudio = (r) => {
    const a = ctx.outAudio;
    ctx.outAudio = [];
    if (r && a.length) r.audio = a;
    return r;
  };
  ctx.inRect = inRect;
  ctx.hasBg54 = () => (ctx.S.scripts ?? []).length > 0 && ctx.S.scripts[0].cmd_idx === 57;
  installTheaterLists(ctx);
  installTheaterScreens(ctx);
  installTheaterEditor(ctx);
  installTheaterPicker(ctx);
  return ctx;
}

/** Mount theater mode. blobs: {43: bytes, ...}; infoBytes: gameui 0.bin;
 *  server: the theater server ({ state, request }); play: theater-play.js
 *  api { createRoP6TheaterPlay } (injected to keep imports acyclic). */
export function mountRoP6Theater(opts) {
  const { blobs, infoBytes, server, play, tables = null, gate = null } = opts;
  if (tables && !gate) throw new TypeError('mountRoP6Theater: gate required with tables (ROP6_THEATER_GATE_OPEN until P6-B061)');
  const policy = optPolicy(opts);
  const ctx = createTheaterContext({ blobs, infoBytes, server, play, tables, gate, policy });
  const api = buildTheaterApi(ctx);
  ctx.api = api;
  return api;
}

/** P6-UI-12: the Form 48 story-name EditBtn lives at the END of the story
 *  header contents, clear of the SceneItem AddBtn cell (1067,89,116x143).
 *  Natively both adjusted cells overlap; keeping the touch twin at the
 *  authored right edge would let it shadow the AddBtn CENTER (1125,160) and
 *  open Form 50 instead of the scene linker (Form 49). The header strip is
 *  110..1142 wide with contents ending at 1059, so the edit affordance moves
 *  to x=974 (w=84) — still inside the header band, separated from AddBtn. */
export const ROP6_THEATER_FORM48_EDIT = Object.freeze({ x: 974, y: 89, w: 84, h: 84 });

/** Place one named node at an ABSOLUTE form-frame position by rewriting its
 *  runtime offset relative to its parent (the adjusted clone convention). */
function placeTheaterNode(m, infoBytes, name, absX, absY) {
  const walk = (nodes, px, py) => {
    for (const c of nodes) {
      const x = px + (c.runtimeX ?? c.x);
      const y = py + (c.runtimeY ?? c.y);
      if (rop6UiElementName(m.bytes, infoBytes, c) === name) {
        c.runtimeX = absX - px;
        c.runtimeY = absY - py;
      }
      if (c.children.length) walk(c.children, x, y);
    }
  };
  walk(m.form.children, 0, 0);
}

function buildTheaterMountedForms(blobs, infoBytes) {
  const mounted = new Map();
  for (const desc of ROP6_THEATER_FORMS) {
    const bytes = blobs[desc.id];
    if (!bytes) throw new Error(`rop6-theater-no-blob:${desc.id}`);
    const m = parseRoP6TheaterForm(desc.id, bytes, infoBytes);
    m.elements = rop6UiFormElements(bytes, infoBytes, m.form);
    mounted.set(desc.id, m);
  }
  return mounted;
}
