/**
 * RoP5 (Gray City) form-39 Montage minigame controller (op241, P5-C07).
 *
 * Byte ground truth (re-read this batch from libmyst.original.arm32):
 * - Install: SetThreadFunc case @0x113580 (StopSkip @0x10ffb2 +
 *   SetDeadAllEventUiForm(-1) @0x1492f0, shared head u32@8 / sxth@12 /
 *   sxth@14), `cmp r6,#0xf1` @0x1135e6 -> tail `b.w Montage::Run`
 *   @0x1672c4. Run: `movs r1,#0x27` (form 39) @0x1672d8 + ShowForm
 *   @0x167270, tail SetMontageParam @0x165e48: [0x274]=p1 (match),
 *   [0x270]=-1 (result), [0x278]=p2 (mismatch), [0x27c]=p3 (cancel).
 * - Parts: five s8 picks [0x260..0x264] = face/hair/eye/nose/mouth,
 *   ctor-seeded -1 (@0x165af4..0x165b08), variant counts 3/6/5/4/4
 *   (face r3=3 @0x166c48, hair r3=6 @0x166b8c, eye r3=5 @0x166acc,
 *   nose r3=4 @0x166a0c, mouth r3=4 @0x166948). __ChangeMotagePart
 *   @0x1668a0 wraps both ways (next: +1 else 0; prev: -1 else count-1)
 *   and plays UI sound 51 (0x33) per step.
 * - States [0x265]: the ctor seeds state/prev -1 and alpha [0x26c] 0
 *   (@0x165ae4/@0x165b08), then OnConstruct tail-enters state 1
 *   (@0x16688e) — the form is interactive from the first frame. The
 *   first part change moves 1 -> 0 and entering 0 clamps every unset
 *   pick to 0 (@0x1661c0). OKBtn -> state 2 (sound 53 @0x166348),
 *   CancelBtn -> state 3 (sound 52 @0x1663a0), TestimonyBtn -> state 4
 *   (sound 49 @0x1662f0); leaving state 0 plays sound 48 (old-state arm
 *   @0x16616e). States 2 and 3 share the AcceptionDlg: Yes in state 2
 *   verdicts, Yes in state 3 confirms the cancel. The state-5 opening
 *   fade (alpha 100 on entry @0x166230, -10/frame to state 1) exists in
 *   ForeLayer/ChangeState but is UNREACHABLE in this build: all 9
 *   ChangeState call sites were enumerated (ForeLayer->1, Testimony->4,
 *   OK->2, Cancel->3, sprite-ends->prev/6/4, OnConstruct->1, part->0)
 *   and none passes 5, so no opening fade is modelled.
 * - Dialog sprite-end gates: natively Yes/No only set [0x270]/[0x26e],
 *   play 54/55 and start the dialog close sprite (@0x167040); the
 *   ChangeState(6 / prev) happens in OnSpriteEnd_AcceptionDlg
 *   @0x166473 (likewise Check -> OnSpriteEnd_TestimonyDlg @0x1663f9,
 *   Check sound 50 @0x16612c). The geometry-mounted path below runs
 *   the original set455 clips (every staged cut duration is 0, so a
 *   clip ends after cutCount draws — the NextCut @0x1929c6 wrap the
 *   keypad/dial lanes already model); the geometry-free controller
 *   keeps the collapsed same-action gates as an isolated host seam.
 * - Mounted form model: __ChangeUICtrlVisable @0x165e61 drives 18
 *   three-element groups (idle/anim/pressed; dialogs idle/open/
 *   close): hide all three, Show(1) + ToFirstCut @0x19ec8a the
 *   chosen element. OnConstruct @0x16669d starts the arrow, Cancel
 *   and Testimony entrance clips; each clip end (generic
 *   OnSpriteEnd @0x16651d) shows the idle element + its label/touch
 *   panels, and the Testimony clip end also ChangeState(4)s — the
 *   testimony dialog auto-opens once at entry. ChangeState
 *   @0x166151 hides the old state's container ([0x1b0] edit touches,
 *   [0x148] accept, [0x184] testimony, [0x1e8] fore) and shows the
 *   new one; entering 0 starts the OK entrance clip only while the
 *   OK idle element is hidden (@0x1661aa). Portrait layers are the
 *   ctor-created SET_40 (+0x94) sprites drawn in _pnlMontageArea__
 *   OnDraw @0x1659b9 order (hair-back, face, eye, nose, mouth,
 *   hair-front) plus the [0x268] part-change sprite; labels are
 *   SET_39 (+0x90) pool strings (@0x18d464). Touch handlers decode
 *   via @0x1a067e: type1 pressed, type3 act+idle, type2/4 idle
 *   (tbb bytes 02 1c 07 1c, e.g. @0x16692a).
 * - Verdict: AcceptionDlg Yes @0x1670f0 gates [0x265]==2, then
 *   memcmp(picks, correct, 5) @0x167156 with the correct vector read
 *   DIRECTLY from .rodata @0x27d9ad = 00 04 03 00 01 (literal 0x116887
 *   @0x1671a0 + `add r1,pc` @0x167122; no GOT dereference — the old
 *   "GOT-relocated, offline-unreadable" note is retired). Match ->
 *   [0x270]=[0x274], mismatch -> [0x278]; any non-2 state -> [0x27c].
 *   Yes plays sound 54 (0x36), No (@0x1670a0) plays 55 (0x37) and
 *   returns to the previous state [0x266] (OnSpriteEnd_AcceptionDlg
 *   @0x166472: [0x26e]==0 back, ==2 -> ChangeState(6)).
 * - Exit: _pnlForeLayer__OnDraw @0x16625c state 6 raises the fade
 *   alpha [0x26c] by 10 per frame to 100, then RunEventScript([0x270])
 *   @0x150ea4 (defOffset added @0x150f0e; negative ids skipped) and
 *   SetDead(1) @0x1a0634. State 5 is the mirrored opening fade.
 * - Poll: Montage::Proc @0x165a8c is done iff the singleton instance
 *   is null (the form died). Native arms no script wait byte — the
 *   modal form itself blocks; vm.js parks the thread on the `montage`
 *   wait as the port equivalent.
 *
 * The app supplies the decoded form39 layout, set455 widgets and set456
 * portrait layers. Geometry-free hosts retain their explicit presentation
 * rectangles; they are not used by startRoP5.
 *
 * @module ui/rop5/mg-montage
 */

import { rop5UiError } from '../errors.js';
import { rop5MinigameSpriteClip, roP5MinigameSprite, roP5MinigameDim } from './form.js';
import { applyRoP5Patch } from '../patches/policy.js';

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

