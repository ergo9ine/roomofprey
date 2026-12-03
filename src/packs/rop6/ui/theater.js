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
import { rop6ShownIdWord, createRoP6ScrollContainer } from './screens.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from './summary.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';
import { roP6TheaterB64Str } from '../core/theater-state.js';
import {
  ROP6_THEATER_EDITOR_CATEGORIES, ROP6_THEATER_EDITOR_CONTENTS, ROP6_THEATER_EDITOR_TAB_W,
  roP6TheaterCategory, roP6TheaterContentOf, roP6TheaterEditorTwins, roP6TheaterEditTarget,
  buildRoP6TheaterParamLists, buildRoP6TheaterStrings, roP6TheaterString,
  createRoP6TheaterDraft, decodeRoP6TheaterScript, encodeRoP6TheaterDraft,
  roP6TheaterDraftComplete, roP6TheaterWireP, roP6TheaterDecodeParam,
  roP6TheaterStepParam, createRoP6TheaterParamHold, roP6TheaterParamOpen,
  roP6TheaterPickerClose, roP6TheaterPickerItems, roP6TheaterPickerSelect, roP6TheaterParamList,
  ROP6_THEATER_PREVIEW, buildRoP6TheaterTextRule, roP6TheaterCheckText, roP6TheaterAtoi,
} from './theater-editor-schema.js';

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