export const ROP5_MONTAGE_FORM = 39; // ShowForm id @0x1672d8
export const ROP5_MONTAGE_RUN = 0x1672c4; // cMiniGame_Montage::Run

/** The five selectors in pick order [0x260..0x264] with variant counts. */
export const ROP5_MONTAGE_PARTS = Object.freeze([
  Object.freeze({ id: 'face', count: 3 }), // r3=3 @0x166c48
  Object.freeze({ id: 'hair', count: 6 }), // r3=6 @0x166b8c (+adds r2,#1)
  Object.freeze({ id: 'eye', count: 5 }), // r3=5 @0x166acc (+adds r2,#2)
  Object.freeze({ id: 'nose', count: 4 }), // r3=4 @0x166a0c (+adds r2,#3)
  Object.freeze({ id: 'mouth', count: 4 }), // r3=4 @0x166948
]);

/** The Yes verdict vector: five bytes at .rodata 0x27d9ad. */
export const ROP5_MONTAGE_CORRECT = Object.freeze([0, 4, 3, 0, 1]);

/** PlayUISoundFx ids (@0x10f758 call sites in each handler). */
export const ROP5_MONTAGE_SOUNDS = Object.freeze({
  leaveEdit: 48, // old-state-0 arm @0x16616e (0x30)
  testimony: 49, // TestimonyBtn @0x166326 (0x31)
  check: 50, // TestimonyDlg CheckBtn @0x16612c (0x32)
  part: 51, // every part stepper (0x33)
  cancel: 52, // CancelBtn @0x1663d6 (0x34)
  ok: 53, // OKBtn @0x16637e (0x35)
  yes: 54, // AcceptionDlg Yes @0x167176 (0x36)
  no: 55, // AcceptionDlg No @0x1670ce (0x37)
});

/** Native dialog states ([0x265] s8; ChangeState @0x166150). */
export const ROP5_MONTAGE_STATE = Object.freeze({
  EDIT: 0, // entered on the first part change (clamps unset picks)
  INTRO: 1, // OnConstruct entry @0x16688e
  ACCEPT_OK: 2, // OKBtn: Yes verdicts (memcmp @0x167156)
  ACCEPT_CANCEL: 3, // CancelBtn: Yes -> cancel script
  TESTIMONY: 4, // TestimonyBtn: Check returns to prev [0x266]
  OPEN_FADE: 5, // ForeLayer: alpha -10/frame -> state 1
  CLOSE_FADE: 6, // ForeLayer: alpha +10/frame -> fire + SetDead
});

const FADE_STEP = 10; // [0x26c] step in _pnlForeLayer__OnDraw
const FADE_MAX = 100; // fire gate `cmp #0x63` (99) @0x1662aa

/** Slot-1 label font metadata (`RoP5NanumGothic` 20px, baseline/layout
 *  fields matching the native EFont slot 1). */
const MONTAGE_LABEL_FONT = Object.freeze({
  id: 1, family: 'RoP5NanumGothic', size: 20, height: 23,
  baselineOffset: 18, letterSpace: 0,
});

function clearMontageCancelState(view) {
  return view.cancelPressed === true ? { ...view, cancelPressed: false } : view;
}

const s8byte = (v) => ((v & 0xff) ^ 0x80) - 0x80;

/* ----- mounted form-39 element model (geometry path only) -----
 * Element offsets [this+0x84+4*reg] map to form regOrder indices.
 * __ChangeUICtrlVisable modes 0..0x11 each own three consecutive
 * elements; the group table is those mode arms verbatim. */
const GEO_GROUPS = Object.freeze([
  [1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12], [13, 14, 15],
  [16, 17, 18], [19, 20, 21], [22, 23, 24], [25, 26, 27], [28, 29, 30],
  [36, 37, 38], [40, 41, 42], [45, 46, 47], [50, 51, 52], [54, 55, 56],
  [58, 59, 60], [65, 66, 67], [70, 71, 72],
]);
// Elements whose sprite wrap has a native OnSpriteEnd action, in
// form-tree (== ascending reg) process order.
const GEO_ANIMS = Object.freeze([
  2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 37, 41, 46, 51, 52, 55, 59, 66, 67, 71,
]);
const GEO_REG_GROUP = new Map(GEO_GROUPS.flatMap((regs, g) => regs.map((r) => [r, g])));
// Dialog clips process only while their container is shown; the
// close ends rely on this (ChangeState hides the container, so a
// close sprite never re-fires its end on later frames).
const GEO_ANIM_CONTAINER = Object.freeze({
  51: 49, 52: 49, 55: 49, 59: 49, 66: 64, 67: 64, 71: 64,
});
const GEO_CONTAINER = Object.freeze({ accept: 49, testimony: 64, edit: 75, fore: 89 });
const GEO_GROUP_OF = Object.freeze({
  cancel: 10, ok: 11, testimony: 12, yes: 14, no: 15, 'testimony-check': 17,
});
const GEO_TOUCH_OF = Object.freeze({
  cancel: 86, ok: 87, testimony: 88, yes: 62, no: 63, 'testimony-check': 74,
});
const GEO_TEXT = Object.freeze({ // @0x181aa8 fill / @0x181ab8 outline literals
  button: Object.freeze({ color: 0xfffdfad8, outline: 0xff000000 }), // @0x166d18
  part: Object.freeze({ color: 0xffafa879, outline: 0xff1f1e16 }), // @0x166f14
  body: Object.freeze({ color: 0xffd9d093, outline: 0xff1f1e16 }), // @0x1657bc
});

/** Form-39 decorative plates (gameui `1_38.bin`, set 455), form draw
 *  order: the card frame 1, the two looping glints 17/18 and the final
 *  ornamental frame 0. Selector/portrait art is runtime-driven. */
export const ROP5_MONTAGE_SPRITE_SET = 455;
export const ROP5_MONTAGE_FORM_PLATES = Object.freeze([
  Object.freeze({ dataIdx: 1, role: 'montage-frame', x: 89, y: 92 }),
  Object.freeze({ dataIdx: 17, role: 'montage-glint-a', x: 89, y: 92 }),
  Object.freeze({ dataIdx: 18, role: 'montage-glint-b', x: 89, y: 92 }),
  Object.freeze({ dataIdx: 0, role: 'montage-ornament', x: 33, y: 58 }),
]);
const geoPartGroup = (part, dir) => part * 2 + (dir ? 1 : 0);
const geoPartTouch = (part, dir) => 76 + part * 2 + (dir ? 1 : 0);

function geoSpriteOfReg(geometry, reg) {
  const tail = geometry.form.regOrder[reg]?.tail;
  return { set: tail.spriteSetId, data: tail.spriteIndex };
}
function geoClipTicks(geometry, setNo, dataIdx) {
  const data = geometry.sets[setNo]?.spriteDatas?.[dataIdx];
  if (!data) return 1;
  return data.cuts.reduce((sum, c) => sum + (c.duration ?? 0) + 1, 0);
}
function geoCutAt(geometry, setNo, dataIdx, frame) {
  const data = geometry.sets[setNo]?.spriteDatas?.[dataIdx];
  if (!data || data.cutCount <= 1) return 0;
  let rest = Math.max(0, frame);
  for (let i = 0; i < data.cutCount; i += 1) {
    const span = (data.cuts[i].duration ?? 0) + 1;
    if (rest < span) return i;
    rest -= span;
  }
  return data.cutCount - 1;
}
function geoLoopCut(geometry, setNo, dataIdx, frames) {
  const total = geoClipTicks(geometry, setNo, dataIdx);
  return geoCutAt(geometry, setNo, dataIdx, total > 0 ? frames % total : 0);
}

function geoInitialUi() {
  const groups = GEO_GROUPS.map(() => ({ el: null, frame: 0 }));
  // OnConstruct @0x16669d: entrance clips for groups 0..9 (arrows),
  // 0xa (Cancel) and 0xc (Testimony); OK (0xb) waits for state 0.
  for (let g = 0; g <= 9; g += 1) groups[g] = { el: GEO_GROUPS[g][1], frame: 0 };
  groups[10] = { el: GEO_GROUPS[10][1], frame: 0 };
  groups[12] = { el: GEO_GROUPS[12][1], frame: 0 };
  return {
    groups,
    shown: { [GEO_CONTAINER.edit]: true, [GEO_CONTAINER.fore]: true },
    pressedGroup: null,
  };
}
function geoCloneUi(ui) {
  return {
    groups: ui.groups.map((g) => ({ ...g })),
    shown: { ...ui.shown },
    pressedGroup: ui.pressedGroup,
  };
}
const geoShowGroup = (ui, g, reg) => { ui.groups[g] = { el: reg, frame: 0 }; };
const geoHideGroup = (ui, g) => { ui.groups[g] = { el: null, frame: 0 }; };
const geoShow = (ui, reg) => { ui.shown[reg] = true; };
const geoHide = (ui, reg) => { ui.shown[reg] = false; };

/** ChangeState @0x166151 container legs over the shared core below. */
function changeStateGeo(view, next) {
  const prev = view.state;
  const entered = changeState(view, next);
  if (entered === view) return view;
  const out = { ...entered, ui: geoCloneUi(view.ui) };
  const ui = out.ui;
  // Old-state arms (tbb bytes 04 0b 0e 0e 11 14 14 @0x166166).
  if (prev === 0 || prev === 1) geoHide(ui, GEO_CONTAINER.edit);
  else if (prev === 2 || prev === 3) geoHide(ui, GEO_CONTAINER.accept);
  else if (prev === 4) geoHide(ui, GEO_CONTAINER.testimony);
  else if (prev === 5 || prev === 6) geoHide(ui, GEO_CONTAINER.fore);
  // New-state arms (tbb bytes 04 32 35 35 3e 47 4b @0x1661a2).
  if (next === ROP5_MONTAGE_STATE.EDIT) {
    // OK entrance only while its idle element is hidden (@0x1661aa).
    if (ui.groups[11].el !== GEO_GROUPS[11][0]) geoShowGroup(ui, 11, GEO_GROUPS[11][1]);
    geoShow(ui, GEO_CONTAINER.edit);
  } else if (next === ROP5_MONTAGE_STATE.INTRO) {
    geoShow(ui, GEO_CONTAINER.edit);
  } else if (next === ROP5_MONTAGE_STATE.ACCEPT_OK || next === ROP5_MONTAGE_STATE.ACCEPT_CANCEL) {
    geoShowGroup(ui, 13, GEO_GROUPS[13][1]); // dialog open clip [0x150]
    geoShow(ui, GEO_CONTAINER.accept);
  } else if (next === ROP5_MONTAGE_STATE.TESTIMONY) {
    geoShowGroup(ui, 16, GEO_GROUPS[16][1]); // dialog open clip [0x18c]
    geoShow(ui, GEO_CONTAINER.testimony);
  } else if (next === ROP5_MONTAGE_STATE.OPEN_FADE || next === ROP5_MONTAGE_STATE.CLOSE_FADE) {
    geoShow(ui, GEO_CONTAINER.fore);
  }
  return out;
}

/** __CloseAcceptionDlg @0x167041. */
function geoCloseAccept(ui) {
  geoShowGroup(ui, 13, GEO_GROUPS[13][2]); // close clip [0x154]
  geoHideGroup(ui, 14);
  geoHideGroup(ui, 15);
  for (const reg of [53, 57, 61, 62, 63]) geoHide(ui, reg);
}

/** One native OnSpriteEnd dispatch (generic/Acception/Testimony). */
function geoAnimEnd(view, reg) {
  const ui = view.ui;
  const arrow = GEO_ANIMS.indexOf(reg);
  if (arrow >= 0 && arrow < 10) { // generic @0x16659e..: idle + touch
    geoShowGroup(ui, arrow, GEO_GROUPS[arrow][0]);
    geoShow(ui, 76 + arrow);
    return view;
  }
  switch (reg) {
    case 37: // Cancel entrance [0x118] @0x166522
      geoShowGroup(ui, 10, GEO_GROUPS[10][0]); geoShow(ui, 39); geoShow(ui, 86);
      return view;
    case 41: // OK entrance [0x128] @0x166546
      geoShowGroup(ui, 11, GEO_GROUPS[11][0]); geoShow(ui, 43); geoShow(ui, 87);
      return view;
    case 46: // Testimony entrance [0x13c] @0x16656a: auto-open
      geoShowGroup(ui, 12, GEO_GROUPS[12][0]); geoShow(ui, 48); geoShow(ui, 88);
      return changeStateGeo(view, ROP5_MONTAGE_STATE.TESTIMONY);
    case 51: // accept open [0x150] @0x166478
      geoShowGroup(ui, 13, GEO_GROUPS[13][0]);
      geoShowGroup(ui, 14, GEO_GROUPS[14][1]);
      geoShowGroup(ui, 15, GEO_GROUPS[15][1]);
      geoShow(ui, 53);
      return view;
    case 52: // accept close [0x154] @0x1664a8
      return changeStateGeo(view, view.dlg !== 0
        ? ROP5_MONTAGE_STATE.CLOSE_FADE
        : (view.prev >= 0 ? view.prev : ROP5_MONTAGE_STATE.EDIT));
    case 55: // Yes entrance [0x160] @0x1664c6
      geoShowGroup(ui, 14, GEO_GROUPS[14][0]); geoShow(ui, 62); geoShow(ui, 57);
      return view;
    case 59: // No entrance [0x170] @0x1664ea
      geoShowGroup(ui, 15, GEO_GROUPS[15][0]); geoShow(ui, 63); geoShow(ui, 61);
      return view;
    case 66: // testimony open [0x18c] @0x1663fe
      geoShowGroup(ui, 16, GEO_GROUPS[16][0]);
      geoShowGroup(ui, 17, GEO_GROUPS[17][1]);
      geoShow(ui, 68); geoShow(ui, 69);
      return view;
    case 67: // testimony close [0x190] @0x16642e
      return changeStateGeo(view, view.prev >= 0 ? view.prev : ROP5_MONTAGE_STATE.EDIT);
    case 71: // Check entrance [0x1a0] @0x166440
      geoShowGroup(ui, 17, GEO_GROUPS[17][0]); geoShow(ui, 74); geoShow(ui, 73);
      return view;
    default:
      return view;
  }
}