/** Parse + census one theater form blob (bytes = gameui 1_{id-1}.bin). */
export function parseRoP6TheaterForm(formId, bytes, infoBytes) {
  const desc = ROP6_THEATER_FORMS.find((f) => f.id === formId);
  if (!desc) throw new Error(`rop6-theater-no-form:${formId}`);
  const form = parseRoP6Form(bytes, { formIndex: formId - 1 });
  const elements = rop6UiFormElements(bytes, infoBytes, form);
  return {
    desc, form, elements, bytes,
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

/** Mount theater mode. blobs: {43: bytes, ...}; infoBytes: gameui 0.bin;
 *  server: the theater server ({ state, request }); play: theater-play.js
 *  api { createRoP6TheaterPlay } (injected to keep imports acyclic). */
export function mountRoP6Theater({ blobs, infoBytes, server, play, tables = null, gate = null }) {
  if (tables && !gate) throw new TypeError('mountRoP6Theater: gate required with tables (ROP6_THEATER_GATE_OPEN until P6-B061)');
  const policy = optPolicy(arguments[0]);
  let edCat = null; // { lists, strings, textRule, menuBgm } — ThUiHelper_ScriptParamMgr / XlsStringMgr
  function buildCatalogs() {
    if (!tables) { edCat = null; return; }
    const strings = buildRoP6TheaterStrings(tables);
    const bgm = roP6TheaterString(strings, 'theater_menu_bgm');
    edCat = {
      lists: buildRoP6TheaterParamLists(tables, gate),
      strings,
      textRule: buildRoP6TheaterTextRule(tables, strings),
      menuBgm: bgm ? roP6TheaterAtoi(bgm) : 0, // TheaterMenuState::Initialize @0x2218fa-0x221916 (482 shipped)
    };
  }
  const request = (url, params) => server.request(url, params);
  const mounted = buildTheaterMountedForms(blobs, infoBytes);

  // ---- P6-C36: the five native list models (anchored geometry + container).
  const lists = new Map();
  for (const id of [43, 44, 48, 49, 54]) {
    const d = ROP6_THEATER_LISTS[id];
    const m = mounted.get(id);
    const nameOf = (node) => rop6UiElementName(m.bytes, infoBytes, node);
    const findNode = (nodes, name) => {
      for (const n of nodes) {
        if (nameOf(n) === name) return n;
        if (n.children && n.children.length) {
          const hit = findNode(n.children, name);
          if (hit) return hit;
        }
      }
      return null;
    };
    const containsNode = (node, target) => {
      for (const k of node.children) { if (k === target || containsNode(k, target)) return true; }
      return false;
    };
    const topLevelAncestor = (nodes, target) => {
      for (const n of nodes) if (n === target || containsNode(n, target)) return n;
      return null;
    };
    const adj = rop6AdjustFormTree(m.form, m.bytes);
    const listNode = m.form.children.find((c) => nameOf(c) === 'm_pnlItemList') ?? null;
    const scrollTwin = findNode(m.form.children, 'm_pnlTouch_ScrollBtn_Top');
    const scrollRoot = scrollTwin ? topLevelAncestor(m.form.children, scrollTwin) : null;
    if (!listNode || !scrollRoot) throw new Error(`rop6-theater-list-shape:${id}`);
    const sub = new Map();
    const collect = (node) => {
      const a = adj.get(node.offset);
      if (a) sub.set(node.offset, a);
      for (const k of node.children) collect(k);
    };
    collect(listNode);
    collect(scrollRoot);
    // P6-B011 mfix A-04: the top bar rides the same OnResize anchor cascade
    // (@0x243f9c, rop6AdjustFormTree) as the list/scroll subtrees: the
    // Edit/EditConfirm slot (al 0x80, authored (-2,0,115,78)) right-anchors to
    // (1167,0,115,78) and Help to (1071,0,84,75); Cancel stays at (-2,0,81,78).
    // The R12 +81 guess above put Edit on Help's authored cell, so no tap
    // ever reached it and edit mode was unreachable on 43/44/48/54.
    const topBar = m.form.children.find((c) => nameOf(c) === 'm_pnlTopBar') ?? null;
    if (topBar) collect(topBar);
    const hitForm = rop6CloneFormAdjusted(m.form, sub);
    const listRect = adj.get(listNode.offset);
    const baseNames = [d.base, d.talk].filter(Boolean);
    const baseHeights = {};
    const twinOffsets = new Map(); // base -> Map(twinName -> rect rel. to base)
    const hitFindNode = (nodes, name) => {
      for (const n of nodes) {
        if (nameOf(n) === name) return n;
        if (n.children && n.children.length) {
          const hit = hitFindNode(n.children, name);
          if (hit) return hit;
        }
      }
      return null;
    };
    for (const bn of baseNames) {
      const baseNode = findNode(m.form.children, bn);
      if (!baseNode) throw new Error(`rop6-theater-list-shape:${id}:${bn}`);
      const baseAbs = adj.get(baseNode.offset);
      baseHeights[bn] = baseAbs.h;
      const map = new Map();
      const walkBase = (node) => {
        const nm = nameOf(node);
        const a = adj.get(node.offset);
        if (nm && a) map.set(nm, { x: a.x - baseAbs.x, y: a.y - baseAbs.y, w: a.w, h: a.h });
        for (const k of node.children) walkBase(k);
      };
      walkBase(baseNode);
      twinOffsets.set(bn, map);
    }
    const headerH = d.header
      ? adj.get(findNode(m.form.children, d.header).offset).h
      : baseHeights[d.base];
    // VSBar1 track = m_pnlScrollbar_Body.h (VSBar1::Init @0x208cb4).
    const bodyNode = findNode(m.form.children, 'm_pnlScrollbar_Body');
    const barTrack = bodyNode && adj.get(bodyNode.offset) ? adj.get(bodyNode.offset).h : 0;
    const realNames = [];
    if (d.header) realNames.push(d.header);
    realNames.push('m_pnlCurSlotCountText', 'm_pnlSlotBuy');
    if (id === 54) realNames.push('m_pnlTestPlay');
    const realChildren = [];
    for (const rn of realNames) {
      const node = listNode.children.find((c) => nameOf(c) === rn);
      if (!node) continue;
      const a = adj.get(node.offset);
      realChildren.push({
        name: rn,
        node: hitFindNode(hitForm.children, rn),
        relX: a.x - listRect.x,
        relY: a.y - listRect.y,
      });
    }
    lists.set(id, {
      id,
      desc: d,
      bytes: m.bytes,
      hitForm,
      listRect,
      baseHeights,
      headerH,
      twinOffsets,
      realChildren,
      container: createRoP6TheaterContainer({ viewport: listRect.h, barTrack, patchPolicy: policy }),
      rows: [],
      absMap: new Map(),
      hide: new Set(),
      sig: '',
      backup: 0,
      pending: null,
      hold: { dir: 0, armed: false, counter: 0 },
    });
  }

  // Form 55 anchored once (cflUiForm::Construct @0x245b3c -> SetSize(viewbox) @0x245bda -> anchors).
  const ed55 = (() => {
    const m = mounted.get(55);
    const adj = rop6AdjustFormTree(m.form, m.bytes);
    const byName = new Map(m.elements.map((e) => [e.name, e.offset]));
    const rectOf = (name) => {
      const off = byName.get(name);
      const a = off === undefined ? null : adj.get(off);
      return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : null;
    };
    return {
      hitForm: rop6CloneFormAdjusted(m.form, adj),
      names: new Map(m.elements.map((e) => [e.offset, e.name])),
      rectOf,
      tabArea: rectOf('m_pnlTabArea'), // {-2,287,1284,89}
    };
  })();

  // Twins paired to a sprite group by name (cflUiForm::OnConstruct; [sg+0x74] = idWord bit22): ChangeState 0/2
  // hides them, the state-0 end CS(1) shows them (cflUiSpriteGroup::ChangeState @0x246c68). 23 names in 1_54.bin.
  const ed55Linked = new Set(mounted.get(55).elements.filter((e) => e.kind === 4 && e.linkName).map((e) => e.linkName));

  const pk56 = (() => { // ParamSelecter: cflUi::CreateForm<ParamSelecter> @0x22fe30 -> Construct -> anchors
    const m = mounted.get(56);
    const adj = rop6AdjustFormTree(m.form, m.bytes);
    const byName = new Map(m.elements.map((e) => [e.name, e.offset]));
    const rectOf = (name) => {
      const off = byName.get(name);
      const a = off === undefined ? null : adj.get(off);
      return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : null;
    };
    const catBase = rectOf('m_pnlCategoryItemBase');
    return {
      hitForm: rop6CloneFormAdjusted(m.form, adj),
      names: new Map(m.elements.map((e) => [e.offset, e.name])),
      rectOf,
      list: rectOf('m_pnlListArea'), // {98,513,1082,181}: viewport = w (Init @0x22ea3a)
      itemW: rectOf('m_pnlThumbnailItemBase').w, // 146: item size (Init @0x22ea3c)
      thumb: rectOf('m_pnlTouch_ThumbnailArea'), // {103,551,126,143} ([0x238] rel to ItemBase)
      text: rectOf('m_pnlTouch_TextArea'), // {103,551,126,143} ([0x258])
      buy: rectOf('m_pnlTouch_ItemBuyBtn'), // {98,513,138,76} ([0x270])
      catTouch: rectOf('m_pnlTouch_CategoryBtn'), // {641,47,208,60}
      catDown: rectOf('m_pnlCategoryItemBase_D').y - catBase.y, // 60 ([0x294])
      catRight: rectOf('m_pnlCategoryItemBase_R').x - catBase.x, // 205 ([0x298])
    };
  })();

  let outAudio = []; // preview ChStopSound/ChPlaySound ops raised by the current API call or tick
  let outEvents = []; // tick events
  function withAudio(r) { const a = outAudio; outAudio = []; if (r && a.length) r.audio = a; return r; }
  const newScriptEditer = () => ({ play: null, textK: -1, hold: createRoP6TheaterParamHold(policy), tabArm: -1 });
  const inRect = (r, x, y) => !!r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h; // BeenHit [X,X+W)

  const S = {
    screen: 0, // 0 = not entered; else 43..56 or 'play'
    stack: [],
    popup: null, // { form, mode, ... }
    stories: [],
    scenes: [],
    storyOrder: [],
    sceneOrder: [],
    selStory: -1,
    selScene: -1,
    selScript: -1,
    itemEditMode: 0, // SceneEditer [0x255]
    editor: null, // ScriptEditer [0x35c] shown: { cat, tab, content, draft, at, alpha, complete, twins, ... }
    scriptEditer: newScriptEditer(),
    picker: null, // ParamSelecter (form 56)
    capture: null, // cflUi::ProcessInputEvent_Touch DOWN capture
    draft: { ci: 3, params: [] }, // paint projection only (theater-paint.js L452 + app 'draft' op)
    tab55: 0, // paint projection only
    upload: { st: '', ss: '', sp: 0, ev: 0 },
    declareReason: -1,
    linkSel: new Set(),
    editSel: new Set(),
    editMode: false,
    playing: null, // { kind: 'story'|'scene', storyIdx, scenes, at, player }
    lastResult: 0,
    lastMessage: '',
    lastStatic: null,
    log: [],
  };

  const hasBg54 = () => (S.scripts ?? []).length > 0 && S.scripts[0].cmd_idx === 57;

  /** Runtime visibility of a named form-55 element (§1.2); undefined = keep the authored word. */
  function ed55Shown(nm) {
    const E = S.editor;
    if (!E) return false;
    // ShowUpdated(hidden) CS(0) @0x229452/@0x2280dc (1 pump), __Disappear CS(2) @0x229282-0x22930e; a mid-close
    // ShowUpdated(shown)/__ChangeCurTab re-shows lines and Confirm with CS(1) (@0x229478/@0x2299d4), never Help.
    const gated = ed55Linked.has(nm) && (E.appear > 0 || (E.closing && !E.reshown));
    const area = /^m_pnlContentArea_Type([ABC])$/.exec(nm);
    if (area) return area[1] === ROP6_THEATER_EDITOR_CONTENTS[E.content]?.area;
    if (/^m_pnlType[ABC]_Touch_/.test(nm)) return E.twins.has(nm) && !gated;
    if (nm === 'm_pnlTouch_ConfirmBtn') return E.complete && !gated;
    if (nm === 'm_pnlTouch_HelpBtn') return !(E.appear > 0 || E.closing);
    return undefined;
  }

  function ed55IdWordOf(control) {
    const w = control.idWord >>> 0;
    const nm = ed55.names.get(control.offset);
    const sh = nm ? ed55Shown(nm) : undefined;
    if (sh === undefined) return w;
    return (sh ? (w & ~ROP6_ID_HIDDEN) : (w | ROP6_ID_HIDDEN)) >>> 0;
  }

  function ed55TabRect(i) { // __InitTabBtn @0x227e78: clone i at x = i*w inside m_pnlTabArea
    const C = S.editor && roP6TheaterCategory(S.editor.cat);
    if (!C || C.tabs <= 1 || i < 0 || i >= C.tabs) return null;
    const a = ed55.tabArea;
    const w = ROP6_THEATER_EDITOR_TAB_W[C.tabs];
    return { x: a.x + i * w, y: a.y, w, h: a.h };
  }

  function ed55TouchRect(name) {
    const tab = /^m_pnlTabBtnBase(\d)_Touch(?:#(\d+))?$/.exec(name);
    if (tab) {
      const C = roP6TheaterCategory(S.editor.cat);
      if (!C || Number(tab[1]) !== C.tabs) return null;
      return ed55TabRect(tab[2] === undefined ? 0 : Number(tab[2]));
    }
    const r = ed55.rectOf(name);
    if (r) return ed55Shown(name) === false ? null : r;
    const C = ROP6_THEATER_EDITOR_CATEGORIES.find((c) => c.twin === name);
    if (C) {
      if (!roP6TheaterBarTwinLive(C.cat, S.itemEditMode)) return null;
      const L = lists.get(54);
      syncList(L);
      const e = L.absMap.get(name);
      return e ? { ...e.rect } : null;
    }
    return null;
  }

  function refreshEditor() { // __IsSetValueComplete @0x22939c + the paint projection
    const E = S.editor;
    if (!E) return;
    E.twins = roP6TheaterEditorTwins(E.content);
    E.complete = roP6TheaterDraftComplete(E.draft);
    const enc = encodeRoP6TheaterDraft(E.draft, edCat.lists, policy);
    S.draft = enc ? { ci: enc.ci, params: enc.params.slice() } : { ci: 0, params: [] };
    S.tab55 = E.tab;
  }

  function stopPreview(resume) { // __StopTestListenSound @0x229144 + __ChangePlaySoundState(0,0,resume) @0x22908e-0x2290e4
    const SE = S.scriptEditer;
    const pl = SE.play;
    if (!pl) return;
    const pv = ROP6_THEATER_PREVIEW[pl.list]; // stop table = preview (kind, ch): tbb @0x229152
    if (pv) outAudio.push({ op: 'stop', bus: pv.kind, slot: pv.ch });
    if (resume && pl.list === 10) outAudio.push({ op: 'play', bus: 0, slot: 0, id: edCat.menuBgm, loop: -1 }); // @0x2290d0-0x2290f8
    SE.play = null; // @0x2290da-0x2290e0
  }

  function stepParam(name, k, dir) { // __ChangeIndex_ParamData_bySideBtn @0x229728
    const E = S.editor;
    const ok = roP6TheaterStepParam(E.draft, k, dir, edCat.lists, policy);
    if (ok && S.scriptEditer.play && S.scriptEditer.play.k === k) stopPreview(true); // @0x22973a-0x22975c
    refreshEditor();
    const p = E.draft.params[k];
    return ok
      ? { hit: name, intent: 'theater-param-step', k, dir, value: p.value, text: p.text }
      : { hit: name, intent: 'theater-param-empty', k, dir }; // entries NULL/empty @0x229792-0x22979c / @0x2297fa-0x229804
  }

  function previewParam(name, k) { // OnKeyPress_CmdParam_CheckBtn @0x2291a0 (state 3 @0x2291ae)
    const SE = S.scriptEditer;
    const p = S.editor.draft.params[k];
    if (!p || p.value < 0) return { hit: name, intent: 'theater-param-preview-none', k }; // @0x2291e2-0x2291e6
    if (SE.play) {
      const same = SE.play.k === k;
      stopPreview(true); // @0x22924a-0x22925c
      if (same) return { hit: name, intent: 'theater-param-preview', k, playing: false }; // @0x229260-0x229264
    }
    const pv = ROP6_THEATER_PREVIEW[p.list]; // table @0x85f114/@0x85f128; list 11 kind -1 refused @0x22920a
    if (!pv) return { hit: name, intent: 'theater-param-preview-none', k };
    outAudio.push({ op: 'play', bus: pv.kind, slot: pv.ch, id: p.value, loop: 1 }); // ChPlaySound(kind,value,ch,1,list) @0x229236
    SE.play = { list: p.list, k }; // __ChangePlaySoundState(list, pd, 0) @0x229244
    return { hit: name, intent: 'theater-param-preview', k, playing: true };
  }

  function paramAction(name, tw) { // the B016 seam, per twin action
    const E = S.editor;
    const SE = S.scriptEditer;
    const k = tw.k;
    if (tw.action === 'prev' || tw.action === 'next') { // OnAction_CmdParam_ListLBtn @0x2297c8 / ListRBtn @0x229760
      const dir = tw.action === 'next' ? 1 : -1;
      if (!SE.hold.upInside()) return { hit: name, intent: 'theater-param-consumed', k, dir }; // [0x4d1] @0x229762 / @0x2297ca
      return stepParam(name, k, dir);
    }
    if (tw.action === 'preview') return previewParam(name, k);
    const o = roP6TheaterParamOpen(E.draft, k); // TextField @0x228fb0 (list 60) / SubListBtn @0x228edc
    if (!o) return { hit: name, intent: 'theater-miss' };
    if (o.kind === 'refusal') { // CommonPop::ShowPopup_OnlyText @0x228f38-0x228f86 (host popup: B061)
      return { hit: name, intent: 'theater-param-refused', k, key: o.key, notice: roP6TheaterString(edCat.strings, o.key) };
    }
    if (o.kind === 'text') {
      if (SE.textK >= 0) return { hit: name, intent: 'theater-param-text-busy', k }; // field showing @0x228fd8-0x228fe6
      SE.textK = k; // [0x4b8] @0x228ff0
      return { hit: name, intent: 'theater-param-text', k, text: o.text, maxLen: o.maxLen, mode: o.mode };
    }
    return openPicker(name, o); // §2.5
  }

  function changeCurTab(tab, keepLast) { // __ChangeCurTab @0x2298b8 -> __SetContentControl @0x21afc4 (+ keepLast tbb @0x2299a0)
    stopPreview(true); // __ChangeCurTab @0x2298be-0x2298ca -> @0x2299e2-0x2299f2
    if (S.editor.closing) S.editor.reshown = true; // __SetContentControl CS(1) + __IsSetValueComplete(0) @0x2299d4
    const E = S.editor;
    E.tab = tab;
    E.content = roP6TheaterContentOf(E.cat, tab); // this[0x480+4*tab] @0x2299d8-0x2299dc
    E.draft = createRoP6TheaterDraft(E.content, { lists: edCat.lists, scripts: S.scripts ?? [], at: E.at, keepLast, patchPolicy: policy });
    refreshEditor();
  }

  function openEditor(o) { // SetCmdCategory @0x229c7c / SetInitData @0x229f18 + ShowUpdated @0x229468
    if (!S.editor) { // ShowUpdated hidden leg @0x2294a8-0x229556
      S.editor = {
        alpha: 0, df: roP6DeltaFrame(0, 100, 1), appear: ROP6_THEATER_EDITOR_ANIM.appear,
        closing: null, reshown: false, confirm: false, scp: null,
      };
      if (S.screen !== 55) go(55);
    } else if (S.editor.closing) S.editor.reshown = true; // shown leg: CS(1) @0x229478/@0x22948e-0x2294a6
    S.editor.cat = o.cat;
    S.editor.at = o.at; // [0x318] = cbItem @0x229c9c
    if (o.draft) {
      stopPreview(true); // SetInitData -> SetCmdCategory(cat,tab,item,0) -> __ChangeCurTab
      Object.assign(S.editor, { tab: o.tab, content: o.content, draft: o.draft });
      refreshEditor();
    } else changeCurTab(o.tab, o.keepLast);
  }

  function closeEditorUi() { // __Disappear @0x229270 -> OnSpriteEnd_CheckClose @0x228b5c Show(0)
    S.editor = null;
    if (S.screen === 55) { S.popup = null; S.screen = S.stack.pop() ?? 54; }
  }

  function changeItemEditMode(mode) { // __ChangeItemEditMode @0x231a3c
    S.itemEditMode = mode; // [0x255] @0x231b28
    const c = mode >= 2 && mode <= 8 ? mode - 1 : -1;
    if (c < 0) { if (S.editor) closeEditorUi(); return; } // @0x2321fa
    const at = S.selScript >= 0 ? (S.scripts ?? []).findIndex((r) => r.script_idx === S.selScript) : -1;
    if (at >= 0 && !S.editor) { // @0x231b34-0x231b52 -> SetInitData
      const d = decodeRoP6TheaterScript(S.scripts[at], { lists: edCat.lists, scripts: S.scripts, at, patchPolicy: policy });
      if (d) { openEditor({ cat: d.cat, tab: d.tab, content: d.content, draft: d, at }); return; }
    }
    openEditor({ cat: c, tab: 0, at: null, keepLast: true }); // SetCmdCategory(c,0,NULL,1) @0x2321ec-0x2321f4
  }

  function note(what, body) {
    const p = parseBody(body);
    S.lastResult = p.result_code;
    S.lastMessage = p.message_desc ?? '';
    S.log.push({ what, result: S.lastResult });
    return p;
  }

  function refreshStories() {
    const p = note('mystory', request('/theater/mystory', {}));
    if (p.result_code === 0) {
      S.stories = p.story ?? [];
      S.storyOrder = p.story_order ?? [];
      // §1.4: TheStoryListData [4] story_slot_expandable; count/max keys.
      S.storySlots = {
        count: Number.isFinite(p.story_slot_count) ? p.story_slot_count : S.stories.length,
        max: Number.isFinite(p.story_slot_max) ? p.story_slot_max : 100,
        expandable: Number.isFinite(p.story_slot_expandable) ? p.story_slot_expandable : 0,
      };
    }
    return p;
  }

  function refreshScenes() {
    const p = note('myscene', request('/theater/myscene', {}));
    if (p.result_code === 0) {
      S.scenes = p.scene ?? [];
      S.sceneOrder = p.scene_order ?? [];
      S.sceneSlots = {
        count: Number.isFinite(p.scene_slot_count) ? p.scene_slot_count : S.scenes.length,
        max: Number.isFinite(p.scene_slot_max) ? p.scene_slot_max : 500,
        expandable: Number.isFinite(p.scene_slot_expandable) ? p.scene_slot_expandable : 0,
      };
    }
    return p;
  }

  function go(formId) {
    if (S.screen) S.stack.push(S.screen);
    S.screen = formId;
    S.popup = null;
  }

  // Native list scroll backup and entry (§1.7): 43/44/48 store their value
  // when the menu is left; 54 stores it only in PlayTheaterPreProc.
  function listLeave(id) {
    const L = lists.get(id);
    if (L && L.desc.backup === 'close') L.backup = L.container.state.value;
  }

  function listEnter(id, mode) {
    const L = lists.get(id);
    if (!L) return;
    L.pending = mode;
    L.hold = { dir: 0, armed: false, counter: 0 };
  }

  function clearEditState() {
    S.editMode = false;
    S.editSel = new Set();
  }

  function back() {
    if (S.screen === 56 && S.picker) { // port verb: the picker closes without a pick (CB_ParamSelecterClose NULL leg @0x2296f8)
      S.picker = null; S.capture = null; S.screen = S.stack.pop() ?? 55; return S.screen;
    }
    if (S.screen === 55 && S.editor) { // port verb: Cancel without the 3-pump close (CmdEditerCB_Close(NULL) @0x23235e)
      stopPreview(true); closeEditorUi(); S.capture = null; changeItemEditMode(hasBg54() ? 0 : 1); return S.screen;
    }
    S.popup = null;
    S.capture = null;
    clearEditState();
    const from = S.screen;
    const to = S.stack.pop() ?? 0;
    S.screen = to;
    if (to === 0) S.playing = null;
    const isList = (x) => typeof x === 'number' && lists.has(x);
    if (isList(from)) listLeave(from);
    if (isList(from) || from === 'play') {
      if (from === 49 && to === 48) {
        listEnter(48, 'reset');
        go48refresh();
      } else if (isList(to)) {
        listEnter(to, 'restore');
        if (from !== 'play') {
          if (to === 43) refreshStories();
          else if (to === 44) refreshScenes();
          // to === 48 from 54: the native local __Init makes no request.
        }
      }
    }
    return S.screen;
  }

  function startPlay(kind, storyIdx, scenes) {
    if (S.screen === 54) {
      const L = lists.get(54);
      if (L) L.backup = L.container.state.value; // PlayTheaterPreProc @0x2345cc
    } else if (S.screen === 43 || S.screen === 44 || S.screen === 48) {
      listLeave(S.screen);
    }
    // Normalize wire rows (script_idx/cmd_idx/param) to player rows.
    const norm = scenes.map((s) => ({
      idx: s.idx,
      scripts: (s.scripts ?? []).map((r) => ({
        ri: r.ri ?? r.script_idx,
        ci: r.ci ?? r.cmd_idx,
        tag: r.tag ?? r.cmd_tag,
        params: (r.params ?? r.param ?? []).map((p) => roP6TheaterDecodeParam(p, policy)),
      })),
    }));
    S.playing = { kind, storyIdx, scenes: norm, at: 0, player: null };
    if (S.screen !== 'play') {
      if (S.screen) S.stack.push(S.screen);
      S.screen = 'play';
    }
    return armPlayer();
  }

  function armPlayer() {
    const P = S.playing;
    if (!P || P.at >= P.scenes.length) {
      S.playing = null;
      back();
      return [];
    }
    P.player = play.createRoP6TheaterPlay(P.scenes[P.at].scripts ?? []);
    return P.player.step();
  }

  // ---- P6-C36 list helpers -------------------------------------------------

  function currentListMode(L) {
    return (S.editMode && L.desc.editable) ? 'edit' : 'normal';
  }

  function listBaseName(L, kind) {
    return (L.desc.talk && kind === 'talk') ? L.desc.talk : L.desc.base;
  }

  function appendTrailers(L, rows) {
    const slots = L.desc.slots ? S[L.desc.slots] : null;
    rows.push({ kind: 'trailer', tpl: null, size: 85, name: 'm_pnlCurSlotCountText', trailer: 'cur' });
    if (slots && finiteOr(slots.expandable, 0) > 0) {
      rows.push({ kind: 'trailer', tpl: null, size: 188, name: 'm_pnlSlotBuy', trailer: 'slotbuy' });
    }
    if (L.id === 54) rows.push({ kind: 'trailer', tpl: null, size: 168, name: 'm_pnlTestPlay', trailer: 'testplay' });
  }

  function composeRows(L) {
    const d = L.desc;
    const rows = [];
    if (L.id === 43 || L.id === 44) {
      const stories = L.id === 43;
      const all = stories ? S.stories : S.scenes;
      const order = stories ? S.storyOrder : S.sceneOrder;
      const ord = (order && order.length) ? order : all.map((x) => x.idx);
      const slots = stories ? S.storySlots : S.sceneSlots;
      const capVal = finiteOr(slots && slots.max, Infinity);
      const cap = Math.min(ord.length, capVal);
      const byIdx = new Map(all.map((x) => [x.idx, x]));
      const items = ord.slice(0, cap).map((i) => byIdx.get(i)).filter(Boolean);
      for (const it of items) rows.push({ kind: 'item', tpl: d.base, size: L.baseHeights[d.base], data: it, dataIndex: rows.length });
      if (finiteOr(slots && slots.count, 0) < capVal) rows.push({ kind: 'create', tpl: d.base, size: L.baseHeights[d.base] });
      appendTrailers(L, rows);
    } else if (L.id === 48) {
      rows.push({ kind: 'header', tpl: d.base, size: L.headerH, name: d.header });
      const detail = S.storyDetail ?? {};
      const ord = detail.scene_order ?? [];
      const linked = detail.scene ?? [];
      const byIdx = new Map(linked.map((x) => [x.idx, x]));
      const cap = Math.min(ord.length, finiteOr(detail.scene_slot_max, Infinity));
      const items = ord.slice(0, cap).map((i) => byIdx.get(i)).filter(Boolean);
      for (const it of items) rows.push({ kind: 'item', tpl: d.base, size: L.baseHeights[d.base], data: it, dataIndex: rows.length });
      if (canAddSceneInStory(detail, policy)) {
        rows.push({ kind: 'add', tpl: d.base, size: L.baseHeights[d.base] });
      }
      appendTrailers(L, rows);
    } else if (L.id === 49) {
      rows.push({ kind: 'header', tpl: d.base, size: L.headerH, name: d.header });
      const items = [...(S.unattached ?? [])].sort((a, b) => a.idx - b.idx);
      for (const it of items) rows.push({ kind: 'item', tpl: d.base, size: L.baseHeights[d.base], data: it, dataIndex: rows.length });
    } else if (L.id === 54) {
      rows.push({ kind: 'header', tpl: d.base, size: L.headerH });
      const sc = S.scripts ?? [];
      if (sc.length && sc[0].cmd_idx === 57) {
        rows.push({ kind: 'bg', tpl: d.base, size: L.baseHeights[d.base], data: sc[0], dataIndex: 0 });
      }
      for (let i = 1; i < sc.length; i += 1) {
        const it = sc[i];
        const talk = it.cmd_idx === 3 || it.cmd_idx === 7 || it.cmd_idx === 8;
        const tpl = talk ? d.talk : d.base;
        rows.push({ kind: talk ? 'talk' : 'script', tpl, size: L.baseHeights[tpl], data: it, dataIndex: i });
      }
      appendTrailers(L, rows);
    }
    return rows;
  }

  function twinsFor(L, row, mode) {
    const t = L.desc.twins[row.kind];
    if (!t) return [];
    return mode === 'edit' ? (t.edit ?? []) : (t.normal ?? []);
  }

  function buildAbsMap(L) {
    const out = new Map();
    const templateBases = new Set([L.desc.base, L.desc.talk].filter(Boolean));
    const walk = (nodes, ax, ay, hidden, template) => {
      for (const node of nodes) {
        const x = ax + (node.runtimeX ?? node.x);
        const y = ay + (node.runtimeY ?? node.y);
        const nm = rop6UiElementName(L.bytes, infoBytes, node);
        const selfHidden = hidden || (nm ? L.hide.has(nm) : false);
        const selfTemplate = template || (nm ? templateBases.has(nm) : false);
        if (nm) {
          out.set(nm, {
            rect: { x, y, w: node.runtimeW ?? node.w, h: node.runtimeH ?? node.h },
            hidden: selfHidden,
            template: selfTemplate,
          });
        }
        if (node.children && node.children.length) walk(node.children, x, y, selfHidden, selfTemplate);
      }
    };
    walk(L.hitForm.children, 0, 0, false, false);
    return out;
  }

  // Native layout + draw rules (design §1.3/§2e). Lazily called by every API
  // that reads the active list's geometry.
  function syncList(L) {
    if (!L) return null;
    const rows = composeRows(L);
    const sig = rows.map((r) => `${r.kind}:${r.size}`).join(',');
    const c = L.container;
    if (L.pending !== null) {
      // A (re)entered menu is a new native instance: its VSBar1 is new too
      // (menu ctor -> VSBar1 ctor, e.g. SceneMenu @0x22daec), so a stale
      // thumb never survives a re-entry.
      c.newBar();
      c.setSizes(rows.map((r) => r.size));
      c.setCurrentValue(L.pending === 'reset' ? 0 : L.backup, false, true);
      L.pending = null;
      L.sig = sig;
    } else if (sig !== L.sig) {
      const v = c.state.value;
      c.setSizes(rows.map((r) => r.size));
      c.setCurrentValue(v, false, true); // NetCB rebuild restores @0x22c064
      L.sig = sig;
    }
    const mode = currentListMode(L);
    const realByName = new Map(L.realChildren.map((rc) => [rc.name, rc]));
    let testPlayRow = null;
    let slotBuyRow = null;
    let start = 0;
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      row.index = i;
      row.rowY = start - c.state.value;
      row.rect = { x: L.listRect.x, y: L.listRect.y + row.rowY, w: L.listRect.w, h: row.size };
      start += row.size;
      if (row.kind === 'trailer') {
        if (row.name === 'm_pnlTestPlay') testPlayRow = row;
        if (row.name === 'm_pnlSlotBuy') slotBuyRow = row;
        const inWindow = i >= c.state.first && i <= c.state.last;
        const normal = mode === 'normal';
        if (row.name === 'm_pnlTestPlay' || row.name === 'm_pnlSlotBuy') row.visible = inWindow && normal;
        else row.visible = inWindow;
      } else if (row.kind === 'header') {
        row.visible = c.state.first <= 0;
      } else {
        row.visible = i >= c.state.first && i <= c.state.last;
      }
      const rc = row.name ? realByName.get(row.name) : null;
      if (rc) {
        rc.visible = row.visible;
        rc.rowY = row.rowY;
        rc.node.runtimeX = rc.relX;
        rc.node.runtimeY = row.rowY + rc.relY;
      }
    }
    // When SlotBuy shows, ROP6-B23 places TestPlay at SlotBuy.y + SlotBuy.size
    // (188); strict-original keeps the native + testPlayRow.size (168) 20px
    // overlap (@0x2351f4-@0x235200). Sync hitForm runtimeY unconditionally.
    if (testPlayRow && slotBuyRow && slotBuyRow.visible) {
      placeTestPlayAfterSlotBuy(L, testPlayRow, slotBuyRow, realByName, policy);
    }
    const hide = new Set();
    hide.add(L.desc.base);
    if (L.desc.talk) hide.add(L.desc.talk);
    for (const rc of L.realChildren) if (!rc.visible) hide.add(rc.name);
    L.hide = hide;
    L.rows = rows;
    L.absMap = buildAbsMap(L);
    S.list = {
      form: L.id,
      viewport: L.listRect.h,
      value: c.state.value,
      max: c.state.max,
      first: c.state.first,
      last: c.state.last,
      offset: c.state.offset,
      alignTarget: c.state.alignTarget,
      scrolling: c.isScrolling(),
      // The menu's VSBar1 state (thumb len/pos, frame shown) as the
      // container drove it this instance (P6-B011 mfix A-02).
      bar: c.bar ? { ...c.bar.state } : null,
      listRect: { ...L.listRect },
      rows: rows.map((r) => ({
        index: r.index,
        kind: r.kind,
        name: r.name ?? null,
        size: r.size,
        rowY: r.rowY,
        rect: { ...r.rect },
        visible: r.visible,
        data: r.data ?? null,
        dataIndex: r.dataIndex ?? -1,
      })),
    };
    return S.list;
  }

  function listTwinRect(L, base, twin) {
    const map = L.twinOffsets.get(base);
    return map ? map.get(twin) : null;
  }

  function dispatchRow(L, name, action, row) {
    const id = L.id;
    if (id === 43) {
      if (action === 'create') { S.popup = { form: 50, mode: 'story-create' }; return { hit: name, intent: 'theater-popup-open' }; }
      if (action === 'edit') { go48(row.data.idx); return { hit: name, intent: 'theater-open-story' }; }
      if (action === 'play') return storyPlay(row.data.idx);
      if (action === 'upload') {
        S.selStory = row.data.idx;
        S.upload = { st: row.data.title, ss: '', sp: 0, ev: 0 };
        S.popup = { form: 51, mode: 'upload' };
        return { hit: name, intent: 'theater-popup-open' };
      }
      if (action === 'select') {
        const idx = row.data.idx;
        if (S.editSel.has(idx)) S.editSel.delete(idx); else S.editSel.add(idx);
        return { hit: name, intent: 'theater-select' };
      }
    } else if (id === 44) {
      if (action === 'create') { S.popup = { form: 50, mode: 'scene-create' }; return { hit: name, intent: 'theater-popup-open' }; }
      if (action === 'edit') { go54(row.data.idx); return { hit: name, intent: 'theater-open-scene' }; }
      if (action === 'play') return scenePlay(row.data.idx);
      if (action === 'select') {
        const idx = row.data.idx;
        if (S.editSel.has(idx)) S.editSel.delete(idx); else S.editSel.add(idx);
        return { hit: name, intent: 'theater-select' };
      }
    } else if (id === 48) {
      if (action === 'add') { go49(); return { hit: name, intent: 'theater-link-open' }; }
      if (action === 'edit') { go54(row.data.idx); return { hit: name, intent: 'theater-open-scene' }; }
      if (action === 'play') return scenePlay(row.data.idx);
      if (action === 'select') {
        const idx = row.data.idx;
        if (S.editSel.has(idx)) S.editSel.delete(idx); else S.editSel.add(idx);
        return { hit: name, intent: 'theater-select' };
      }
    } else if (id === 49) {
      if (action === 'select') {
        const idx = row.data.idx;
        if (S.linkSel.has(idx)) S.linkSel.delete(idx); else S.linkSel.add(idx);
        return { hit: name, intent: 'theater-select' };
      }
    } else if (id === 54) {
      if (action === 'edit-header') { S.popup = { form: 50, mode: 'scene-rename' }; return { hit: name, intent: 'theater-popup-open' }; }
      if (action === 'edit-script') {
        if (!edCat) return { hit: name, intent: 'theater-editor-no-tables' };
        S.selScript = row.data.script_idx; // [0x37c] @0x234d42
        const t = roP6TheaterEditTarget(row.data, policy); // __GetItemEditMode @0x23499c
        changeItemEditMode(t.mode);
        return { hit: name, intent: t.mode ? 'theater-script-edit' : 'theater-script-noedit' };
      }
      if (action === 'select') {
        const idx = row.data.script_idx;
        if (S.editSel.has(idx)) S.editSel.delete(idx); else S.editSel.add(idx);
        return { hit: name, intent: 'theater-select' };
      }
    }
    return { hit: name, intent: 'theater-miss' };
  }

  function tapList(L, x, y) {
    const c = L.container;
    const lx = x - L.listRect.x;
    const ly = y - L.listRect.y;
    if (c.isScrolling()) {
      c.touchDown(x, y);
      c.touchUp();
      return { hit: null, intent: 'theater-list-scroll' };
    }
    const mode = currentListMode(L);
    const lo = Math.max(c.state.first, L.desc.walkFrom);
    const hi = c.state.last;
    for (const row of L.rows) {
      if (row.index < lo || row.index > hi) continue;
      const base = listBaseName(L, row.kind);
      for (const [name, action] of twinsFor(L, row, mode)) {
        if (action === 'play' && !L.desc.playGate(row.data)) continue;
        const off = listTwinRect(L, base, name);
        if (!off) continue;
        const rx = off.x;
        const ry = row.rowY + off.y;
        if (lx >= rx && lx < rx + off.w && ly >= ry && ly < ry + off.h) {
          c.touchUp();
          return dispatchRow(L, name, action, row);
        }
      }
    }
    c.touchDown(x, y);
    c.touchUp();
    return { hit: null, intent: 'theater-miss' };
  }

  function pressScroll(dir) {
    const L = lists.get(S.screen);
    if (!L) return;
    L.hold.dir = dir; // 1 = up, 2 = down
    L.hold.counter = 0;
    L.hold.armed = false;
  }

  function releaseScroll(inside) {
    const L = lists.get(S.screen);
    if (!L) return;
    const h = L.hold;
    const dir = h.dir;
    if (!inside) { h.dir = 0; h.counter = 0; h.armed = false; return; }
    h.dir = 0;
    h.counter = 0;
    if (h.armed) { h.armed = false; h.counter = 0; return; } // no step
    const c = L.container;
    const d = L.desc.steps; // OnAction single step: first∓3 (first∓5 for 54)
    c.setAlignBaseValueByItemIdx(c.state.first + (dir === 1 ? d.up : d.down));
  }

  function tapScroll(L, name) {
    const c = L.container;
    if (name === 'm_pnlTouch_ScrollBtn_Top') { c.setAlignBaseValueByItemIdx(0); return { hit: name, intent: 'theater-scroll-top' }; }
    if (name === 'm_pnlTouch_ScrollBtn_Bottom') { c.setAlignBaseValueByItemIdx(c.count() - 1); return { hit: name, intent: 'theater-scroll-bottom' }; }
    if (name === 'm_pnlTouch_ScrollBtn_Up') { pressScroll(1); releaseScroll(true); return { hit: name, intent: 'theater-scroll-up' }; }
    if (name === 'm_pnlTouch_ScrollBtn_Down') { pressScroll(2); releaseScroll(true); return { hit: name, intent: 'theater-scroll-down' }; }
    return { hit: name, intent: 'theater-scroll-miss' };
  }

  function listIdWordOf(L) {
    const els = mounted.get(L.id).elements;
    return (control) => {
      let w = rop6ShownIdWord(control);
      const row = els.find((e) => e.offset === control.offset);
      const nm = row ? row.name : '';
      if (!row && control.offset !== undefined && (control.children ?? []).length === 0) w |= ROP6_ID_HIDDEN;
      if (nm && L.hide.has(nm)) w |= ROP6_ID_HIDDEN;
      const inEditBar = nm.indexOf('BottomBar_Edit') >= 0;
      const inNormalBar = nm.indexOf('m_pnlBottomBar_Touch_') === 0;
      if (!S.editMode && inEditBar) w |= ROP6_ID_HIDDEN;
      if (S.editMode && inNormalBar) w |= ROP6_ID_HIDDEN;
      if (L.id === 54 && !S.editMode) {
        const C = ROP6_THEATER_EDITOR_CATEGORIES.find((c) => c.twin === nm);
        if (C && !roP6TheaterBarTwinLive(C.cat, S.itemEditMode)) w |= ROP6_ID_HIDDEN;
      }
      // __ChangeMode (43 @0x238ff8, 44 @0x22d3b8, 48 @0x21e264, 54 @0x23268c):
      // Edit is shown only in normal mode, EditConfirm and Help only in edit
      // mode, and Cancel is never hidden.
      if (S.editMode && nm === 'm_pnlTopBar_Touch_EditBtn') w |= ROP6_ID_HIDDEN;
      if (!S.editMode && (nm === 'm_pnlTopBar_Touch_EditConfirmBtn' || nm === 'm_pnlTopBar_Touch_HelpBtn')) w |= ROP6_ID_HIDDEN;
      return w;
    };
  }

  function hitListFormName(L, x, y) {
    syncList(L);
    const els = mounted.get(L.id).elements;
    const hit = formHitAt(L.hitForm, Math.trunc(x), Math.trunc(y), { idWordOf: listIdWordOf(L) });
    if (!hit || !hit.control) return null;
    const row = els.find((e) => e.offset === hit.control.offset);
    return row ? row.name : null;
  }

  function listTouchDown(L, x, y) {
    const name = hitListFormName(L, x, y);
    if (name === 'm_pnlItemList') {
      const wasScrolling = L.container.isScrolling();
      L.container.touchDown(x, y);
      S.capture = { form: L.id, kind: 'list', downX: x, downY: y, dragged: false, wasScrolling };
      return { hit: 'm_pnlItemList', intent: 'theater-list-press' };
    }
    if (name === 'm_pnlTouch_ScrollBtn_Up' || name === 'm_pnlTouch_ScrollBtn_Down') {
      pressScroll(name === 'm_pnlTouch_ScrollBtn_Up' ? 1 : 2);
      S.capture = { form: L.id, kind: 'scroll-btn', name };
      return { hit: name, intent: 'theater-scroll-press' };
    }
    S.capture = { form: 'tap' };
    return { hit: null, intent: 'theater-press-deferred' };
  }

  function listTouchMove(c, x, y) {
    const L = lists.get(c.form);
    if (!L || S.screen !== c.form || S.popup) return { intent: 'theater-move' };
    if (c.kind === 'scroll-btn') {
      const e = L.absMap.get(c.name);
      if (!e || !inRect(e.rect, x, y)) releaseScroll(false);
      return { intent: 'theater-move' };
    }
    L.container.touchMove(x, y);
    if (Math.abs((y | 0) - (c.downY | 0)) > 0) c.dragged = true;
    syncList(L);
    return { hit: 'm_pnlItemList', intent: 'theater-list-scroll', value: L.container.state.value };
  }

  function listTouchUp(c, x, y, opts) {
    const L = lists.get(c.form);
    if (!L || S.screen !== c.form || S.popup) {
      if (L && c.kind === 'list') L.container.touchUp();
      if (L && c.kind === 'scroll-btn') releaseScroll(false);
      return { hit: null, intent: 'theater-capture-lost' };
    }
    if (c.kind === 'scroll-btn') {
      const e = L.absMap.get(c.name);
      const inside = !!e && inRect(e.rect, x, y);
      releaseScroll(inside);
      syncList(L);
      return inside
        ? { hit: c.name, intent: c.name === 'm_pnlTouch_ScrollBtn_Up' ? 'theater-scroll-up' : 'theater-scroll-down' }
        : { hit: null, intent: 'theater-scroll-cancel' };
    }
    applyListFlick(L.container, opts.flick ?? null);
    const moved = c.dragged || L.container.state.flicking || c.wasScrolling;
    L.container.touchUp();
    syncList(L);
    if (moved) return { hit: 'm_pnlItemList', intent: 'theater-list-scroll', value: L.container.state.value };
    if (inRect(L.listRect, x, y)) return tapList(L, x, y);
    return { hit: null, intent: 'theater-miss' };
  }

  function tapListForm(id, x, y, text) {
    const L = lists.get(id);
    const name = hitListFormName(L, x, y);
    if (!name) return { hit: null, intent: 'theater-miss' };
    if (name === 'm_pnlItemList') return tapList(L, x, y);
    if (ROP6_THEATER_SCROLL_TWINS.includes(name)) return tapScroll(L, name);
    return tapScreen(id, name, x, y, text);
  }

  const api = {
    state: S,
    mounted,
    patchPolicy: policy,
    get catalogs() { return edCat; },
    /** Entry chain: code 50 status, then form 43. Returns the status body. */
    enter() {
      buildCatalogs();
      S.editor = null;
      S.picker = null;
      S.capture = null;
      clearEditState();
      S.scriptEditer = newScriptEditer();
      outAudio = [];
      outEvents = [];
      S.itemEditMode = 0;
      const body = request('/theater/status', {});
      const p = note('status', body);
      if (p.result_code !== 0) return body;
      refreshStories();
      refreshScenes();
      S.screen = 43;
      S.stack = [];
      listEnter(43, 'reset'); // Theater entry: StoryMenu::Create(0,1)
      return body;
    },
    back,
    /** Current screen's named touch rects (for hosts/tests). List forms read
     *  the native anchored fold; elsewhere the post-shift blob rect. A hidden
     *  real child (or a node under one) returns null; row-template twins keep
     *  their anchored template (row 0 at scroll 0) rect. */
    touchRect(name) {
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
    },
    /** Item-row rect. List forms return the live container row rect among the
     *  data rows whose template is `templateName`; other forms keep the old
     *  template-pitch stamp. */
    itemRect(templateName, listName, row) {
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
    },
    /** The live absolute clone rect for container row `index` when it tests
     *  `twin` in the current mode/gate, else null. */
    rowTouchRect(twin, index) {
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
    },
    /** The native list view (plain data) for the active screen, else null. */
    listView() {
      const L = lists.get(S.screen);
      if (!L || S.popup) return null;
      return syncList(L);
    },
    /** One guest tick (design §2g): sync, container update, then the
     *  ScrollBtn hold repeat. Popups do not block. */
    tick() {
      outEvents = [];
      if (S.editor || S.scriptEditer.hold.state.k >= 0) tickEditor();
      if (S.picker) tickPicker();
      const onEd = S.screen === 55 || S.screen === 56;
      const L = lists.get(onEd ? 54 : S.screen); // 54's SContainer::Update keeps running under 55 and 56 (@0x23691c)
      if (!L || S.popup) {
        const out = { form: S.screen, value: 0, scrolling: false };
        if (outEvents.length) out.events = outEvents;
        return withAudio(out);
      }
      syncList(L);
      const c = L.container;
      c.update();
      const h = L.hold;
      if (h.dir) {
        if (!h.armed) {
          h.counter += 1;
          if (h.counter > 5) h.armed = true;
        } else {
          const d = L.desc.steps;
          c.setAlignBaseValueByItemIdx(c.state.first + (h.dir === 1 ? d.holdUp : d.holdDown));
        }
      }
      syncList(L);
      const P = S.picker;
      const E = S.editor;
      const moving = P
        ? P.alpha !== 100 || !!P.closing || sgMoving(P.left) || sgMoving(P.right) || sgMoving(P.close) || P.sc.isScrolling() || P.page.dir !== 0 || P.selected != null
        : !!E && (E.appear > 0 || !!E.closing || S.scriptEditer.hold.state.k >= 0);
      const out = { form: onEd ? S.screen : L.id, value: P ? P.sc.state.value : c.state.value, scrolling: c.isScrolling() || moving };
      if (outEvents.length) out.events = outEvents;
      return withAudio(out);
    },
    pressScroll(dir) {
      pressScroll(dir === 'up' ? 1 : 2);
    },
    releaseScroll(inside) {
      releaseScroll(!!inside);
    },
    tap(x, y, text) {
      if (S.screen === 0) return { hit: null, intent: 'theater-closed' };
      if (S.screen === 'play') return tapPlay(x, y);
      if (onEditorScreens()) { // DOWN then UP at one point (cflUi::ProcessInputEvent_Touch capture)
        const d = inputDown(x, y);
        const u = inputUp(x, y);
        return withAudio(u ?? d ?? { hit: null, intent: 'theater-miss' });
      }
      const id = S.popup ? S.popup.form : S.screen;
      // P6-C36: live list forms route through the native container model.
      if (!S.popup && lists.has(id)) return tapListForm(id, x, y, text);
      // The engine shows exactly one bottom bar (normal vs edit mode);
      // the blob stacks both, so hide the inactive bar for hit-testing.
      const els = mounted.get(id).elements;
      const idWordOf = (control) => {
        let w = rop6ShownIdWord(control);
        const row = els.find((e) => e.offset === control.offset);
        const nm = row ? row.name : '';
        // [p6-THM] F1: a nameless touchable LEAF can never route (hitName
        // needs the binder row), so it must not swallow the named twin
        // beneath: form-43 @1396 (0xc000, the Update twin over UploadBtn
        // @1364) hides. Leaf-only: containers keep their subtrees.
        // (Form-55 @48 is the only other nameless bit14 twin; it has a
        // child, keeps swallowing its empty band to the same miss. THM1.)
        if (!row && control.offset !== undefined && (control.children ?? []).length === 0) w |= ROP6_ID_HIDDEN;
        const inEditBar = nm.indexOf('BottomBar_Edit') >= 0;
        const inNormalBar = nm.indexOf('m_pnlBottomBar_Touch_') === 0;
        if (!S.editMode && inEditBar) w |= ROP6_ID_HIDDEN;
        if (S.editMode && inNormalBar) w |= ROP6_ID_HIDDEN;
        // Topbar slot states (R12): EditConfirm only in edit mode.
        const isConfirm = nm.endsWith('EditConfirmBtn');
        const isCancelEdit = nm.endsWith('CancelBtn') || (nm.endsWith('EditBtn') && !isConfirm);
        if (!S.editMode && isConfirm) w |= ROP6_ID_HIDDEN;
        if (S.editMode && isCancelEdit && nm.indexOf('TopBar') >= 0) w |= ROP6_ID_HIDDEN;
        return w;
      };
      const name = hitName(mounted.get(id), x, y, idWordOf);
      if (!name) return { hit: null, intent: 'theater-miss' };
      if (S.popup) return tapPopup(name, text);
      return tapScreen(id, name, x, y, text);
    },
    touchDown(x, y) {
      if (onEditorScreens()) return withAudio(inputDown(x, y) ?? { hit: null, intent: 'theater-press' });
      const L = !S.popup ? lists.get(S.screen) : null;
      if (L) return listTouchDown(L, x, y);
      S.capture = { form: 'tap' }; // other screens keep the atomic UP model
      return { hit: null, intent: 'theater-press-deferred' };
    },
    touchMove(x, y) {
      if (onEditorScreens()) return withAudio(inputMove(x, y) ?? { intent: 'theater-move' });
      const c = S.capture;
      if (c && (c.kind === 'list' || c.kind === 'scroll-btn')) return listTouchMove(c, x, y);
      return { intent: 'theater-move' };
    },
    touchUp(x, y, opts = {}) {
      const c = S.capture;
      if (c && c.form === 'tap') { S.capture = null; return api.tap(x, y); }
      if (c && (c.kind === 'list' || c.kind === 'scroll-btn')) { S.capture = null; return listTouchUp(c, x, y, opts); }
      if (!onEditorScreens()) { S.capture = null; return { hit: null, intent: 'theater-capture-lost' }; }
      return withAudio(inputUp(x, y, opts.flick ?? null) ?? { hit: null, intent: 'theater-release' });
    },
    /** Hardware back key (§1.11): no theater IBackButtonProcObj -> ProcBackButton @0x1a6050 returns 0; the bridge's
     *  quit dialog is the host's (B061). No state change, no sound. */
    backKey() { return { handled: false, intent: 'theater-backkey-unhandled' }; },
    /** QA staging hook (shell `draft`): decodes ci+params into the open editor
     *  without moving the bar mode. */
    setDraft(ci, params) {
      if (!edCat) return { refusal: 'theater-editor-no-tables' };
      if (!S.editor) return { refusal: 'theater-editor-closed' };
      const d = decodeRoP6TheaterScript({ ci, params: params.map(String) }, { lists: edCat.lists, scripts: S.scripts ?? [], at: null, patchPolicy: policy });
      if (!d) return { refusal: 'theater-draft-noedit' };
      Object.assign(S.editor, { cat: d.cat, tab: d.tab, content: d.content, draft: d });
      refreshEditor();
      return { content: d.content, complete: S.editor.complete };
    },
    /** TF_onDismiss @0x229564: the host text field closed (ok = OK, else cancel). */
    paramText(text, ok = true) {
      const SE = S.scriptEditer;
      const E = S.editor;
      const k = SE.textK;
      SE.textK = -1; // @0x22959e-0x2295a2 (both legs)
      if (!ok || !E || k < 0 || k >= E.draft.params.length) return { changed: false };
      const p = E.draft.params[k];
      p.text = roP6TheaterCheckText(String(text ?? ''), edCat.textRule); // assign @0x2295bc + CheckString(..,64) @0x2295ca
      refreshEditor(); // __IsSetValueComplete(this, 0) @0x2295d2
      return { changed: true, k, text: p.text, complete: S.editor.complete };
    },
    /** CB_SoundEnd @0x229110: the host's preview channel ended (list = ChPlaySound's 5th operand @0x229230). */
    previewEnded(list) {
      const SE = S.scriptEditer;
      if (!SE.play || SE.play.list !== list) return { resumed: false };
      if (list === 10) outAudio.push({ op: 'play', bus: 0, slot: 0, id: edCat.menuBgm, loop: -1 }); // no ChStopSound
      SE.play = null;
      if (S.editor) refreshEditor();
      return withAudio({ resumed: list === 10 });
    },
    /** Host-set upload fields (Name->st, Notice->ss, SpoilerType->sp,
     *  Entry radio->ev; INFERENCE from form-51 control names — G9, the
     *  guest UploadPopup is unread, not guest-byte-derived). */
    setUpload(patch) {
      Object.assign(S.upload, patch);
    },
    /** Local-file bundle import (port capability; the native import
     *  arming is unproven — G2/G3). parseBundle/importBundle inject the
     *  theater-bundle.js codec. */
    importBundle(text, parseBundle, importInto) {
      const r = parseBundle(text);
      if (r.refusal) return { refusal: r.refusal };
      const made = importInto(server.state, r.bundle);
      refreshStories();
      refreshScenes();
      return made;
    },
  };

  function tapPlay(x, y) {
    const P = S.playing;
    if (!P || !P.player) return { hit: null, intent: 'theater-play-idle' };
    void x;
    void y;
    let events = P.player.tap();
    events = events.length ? events.concat(P.player.step()) : P.player.step();
    if (P.player.finished) {
      P.at += 1;
      events = events.concat(armPlayer());
      if (!S.playing) return { hit: 'play', intent: 'theater-play-end', events };
    }
    return { hit: 'play', intent: 'theater-play-step', events };
  }

  function storyPlay(storyIdx) {
    const p = note('loadstory', request(`/theater/loadstory/${storyIdx}`, {}));
    if (p.result_code !== 0) return { hit: 'play', intent: 'theater-play-failed' };
    const scenes = (p.scene_data ?? []).map((d) => ({ idx: d.scene_idx, scripts: d.script_json ?? [] }));
    const events = startPlay('story', storyIdx, scenes);
    return { hit: 'play', intent: 'theater-play-start', events };
  }

  function scenePlay(sceneIdx) {
    const p = note('loadscene', request(`/theater/loadscene/${sceneIdx}`, {}));
    if (p.result_code !== 0) return { hit: 'play', intent: 'theater-play-failed' };
    const events = startPlay('scene', -1, [{ idx: sceneIdx, scripts: p.script_json ?? [] }]);
    return { hit: 'play', intent: 'theater-play-start', events };
  }

  function confirmNamePopup(mode, value) {
    if (mode === 'story-create') {
      const p = note('createstory', request('/theater/createstory', { st: value }));
      if (p.result_code === 0) refreshStories();
    } else if (mode === 'scene-create') {
      const p = note('createscene', request('/theater/createscene', { st: value }));
      if (p.result_code === 0) refreshScenes();
    } else if (mode === 'story-rename' && S.selStory >= 0) {
      const p = note('modifyStory', request('/theater/modifyStory', { si: String(S.selStory), st: value }));
      if (p.result_code === 0) {
        refreshStories();
        if (S.screen === 48) go48refresh();
      }
    } else if (mode === 'scene-rename' && S.selScene >= 0) {
      const p = note('modifyScene', request('/theater/modifyScene', { si: String(S.selScene), st: value }));
      if (p.result_code === 0) refreshScenes();
    } else if (mode === 'board-search') {
      S.boardSearch = value;
      const p = note('board', request('/theaterboard/all/1', { qry: value }));
      S.board = p.entries ?? [];
      S.boardTab = 'Search';
    }
  }

  function tapPopup(name, text) {
    const P = S.popup;
    if (name === 'm_pnlTouch_CloseBtn') {
      S.popup = null;
      return { hit: name, intent: 'theater-popup-close' };
    }
    if (P.form === 50) {
      // NameEdit: input confirm creates/renames/searches (mode-set by opener).
      if (name === 'm_pnlTouch_CreateBtn' || name === 'm_pnlTouch_SearchBtn') {
        confirmNamePopup(P.mode, text ?? '');
        S.popup = null;
        return { hit: name, intent: 'theater-name-confirm' };
      }
      return { hit: name, intent: 'theater-popup-input' };
    }
    if (P.form === 51) {
      if (name === 'm_pnlTouch_UploadBtn' || name === 'm_pnlTouch_UpdateBtn') {
        const p = note('uploadStory', request('/theaterboard/uploadStory', {
          si: String(S.selStory), st: S.upload.st, ss: roP6TheaterB64Str(S.upload.ss ?? ''), sp: String(S.upload.sp), ev: String(S.upload.ev),
        }));
        S.popup = null;
        return { hit: name, intent: p.result_code === 0 ? 'theater-upload-ok' : 'theater-upload-failed' };
      }
      if (name === 'm_pnlTouch_EntryBtn') { S.upload.ev = 1; return { hit: name, intent: 'theater-upload-entry' }; }
      if (name === 'm_pnlTouch_NoEntryBtn') { S.upload.ev = 0; return { hit: name, intent: 'theater-upload-noentry' }; }
      if (name === 'm_pnlTouch_SpoilerLeftBtn') { S.upload.sp = 0; return { hit: name, intent: 'theater-upload-sp' }; }
      if (name === 'm_pnlTouch_SpoilerRightBtn') { S.upload.sp = 1; return { hit: name, intent: 'theater-upload-sp' }; }
      if (name === 'm_pnlTouch_InputArea_Name' && text !== undefined) S.upload.st = text;
      if (name === 'm_pnlTouch_InputArea_Notice' && text !== undefined) S.upload.ss = text;
      return { hit: name, intent: 'theater-popup-input' };
    }
    if (P.form === 52) {
      const m = /^m_pnlTouch_ReasonBtn(\d)$/.exec(name);
      if (m) {
        S.declareReason = Number(m[1]);
        const p = note('reportabuse', request('/theaterboard/reportabuse', {}));
        S.lastStatic = p.result_code;
        S.popup = null;
        return { hit: name, intent: 'theater-declare-sent' };
      }
      return { hit: name, intent: 'theater-popup-input' };
    }
    return { hit: name, intent: 'theater-popup-miss' };
  }

  function rowFromY(id, listName, templateName, y) {
    const m = mounted.get(id);
    const list = rowRect(m, listName);
    const tpl = rowRect(m, templateName);
    if (!list || !tpl || tpl.h <= 0) return -1;
    const row = Math.floor((y - list.y) / tpl.h);
    return row >= 0 ? row : -1;
  }

  /** ScriptFuncData::DecodeParam @0x20f6b0 on every script_json param (SetSceneInfo @0x20ed10). */
  function ingestScripts(json) {
    return (json ?? []).map((r) => ({ ...r, param: (r.param ?? []).map((p) => roP6TheaterDecodeParam(p, policy)) }));
  }

  function captureScriptSlots(p) {
    S.scriptSlots = {
      count: Number.isFinite(p.script_slot_count) ? p.script_slot_count : (S.scripts ?? []).length,
      max: Number.isFinite(p.script_slot_max) ? p.script_slot_max : 500,
      expandable: Number.isFinite(p.script_slot_expandable) ? p.script_slot_expandable : 0,
    };
  }

  function topHelp(hit, key) {
    const out = { hit, intent: 'theater-help', key };
    if (edCat) out.url = roP6TheaterString(edCat.strings, key);
    return out;
  }

  function go48(storyIdx) {
    listLeave(43); // 43 -> 48 resets (SceneInStory::Create(story,0,1) @0x237d22)
    clearEditState();
    S.selStory = storyIdx;
    const p = note('story', request(`/theater/story/${storyIdx}`, {}));
    S.storyDetail = p.result_code === 0 ? p : null;
    go(48);
    listEnter(48, 'reset');
  }

  function go49() {
    listLeave(48);
    clearEditState();
    const p = note('unattached', request('/theater/unattachedScene', {}));
    S.unattached = p.result_code === 0 ? (p.scene ?? []) : [];
    S.linkSel = new Set();
    go(49);
    listEnter(49, 'reset');
  }

  function go54(sceneIdx) {
    listLeave(S.screen);
    S.selScene = sceneIdx;
    S.selScript = -1;
    clearEditState();
    const p = note('loadscene', request(`/theater/loadscene/${sceneIdx}`, {}));
    S.scripts = p.result_code === 0 ? ingestScripts(p.script_json) : [];
    if (p.result_code === 0) captureScriptSlots(p);
    S.editor = null;
    S.scriptEditer = newScriptEditer();
    S.picker = null;
    S.capture = null;
    S.itemEditMode = hasBg54() ? 0 : 1; // SceneEditer::__Init @0x23494e-0x234958
    go(54);
    listEnter(54, 'reset');
  }

  function tapTabs(name) {
    if (name === 'm_pnlBottomBar_Touch_StartBtn') { listLeave(S.screen); clearEditState(); refreshStories(); S.screen = 43; S.stack = []; listEnter(43, 'reset'); return true; }
    if (name === 'm_pnlBottomBar_Touch_SceneBtn') { listLeave(S.screen); clearEditState(); refreshScenes(); S.screen = 44; S.stack = []; listEnter(44, 'reset'); return true; }
    if (name === 'm_pnlBottomBar_Touch_StorageBtn') {
      listLeave(S.screen);
      clearEditState();
      const p = note('archives', request('/theaterboard/archives', {}));
      S.storage = p.entries ?? [];
      S.screen = 45; S.stack = [];
      return true;
    }
    if (name === 'm_pnlBottomBar_Touch_BoardBtn') {
      listLeave(S.screen);
      clearEditState();
      const p = note('board', request('/theaterboard/all/1', {}));
      S.board = p.entries ?? [];
      S.screen = 46; S.stack = [];
      return true;
    }
    if (name === 'm_pnlBottomBar_Touch_OtherBtn') { listLeave(S.screen); clearEditState(); S.screen = 47; S.stack = []; return true; }
    if (name === 'm_pnlBottomBar_Touch_HelpBtn') return 'help';
    return false;
  }

  function tapScreen(id, name, x, y) {
    const tabs = tapTabs(name);
    if (tabs === true) return { hit: name, intent: 'theater-tab' };
    if (tabs === 'help') return { hit: name, intent: 'theater-help' };
    if (name === 'm_pnlTouch_SlotBuyBtn') {
      const p = note('expandSlot', request('/theater/expandSlot', {}));
      S.lastStatic = p.result_code;
      return { hit: name, intent: 'theater-slotbuy' };
    }
    if (id === 43) return tap43(name, y);
    if (id === 44) return tap44(name, y);
    if (id === 45) return tap45(name, y);
    if (id === 46) return tap46(name, y);
    if (id === 47) return tap47(name);
    if (id === 48) return tap48(name, y);
    if (id === 49) return tap49(name, y);
    if (id === 53) return tap53(name);
    if (id === 54) return tap54(name, y);
    return { hit: name, intent: 'theater-unmapped' };
  }

  function tap43(name, y) {
    if (name === 'm_pnlTopBar_Touch_CancelBtn' && S.editMode) {
      S.editMode = false; S.editSel = new Set();
      return { hit: name, intent: 'theater-edit-cancel' };
    }
    if (name === 'm_pnlTopBar_Touch_CancelBtn') {
      S.screen = 0; S.stack = []; S.playing = null;
      return { hit: name, intent: 'theater-exit' };
    }
    if (name === 'm_pnlTopBar_Touch_HelpBtn') return topHelp(name, 'help_url_story_edit_mode');
    if (name === 'm_pnlTopBar_Touch_EditBtn') { S.editMode = true; return { hit: name, intent: 'theater-edit-on' }; }
    if (name === 'm_pnlTopBar_Touch_EditConfirmBtn') {
      S.editMode = false; S.editSel = new Set();
      return { hit: name, intent: 'theater-edit-off' };
    }
    if (name === 'm_sgBottomBar_Edit_Touch_DeleteBtn') {
      for (const idx of [...S.editSel]) {
        const p = note('removestory', request('/theater/removestory', { qry: String(idx) }));
        if (p.result_code !== 0) break;
      }
      S.editSel = new Set();
      refreshStories();
      return { hit: name, intent: 'theater-delete' };
    }
    if (name === 'm_sgBottomBar_Edit_Touch_SelAllBtn') {
      S.editSel = new Set(S.stories.map((s) => s.idx));
      return { hit: name, intent: 'theater-selall' };
    }
    const mv = /^m_sgBottomBar_Edit_Touch_Move(Up|10Up|Top|Bottom|10Down|Down)Btn$/.exec(name);
    if (mv && S.editSel.size === 1) {
      const [a] = [...S.editSel];
      const order = (S.storyOrder && S.storyOrder.length) ? S.storyOrder.slice() : S.stories.map((s) => s.idx);
      const deltas = { Up: -1, '10Up': -10, Top: -order.length, Bottom: order.length, '10Down': 10, Down: 1 };
      const pair = movePair(order, a, deltas[mv[1]]);
      if (pair) {
        const p = note('orderStory', request('/theater/changeAuthorStoryOrder', { qry: `${pair[0]}|${pair[1]}` }));
        if (p.result_code === 0) { S.stories = p.story ?? S.stories; S.storyOrder = p.story_order ?? []; }
      }
      return { hit: name, intent: 'theater-move' };
    }
    void y;
    // Row twins are hidden (P6-C36): dispatched by tapList/dispatchRow.
    return { hit: name, intent: 'theater-miss' };
  }

  function tap44(name, y) {
    if (name === 'm_pnlTopBar_Touch_CancelBtn' && S.editMode) {
      S.editMode = false; S.editSel = new Set();
      return { hit: name, intent: 'theater-edit-cancel' };
    }
    if (name === 'm_pnlTopBar_Touch_CancelBtn') { back(); return { hit: name, intent: 'theater-back' }; }
    if (name === 'm_pnlTopBar_Touch_HelpBtn') return topHelp(name, 'help_url_scene_edit_mode');
    if (name === 'm_pnlTopBar_Touch_EditBtn') { S.editMode = true; return { hit: name, intent: 'theater-edit-on' }; }
    if (name === 'm_pnlTopBar_Touch_EditConfirmBtn') {
      S.editMode = false; S.editSel = new Set();
      return { hit: name, intent: 'theater-edit-off' };
    }
    if (name === 'm_sgBottomBar_Edit_Touch_DeleteBtn') {
      for (const idx of [...S.editSel]) {
        const p = note('removescene', request('/theater/removescene', { qry: String(idx) }));
        if (p.result_code !== 0) break;
      }
      S.editSel = new Set();
      refreshScenes();
      return { hit: name, intent: 'theater-delete' };
    }
    if (name === 'm_sgBottomBar_Edit_Touch_CopyBtn' && S.editSel.size > 0) {
      const p = note('cloneScene', request('/theater/cloneScene', { qry: [...S.editSel].join('^') }));
      if (p.result_code === 0) refreshScenes();
      S.editSel = new Set();
      return { hit: name, intent: 'theater-clone' };
    }
    if (name === 'm_sgBottomBar_Edit_Touch_SelAllBtn') {
      S.editSel = new Set(S.scenes.map((s) => s.idx));
      return { hit: name, intent: 'theater-selall' };
    }
    const mv = /^m_sgBottomBar_Edit_Touch_Move(Up|10Up|Top|Bottom|10Down|Down)Btn$/.exec(name);
    if (mv && S.editSel.size === 1) {
      const [a] = [...S.editSel];
      const order = (S.sceneOrder && S.sceneOrder.length) ? S.sceneOrder.slice() : S.scenes.map((s) => s.idx);
      const deltas = { Up: -1, '10Up': -10, Top: -order.length, Bottom: order.length, '10Down': 10, Down: 1 };
      const pair = movePair(order, a, deltas[mv[1]]);
      if (pair) {
        const p = note('orderScene', request('/theater/changeAuthorSceneOrder', { qry: `${pair[0]}|${pair[1]}` }));
        if (p.result_code === 0) { S.scenes = p.scene ?? S.scenes; S.sceneOrder = p.scene_order ?? []; }
      }
      return { hit: name, intent: 'theater-move' };
    }
    void y;
    // Row twins are hidden (P6-C36): dispatched by tapList/dispatchRow.
    return { hit: name, intent: 'theater-miss' };
  }

  function tap45(name, y) {
    if (name === 'm_pnlTopBar_Touch_CancelBtn') { back(); return { hit: name, intent: 'theater-back' }; }
    if (name === 'm_pnlTouch_MyStoryBtn') {
      const p = note('mystory', request('/theaterboard/mystory', {}));
      S.board = p.entries ?? [];
      return { hit: name, intent: 'theater-board' };
    }
    if (name === 'm_pnlTouch_DownloadStoryBtn') {
      return { hit: name, intent: 'theater-import-request' };
    }
    void y;
    return { hit: name, intent: 'theater-miss' };
  }

  function tap46(name, y) {
    if (name === 'm_pnlTouch_CancelBtn') { back(); return { hit: name, intent: 'theater-back' }; }
    const tab = /^m_pnlTouch_Tab(AllView|MyStory|TopDown|Event|Search)$/.exec(name);
    if (tab) {
      if (tab[1] === 'Search') {
        S.popup = { form: 50, mode: 'board-search' };
        return { hit: name, intent: 'theater-popup-open' };
      }
      const urls = { AllView: '/theaterboard/all/1', MyStory: '/theaterboard/mystory', TopDown: '/theaterboard/playranking', Event: '/theaterboard/eventapplied' };
      const p = note('board', request(urls[tab[1]], {}));
      S.board = p.entries ?? [];
      S.boardTab = tab[1];
      return { hit: name, intent: 'theater-board' };
    }
    if (/^m_pnlTouch_PageBtn_/.test(name)) return { hit: name, intent: 'theater-page' };
    if (name === 'm_pnlTouch_BoardItem') {
      const row = rowFromY(46, 'm_pnlItemList', 'm_pnlBoardItemBase', y);
      const item = row >= 0 ? (S.board ?? [])[row] : null;
      if (!item) return { hit: name, intent: 'theater-miss' };
      S.boardItem = item;
      go(53);
      return { hit: name, intent: 'theater-open-board' };
    }
    return { hit: name, intent: 'theater-miss' };
  }

  function tap47(name) {
    if (name === 'm_pnlTopBar_Touch_CancelBtn') { back(); return { hit: name, intent: 'theater-back' }; }
    if (name === 'm_pnlTouch_MainMenuBtn') {
      S.screen = 0; S.stack = []; S.playing = null;
      return { hit: name, intent: 'theater-exit' };
    }
    if (name === 'm_pnlTouch_PointShopBtn') return { hit: name, intent: 'theater-pointshop' };
    if (name === 'm_pnlTouch_PostBoxBtn') return { hit: name, intent: 'theater-postbox' };
    if (name === 'm_pnlTouch_OptionBtn') return { hit: name, intent: 'theater-option' };
    return { hit: name, intent: 'theater-miss' };
  }

  function tap48(name, y) {
    if (name === 'm_pnlTopBar_Touch_CancelBtn' && S.editMode) {
      S.editMode = false; S.editSel = new Set();
      return { hit: name, intent: 'theater-edit-cancel' };
    }
    if (name === 'm_pnlTopBar_Touch_CancelBtn') { back(); return { hit: name, intent: 'theater-back' }; }
    if (name === 'm_pnlTopBar_Touch_HelpBtn') return { hit: name, intent: 'theater-noop' }; // OnAction_TopBar_HelpBtn @0x21fb88
    if (name === 'm_pnlTopBar_Touch_EditBtn') { S.editMode = true; return { hit: name, intent: 'theater-edit-on' }; }
    if (name === 'm_pnlTopBar_Touch_EditConfirmBtn') {
      S.editMode = false; S.editSel = new Set();
      return { hit: name, intent: 'theater-edit-off' };
    }
    if (name === 'm_sgStoryNameItem_Touch_EditBtn') {
      S.popup = { form: 50, mode: 'story-rename' };
      return { hit: name, intent: 'theater-popup-open' };
    }
    if (name === 'm_sgBottomBar_Edit_Touch_DeleteBtn') {
      for (const idx of [...S.editSel]) {
        const p = note('removeStoryScene', request('/theater/removeStoryScene', { si: String(S.selStory), qry: String(idx) }));
        if (p.result_code !== 0) break;
      }
      S.editSel = new Set();
      go48refresh();
      return { hit: name, intent: 'theater-unlink' };
    }
    const mv = /^m_sgBottomBar_Edit_Touch_Move(Up|10Up|Top|Bottom|10Down|Down)Btn$/.exec(name);
    if (mv && S.editSel.size === 1) {
      const [a] = [...S.editSel];
      const order = (S.storyDetail?.scene_order ?? []).slice();
      const deltas = { Up: -1, '10Up': -10, Top: -order.length, Bottom: order.length, '10Down': 10, Down: 1 };
      const pair = movePair(order, a, deltas[mv[1]]);
      if (pair) {
        const p = note('orderLink', request('/theater/changeStorySceneOrder', { si: String(S.selStory), qry: `${pair[0]}|${pair[1]}` }));
        if (p.result_code === 0) S.storyDetail = p;
      }
      return { hit: name, intent: 'theater-move' };
    }
    void y;
    // Row twins are hidden (P6-C36): dispatched by tapList/dispatchRow.
    return { hit: name, intent: 'theater-miss' };
  }

  function go48refresh() {
    const p = note('story', request(`/theater/story/${S.selStory}`, {}));
    S.storyDetail = p.result_code === 0 ? p : null;
  }

  function tap49(name, y) {
    if (name === 'm_pnlTopBar_Touch_CancelBtn') { back(); return { hit: name, intent: 'theater-back' }; }
    // Two stacked Confirm twins (top bar + bottom bar at (2,17,152,92));
    // the bottom one wins z — both confirm the link.
    if (name === 'm_pnlTopBar_Touch_ConfirmBtn' || name === 'm_pnlBottomBar_Touch_ConfirmBtn') {
      for (const idx of [...S.linkSel]) {
        const p = note('insertStoryScene', request('/theater/insertStoryScene', { si: String(S.selStory), qry: String(idx) }));
        if (p.result_code !== 0) break;
      }
      S.linkSel = new Set();
      back(); // 49 -> 48 restores + go48refresh (§2f)
      return { hit: name, intent: 'theater-link-confirm' };
    }
    void y;
    // Row Select twin is hidden (P6-C36): dispatched by tapList/dispatchRow.
    return { hit: name, intent: 'theater-miss' };
  }

  function tap53(name) {
    if (name === 'm_pnlTouch_CloseBtn') { back(); return { hit: name, intent: 'theater-back' }; }
    if (name === 'm_pnlTouch_DeclareBtn') {
      S.popup = { form: 52, mode: 'declare' };
      return { hit: name, intent: 'theater-popup-open' };
    }
    const urls = {
      m_pnlTouch_PlayBtn: '/theaterboard/play', m_pnlTouch_GoodBtn: '/theaterboard/like',
      m_pnlTouch_DeleteBtn: '/theaterboard/remove', m_pnlTouch_AddToStorageBtn: '/theaterboard/archive',
    };
    if (urls[name]) {
      const p = note('board-static', request(urls[name], {}));
      S.lastStatic = p.result_code;
      return { hit: name, intent: 'theater-board-static' };
    }
    if (name === 'm_pnlTouch_PrevItemBtn' || name === 'm_pnlTouch_NextItemBtn') {
      return { hit: name, intent: 'theater-board-page' };
    }
    return { hit: name, intent: 'theater-miss' };
  }

  function tapCategory(C, name) { // OnAction_BottomBar_Normal_Btns @0x23559c
    if (!edCat) return { hit: name, intent: 'theater-editor-no-tables' };
    const sl = S.scriptSlots;
    if (sl && sl.count >= sl.max) { // @0x2355a8-0x2355bc
      return { hit: name, intent: 'theater-no-slot', notice: roP6TheaterString(edCat.strings, 'scp_edit_menu_no_empty_slot') };
    }
    if (!S.editor) S.selScript = -1; // @0x2355be-0x23561c
    changeItemEditMode(C.mode); // @0x2356b2-0x2356fa
    return { hit: name, intent: 'theater-script-new', cat: C.cat, content: S.editor ? S.editor.content : 0 };
  }

  function tap54(name, y) {
    if (name === 'm_pnlTopBar_Touch_CancelBtn' && S.editMode) {
      S.editMode = false; S.editSel = new Set();
      return { hit: name, intent: 'theater-edit-cancel' };
    }
    if (name === 'm_pnlTopBar_Touch_CancelBtn') { back(); return { hit: name, intent: 'theater-back' }; }
    if (name === 'm_pnlTopBar_Touch_HelpBtn') return topHelp(name, 'help_url_scene_create_edit_mode');
    if (name === 'm_pnlTopBar_Touch_EditBtn') { S.editMode = true; return { hit: name, intent: 'theater-edit-on' }; }
    if (name === 'm_pnlTopBar_Touch_EditConfirmBtn') {
      S.editMode = false; S.editSel = new Set();
      return { hit: name, intent: 'theater-edit-off' };
    }
    if (name === 'm_pnlTouch_TestPlayBtn') return scenePlay(S.selScene);
    const C = ROP6_THEATER_EDITOR_CATEGORIES.find((c) => c.twin === name);
    if (C) return tapCategory(C, name);
    if (name === 'm_pnlBottomBar_Edit_Touch_DeleteBtn') {
      const all = (S.scripts ?? []).slice(1).map((r) => r.script_idx);
      for (const ri of [...S.editSel].filter((id) => all.includes(id))) {
        const p = note('removeScript', request('/theater/removeScript', { si: String(S.selScene), ri: String(ri) }));
        if (p.result_code !== 0) break;
        S.scripts = ingestScripts(p.script_json);
        captureScriptSlots(p);
      }
      S.editSel = new Set();
      return { hit: name, intent: 'theater-delete' };
    }
    if (name === 'm_pnlBottomBar_Edit_Touch_SelAllBtn') {
      // OnAction_BottomBar_Edit_Btns @0x2368aa-0x2368ba -> __ProcAllSlot_Select @0x2357ec (type > 1 @0x235822).
      const all = (S.scripts ?? []).slice(1).map((r) => r.script_idx);
      S.editSel = S.editSel.size >= all.length ? new Set() : new Set(all);
      return { hit: name, intent: 'theater-selall' };
    }
    const mv = /^m_pnlBottomBar_Edit_Touch_Move(Up|10Up|Top|Bottom|10Down|Down)Btn$/.exec(name);
    if (mv && S.editSel.size === 1) {
      const [a] = [...S.editSel];
      const pair = scriptMovePair(S.scripts, a, mv[1]);
      if (pair) {
        const p = note('orderScript', request('/theater/changeSceneScriptOrder', { si: String(S.selScene), qry: `${pair[0]}|${pair[1]}` }));
        if (p.result_code === 0) { S.scripts = ingestScripts(p.script_json); captureScriptSlots(p); }
      }
      return { hit: name, intent: 'theater-move' };
    }
    void y;
    // Row twins are hidden (P6-C36): dispatched by tapList/dispatchRow.
    return { hit: name, intent: 'theater-miss' };
  }

  function editorDown(x, y) { // DOWN -> SceneEditer::HitTestImpl @0x230af4
    const hit = formHitAt(ed55.hitForm, Math.trunc(x), Math.trunc(y), { idWordOf: ed55IdWordOf });
    if (!hit || !hit.control) { S.capture = { form: 54 }; return null; } // 54 keeps its atomic UP model (B007)
    const name = ed55.names.get(hit.control.offset) ?? null;
    S.capture = { form: 55, name };
    const E = S.editor;
    if (name === 'm_pnlTouch_CancelArea') return cancelEditor(name); // state 1 @0x22937e
    if (name === 'm_pnlTabArea') return tabDown(x);
    const tw = name ? E.twins.get(name) : null;
    if (tw && (tw.action === 'prev' || tw.action === 'next')) { // OnKeyPress_CmdParam_ListBtn state 1 @0x228e80
      const p = E.draft.params[tw.k];
      const dir = tw.action === 'next' ? 1 : -1;
      if (p && p.entries && p.entries.length) S.scriptEditer.hold.inside(tw.k, dir); // entries gate @0x228e54-0x228e5c
      return { hit: name, intent: 'theater-param-hold', k: tw.k, dir };
    }
    if (!name) return { hit: null, intent: 'theater-miss' }; // nameless panel @48 swallows
    return { hit: name, intent: 'theater-press' };
  }

  function editorMove(x, y) {
    const c = S.capture;
    const E = S.editor;
    if (!c || c.form !== 55 || !E || !c.name) return null;
    const inside = inRect(ed55.rectOf(c.name), x, y);
    if (c.name === 'm_pnlTouch_CancelArea') return inside ? cancelEditor(c.name) : null; // state 1 = move inside too
    const tw = E.twins.get(c.name);
    if (!tw || (tw.action !== 'prev' && tw.action !== 'next')) return null;
    const p = E.draft.params[tw.k];
    if (!(p && p.entries && p.entries.length)) return null;
    if (inside) S.scriptEditer.hold.inside(tw.k, tw.action === 'next' ? 1 : -1); // state 1 re-zeroes the counter
    else S.scriptEditer.hold.outside(); // state 2: counter 0, held/dir kept @0x228eaa
    return null;
  }

  function editorUp(x, y) {
    const c = S.capture;
    S.capture = null;
    if (!c) return null;
    if (c.form === 54) return { ...tapListForm(54, x, y), form: 54 };
    const E = S.editor;
    if (c.form !== 55 || !E || !c.name) return null;
    if (c.name === 'm_pnlTabArea') return tabUp(x, y);
    if (c.name === 'm_pnlTouch_CancelArea') return null; // acts on DOWN only
    const tw = E.twins.get(c.name);
    const r = ed55TouchRect(c.name); // null while the twin is hidden (appear CS(0) / close CS(2))
    const inside = !!r && inRect(r, x, y);
    if (tw && (tw.action === 'prev' || tw.action === 'next')) {
      const p = E.draft.params[tw.k];
      if (!inside) { if (p && p.entries && p.entries.length) S.scriptEditer.hold.upOutside(); return null; } // state 4 @0x228eb2
      return paramAction(c.name, tw); // state 3 @0x228e72 + OnAction (U2: native after the 5-pump press)
    }
    if (!inside) return null;
    if (c.name === 'm_pnlTouch_ConfirmBtn') return confirmEditor(c.name);
    if (c.name === 'm_pnlTouch_HelpBtn') return { hit: c.name, intent: 'theater-help' }; // per-content URL: B061
    return tw ? paramAction(c.name, tw) : null;
  }

  function tabDown(x) { // OnKeyPress_TabBtnArea DOWN @0x229b0c
    const E = S.editor;
    const C = roP6TheaterCategory(E.cat);
    if (C.tabs <= 1) return cancelEditor('m_pnlTabArea'); // @0x229b18-0x229b34 (CancelArea, state 1)
    if (E.alpha !== 100) return { hit: 'm_pnlTabArea', intent: 'theater-tab55-wait' }; // @0x229b22-0x229b2a
    const w = ROP6_THEATER_EDITOR_TAB_W[C.tabs];
    const i = Math.floor((x - ed55.tabArea.x) / w);
    const hit = `m_pnlTabBtnBase${C.tabs}_Touch`;
    if (i < 0 || i >= C.tabs || i === E.tab) return { hit, intent: 'theater-tab55-same' }; // [0x460] skipped @0x229c38
    S.scriptEditer.tabArm = i; // [0x464] @0x229c66
    return { hit, intent: 'theater-tab55-arm', tab: i };
  }

  function tabUp(x, y) { // OnKeyPress_TabBtnArea UP @0x229b96-0x229bd8
    const E = S.editor;
    const SE = S.scriptEditer;
    const C = roP6TheaterCategory(E.cat);
    if (C.tabs <= 1 || E.alpha !== 100 || SE.tabArm < 0) { clearTabArmOnMiss(SE, policy); return null; }
    if (!inRect(ed55TabRect(SE.tabArm), x, y)) { clearTabArmOnMiss(SE, policy); return null; } // strict-original: UP elsewhere keeps arm (@0x229bae-0x229bb0)
    const i = SE.tabArm;
    SE.tabArm = -1; // @0x229bd4
    changeCurTab(i, true); // @0x229bcc
    return { hit: `m_pnlTabBtnBase${C.tabs}_Touch`, intent: 'theater-tab55', tab: i, content: E.content, sound: 'theater_param_edit_tab_click' };
  }

  function disappearEditor(confirm) { // TheaterUI_ScriptEditer::__Disappear @0x229270
    const E = S.editor;
    stopPreview(true); // @0x229276-0x22927c -> @0x229346-0x229352
    E.confirm = confirm; // [0x350] (Confirm @0x229364 / Cancel @0x22938a)
    if (!E.closing) E.closing = { ticks: ROP6_THEATER_EDITOR_ANIM.close }; // BGSkin CS(2) @0x229282; repeat: same state
    E.reshown = false; // Confirm/Help/tab CS(2) @0x229288-0x2292f6, direction(0) @0x2292f8-0x22930e
    E.df = roP6DeltaFrame(100, 0, 2); // @0x229310-0x22931e
  }

  function cancelEditor(hit) { // OnKeyPress_CancelArea @0x229374
    disappearEditor(false);
    return { hit, intent: 'theater-back' };
  }

  function confirmEditor(name) { // OnAction_ConfirmBtn @0x229358
    const enc = encodeRoP6TheaterDraft(S.editor.draft, edCat.lists, policy); // __SetScriptData @0x22935c -> [0x31c]
    if (!enc) return { hit: name, intent: 'theater-miss' };
    S.editor.scp = enc;
    disappearEditor(true);
    return { hit: name, intent: 'theater-script-confirm', ci: enc.ci, p: roP6TheaterWireP(enc.ci, enc.params) };
  }

  function sendEditorScript(enc) { // CmdEditerCB_Close @0x232204
    const p = roP6TheaterWireP(enc.ci, enc.params); // GetNetworkSendScpData @0x20f8a0
    if (S.selScript >= 0) { // ModifyScript @0x21082c
      const r = note('modifyScript', request('/theater/modifyScript', {
        si: String(S.selScene), ri: String(S.selScript), ci: String(enc.ci), p,
      }));
      if (r.result_code !== 0) return { intent: 'theater-script-failed', ci: enc.ci, p };
      S.scripts = ingestScripts(r.script_json);
      captureScriptSlots(r);
      S.selScript = -1; // NetCB_ChangeScript @0x234632
      changeItemEditMode(hasBg54() ? 0 : 1); // @0x234650-0x23465c
    } else { // SendScpData @0x20fdb4
      const r = note('insertScript', request('/theater/insertscript', { si: String(S.selScene), ci: String(enc.ci), p }));
      if (r.result_code !== 0) return { intent: 'theater-script-failed', ci: enc.ci, p };
      S.scripts = ingestScripts(r.script_json); // the insert echo carries script_json: no extra loadscene
      captureScriptSlots(r);
      const L = lists.get(54);
      syncList(L); // __BuildItemList @0x2347e6 (sizes rebuilt)
      L.container.setFirstItem(L.rows.filter((row) => row.kind !== 'trailer').length - 1); // SetFirstItem(n-1) @0x23480c
      syncList(L);
      changeItemEditMode(hasBg54() ? 0 : 1); // @0x234810-0x234820
    }
    return { intent: 'theater-script-sent', ci: enc.ci, p };
  }

  function finishEditorClose() { // OnSpriteEnd_CheckClose @0x228b5c: Show(0) @0x228b70, then CmdEditerCB_Close
    const E = S.editor;
    const scp = E.confirm ? E.scp : null; // [0x350] read at the end @0x228b80
    closeEditorUi();
    S.capture = null;
    if (!scp) { // CmdEditerCB_Close(NULL) @0x23235e-0x23236a
      changeItemEditMode(hasBg54() ? 0 : 1);
      outEvents.push({ ev: 'editor-closed', intent: 'theater-editor-cancelled' });
      return;
    }
    outEvents.push({ ev: 'editor-closed', ...sendEditorScript(scp) });
  }

  function tickEditor() { // ScriptEditer::ProcessTick @0x229834 (first in SceneEditer::ProcessTick @0x2368e8)
    const E = S.editor;
    if (E) { // cflUiForm::ProcessTick @0x229838 (a hidden form skips it @0x243672-0x24367e)
      if (E.appear > 0) E.appear -= 1; // state-0 end -> CS(1) @0x246e7a
      if (E.closing && (E.closing.ticks -= 1) <= 0) finishEditorClose(); // BGSkin state-2 end
    }
    if (S.editor) S.editor.alpha = roP6DeltaFrameUpdate(S.editor.df); // @0x229840-0x229858
    const h = S.scriptEditer.hold.tick(); // @0x22985c-0x22989e
    if (h && S.editor) {
      const r = stepParam(null, h.k, h.dir);
      outEvents.push({ ev: 'param-step', k: h.k, dir: h.dir, value: r.value ?? null });
    }
  }

  // cflUiSpriteGroup: Show(1) on a hidden group runs CS(0) (@0x246dde-0x246dfa); state 0/2 hide the twin; the
  // state-0 end CS(1) shows it, the state-2 end hides the group (ProcessTick @0x246e7a / @0x246e88-0x246e9c);
  // CS to the same state is a no-op (@0x246c70-72).
  const sgBtn = (vis, state, t) => ({ vis, state, t });
  function sgShow(b) { if (!b.vis) { b.vis = true; b.state = 0; b.t = ROP6_THEATER_PICKER_ANIM.appear; } }
  function sgHide2(b) { if (b.vis && b.state !== 2) { b.state = 2; b.t = ROP6_THEATER_PICKER_ANIM.hide; } }
  function sgOff(b) { b.vis = false; b.state = -1; b.t = 0; }
  function sgTick(b) {
    if (!b.vis || (b.state !== 0 && b.state !== 2)) return;
    b.t -= 1;
    if (b.t > 0) return;
    if (b.state === 0) b.state = 1; else sgOff(b);
  }
  const sgLive = (b) => b.vis && b.state === 1;
  const sgMoving = (b) => b.vis && (b.state === 0 || b.state === 2);

  function buildPickerItems(P) { // __BuildItemList @0x230170
    P.sc.setItemCount(0); // @0x230186
    P.items = roP6TheaterPickerItems(edCat.lists, P.list, P.sub, gate, policy); // WithSubType @0x23019a: never cache across opens
    P.sc.setItemCount(P.items.length); // @0x2302e6
    P.barShown = P.items.length * pk56.itemW > pk56.list.w; // VScrollBarBase SetMaxValue(span) vs page (HSBar1 vtbl @0x9e4a60)
    if (!P.barShown) { sgOff(P.left); sgOff(P.right); } // @0x2302ea-0x2303c4
  }

  function changePickerCategory(P, c) { // __ChangeCategory @0x2303d0
    P.cat = c;
    P.sub = c >= 0 && c < P.cats.length ? P.cats[c].value : -1; // GetScriptValue -> [0x148]
    P.page = { dir: 0, armed: false, counter: 0 }; // @0x230410-0x230420
    buildPickerItems(P); // b.w @0x230428
  }

  function openPicker(name, o) { // ParamSelecter::Create @0x230840 -> __Init @0x230744
    const P = {
      k: o.k, list: o.list, sub: o.sub,
      mouth: o.mouth === 1 ? 1 : 0, // [0x15f] @0x2307c2-0x2307cc
      mouthShown: o.list === 23, // m_pnlTouch_MouthClose Show(1) @0x2307b0-0x2307ba
      cats: null, cat: -1, items: [], barShown: false,
      sc: createRoP6ScrollContainer({ axis: 1, viewport: pk56.list.w, itemH: pk56.itemW, gap: 0 }), // Init @0x22ea46
      seRow: 0, // container [+0x2c] (ctor @0x1f291a)
      df: roP6DeltaFrame(0, 100, 1), alpha: 0, // [0x200] @0x230790-0x230798, [0x20c]
      first: 0, last: 0, // [0x1f4]/[0x1f8] (ctor-zeroed)
      left: sgBtn(false, -1, 0), right: sgBtn(false, -1, 0), // OnConstruct Show(0) @0x22ea5e-0x22ea74
      close: sgBtn(true, 0, ROP6_THEATER_PICKER_ANIM.appear), // Construct CS(0); twin authored hidden (0xc001)
      page: { dir: 0, armed: false, counter: 0 }, // [0x2c0]/[0x2c1]/[0x2c4]
      pressed: null, selected: null, closing: null, // [0x21c]/[0x220]
    };
    P.sc.state.deadzone = ROP6_THEATER_PICKER_DEADZONE; // [0x1d8] @0x22ea54
    if (o.list === 40) { // __InitCategoryBtnList(0x29) @0x2307fc
      P.cats = (roP6TheaterParamList(edCat.lists, o.categoryList) ?? []).slice(0, 21); // 7 x 3 @0x230688-0x2306b8
      changePickerCategory(P, 0); // __ChangeCategory(0,1,0) @0x23071c
    } else buildPickerItems(P); // @0x230756
    go(56);
    S.picker = P;
    const out = { hit: name, intent: 'theater-pick-open', k: o.k, list: o.list, sub: P.sub, items: P.items.length };
    if (P.cats) out.cats = P.cats.length;
    if (o.costumeInfo) out.net = 18; // network 0x12 (@0x230916) answered empty by the offline server; __Init synchronous
    return out;
  }

  function pickerDrawIndex(P) { // UIHelper_ScrollContainer::GetDrawItemIndex @0x1f1174
    const s = P.sc.state;
    const pitch = s.itemH + s.gap;
    const first = Math.trunc(s.value / pitch);
    const span = s.value + s.viewport;
    let last = Math.trunc(span / pitch);
    if (span % pitch === 0) last -= 1;
    if (last > s.count - 1) last = s.count - 1; // @0x1f11be-0x1f11ca
    return { first, last };
  }
  function pickItemRect(P, i, buy) { // OnDraw_ListArea @0x22fc3c + __DrawItemData @0x22f95c-0x22f982
    const tpl = buy ? pk56.buy : (P.items[i].thumb ? pk56.thumb : pk56.text);
    return { x: tpl.x + i * pk56.itemW - P.sc.state.value, y: tpl.y, w: tpl.w, h: tpl.h };
  }
  function pickCatRect(k) { // __InitCategoryBtnList @0x2304e8: 7 per column
    const t = pk56.catTouch;
    return { x: t.x + Math.floor(k / 7) * pk56.catRight, y: t.y + (k % 7) * pk56.catDown, w: t.w, h: t.h };
  }
  function pickCatAt(P, x, y) { // HitTestImpl @0x22e8c2-0x22e914: first hit, the selected one is hidden
    for (let k = 0; k < P.cats.length; k += 1) if (k !== P.cat && inRect(pickCatRect(k), x, y)) return k;
    return -1;
  }
  function pickerAlignTo(P, i) { // SetAlignBaseValue_byItemIdx @0x1f299c
    const n = P.sc.state.count;
    let k = i < 0 ? 0 : i;
    if (k >= n) k = n - 1;
    if (k < 0) k = 0;
    P.sc.state.flicking = false; // [+0x32] @0x1f29a8
    P.sc.state.alignTarget = P.sc.getAlignBaseValue(k * pk56.itemW); // vtbl+0x54 -> [+0x48] @0x1f29ce-0x1f29d2
  }
  const pickGateOpen = (P) => P.alpha > 99; // HitTestImpl @0x22e89c-0x22e8b4 ([0x15c] set, [0x15d] never: buy refused)
  function pk56IdWordOf(control) {
    const w = control.idWord >>> 0;
    const P = S.picker;
    const show = (v) => (v ? (w & ~ROP6_ID_HIDDEN) : (w | ROP6_ID_HIDDEN)) >>> 0;
    switch (pk56.names.get(control.offset)) {
      case 'm_pnlCategoryArea': case 'm_sgCategoryBG': return show(!!P.cats); // Show(0) @0x22eb72-0x22eb88 / Show(1) @0x2306d4-0x2306ea
      case 'm_pnlTouch_MouthClose': return show(P.mouthShown); // @0x2307b0 / @0x23077e / __Disappear @0x22ee40
      case 'm_pnlTouch_LeftBtn': return show(sgLive(P.left));
      case 'm_pnlTouch_RightBtn': return show(sgLive(P.right));
      case 'm_pnlTouch_CloseBtn': return show(sgLive(P.close));
      default: return w;
    }
  }

  function pickListEvent(type, x, y, flick) { // 6 down, 7 move, 9 flick, 10 up
    const P = S.picker;
    const sc = P.sc;
    if (P.alpha !== 100 || !P.items.length) return null; // @0x22f4ba-0x22f4e8 ([0x15d]/[0x15e] never set: buy refused)
    let out = null;
    const input = () => { // UIHelper_ScrollContainer::InputProc @0x1f1778
      if (type === 6) sc.touchDown({ x, y });
      else if (type === 7) {
        sc.touchMove({ x, y });
        if (sc.state.dragging) { // SetCurrentValue(v, 1) SE leg @0x1f1410-0x1f1444 (TouchMove notify @0x1f1682)
          const row = Math.trunc(sc.state.value / pk56.itemW);
          if (row !== P.seRow) { P.seRow = row; out = { ...(out ?? {}), sound: ROP6_THEATER_PICKER_SE }; }
        }
      } else if (type === 9) sc.touchFlick(flick);
      else if (type === 10) sc.touchUp();
    };
    const tail = () => { // @0x22f4fa-0x22f522
      if (type === 10) P.pressed = null;
      else if (P.pressed != null) {
        if (P.items[P.pressed].state === 2) return false; // a buy press keeps the container out
        if (sc.isScrolling()) P.pressed = null;
      }
      input();
      return true;
    };
    const plain = () => ({ hit: 'm_pnlListArea', intent: type === 10 ? 'theater-pick-release' : 'theater-pick-scroll', ...(out ?? {}) });
    if (sc.isScrolling()) { // @0x22f4f2
      tail();
      return plain();
    }
    if (type !== 9 && P.pressed != null) { // @0x22f55a (type 9 tests at (0,0): always a miss)
      const i = P.pressed;
      const it = P.items[i];
      if (it.state === 2) { // @0x22f5a8-0x22f5d2 / @0x22f6ea-0x22f712
        if (type === 10 && inRect(pickItemRect(P, i, true), x, y)) { // [0x15e]=1 + CS(5) -> OnAction_ItemBuyBtn @0x22f720
          tail();
          return { hit: 'm_pnlTouch_ItemBuyBtn', intent: 'shop-buy', refusal: 'rop6-theater-picker-buy', index: i };
        }
      } else if (type === 10 && inRect(pickItemRect(P, i, false), x, y)) { // @0x22f584-0x22f5a0
        P.selected = i;
        out = {
          hit: it.thumb ? 'm_pnlTouch_ThumbnailArea' : 'm_pnlTouch_TextArea', intent: 'theater-pick-select',
          index: i, value: it.entry.value, state: it.state, sound: 'theater_decision_common',
        };
      }
    } else if (type === 6) { // DOWN loop @0x22f5d8-0x22f676
      const top = Math.min(P.last, P.items.length - 1);
      for (let i = P.first; i <= top; i += 1) {
        if (P.items[i].state === 2) {
          if (inRect(pickItemRect(P, i, true), x, y)) { // CS(3) @0x22f66a, no InputProc
            P.pressed = i;
            return { hit: 'm_pnlTouch_ItemBuyBtn', intent: 'theater-pick-press', index: i };
          }
          continue;
        }
        if (inRect(pickItemRect(P, i, false), x, y)) P.pressed = i; // the last hit wins (no break)
      }
    }
    if (!tail()) return { hit: 'm_pnlTouch_ItemBuyBtn', intent: 'theater-pick-press', index: P.pressed };
    if (out && out.intent) return out; // the select result
    if (type === 6 && P.pressed != null) return { hit: 'm_pnlListArea', intent: 'theater-pick-press', index: P.pressed };
    return plain(); // carries `sound` when a drag crossed a row
  }

  function pickerDown(x, y) { // ParamSelecter::HitTestImpl @0x22e898
    const P = S.picker;
    if (!pickGateOpen(P)) { S.capture = { form: 56, name: null }; return { hit: null, intent: 'theater-pick-wait' }; }
    const h = formHitAt(pk56.hitForm, Math.trunc(x), Math.trunc(y), { idWordOf: pk56IdWordOf });
    let name = h && h.control ? (pk56.names.get(h.control.offset) ?? null) : null;
    let cat = -1;
    if (name === 'm_pnlCategoryArea') { cat = pickCatAt(P, x, y); if (cat >= 0) name = 'm_pnlTouch_CategoryBtn'; }
    S.capture = { form: 56, name, cat };
    if (name === 'm_pnlListArea') return pickListEvent(6, x, y) ?? { hit: name, intent: 'theater-pick-wait' };
    if (name === 'm_pnlTouch_LeftBtn' || name === 'm_pnlTouch_RightBtn') { // OnKeyPress_ScrollBtn state 1 @0x22f352
      P.page.dir = name === 'm_pnlTouch_LeftBtn' ? 1 : 2;
      return { hit: name, intent: 'theater-pick-page-hold', dir: P.page.dir === 1 ? -1 : 1 };
    }
    if (!name || name === 'm_pnlCategoryArea') return { hit: null, intent: 'theater-miss' }; // stub @0x22fca4 / self-hit
    return { hit: name, intent: 'theater-press' };
  }

  function pickerMove(x, y) {
    const c = S.capture;
    const P = S.picker;
    if (!c || c.form !== 56 || !P) return null;
    if (c.name === 'm_pnlListArea') return pickListEvent(7, x, y);
    if (c.name === 'm_pnlTouch_LeftBtn' || c.name === 'm_pnlTouch_RightBtn') { // states 1/2 @0x22f352 / @0x22f38e
      P.page.dir = inRect(pk56.rectOf(c.name), x, y) ? (c.name === 'm_pnlTouch_LeftBtn' ? 1 : 2) : 0;
    }
    return null;
  }

  function pickerUp(x, y, flick) {
    const c = S.capture;
    const P = S.picker;
    S.capture = null;
    if (!c || c.form !== 56 || !P || !c.name) return null;
    const inside = inRect(c.name === 'm_pnlTouch_CategoryBtn' ? pickCatRect(c.cat) : pk56.rectOf(c.name), x, y);
    switch (c.name) {
      case 'm_pnlListArea':
        if (flick) pickListEvent(9, x, y, flick); // the flick event precedes the release (screens.js rop6TouchFlickEvent)
        return pickListEvent(10, x, y);
      case 'm_pnlTouch_LeftBtn':
      case 'm_pnlTouch_RightBtn': {
        const left = c.name === 'm_pnlTouch_LeftBtn';
        if (!inside) { P.page = { dir: 0, armed: false, counter: 0 }; return null; } // state 4 @0x22f36e
        P.page.dir = 0; P.page.counter = 0; // state 3 @0x22f380
        if (!sgLive(left ? P.left : P.right)) return null; // no state 1|3 sprite: no CS(5), no OnAction (@0x246ef6-0x246f0c)
        if (P.page.armed) { P.page.armed = false; return { hit: c.name, intent: 'theater-pick-page-consumed' }; } // @0x22f2f8
        const target = P.first + (left ? -ROP6_THEATER_PICKER_PAGE.tap : ROP6_THEATER_PICKER_PAGE.tap);
        pickerAlignTo(P, target); // OnAction_ScrollBtn @0x22f31e / @0x22f32e
        return { hit: c.name, intent: 'theater-pick-page', dir: left ? -1 : 1, index: target };
      }
      case 'm_pnlTouch_CloseBtn': // OnAction_CloseBtn @0x22f2c4
        if (!inside || !sgLive(P.close) || P.alpha <= 99) return null;
        P.selected = null; // [0x220]=0 @0x22f2d0
        disappearPicker();
        return { hit: c.name, intent: 'theater-pick-close' };
      case 'm_pnlTouch_CloseArea': // OnKeyPress_CloseArea @0x22f3a4
        if (!inside || P.alpha <= 99) return null;
        P.selected = null;
        disappearPicker();
        return { hit: c.name, intent: 'theater-pick-close', sound: 'theater_cancel_common' };
      case 'm_pnlTouch_MouthClose': // OnKeyPress_MouthClose @0x22f3e4
        if (P.list !== 23 || !inside) return null;
        P.mouth ^= 1; // @0x22f40e-0x22f41a
        return { hit: c.name, intent: 'theater-pick-mouth', mouth: P.mouth, sound: 'theater_radiobtn_common' };
      case 'm_pnlTouch_CategoryBtn': // OnKeyPress_CategoryBtn @0x2304a4
        if (!inside) return null;
        changePickerCategory(P, c.cat); // __ChangeCategory(tag,0,1) @0x2304d2
        return {
          hit: c.name, intent: 'theater-pick-category', cat: c.cat, sub: P.sub, items: P.items.length,
          sound: 'theater_param_sel_menu_tab_click',
        };
      default:
        return null;
    }
  }

  function disappearPicker() { // ParamSelecter::__Disappear @0x22edd0
    const P = S.picker;
    if (!P.closing) P.closing = { ticks: ROP6_THEATER_PICKER_ANIM.close }; // BGSkin CS(2) @0x22edd6 (repeat: same state)
    sgHide2(P.close); sgHide2(P.left); sgHide2(P.right); // @0x22edde / @0x22ee4c-0x22ee64
    P.mouthShown = false; // Touch_MouthClose Show(0) @0x22ee40
    P.df = roP6DeltaFrame(100, 0, 2); // @0x22ee66-0x22ee74
  }

  function finishPickerClose() { // OnSpriteEnd_CheckClose @0x22f27c: SetDead @0x22f292, cb @0x22f2a0-0x22f2b4
    const P = S.picker;
    const it = P.selected != null ? P.items[P.selected] : null;
    const entry = it ? it.entry : null;
    const mouth = P.list === 23 ? P.mouth : 0;
    S.picker = null;
    S.capture = null;
    S.screen = S.stack.pop() ?? 55;
    const E = S.editor;
    if (E && roP6TheaterPickerClose(E.draft, P.k, entry, mouth, edCat.lists, policy)) refreshEditor(); // CB_ParamSelecterClose @0x2296e0
    outEvents.push({ ev: 'pick-closed', k: P.k, value: entry ? entry.value : null, mouth });
  }

  function tickPicker() { // ParamSelecter::ProcessTick @0x22eea0
    const P = S.picker;
    sgTick(P.close); sgTick(P.left); sgTick(P.right); // cflUiForm::ProcessTick @0x22eeb0
    if (P.closing && (P.closing.ticks -= 1) <= 0) { finishPickerClose(); return; } // BGSkin state-2 end
    P.alpha = roP6DeltaFrameUpdate(P.df); // @0x22eee0-0x22eef6
    P.sc.update(); // @0x22eefa
    Object.assign(P, pickerDrawIndex(P)); // @0x22ef0c
    if (P.barShown) { // m_pnlScrollbar shown @0x22ef10-0x22ef18
      const cur = P.sc.state.value;
      if (cur <= 0) { sgHide2(P.left); if (P.page.dir === 1) P.page.dir = 0; } else sgShow(P.left);
      if (cur < P.sc.state.max) sgShow(P.right); else { sgHide2(P.right); if (P.page.dir === 2) P.page.dir = 0; }
      const pg = P.page;
      if (pg.dir) {
        if (!pg.armed) { pg.counter += 1; if (pg.counter > ROP6_THEATER_PICKER_PAGE.arm) pg.armed = true; }
        else pickerAlignTo(P, P.first + (pg.dir === 1 ? ROP6_THEATER_PICKER_PAGE.holdLeft : ROP6_THEATER_PICKER_PAGE.holdRight));
      }
    }
    if (P.selected != null && P.alpha > 99) { // @0x22ef7a-0x22ef88
      const sel = roP6TheaterPickerSelect(P.items[P.selected]);
      if (sel.close) { outEvents.push({ ev: 'pick-disappear', index: P.selected, value: sel.entry.value }); disappearPicker(); return; }
      if ('notice' in sel) { outEvents.push({ ev: 'pick-notice', index: P.selected, notice: sel.notice }); P.selected = null; } // @0x22ef94 / @0x22f02e / @0x22efa0
    }
  }

  function pickTouchRect(name) {
    const P = S.picker;
    if (!P || !pickGateOpen(P)) return null;
    const m = /^(m_pnlTouch_(?:ThumbnailArea|TextArea|ItemBuyBtn|CategoryBtn))(?:#(\d+))?$/.exec(name);
    if (m) {
      const idx = m[2] === undefined ? null : Number(m[2]);
      if (m[1] === 'm_pnlTouch_CategoryBtn') {
        if (!P.cats) return null;
        const k = idx ?? P.cats.findIndex((_, i) => i !== P.cat);
        return k >= 0 && k < P.cats.length && k !== P.cat ? pickCatRect(k) : null;
      }
      const buy = m[1] === 'm_pnlTouch_ItemBuyBtn';
      const want = (i) => {
        const it = P.items[i];
        if (!it) return false;
        if (buy) return it.state === 2;
        return it.state !== 2 && it.thumb === (m[1] === 'm_pnlTouch_ThumbnailArea');
      };
      const top = Math.min(P.last, P.items.length - 1);
      let i = idx;
      if (i === null) { i = -1; for (let j = P.first; j <= top; j += 1) if (want(j)) { i = j; break; } }
      return i >= P.first && i <= top && want(i) ? pickItemRect(P, i, buy) : null;
    }
    const r = pk56.rectOf(name);
    if (!r) return null;
    if (name === 'm_pnlTouch_LeftBtn') return sgLive(P.left) ? r : null;
    if (name === 'm_pnlTouch_RightBtn') return sgLive(P.right) ? r : null;
    if (name === 'm_pnlTouch_CloseBtn') return sgLive(P.close) ? r : null;
    if (name === 'm_pnlTouch_MouthClose') return P.mouthShown ? r : null;
    if (name === 'm_pnlTouch_CloseArea') return r;
    return null;
  }

  function inputDown(x, y) { return S.screen === 56 ? pickerDown(x, y) : editorDown(x, y); }
  function inputMove(x, y) { return S.screen === 56 ? pickerMove(x, y) : editorMove(x, y); }
  function inputUp(x, y, flick) { return S.screen === 56 ? pickerUp(x, y, flick) : editorUp(x, y); }
  const onEditorScreens = () => !S.popup && ((S.screen === 55 && !!S.editor) || (S.screen === 56 && !!S.picker));

  return api;
}

function buildTheaterMountedForms(blobs, infoBytes) {
  const mounted = new Map();
  for (const desc of ROP6_THEATER_FORMS) {
    const bytes = blobs[desc.id];
    if (!bytes) throw new Error(`rop6-theater-no-blob:${desc.id}`);
    const m = parseRoP6TheaterForm(desc.id, bytes, infoBytes);
    const topName = new Map(m.elements.map((e) => [e.offset, e.name]));
    for (const c of m.form.children) {
      const nm = topName.get(c.offset) ?? '';
      if (/^m_pnlBottomBar(_Normal|_Edit)?$/.test(nm)) {
        c.runtimeY += 768 - (c.runtimeY + c.runtimeH);
      }
    }
    const allName = new Map(m.elements.map((e) => [e.offset, e.name]));
    const shiftEdit = (c) => {
      const nm = allName.get(c.offset) ?? '';
      if (nm === 'm_pnlTopBar_Touch_EditBtn' || nm === 'm_sgTopBar_EditBtn') c.runtimeX += 81;
      for (const k of c.children) shiftEdit(k);
    };
    for (const c of m.form.children) shiftEdit(c);
    m.elements = rop6UiFormElements(bytes, infoBytes, m.form);
    mounted.set(desc.id, m);
  }
  return mounted;
}