/** Is the touch panel behind an action live (container + panel)? */
function geoActionLive(view, action) {
  const ui = view.ui;
  if (!ui) return true;
  if (action?.type === 'part') {
    return !!ui.shown[GEO_CONTAINER.edit]
      && !!ui.shown[geoPartTouch(action.part, action.dir ? 1 : 0)];
  }
  const touch = GEO_TOUCH_OF[action?.type];
  if (touch === undefined) return false;
  const container = action.type === 'yes' || action.type === 'no'
    ? GEO_CONTAINER.accept
    : action.type === 'testimony-check' ? GEO_CONTAINER.testimony : GEO_CONTAINER.edit;
  return !!ui.shown[container] && !!ui.shown[touch];
}

/** Static form-39 frame plates (`geometry.backdrops`), geometry-anchored.
 *  Each plate sprite is clipped to its form element rect (the container
 *  clip chain `cflUiContainer::Draw` applies in native). */
export function rop5MontageFormPlates(view) {
  const g = view?.geometry;
  if (!g?.layout || !Array.isArray(g.backdrops)) return Object.freeze([]);
  return Object.freeze(g.backdrops.map((p) => rop5MinigameSpriteClip(roP5MinigameSprite(
    p.set, p.data, 0, p.rect.x, p.rect.y, 'montage-frame'), p.rect)));
}

/** Nearest ancestor panel rect of a form control (the container clip the
 *  native `cflUiContainer::Draw` chain applies to its sprite children).
 *  Parent links are rebuilt from the form tree when the mounted layout
 *  does not carry them. */
const montageParentsCache = new WeakMap();
function montageParents(g) {
  const form = g?.form;
  if (!form) return null;
  let parents = montageParentsCache.get(form);
  if (parents) return parents;
  parents = new Map();
  const walk = (c, parent) => {
    parents.set(c, parent);
    for (const ch of c.children ?? []) walk(ch, c);
  };
  for (const top of form.children ?? []) walk(top, null);
  montageParentsCache.set(form, parents);
  return parents;
}

function ancestorPanelRect(g, control) {
  const parents = g?.layout?.parents ?? montageParents(g);
  const rects = g?.layout?.rects;
  if (!parents || !rects || !control) return null;
  let cur = parents.get(control) ?? null;
  while (cur) {
    if (cur.kind === 8) return rects.get(cur) ?? null;
    cur = parents.get(cur) ?? null;
  }
  return null;
}

/** Animated form-39 overlays (data 17/18 loops and the final frame 0). The
 *  glint sprites tile a 1600x960 authored area but are children of the
 *  frame panel, so their clip is that panel's rect, not their own. */
export function rop5MontageFormOverlays(view) {
  const g = view?.geometry;
  if (!g?.layout || !Array.isArray(g.overlays)) return Object.freeze([]);
  const clipByData = new Map();
  const walk = (c) => {
    if (c.kind === 3 && c.tail?.spriteSetId !== undefined && !clipByData.has(c.tail.spriteIndex)) {
      const clip = ancestorPanelRect(g, c);
      if (clip) clipByData.set(c.tail.spriteIndex, clip);
    }
    for (const ch of c.children ?? []) walk(ch);
  };
  for (const top of g.form?.children ?? []) walk(top);
  return Object.freeze(g.overlays.map((p) => rop5MinigameSpriteClip(roP5MinigameSprite(
    p.set, p.data, geoLoopCut(g, p.set, p.data, view.frames), p.rect.x, p.rect.y, 'montage-frame'),
    clipByData.get(p.data) ?? p.rect)));
}

/** Authored form39 sprites, portrait layers and SET_39 strings. */
function nativeMontageOps(view, width, height) {
  const g = view.geometry;
  const ui = view.ui;
  const rects = g.layout.reg;
  const ops = [roP5MinigameDim(width, height)]; // BGLayer @0x165699 (0x32)
  const enc = new TextEncoder();
  const elSprite = (reg, role, clipRect = null) => {
    const r = rects[reg];
    const { set, data } = geoSpriteOfReg(g, reg);
    const grp = ui.groups[GEO_REG_GROUP.get(reg)];
    const cut = grp && grp.el === reg ? geoCutAt(g, set, data, grp.frame) : 0;
    const clip = clipRect ?? ancestorPanelRect(g, g.form?.regOrder?.[reg]) ?? r;
    ops.push(rop5MinigameSpriteClip(roP5MinigameSprite(set, data, cut, r.x, r.y, role), clip));
  };
  const groupSprite = (grp, role, clipRect = null) => {
    const el = ui.groups[grp].el;
    if (el !== null) elSprite(el, role, clipRect);
  };
  // GEO_TEXT literals are native little-endian ABGR words (@0x166d18 etc.);
  // the label painter consumes ARGB, so swap R/B at emission.
  const abgrToArgb = (word) => {
    const n = word >>> 0;
    return (((n & 0xff) << 16) | (n & 0xff00) | ((n >>> 16) & 0xff) | (n & 0xff000000)) >>> 0;
  };
  const label = (reg, text, style, align = 0x12, dy = 0) => ops.push({
    kind: 'minigame-label', stage: 'uiOverlay',
    rect: { ...rects[reg], y: rects[reg].y + dy },
    bytes: enc.encode(text), align,
    color: typeof style.color === 'number' ? abgrToArgb(style.color) : style.color,
    outline: typeof style.outline === 'number' ? abgrToArgb(style.outline) : style.outline,
    font: MONTAGE_LABEL_FONT,
  });
  for (const plate of rop5MontageFormPlates(view)) ops.push(plate);
  for (let grp = 0; grp < 10; grp += 1) groupSprite(grp, 'montage-arrow');
  for (let i = 0; i < 5; i += 1) {
    const name = g.texts.parts[i]; // __DrawMontagePartText @0x166e41
    label(31 + i, view.picks[i] < 0 ? name
      : `${name} (${view.picks[i] + 1}/${ROP5_MONTAGE_PARTS[i].count})`, GEO_TEXT.part);
  }
  groupSprite(10, 'montage-control');
  if (ui.shown[39]) label(39, g.texts.cancel, GEO_TEXT.button);
  groupSprite(11, 'montage-control');
  if (ui.shown[43]) label(43, g.texts.ok, GEO_TEXT.button);
  if (view.picks[0] >= 0) { // _pnlMontageArea__OnDraw @0x1659b9
    const r = rects[44];
    const [face, hair, eye, nose, mouth] = view.picks;
    const layers = [
      g.portrait.hairBack[hair], g.portrait.face[face], g.portrait.eye[eye],
      g.portrait.nose[nose], g.portrait.mouth[mouth], g.portrait.hairFront[hair],
    ];
    for (const data of layers) {
      ops.push(rop5MinigameSpriteClip(roP5MinigameSprite(g.portraitSet, data, 0, r.x, r.y, 'montage-portrait'), r));
    }
  }
  if (view.partChangeFx?.active) {
    ops.push({
      kind: 'sprite', stage: 'uiOverlay', role: 'montage-part-change',
      x: 341, y: 69,
      sprite: { setNo: 455, dataIdx: 19, cutIdx: view.partChangeFx.cutIdx },
    });
  }
  groupSprite(12, 'montage-control');
  if (ui.shown[48]) label(48, g.texts.testimony, GEO_TEXT.button);
  if (ui.shown[GEO_CONTAINER.accept]) {
    groupSprite(13, 'montage-dialog', rects[GEO_CONTAINER.accept]);
    if (ui.shown[53]) { // _pnlAcceptionDlgText__OnDraw @0x165831
      label(53, view.state === ROP5_MONTAGE_STATE.ACCEPT_OK
        ? g.texts.acceptOk : g.texts.acceptCancel, GEO_TEXT.part);
    }
    groupSprite(14, 'montage-control');
    if (ui.shown[57]) label(57, g.texts.yes, GEO_TEXT.button);
    groupSprite(15, 'montage-control');
    if (ui.shown[61]) label(61, g.texts.no, GEO_TEXT.button);
  }
  if (ui.shown[GEO_CONTAINER.testimony]) {
    groupSprite(16, 'montage-dialog', rects[GEO_CONTAINER.testimony]);
    if (ui.shown[68]) label(68, g.texts.title, GEO_TEXT.part); // @0x1657cd
    if (ui.shown[69]) { // _pnlTestimonyDlg_Text__OnDraw @0x1656b9
      g.texts.body.forEach((line, i) => label(69, line, GEO_TEXT.body, 9, 0x10 + i * 0x1e));
    }
    groupSprite(17, 'montage-control');
    if (ui.shown[73]) label(73, g.texts.check, GEO_TEXT.button);
  }
  for (const plate of rop5MontageFormOverlays(view)) ops.push(plate); // data17/18 loops + data0
  // ForeLayer @0x16625c draws the fade rect every frame at [0x26c],
  // including the alpha-0 rest state.
  ops.push(roP5MinigameDim(width, height, view.alpha / 100, 'montage-fade'));
  return ops;
}

/**
 * Fresh form-39 state (SetMontageParam @0x165e48 + ctor picks @0x165af4).
 * `match`/`mismatch`/`cancel` are the op241 operands p1/p2/p3 (relative
 * RunEventScript ids; the host adds defOffset when firing).
 */
export function createRoP5Montage({ match, mismatch, cancel, geometry = null } = {}) {
  for (const [name, v] of [['match', match], ['mismatch', mismatch], ['cancel', cancel]]) {
    if (!Number.isInteger(v)) fail('montage-params', `${name} script id must be an integer, got ${String(v)}`);
  }
  return {
    form: ROP5_MONTAGE_FORM,
    // OnConstruct tail-enters state 1 (@0x16688e) straight from the ctor
    // seeds (state/prev -1 @0x165b08/0c, alpha 0 @0x165ae4): the form is
    // interactive from the first frame. State 5 (the opening fade) has
    // no ChangeState caller in this build and is never entered.
    state: ROP5_MONTAGE_STATE.INTRO,
    prev: -1, // [0x266]
    picks: [-1, -1, -1, -1, -1], // [0x260..0x264], ctor 0xff
    result: -1, // [0x270]
    // The install case reads p1 as a raw u32 word and p2/p3 with sxth
    // (@0x113580). SetMontageParam stores all three as i32 and the
    // ForeLayer fire skips negative results (cmp/blt @0x1662b2), so
    // the 0xffffffff word is the native "no script" sentinel -1.
    match: match | 0, // [0x274]
    mismatch: (mismatch << 16) >> 16, // [0x278]
    cancel: (cancel << 16) >> 16, // [0x27c]
    dlg: 0, // [0x26e]: 0 = No/closed, 2 = Yes accepted
    alpha: 0, // [0x26c] ctor seed @0x165ae4
    finished: false, // Proc @0x165a8c done (instance gone)
    fired: null, // RunEventScript id once the close fade lands
    geometry, frames: 0,
    partChangeFx: { cutIdx: 0, tick: 0, active: false },
    ui: geometry ? geoInitialUi() : null, // OnConstruct @0x16669d
    pressedControl: null,
    cancelPressed: false,
    opening: false,
    closing: false,
  };
}

function changeState(view, next) {
  if (view.state === next) return view;
  const entered = {
    ...view, prev: view.state, state: next,
    opening: next === ROP5_MONTAGE_STATE.OPEN_FADE,
    closing: next === ROP5_MONTAGE_STATE.CLOSE_FADE,
    cancelPressed: false,
  };
  if (next === ROP5_MONTAGE_STATE.EDIT) {
    // Entering 0 clamps every unset (-1) pick to 0 (@0x1661c0..0x166206).
    entered.picks = view.picks.map((p) => (p < 0 ? 0 : p));
  }
  // ChangeState fade seeds: entering 5 -> alpha 100 (@0x166230),
  // entering 6 -> alpha 0 (@0x166238).
  if (next === ROP5_MONTAGE_STATE.OPEN_FADE) entered.alpha = FADE_MAX;
  if (next === ROP5_MONTAGE_STATE.CLOSE_FADE) entered.alpha = 0;
  return entered;
}

/** __ChangeMotagePart @0x1668a0: one wrapped step of one pick. */
function stepPick(pick, dir, count) {
  const cur = s8byte(pick);
  if (dir) return cur >= count - 1 ? 0 : cur + 1; // next, wrap to 0
  return cur > 0 ? cur - 1 : count - 1; // prev, wrap to last
}

/**
 * One release-inside activation (the native ACT leg of an OnKeypress
 * handler). Actions: {type:'part', part:0..4, dir:0|1} (dir 1 = right/
 * next), {type:'ok'|'cancel'|'testimony'|'testimony-check'|'yes'|'no'}.
 * Returns {state, sounds} — sounds are PlayUISoundFx ids in native
 * order; an action the current state does not offer is a silent no-op
 * (the control is hidden then), never a throw.
 */
function closeMontageTestimonyGeo(view, action) {
  const next = { ...view, ui: geoCloneUi(view.ui) };
  geoShowGroup(next.ui, 16, GEO_GROUPS[16][2]);
  geoHideGroup(next.ui, 17);
  for (const reg of [68, 69, 73]) geoHide(next.ui, reg);
  const back = view.prev >= 0 ? view.prev : ROP5_MONTAGE_STATE.EDIT;
  if (applyRoP5Patch(action.patchPolicy ?? view.patchPolicy, 'ROP5-B20', 'montage.testimonyCheckHide', { back })) {
    geoHide(next.ui, 74);
  }
  return next;
}

function montageActionContext(view) {
  const st = view.state;
  const geo = view.geometry ? view : null;
  return {
    st,
    geo,
    edit: st === ROP5_MONTAGE_STATE.EDIT || st === ROP5_MONTAGE_STATE.INTRO,
    leaveEdit: st === ROP5_MONTAGE_STATE.EDIT ? [ROP5_MONTAGE_SOUNDS.leaveEdit] : [],
    toState: (v, next) => (geo ? changeStateGeo(v, next) : changeState(v, next)),
  };
}

function montagePartAction(view, action, ctx) {
  if (!ctx.edit) return { state: view, sounds: [] };
  const part = action.part;
  if (!Number.isInteger(part) || part < 0 || part >= ROP5_MONTAGE_PARTS.length) {
    fail('montage-part', `part index ${String(part)} outside 0..4`);
  }
  const picks = [...view.picks];
  picks[part] = stepPick(picks[part], action.dir ? 1 : 0, ROP5_MONTAGE_PARTS[part].count);
  let next = { ...view, picks, partChangeFx: { cutIdx: 0, tick: 0, active: true } };
  if (ctx.geo) { // __ChangeMotagePart restarts the [0x268] sprite
    next = { ...next, ui: geoCloneUi(view.ui) };
  }
  if (ctx.st === ROP5_MONTAGE_STATE.INTRO) next = ctx.toState(next, ROP5_MONTAGE_STATE.EDIT);
  return { state: next, sounds: [ROP5_MONTAGE_SOUNDS.part] };
}

function montageEditNavAction(view, ctx, nextState, sound) {
  if (!ctx.edit) return { state: view, sounds: [] };
  return { state: ctx.toState(view, nextState), sounds: [...ctx.leaveEdit, sound] };
}

function montageCheckAction(view, action, ctx) {
  if (ctx.st !== ROP5_MONTAGE_STATE.TESTIMONY) return { state: view, sounds: [] };
  const back = view.prev >= 0 ? view.prev : ROP5_MONTAGE_STATE.EDIT;
  // CheckBtn @0x1660d1: close clip + hide Check/texts, sound 50;
  // the state return rides the close end @0x16642e. The touch
  // panel stays shown, so a re-press restarts the close clip.
  if (ctx.geo) {
    return { state: closeMontageTestimonyGeo(view, action), sounds: [ROP5_MONTAGE_SOUNDS.check] };
  }
  return { state: changeState(view, back), sounds: [ROP5_MONTAGE_SOUNDS.check] };
}

function montageYesAction(view, _action, ctx) {
  const st = ctx.st;
  if (st !== ROP5_MONTAGE_STATE.ACCEPT_OK && st !== ROP5_MONTAGE_STATE.ACCEPT_CANCEL) {
    return { state: view, sounds: [] };
  }
  // @0x167110: state 2 verdicts by memcmp; any other state takes p3.
  const result = st === ROP5_MONTAGE_STATE.ACCEPT_OK
    ? (view.picks.every((p, i) => s8byte(p) === ROP5_MONTAGE_CORRECT[i]) ? view.match : view.mismatch)
    : view.cancel;
  const closed = { ...view, result, dlg: 2 };
  if (ctx.geo) {
    const next = { ...closed, ui: geoCloneUi(view.ui) };
    geoCloseAccept(next.ui);
    return { state: next, sounds: [ROP5_MONTAGE_SOUNDS.yes] };
  }
  return { state: changeState(closed, ROP5_MONTAGE_STATE.CLOSE_FADE), sounds: [ROP5_MONTAGE_SOUNDS.yes] };
}

function montageNoAction(view, _action, ctx) {
  const st = ctx.st;
  if (st !== ROP5_MONTAGE_STATE.ACCEPT_OK && st !== ROP5_MONTAGE_STATE.ACCEPT_CANCEL) {
    return { state: view, sounds: [] };
  }
  const back = view.prev >= 0 ? view.prev : ROP5_MONTAGE_STATE.EDIT;
  if (ctx.geo) {
    const next = { ...view, dlg: 0, ui: geoCloneUi(view.ui) };
    geoCloseAccept(next.ui);
    return { state: next, sounds: [ROP5_MONTAGE_SOUNDS.no] };
  }
  return { state: changeState({ ...view, dlg: 0 }, back), sounds: [ROP5_MONTAGE_SOUNDS.no] };
}

const MONTAGE_ACTION_HANDLERS = Object.freeze({
  part: montagePartAction,
  ok: (view, _action, ctx) => montageEditNavAction(view, ctx, ROP5_MONTAGE_STATE.ACCEPT_OK, ROP5_MONTAGE_SOUNDS.ok),
  cancel: (view, _action, ctx) => montageEditNavAction(view, ctx, ROP5_MONTAGE_STATE.ACCEPT_CANCEL, ROP5_MONTAGE_SOUNDS.cancel),
  testimony: (view, _action, ctx) => montageEditNavAction(view, ctx, ROP5_MONTAGE_STATE.TESTIMONY, ROP5_MONTAGE_SOUNDS.testimony),
  'testimony-check': montageCheckAction,
  yes: montageYesAction,
  no: montageNoAction,
});

export function roP5MontageAction(view, action) {
  if (!view || typeof view !== 'object') fail('montage-shape', 'montage state required');
  view = clearMontageCancelState(view);
  if (view.finished) return { state: view, sounds: [] };
  const ctx = montageActionContext(view);
  // A hidden touch panel never delivers its handler (mounted path).
  if (ctx.geo && !geoActionLive(view, action)) return { state: view, sounds: [] };
  const handler = MONTAGE_ACTION_HANDLERS[action?.type];
  if (!handler) return { state: view, sounds: [] };
  return handler(view, action, ctx);
}

/**
 * One ForeLayer frame (_pnlForeLayer__OnDraw @0x16625c): the opening
 * fade (state 5) steps alpha down to state 1; the closing fade
 * (state 6) steps it up and, once past 99, fires the result script
 * (negative skipped, @0x1662b4) and marks the form dead — the point
 * Montage::Proc @0x165a8c starts returning done.
 */
function stepMontagePartChangeFx(view) {
  const fx = view.partChangeFx;
  if (!fx?.active) return view;
  const cutIdx = fx.cutIdx + 1;
  return { ...view, partChangeFx: { cutIdx, tick: fx.tick + 1, active: cutIdx <= 3 } };
}

function stepMontageAnimRegs(view) {
  for (const reg of GEO_ANIMS) {
    const cont = GEO_ANIM_CONTAINER[reg];
    if (cont !== undefined && !view.ui.shown[cont]) continue;
    const grp = view.ui.groups[GEO_REG_GROUP.get(reg)];
    if (!grp || grp.el !== reg) continue;
    grp.frame += 1;
    const { set, data } = geoSpriteOfReg(view.geometry, reg);
    if (grp.frame >= geoClipTicks(view.geometry, set, data)) {
      view = geoAnimEnd(view, reg);
    }
  }
  return view;
}

export function roP5MontageTick(view) {
  if (!view || typeof view !== 'object') fail('montage-shape', 'montage state required');
  if (view.finished) return view;
  view = { ...view, frames: view.frames + 1 };
  view = stepMontagePartChangeFx(view);
  if (view.geometry) {
    view = { ...view, ui: geoCloneUi(view.ui) };
    // Element ProcessTick traversal: ascending regs, so a clip an end
    // action starts on a LATER element still ticks this same frame.
    view = stepMontageAnimRegs(view);
  }
  if (view.state === ROP5_MONTAGE_STATE.OPEN_FADE) {
    if (view.alpha <= 0) return changeState(view, ROP5_MONTAGE_STATE.INTRO);
    return { ...view, alpha: Math.max(0, view.alpha - FADE_STEP) };
  }
  if (view.state === ROP5_MONTAGE_STATE.CLOSE_FADE) {
    if (view.alpha > FADE_MAX - 1) {
      return { ...view, finished: true, fired: view.result >= 0 ? view.result : null };
    }
    return { ...view, alpha: Math.min(FADE_MAX, view.alpha + FADE_STEP) };
  }
  return view;
}

/* ---------------- port-placed controls (design 960x640) ---------------- */

const DESIGN_W = 960;
const DESIGN_H = 640;

function designControls(view) {
  const st = view.state;
  if (st === ROP5_MONTAGE_STATE.EDIT || st === ROP5_MONTAGE_STATE.INTRO) {
    const rows = [];
    ROP5_MONTAGE_PARTS.forEach((part, i) => {
      const y = 116 + i * 68;
      rows.push({ id: `${part.id}-left`, action: { type: 'part', part: i, dir: 0 }, rect: { x: 548, y, w: 68, h: 52 } });
      rows.push({ id: `${part.id}-right`, action: { type: 'part', part: i, dir: 1 }, rect: { x: 844, y, w: 68, h: 52 } });
    });
    rows.push({ id: 'testimony', action: { type: 'testimony' }, rect: { x: 48, y: 540, w: 220, h: 56 } });
    rows.push({ id: 'cancel', action: { type: 'cancel' }, rect: { x: 370, y: 540, w: 220, h: 56 } });
    rows.push({ id: 'ok', action: { type: 'ok' }, rect: { x: 692, y: 540, w: 220, h: 56 } });
    return rows;
  }
  if (st === ROP5_MONTAGE_STATE.ACCEPT_OK || st === ROP5_MONTAGE_STATE.ACCEPT_CANCEL) {
    return [
      { id: 'yes', action: { type: 'yes' }, rect: { x: 270, y: 296, w: 180, h: 56 } },
      { id: 'no', action: { type: 'no' }, rect: { x: 510, y: 296, w: 180, h: 56 } },
    ];
  }
  if (st === ROP5_MONTAGE_STATE.TESTIMONY) {
    return [{ id: 'testimony-check', action: { type: 'testimony-check' }, rect: { x: 370, y: 480, w: 220, h: 56 } }];
  }
  return []; // fades take no input
}

/** Live controls for the current state, scaled design -> surface px. */
export function roP5MontageControls(view, width = DESIGN_W, height = DESIGN_H) {
  if (!view || typeof view !== 'object') fail('montage-shape', 'montage state required');
  if (view.geometry) {
    // Mounted: the authored touch panels, live only while shown.
    const rects = view.geometry.layout.reg;
    return designControls(view)
      .filter((c) => geoActionLive(view, c.action))
      .map((c) => {
        const reg = c.action.type === 'part'
          ? geoPartTouch(c.action.part, c.action.dir) : GEO_TOUCH_OF[c.id];
        return { id: c.id, action: Object.freeze({ ...c.action }), rect: rects[reg] };
      });
  }
  const sx = width / DESIGN_W;
  const sy = height / DESIGN_H;
  return designControls(view).map((c) => ({
    id: c.id,
    action: Object.freeze({ ...c.action }),
    rect: Object.freeze({
      x: Math.round(c.rect.x * sx), y: Math.round(c.rect.y * sy),
      w: Math.round(c.rect.w * sx), h: Math.round(c.rect.h * sy),
    }),
  }));
}

/**
 * The touch type1/2/4 visual legs (@0x1a067e): press (or move back
 * inside) shows the group's pressed element; null (dragged off, or
 * after any release) restores the idle element. The host calls this
 * on press/move for the captured control, and with null around the
 * release action — the ACT decision stays in roP5MontageAction.
 */
export function roP5MontagePress(view, controlId) {
  if (!view || typeof view !== 'object') fail('montage-shape', 'montage state required');
  const cancelPressed = controlId === 'cancel';
  if (!view.geometry) return { ...view, pressedControl: controlId ?? null, cancelPressed };
  const next = {
    ...view, pressedControl: controlId ?? null, cancelPressed, ui: geoCloneUi(view.ui),
  };
  const ui = next.ui;
  const prev = ui.pressedGroup;
  if (prev !== null && ui.groups[prev].el === GEO_GROUPS[prev][2]) {
    geoShowGroup(ui, prev, GEO_GROUPS[prev][0]);
  }
  ui.pressedGroup = null;
  if (controlId) {
    let grp = GEO_GROUP_OF[controlId];
    if (grp === undefined) {
      const i = ROP5_MONTAGE_PARTS.findIndex((p) => controlId.startsWith(`${p.id}-`));
      if (i >= 0) grp = geoPartGroup(i, controlId.endsWith('-right') ? 1 : 0);
    }
    if (grp !== undefined) {
      geoShowGroup(ui, grp, GEO_GROUPS[grp][2]);
      ui.pressedGroup = grp;
    }
  }
  return next;
}

/** Hit-test a surface point against the live controls (null = no control). */
export function roP5MontageControlAt(view, x, y, width = DESIGN_W, height = DESIGN_H) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const c of roP5MontageControls(view, width, height)) {
    const r = c.rect;
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return c;
  }
  return null;
}

/* ---------------- port presentation (geometry-free paint) ----------------
 * Hosts without the mounted geometry paint this DATA board instead:
 * the same port-placed rects the hit test answers on, one variant
 * track per selector (native counts), the live pick filled, and the
 * native fade as a black overlay ([0x26c]/100). These are
 * port-chosen flat colors — readable state, never native pixels.
 * The shipped app always mounts the geometry (nativeMontageOps). */
const PAINT = Object.freeze({
  back: 0xff14171b, panel: 0xff22262d, cell: 0xff3a3f46,
  picked: 0xffd8b25a, button: 0xff2b3038, black: 0xff000000,
});
const rectOp = (box, color, alpha) => Object.freeze({
  stage: 'uiOverlay', kind: 'rect',
  el: Object.freeze(alpha === undefined ? { color, box } : { color, alpha, box }),
});

/** Paint ops for the live form (existing 'rect' painter vocabulary). */
export function roP5MontagePaintOps(view, width = DESIGN_W, height = DESIGN_H) {
  if (!view || typeof view !== 'object') fail('montage-shape', 'montage state required');
  if (view.finished) return [];
  if (view.geometry) return nativeMontageOps(view, width, height);
  // Headless unit-test fallback: production boot always supplies montageGeometry
  // (rop5MontageFormGeometry), so the rect board below is never the shipped path.
  const sx = width / DESIGN_W;
  const sy = height / DESIGN_H;
  const box = (x, y, w, h) => Object.freeze({
    x: Math.round(x * sx), y: Math.round(y * sy),
    w: Math.round(w * sx), h: Math.round(h * sy),
  });
  const st = view.state;
  const ops = [rectOp(box(0, 0, DESIGN_W, DESIGN_H), PAINT.back)];
  if (st === ROP5_MONTAGE_STATE.EDIT || st === ROP5_MONTAGE_STATE.INTRO
    || st === ROP5_MONTAGE_STATE.ACCEPT_OK || st === ROP5_MONTAGE_STATE.ACCEPT_CANCEL
    || st === ROP5_MONTAGE_STATE.TESTIMONY) {
    // Selector board: variant tracks + the live control boxes.
    ROP5_MONTAGE_PARTS.forEach((part, i) => {
      const y = 116 + i * 68;
      for (let c = 0; c < part.count; c += 1) {
        ops.push(rectOp(box(624 + c * 35, y + 8, 30, 36), view.picks[i] === c ? PAINT.picked : PAINT.cell));
      }
    });
    if (st === ROP5_MONTAGE_STATE.EDIT || st === ROP5_MONTAGE_STATE.INTRO) {
      for (const c of roP5MontageControls(view, width, height)) {
        ops.push(rectOp(c.rect, PAINT.button));
      }
    }
  }
  if (st === ROP5_MONTAGE_STATE.ACCEPT_OK || st === ROP5_MONTAGE_STATE.ACCEPT_CANCEL) {
    ops.push(rectOp(box(0, 0, DESIGN_W, DESIGN_H), PAINT.black, 0.6));
    ops.push(rectOp(box(240, 256, 480, 140), PAINT.panel));
    for (const c of roP5MontageControls(view, width, height)) ops.push(rectOp(c.rect, PAINT.button));
  }
  if (st === ROP5_MONTAGE_STATE.TESTIMONY) {
    ops.push(rectOp(box(180, 170, 600, 340), PAINT.panel));
    for (const c of roP5MontageControls(view, width, height)) ops.push(rectOp(c.rect, PAINT.button));
  }
  if (st === ROP5_MONTAGE_STATE.CLOSE_FADE || st === ROP5_MONTAGE_STATE.OPEN_FADE) {
    // ForeLayer fade overlay ([0x26c] @0x166264, drawn @0x181804).
    ops.push(rectOp(box(0, 0, DESIGN_W, DESIGN_H), PAINT.black, Math.max(0, Math.min(100, view.alpha)) / 100));
  }
  return ops;
}

/** Host/test projection of the live form (what a player can read/press). */
export function roP5MontageSurface(view, width = DESIGN_W, height = DESIGN_H) {
  if (!view || typeof view !== 'object') fail('montage-shape', 'montage state required');
  return Object.freeze({
    form: view.form,
    state: view.state,
    picks: Object.freeze([...view.picks]),
    counts: Object.freeze(ROP5_MONTAGE_PARTS.map((p) => p.count)),
    alpha: view.alpha,
    result: view.result,
    finished: view.finished,
    fired: view.fired,
    cancelPressed: view.cancelPressed === true,
    opening: view.opening === true || view.state === ROP5_MONTAGE_STATE.OPEN_FADE,
    closing: view.closing === true || view.state === ROP5_MONTAGE_STATE.CLOSE_FADE,
    controls: Object.freeze(roP5MontageControls(view, width, height)),
  });
}
