/** Pack-6 (회색도시 2) talk extras + small script-driven banners (G10).
 *
 * The talk window's extra cells (skip / auto / backlog on form 2), the
 * narration window (form 16, ops 69/70/71), the credits skip UI (form 40),
 * the map-mission banner (form 6, ops 220/221/223), the item-get popup
 * (form 15, ops 107/108) and the common-event wrapper (form 7, skip only).
 *
 * Provenance: main binary `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32`; record
 * `.analysis/rop6/audit/CF-small-surfaces.md` §G10. Form blobs
 * `public/assets6/blobs/gameui.png/1_<n>.bin` (formId = n+1); element names
 * via `binder.js` (pool = gameui `0.bin` @ u32@4=12).
 *
 * Layering: this module takes RESOLVED data (strings, item rows, goal
 * labels). Sheet reads stay with the host/tests (`tables.js`); the proven
 * record layouts ride here as constants so the join is one line to audit.
 * Every unknown is a named refusal — never a throw, never a silent no-op.
 */

import { parseRoP6Form } from './forms.js';
import { rop6UiFormElements } from './binder.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from './summary.js';
import { formHitAt } from './hittest.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';

const policyOf = (opts) => (
  opts && (opts.patchPolicy != null || typeof opts.patchMode === 'string' || typeof opts.search === 'string')
    ? resolveRoP6PatchPolicy(opts)
    : null
);

/** G10 form ids (blob index = id - 1). */
export const ROP6_TALKEXTRAS_FORMS = Object.freeze({
  TALK: 2,
  NARR: 16,
  SKIPUI: 40,
  MAPMISSION: 6,
  ITEMPOP: 15,
  COMMONEVENT: 7,
});

/** Talk-form (2) cell names from the blob (1_1.bin). Sprites never hit
 *  (no id-bit14; the leaf gate `@0x1b838e`): taps land on the touchable
 *  twins (`_pnlTSkip`, `_pnlTAuto`, `_pnlTBacklog`), which the running view
 *  shows (showers refused: virtual `Show` calls). */
export const ROP6_TALK_CELLS = Object.freeze({
  skip: '_sgSkipBut',
  auto: '_sgAutoBut',
  backlog: '_sgBacklogBut',
  tap: '_pnlTTalk',
  autoTap: '_pnlTAuto',
  skipTap: '_pnlTSkip',
  backlogTap: '_pnlTBacklog',
  back: '_sgTalkBack',
  nameTag: '_sgNameTag',
});

/**
 * Running visibility per G10 form: authored-hidden cells the device shows
 * while the surface runs (hit-test clears bit15 for these; every shower
 * is a virtual-`Show` call the record refuses by name). Blob truth:
 * form 2 twins `_pnlTSkip`/`_pnlTBacklog` hid (0xc001), `_pnlTAuto` vis
 * (0x4001); form 16 `_pnlTTalk`/`_pnlText` hid; form 6 back/map/mission/
 * TAll hid; form 15 everything hid; form 7 twin hid. The form-2 close
 * twin stays hidden (shown, it would eat the skip rect; z refused).
 */
export const ROP6_TALKEXTRAS_RUNNING_SHOWN = Object.freeze({
  2: Object.freeze(['_pnlTSkip', '_pnlTBacklog']),
  16: Object.freeze(['_pnlTTalk', '_pnlText']),
  40: Object.freeze([]),
  6: Object.freeze(['_sgMissionBack', '_pnlMapName', '_pnlMissionName', '_pnlTAll']),
  15: Object.freeze(['_sgPopBack0', '_sgPopBack1', '_sgUpStr', '_pnlItemIcon', '_sgItemBack', '_pnlItemName', '_pnlItemDsc', '_sgNew', '_pnlTAll']),
  7: Object.freeze(['_pnlTSkip']),
});

/** Narration-form (16) cells (1_15.bin). */
export const ROP6_NARR_CELLS = Object.freeze({ tap: '_pnlTTalk' });

/** Credits-skip-form (40) cells (1_39.bin). The skip pair is
 *  authored-hidden and stays hidden (no shower; the handler is a no-op
 *  anyway `@0x15e970`); running taps always land on `_pnlTTalk`. */
export const ROP6_SKIPUI_CELLS = Object.freeze({ skip: '_sgSkipBut', tap: '_pnlTTalk', skipTap: '_pnlTSkip' });

/** MapMission banner (form 6) members, joined by literal reads of
 *  `cBaseFormMapMission::OnConstruct @0x11549c` (CF §G10.4):
 *  +0xa4 _cusBef, +0xa8 _sgMissionBack, +0xac _pnlMapName, +0xb0
 *  _pnlMissionName, +0xb4 _pnlCompEff, +0xb8 _sprMissionComp, +0xbc _pnlTAll. */
export const ROP6_BANNER_CELLS = Object.freeze({
  back: '_sgMissionBack',
  mapName: '_pnlMapName',
  missionName: '_pnlMissionName',
  compEff: '_pnlCompEff',
  missionComp: '_sprMissionComp',
  tap: '_pnlTAll',
});

/** ItemPop (form 15) cells (1_14.bin). */
export const ROP6_ITEMPOP_CELLS = Object.freeze({
  back0: '_sgPopBack0',
  back1: '_sgPopBack1',
  name: '_pnlItemName',
  desc: '_pnlItemDsc',
  icon: '_pnlItemIcon',
  tap: '_pnlTAll',
});

/** CommonEvent (form 7) cells (1_6.bin): the skip pair only. */
export const ROP6_COMMON_CELLS = Object.freeze({ skip: '_sgSkipBut', skipTap: '_pnlTSkip' });

/** Item catalog layout: stride-28 records, name col0 + desc col+4
 *  (`GetItemNameByItemIdx @0x14da50`, `GetItemDscByItemIdx @0x14da78`),
 *  icon halfwords +0x12/+0x14 (`DrawItemIdx @0x14dcac`).
 *  Measured table: SET_11 (282x28, pool cols [0,1,6]); the [Item+0x28]
 *  loader is refused (`rop6-talkextras-item-table-writer`). */
export const ROP6_ITEM_LAYOUT = Object.freeze({
  set: 11,
  stride: 28,
  nameCol: 0,
  descCol: 1,
  iconSetOff: 0x12,
  iconImgOff: 0x14,
});

/** Goal sheet layout for the banner label: SET_16[idx] col0
 *  (`_pnlMissionName__OnDraw @0x15efd8`: idx*5 words, col0, `GetXlsString`). */
export const ROP6_GOAL_LABEL_LAYOUT = Object.freeze({ set: 16, wordsPerRow: 5, labelCol: 0 });

/** Banner timing from shipped SET16 data 1/0/2/3 periods.
 * Timer and `NextState` sites are `@0x163264` and `@0x163210`.
 */
export const ROP6_BANNER_TIMING = Object.freeze({
  introTicks: 15,
  holdTicks: 40,
  fadeStep: 10,
  fadeMax: 100,
  compEndAge: 58,
  exitTicks: 10,
});

/** ItemPop timing from shipped SET11 data 1/7 intro and 2/8 outro periods.
 * The icon fade site is `_pnlItemIcon__OnDraw @0x18dfb0`.
 */
export const ROP6_ITEMPOP_TIMING = Object.freeze({
  holdStartAge: 19,
  exitTicks: 25,
  fadeStep: 10,
  fadeMax: 100,
});

/** Auto-mode frame budget (`SetAutoModeFrm @0x15f3f8`: [auto+8] = 30 when on). */
export const ROP6_AUTO_FRAMES = 30;

/** Ingame-button press sounds (CF-derived legs, all PLAY one-shot @vol 100):
 * `IngameGame::SetIngameCloseMot @0x15e504` mode (r6) legs — 0 → inven
 * (`@0x15e5fc`: pool 0x652b00 @0x15e67c + pc 0x15e5f8 = 0x7b10f8, SET_03
 * rec7 id 450), 2 → talk (`@0x15e666`: pool 0x652aae @0x15e680 + pc
 * 0x15e662 = 0x7b1110, rec6 id 450), 4 → menu (`@0x15e5e2`: pool 0x652b4a
 * @0x15e678 + pc 0x15e5de = 0x7b1128, rec9 id 450); other modes take the
 * silent pop-return (`bne @0x15e5d2` → `@0x15e516`) — plus
 * `IngameGame::ChangeItemToggleBut @0x15e44c` r1==0 leg → item-toggle
 * (`@0x15e49a`: pool 0x652c46 @0x15e4d0 + pc 0x15e496 = 0x7b10dc, rec8 id
 * 446; r1!=0 skips via `cbnz @0x15e464`). THUMB `add r1,pc` = insn+4
 * (gate AV38: the round-10 +2 read faked four stale pools here).
 * Owner of the UI verbs: the ingame lane; this table pins the CF
 * derivation (literal + SET_03 row + id) for its hunk. */
export const ROP6_INGAME_BUTTON_SOUNDS = Object.freeze([
  Object.freeze({ fn: 'SetIngameCloseMot', site: 0x15e5fc, mode: 0, sound: 'ingame_press_inven_btn', rec: 7, id: 450 }),
  Object.freeze({ fn: 'SetIngameCloseMot', site: 0x15e666, mode: 2, sound: 'ingame_press_talk_btn', rec: 6, id: 450 }),
  Object.freeze({ fn: 'SetIngameCloseMot', site: 0x15e5e2, mode: 4, sound: 'ingame_press_menu_btn', rec: 9, id: 450 }),
  Object.freeze({ fn: 'ChangeItemToggleBut', site: 0x15e49a, mode: 0, sound: 'ingame_press_item_tog_btn', rec: 8, id: 446 }),
]);

/**
 * Mount a G10 form: parse the blob, resolve element names, index rects.
 * `opts.shown` overrides the running-visible set (default
 * `ROP6_TALKEXTRAS_RUNNING_SHOWN[formId]`); `opts.blobView: true` routes
 * taps in the raw authored visibility (twins hidden).
 * @returns {{formId, form, elements, byName, shown} | {refusal}}.
 */
export function mountRoP6TalkextrasForm(formBytes, infoBytes, formId, opts = {}) {
  const ids = Object.values(ROP6_TALKEXTRAS_FORMS);
  if (!ids.includes(formId)) {
    return { refusal: `rop6-talkextras-bad-form (form ${formId} is not a G10 form {2,16,40,6,15,7})` };
  }
  let form;
  try {
    form = parseRoP6Form(formBytes, { formIndex: formId - 1 });
  } catch (err) {
    return { refusal: `rop6-talkextras-bad-blob (form ${formId}: ${err?.message ?? err})` };
  }
  let elements;
  try {
    elements = rop6UiFormElements(formBytes, infoBytes, form);
  } catch (err) {
    return { refusal: `rop6-talkextras-bad-names (form ${formId}: ${err?.message ?? err})` };
  }
  const byName = new Map();
  for (const el of elements) byName.set(el.name, el);
  const shown = opts.blobView
    ? []
    : (opts.shown ?? ROP6_TALKEXTRAS_RUNNING_SHOWN[formId] ?? []);
  // Device runtime rects: the engine anchors every panel at resize/draw
  // (`fnUiAdjustAreaByAnchor @0x1b387c`) and hit-tests the anchored values.
  let adj = null;
  let formAdj = null;
  let adjRefusal = null;
  try {
    adj = rop6AdjustFormTree(form, formBytes);
    formAdj = rop6CloneFormAdjusted(form, adj);
  } catch (err) {
    adjRefusal = err?.message ?? String(err);
  }
  return { formId, form, elements, byName, shown: [...shown], adj, formAdj, adjRefusal };
}

/** Look up one cell rect by name; missing = named refusal (never a throw).
 *  Returns the ANCHORED runtime rect (falls back to the authored binder
 *  rect when the mount carries `adjRefusal`). */
export function roP6TalkextrasCell(mount, name) {
  const el = mount?.byName?.get(name);
  if (!el) return { refusal: `rop6-talkextras-no-cell (form ${mount?.formId}: no '${name}')` };
  const a = mount?.adj?.get(el.offset);
  const rect = a ? { x: a.x, y: a.y, w: a.w, h: a.h } : { ...el.rect };
  return { name, rect, kind: el.kindName, offset: el.offset, id16: el.id16 };
}

/**
 * Hit-test a mounted form at design coords (`formHitAt`: the shared
 * `cflUiForm::HitTest @0x1b8e65` rule) in the mount's running visibility
 * (`mount.shown` clears bit15, the `Show(1) @0x1ba4a0` effect). Returns
 * the NAMED element ({name, rect, ...}) or {hit: null} on a clean miss.
 */
export function roP6TalkextrasHit(mount, x, y) {
  if (!mount || !mount.form) return { refusal: 'rop6-talkextras-no-mount (hit needs a mount)' };
  const shownOffsets = new Set(
    (mount.elements || []).filter((el) => (mount.shown || []).includes(el.name)).map((el) => el.offset),
  );
  const opts = {
    idWordOf: (control) => (shownOffsets.has(control.offset)
      ? ((control.idWord >>> 0) & ~0x8000) >>> 0
      : (control.idWord >>> 0)),
  };
  let hit;
  try {
    hit = formHitAt(mount.formAdj ?? mount.form, Math.trunc(x), Math.trunc(y), opts);
  } catch (err) {
    return { refusal: `rop6-talkextras-hit-threw (${err?.message ?? err})` };
  }
  if (!hit || !hit.control) return { hit: null };
  const found = (mount.elements || []).find((el) => el.offset === hit.control.offset);
  if (!found) return { refusal: `rop6-talkextras-hit-unnamed (form ${mount.formId} offset ${hit.control.offset})` };
  const ar = mount?.adj?.get(found.offset);
  return {
    hit: {
      name: found.name,
      rect: ar ? { x: ar.x, y: ar.y, w: ar.w, h: ar.h } : { ...found.rect },
      kind: found.kindName,
      offset: found.offset,
      id16: found.id16,
    },
  };
}

/**
 * The skip/auto pair: `[IngameEvent+5]` skip (`SetSkip @0x15f380`) and the
 * `EventAuto` singleton (auto byte `[+4]`, frames `[+8]`).
 * Sound legs (`@0x13dad0/@0x13e0d8`) are host intents, not played here.
 */
export function createRoP6SkipAuto(opts = {}) {
  const patchPolicy = policyOf(opts);
  return {
    /** Skip byte: 1 while the player holds skip (`SetSkip(1)`). */
    skip: 0,
    /** Auto byte (`[EventAuto+4]`). */
    auto: 0,
    /** Auto frame budget (`[EventAuto+8]`, 30 when armed). */
    autoFrames: 0,
    /**
     * `SetSkip(v) @0x15f380`: v=1 cuts the voice (`ChStopSound(2,0)
     * @0x13dad0` ← `movs r1,#2; movs r2,#0 @0x15f38a-94`), plays the
     * by-name leg SILENTLY (`PlayUISoundFx("event_press_skip_btn")
     * @0x15f39e`: pool u32 0x652064 @0x15f3ac + pc 0x15f3a0 = 0x7b1404;
     * SET_03 rec13 id -1 → the `blt` return `@0x13dca8` skips (`cmp r2,#0
     * @0x13dc98`), then stores 1 (`strb @0x15f3a2`). v=0 (every script
     * op's first call) stores 0 silently (`cbz @0x15f386` skips both verbs).
     */
    setSkip(v) {
      this.skip = v ? 1 : 0;
      return v ? { sound: null, stop: { bus: 2, slot: 0 } } : { sound: null, stop: null };
    },
    /**
     * `ChangeAutoMode(sound) @0x15f598`: ALWAYS toggles (`eor r1,r1,#1
     * @0x15f5a0` → `SetAutoMode`); the argument gates ONLY the by-name
     * sound (`cbnz r4 @0x15f5a8` → `PlayUISoundFx("event_press_auto_btn")
     * @0x15f5bc`: pool u32 0x651e64 @0x15f5c4 + pc 0x15f5b8 = 0x7b141c;
     * SET_03 rec12 id 450 → s450.mp3, one-shot @vol 100). Under `ROP6-B14`,
     * resets `autoFrames` cleanly (0 on OFF, 30 on OFF->ON).
     */
    changeAutoMode(sound) {
      this.auto = this.auto ? 0 : 1;
      const nextFrames = this.auto ? ROP6_AUTO_FRAMES : 0;
      if (this.autoFrames !== nextFrames
          && applyRoP6Patch(patchPolicy, 'ROP6-B14', 'ui/talk-extras.changeAutoMode', {
            auto: this.auto, prevFrames: this.autoFrames, nextFrames,
          })) {
        this.autoFrames = nextFrames;
      }
      return { auto: this.auto, sound: sound ? 'event_press_auto_btn' : null };
    },
    /**
     * `SetAutoModeFrm @0x15f3f8`: arms the 30-frame budget when auto is
     * on (`cbz @0x15f3fa`). Its ONLY callers are the auto `_OnKeypress`
     * `@0x15f1c4` site and `ProcAutoMode @0x160e1e` — never the toggle.
     * Past the counter `ProcAutoMode @0x160d90` does exactly a talk-tap:
     * `KeyProcPrint @0x160d08` (the same callee `UIKeyPress @0x160d5c`
     * tail-calls for a release) + re-arm 30 — or, on the popup leg
     * (the `[r3,#0x10]==0` check `ldrb/cbz @0x160da0/da2` falls into the
     * leg `@0x160dcc`), `ClosePopup @0x15f6d8` + re-arm 30.
     * (Loop hunk H-CF1: the loop's auto tick must call the talk-release
     * path, not a private advance.)
     */
    armAutoFrames() {
      if (this.auto) this.autoFrames = ROP6_AUTO_FRAMES;
      return { autoFrames: this.autoFrames };
    },
    /**
     * `IsAutoModeEndFrm @0x15f694`: frames -= 1, end when the POST value
     * is <= 0 (`ite gt @0x15f69c`) — i.e. the PRE value is <= 1, so a
     * fresh 30-frame budget ends on exactly the 30th tick. Returns {end}.
     * Under `ROP6-B14`, gates on `this.auto` being active.
     */
    tickAuto() {
      if (!this.auto
          && applyRoP6Patch(patchPolicy, 'ROP6-B14', 'ui/talk-extras.tickAuto', {
            auto: this.auto, autoFrames: this.autoFrames,
          })) {
        return { end: false };
      }
      const before = this.autoFrames;
      this.autoFrames = before - 1;
      return { end: before <= 1 };
    },
  };
}

/**
 * Route a talk-form (2) tap. `phase` is 'press' | 'release' (the device
 * arms visuals on press and ACTIVATES on release-inside).
 * @returns an intent ({k, ...}) or {refusal}. Intents:
 *  - {k:'talk-skip'} — skip cell release (`SetSkip(1) @0x15f380`)
 *  - {k:'talk-auto-press'} / {k:'talk-auto'} — auto cell press/release.
 *    `_pnlTAuto__OnKeypress @0x15f0f0` dispatches on the touch state
 *    (`CheckAreaTouchTypeState @0x1be48c`: press/6→1, move-out/7→2,
 *    release-inside/10→3, release-outside→4; TBB bytes `18 02 11 02
 *    @0x15f100`): press arms `ChangeState(3)`, release-inside arms
 *    `ChangeState(5)`, the others re-arm the rest visual (auto off→1,
 *    on→4). The state-5 sprite-end runs `ChangeAutoMode(1)` = toggle +
 *    sound (`@0x15f5f8-@0x15f600`); the port surfaces the press (host
 *    arms state 3) and the release (host arms 5, then toggles when the
 *    state-5 animation completes).
 *  - {k:'talk-backlog'} — backlog cell release (`StartBacklog @0x15f624`:
 *    GUARDED auto-off (`ldrb [auto+4]; cbz @0x15f62e-30`, `ChangeAutoMode(0)`
 *    only when on — the round-9 "unguarded toggle-ON" was a misread) +
 *    `BackLogMenu::Create @0x15df30` + `PlayUISoundFx("event_press_backlog_btn")`
 *    (tail @0x15f64c, name @0x7b1434))
 *  - {k:'talk-tap'} — window tap (`UIKeyPress @0x160d5c`: complete/advance)
 */
export function roP6TalkTap(mount, skipAuto, x, y, phase = 'release') {
  const hit = roP6TalkextrasHit(mount, x, y);
  if (hit.refusal) return hit;
  if (!hit.hit) return { refusal: `rop6-talkextras-miss (form 2 tap at ${x},${y} hits nothing)` };
  const name = hit.hit.name;
  const C = ROP6_TALK_CELLS;
  if (phase !== 'release' && phase !== 'press') {
    return { refusal: `rop6-talkextras-bad-phase ('${phase}'; want press|release)` };
  }
  if (name === C.skip || name === C.skipTap) {
    if (phase !== 'release') return { k: 'talk-skip-press' };
    skipAuto.setSkip(1);
    return { k: 'talk-skip' };
  }
  if (name === C.auto || name === C.autoTap) {
    // `_pnlTAuto__OnKeypress @0x15f0f0`: press (state 1) arms
    // ChangeState(3) `@0x15f134`; release-inside (state 3) arms
    // ChangeState(5) `@0x15f126`, whose sprite-end toggles. The toggle
    // itself is the host's (`roP6TalkAutoToggle` on the state-5 end).
    if (phase === 'press') return { k: 'talk-auto-press', armState: 3 };
    return { k: 'talk-auto', armState: 5 };
  }
  if (name === C.backlog || name === C.backlogTap) {
    if (phase !== 'release') return { k: 'talk-backlog-press' };
    // `StartBacklog @0x15f624`: guarded auto-off (only when on), then the
    // backlog menu, then `PlayUISoundFx("event_press_backlog_btn")` (tail
    // @0x15f64c: pool u32 0x651dec @0x15f658 + pc 0x15f648 = 0x7b1434;
    // SET_03 rec11 id 450 → s450.mp3). Never toggles on.
    if (skipAuto.auto) skipAuto.changeAutoMode(0);
    return { k: 'talk-backlog', sound: 'event_press_backlog_btn' };
  }
  if (name === C.tap || name === C.back) {
    if (phase !== 'release') return { k: 'talk-tap-press' };
    return { k: 'talk-tap' };
  }
  return { refusal: `rop6-talkextras-dead-cell (form 2 '${name}' has no tap handler)` };
}

/**
 * The state-5 sprite-end, the device way (`@0x15f5f8-@0x15f600`):
 * `ChangeAutoMode(1)` = toggle WITH "event_press_auto_btn" (SET_03 rec12
 * id 450 → s450.mp3). Frames are NOT armed here (see `armAutoFrames`).
 */
export function roP6TalkAutoToggle(skipAuto) {
  return skipAuto.changeAutoMode(1);
}

/**
 * The narration window (form 16): two mono slots
 * (`EventTalkMono::ProcMonoFade @0x160fa0` loops r6 = 0..1).
 *
 * Device rules modelled:
 * - `SetMono @0x1639c4` (ops 69/70/71, park bytes 1 @0x7b0965-67) shows
 *   the text; while shown the script waits (the port's 'mono' park).
 * - skip (`[IngameEvent+5]`) CLEARS both slots at once: `InitMonoPrint(0),
 *   (1), (-1)` then return 1 (`@0x160fb0-0x160fd2`).
 * - a release on the fullscreen `_pnlTTalk` runs `KeypressMonoFade
 *   @0x161234`: with `[mono+4] == 0` it runs the state-only `@0x193664`
 *   leg when `[mono+5] == 0` (no sound call — the old "tick" reading is
 *   refuted); with `[mono+4] > 0` (signed, `ble` returns otherwise)
 *   it runs `NextMonoState(0) @0x160f60` (0->2, 2->1, 1->reset) and, when
 *   the WINDOW byte `[mono+4] == 2` (`ldrsb @0x16126c`), `NextMonoState(1)`
 *   for the second slot. Completion = both slots -1 → the host releases
 *   the park (`resolveMono`). With win in {0,1} the slot-1 leg is dead.
 * - the window byte is the op's `SetMono` first arg (`strb r6,[r4,#4]
 *   @0x163a4c`): op69 passes 0 (`@0x14a4aa`), op70 passes 1 (`@0x14a474`).
 * - paint: white, align 0xa (`DrawMonoFade @0x1610f4`: color -1, fp = 0xa);
 *   `[mono+4] == 0` draws the typing reveal (`DrawTypingString @0x1934d8`),
 *   else the full string (`DrawString @0x1930a0`). [p6-TXT] glyph size =
 *   font slot 0 (38 px; theater DrawMonoFade SetNOLFontColor(0,-1)
 *   @0x1b2038-50) - `rop6-talkextras-font-size` is closed (text.js slots).
 */
export function createRoP6Mono() {
  return {
    /** Per-slot fade byte (`[mono+5]`): -1 hidden, 0 showing, 1 hold, 2 out. */
    slots: [-1, -1],
    /** Window byte (`[mono+4]`): -1 none, else the op's SetMono `a`. */
    win: -1,
    /** Shown text (resolved by the loop via textAt(cmd, 8)). */
    text: '',
    /** Position/param words (op u16s; the y anchor is s16@[slot+0x24]). */
    params: [],
    /** [P0-09] win-0 two-tap latch: the first tap reveals the whole sentence
     *  (typing completes); a further tap while `win` is still 0 dismisses. */
    revealed: false,
    /**
     * Show the window. `win` is the op's `SetMono` first arg: op69 → 0
     * (`@0x14a4aa`), op70 → 1 (`r1=1 @0x14a474`, no reveal), op71 → 2
     * (`movs r1,#2 @0x149334`, both legs rejoin there via @0x14b858).
     */
    show(text, params = [], win = 0) {
      this.text = String(text ?? '');
      this.params = params.slice(0, 8);
      this.slots = [0, -1];
      this.win = win | 0;
      this.revealed = false;
      return { shown: true, win: this.win };
    },
    /** Skip-clear: both slots + window reset, park releasable. */
    skipClear() {
      this.slots = [-1, -1];
      this.win = -1;
      this.revealed = false;
      return { cleared: true, done: true };
    },
    /**
     * A release on the narration panel. Returns {done} when the window
     * finished (host: `resolveMono()`); {done:false} while fading; a tap
     * with no window is an idle no-op (the device just returns).
     */
    tap() {
      if (this.win === -1) return { done: false, idle: true };
      if (this.win === 0) {
        // Reveal leg: NO sound — the `[mono+4]==0 && [mono+5]==0` leg
        // `@0x16124e-5c` calls `@0x193664` (state flags/counters only,
        // no audio call anywhere in it); the window stays until the
        // typewriter finishes (host-driven). [P0-09] two-tap: the first
        // tap latches the completed reveal, so a second tap on the still
        // win-0 window dismisses instead of revealing forever.
        if (!this.revealed) {
          this.revealed = true;
          return { done: false, reveal: true };
        }
        this.slots = [-1, -1];
        this.win = -1;
        this.revealed = false;
        return { done: true };
      }
      nextMonoSlot(this, 0);
      if (this.win === 2) nextMonoSlot(this, 1);
      const done = this.slots[0] === -1 && this.slots[1] === -1;
      if (done) this.win = -1;
      return { done };
    },
    /** Host: the typewriter finished → move to the fade leg. */
    revealDone() {
      this.revealed = true;
      if (this.win === 0) this.win = 1;
      return { win: this.win };
    },
  };
}

function nextMonoSlot(mono, slot) {
  const v = mono.slots[slot];
  if (v === 0) mono.slots[slot] = 2;
  else if (v === 2) mono.slots[slot] = 1;
  else if (v === 1) mono.slots[slot] = -1;
}

/**
 * Route a credits-skip-form (40) tap. The skip BUTTON is a 4-byte no-op
 * (`movs r0,#1; bx lr @0x15e970`); the fullscreen panel drives the staff
 * speed: `r1 = (touchState == 1)` (`sub/adc @0x163546-0x16354c`) feeds
 * `PressStaff @0x16352c` (`ite eq: 0→5, nonzero→10`), so press (state 1)
 * writes 10 and release writes 5.
 */
export function roP6OnlySkipTap(mount, x, y, phase = 'release') {
  const hit = roP6TalkextrasHit(mount, x, y);
  if (hit.refusal) return hit;
  if (!hit.hit) return { refusal: `rop6-talkextras-miss (form 40 tap at ${x},${y} hits nothing)` };
  const C = ROP6_SKIPUI_CELLS;
  if (hit.hit.name === C.skip || hit.hit.name === C.skipTap) return { k: 'skipui-skip-noop' };
  if (hit.hit.name === C.tap) {
    if (phase === 'press') return { k: 'skipui-staff', value: 10 };
    if (phase === 'release') return { k: 'skipui-staff', value: 5 };
    return { refusal: `rop6-talkextras-bad-phase ('${phase}'; want press|release)` };
  }
  return { refusal: `rop6-talkextras-dead-cell (form 40 '${hit.hit.name}' has no tap handler)` };
}

/**
 * Route a common-event-form (7) tap: the skip twin (running-shown) arms
 * skip (`EventCommon::_sgSkipBut__OnAction @0x15f3e1` → `SetSkip(1)`).
 * Form 7 has no `_pnlTTalk` in the blob — only the skip pair.
 */
export function roP6CommonTap(mount, skipAuto, x, y, phase = 'release') {
  const hit = roP6TalkextrasHit(mount, x, y);
  if (hit.refusal) return hit;
  if (!hit.hit) return { refusal: `rop6-talkextras-miss (form 7 tap at ${x},${y} hits nothing)` };
  const name = hit.hit.name;
  if (name === ROP6_COMMON_CELLS.skip || name === ROP6_COMMON_CELLS.skipTap) {
    if (phase !== 'release') return { k: 'talk-skip-press' };
    skipAuto.setSkip(1);
    return { k: 'talk-skip' };
  }
  return { refusal: `rop6-talkextras-dead-cell (form 7 '${name}' has no tap handler)` };
}

/**
 * Route a narration-form (16) tap in the running view (`_pnlTTalk` shown,
 * fullscreen, topmost): every in-form tap advances the fade
 * (`KeypressMonoFade @0x161234`); completion → the host `resolveMono()`s.
 * The narr skip sprite is covered by `_pnlTTalk` (skip rides the co-shown
 * common wrapper, form 7 — ensured by every `ManageShowForm`, e.g. the
 * `bl @0x15cbc0` leg at `@0x164f20`).
 */
export function roP6NarrTap(mount, mono, x, y, phase = 'release') {
  const hit = roP6TalkextrasHit(mount, x, y);
  if (hit.refusal) return hit;
  if (!hit.hit) return { refusal: `rop6-talkextras-miss (form 16 tap at ${x},${y} hits nothing)` };
  if (hit.hit.name !== ROP6_NARR_CELLS.tap) {
    return { refusal: `rop6-talkextras-narr-covered (form 16 '${hit.hit.name}' sits under _pnlTTalk; skip rides form 7)` };
  }
  if (phase !== 'release') return { k: 'mono-press' };
  const r = mono.tap();
  return { k: 'mono-tap', ...r };
}

/**
 * The map-mission banner (form 6): `StartMapMission @0x164f38` from op221
 * (`GetShowGoal == 0` leg `@0x14a6ca`, current goal s16`[GS+0x31afe]`, flag
 * 0) and from `SetGoalState @0x152dba` (op220 state 1 → flag 0, op223
 * state 2 → flag 1, guarded on the IngameEvent singleton).
 *
 * State machine (`SetState @0x163168`, `NextState @0x163210`, timer `@0x163264`).
 * Timing lives in `ROP6_BANNER_TIMING` from SET16 data 1/0/2/3.
 * `tick()` drives the named path including sprite ends at ages 15 and 65.
 * Hold taps swallow at `@0x16322c` and explicit `next()` keeps its past-39 guard.
 * State 3 is `SetDead(this, 1) @0x16318c` and idle or dead ticks freeze age.
 * Sound pools are `0x64c50e @0x164fb8` and `0x64c4e4 @0x164fbc`.
 * SET_03 rec161 s94 and rec162 s462 give the normal and complete sounds.
 * NO hold sound exists.
 */
export function createRoP6MapBanner() {
  const T = ROP6_BANNER_TIMING;
  return {
    /** Banner state s8 `[this+0xcd]`: -1 idle, 0..3 (3 = dead). */
    state: -1,
    /** Goal index (`[this+0xc8]`). */
    goalIdx: -1,
    /** Complete flag (`[this+0xcc]`): 1 shows the completion sprite. */
    flag: 0,
    /** Label alpha (`[this+0xc0]`, 0..100). */
    alpha: 0,
    /** Hold counter (`[this+0xc4]`). */
    ticks: 0,
    /** Live ticks since show. Birth is age 0. */
    age: 0,
    /** Outro ticks since state 2 began. Autonomous entry counts its tick. */
    exitTick: 0,
    show(goalIdx, flag = 0) {
      this.goalIdx = goalIdx | 0;
      this.flag = flag ? 1 : 0;
      this.state = 0;
      this.alpha = 0;
      this.ticks = 0;
      this.age = 0;
      this.exitTick = 0;
      return { state: 0, sound: this.flag !== 0 ? 'mission_show_complete' : 'mission_show_normal' };
    },
    /** True iff flag is set, state is live and age is before 58. */
    compShown() {
      return this.flag !== 0
        && this.state >= 0
        && this.state < 3
        && this.age < T.compEndAge;
    },
    /** Advance one live tick and return only the advance marker.
     *  Tick invokes `spriteEnd` at the intro and outro boundaries.
     *  Idle and dead banners freeze age and return unadvanced.
     */
    tick() {
      if (this.state < 0 || this.state >= 3) return { advanced: false };
      this.age += 1;
      if (this.state === 0) {
        this.alpha = Math.min(T.fadeMax, this.alpha + T.fadeStep);
        if (this.age === T.introTicks) return this.spriteEnd(0);
        return { advanced: false };
      }
      if (this.state === 1) {
        this.ticks += 1;
        this.alpha = T.fadeMax;
        if (this.ticks > T.holdTicks) {
          this.state = 2;
          this.alpha = T.fadeMax;
          this.exitTick = 1;
          return { advanced: true };
        }
        return { advanced: false };
      }
      this.exitTick += 1;
      this.alpha = Math.max(0, this.alpha - T.fadeStep);
      if (this.exitTick === T.exitTicks) return this.spriteEnd(2);
      return { advanced: false };
    },
    /** Explicit `_sgMissionBack` sprite-end input (`@0x163240`).
     *  Tick also invokes it at the measured boundaries.
     */
    spriteEnd(spriteState) {
      if (spriteState !== 0 && spriteState !== 2) return { advanced: false };
      return this.next();
    },
    /** Advance one explicit state, keeping the hold guard past 39. */
    next() {
      if (this.state < 0 || this.state >= 3) return { advanced: false };
      if (this.state === 1 && this.ticks <= 39) return { advanced: false };
      this.state += 1;
      if (this.state === 1) {
        this.ticks = 0;
        this.alpha = T.fadeMax;
        this.exitTick = 0;
        return { advanced: true };
      }
      if (this.state === 2) {
        this.alpha = T.fadeMax;
        this.exitTick = 0;
        return { advanced: true };
      }
      return { advanced: true, done: true, dead: true };
    },
    /** A release on `_pnlTAll`: swallowed in state 1, else `NextState`. */
    tap() {
      if (this.state < 0 || this.state >= 3) return { swallowed: false, advanced: false };
      if (this.state === 1) return { swallowed: true };
      return { swallowed: false, ...this.next() };
    },
  };
}

/**
 * Route a banner-form (6) tap: only `_pnlTAll` handles taps; every other
 * cell is display-only.
 */
export function roP6BannerTap(mount, banner, x, y, phase = 'release') {
  const hit = roP6TalkextrasHit(mount, x, y);
  if (hit.refusal) return hit;
  if (!hit.hit) return { refusal: `rop6-talkextras-miss (form 6 tap at ${x},${y} hits nothing)` };
  if (hit.hit.name !== ROP6_BANNER_CELLS.tap) {
    return { refusal: `rop6-talkextras-dead-cell (form 6 '${hit.hit.name}' is display-only)` };
  }
  if (phase !== 'release') return { k: 'banner-press' };
  const r = banner.tap();
  return r.swallowed ? { k: 'banner-swallowed' } : { k: 'banner-tap', ...r };
}

/**
 * The item-get popup (form 15): `ShowForm<ItemPop> @0x148b14` +
 * `StartPop @0x18ef48` from op107/108 (`@0x14ac28`) once `InsertItem`
 * returns nonzero. `StartPop(v)`: v=1 (op107, ships 0 commands) shows
 * `_sgPopBack1`, v=0 (op108) shows `_sgPopBack0`; then `SetState(0)`.
 * The show tail PLAYS `popup_item_show` (pool u32 0x62338a @0x18ef7c +
 * pc 0x18ef66 = 0x7b22f0; SET_03 rec0 id 449 → s449.mp3, one-shot @vol
 * 100). Gate AV38 corrected the round-10 "stale pool" reading: THUMB
 * `add r1,pc` resolves to insn+4 (0x18ef66), not +2 (0x18ef64).
 *
 * Close (`_pnlTAll__OnKeypress @0x18eef0`, release = touch type 10).
 * Only a press made in hold can release into action through routing.
 * Early releases return `itempop-wait` and start no exit.
 * Inventory hold taps shift `remainingItems` while extras remain.
 * The final hold tap returns the leg intent and starts the timed exit.
 * Script terminal delivery stays with the surface host.
 * The inventory device route cites `@0x18e379`.
 */
export function createRoP6ItemPop() {
  const T = ROP6_ITEMPOP_TIMING;
  return {
    /** Popup state s8 `[this+0xcc]`: -1 idle, 0 in, 1 hold, 2 out, 3 dead. */
    state: -1,
    /** Item index (s16 `[ItemPop+0xce]`, op u16@8). */
    itemIdx: -1,
    /** Back variant: 0 = `_sgPopBack0` (op108), 1 = `_sgPopBack1` (op107). */
    variant: 0,
    /** Content alpha (`[ItemPop+0xd0]`, 0..100). */
    alpha: 0,
    /** From-inventory leg (`[ItemPop+0xd4] != 0`). */
    fromInven: false,
    /** Live ticks since show. Birth is age 0. */
    age: 0,
    /** Outro ticks since state 2 began. A ready tap leaves it at 0. */
    exitTick: 0,
    /** Inventory result indexes after `itemIdx`. Hosts set `results.slice(1)`. */
    remainingItems: [],
    /** True when the routed press cannot release into action. */
    blockedPress: false,
    show(itemIdx, variant = 0, { fromInven = false } = {}) {
      this.itemIdx = itemIdx | 0;
      this.variant = variant ? 1 : 0;
      this.fromInven = !!fromInven;
      this.state = 0;
      this.alpha = 0;
      this.age = 0;
      this.exitTick = 0;
      this.remainingItems = [];
      this.blockedPress = false;
      return { state: 0, sound: 'popup_item_show' };
    },
    /** Advance one live tick and return the current state and alpha. */
    tick() {
      if (this.state < 0 || this.state >= 3) {
        return { state: this.state, alpha: this.alpha };
      }
      this.age += 1;
      if (this.state === 0) {
        this.alpha = Math.min(T.fadeMax, this.alpha + T.fadeStep);
        if (this.age >= T.holdStartAge) {
          this.state = 1;
          this.alpha = T.fadeMax;
        }
      } else if (this.state === 1) {
        this.alpha = T.fadeMax;
      } else if (this.state === 2) {
        this.exitTick += 1;
        this.alpha = Math.max(0, T.fadeMax - T.fadeStep * this.exitTick);
        if (this.exitTick >= T.exitTicks) {
          this.state = 3;
          this.alpha = 0;
        }
      }
      return { state: this.state, alpha: this.alpha };
    },
    /** Handle an atomic release on `_pnlTAll`.
     *  Enter releases return `itempop-wait` with no exit.
     *  Inventory hold taps shift one remaining result before the final tap.
     *  The final hold tap returns the leg intent and starts state 2.
     *  Idle or closing or dead taps return `itempop-closing`.
     *  Atomic taps do not read `blockedPress`.
     */
    tap() {
      if (this.state < 0 || this.state >= 3 || this.state === 2) {
        return { k: 'itempop-closing' };
      }
      if (this.state === 0) return { k: 'itempop-wait' };
      if (this.fromInven && this.remainingItems.length > 0) {
        this.itemIdx = this.remainingItems.shift();
        return { k: 'itempop-next', itemIdx: this.itemIdx };
      }
      this.state = 2;
      this.exitTick = 0;
      return { k: this.fromInven ? 'itempop-inven' : 'itempop-close' };
    },
  };
}

/**
 * Route an ItemPop-form (15) press or release.
 * A press records `blockedPress` from its hit and the pop state.
 * Only a press made in hold on `_pnlTAll` leaves the flag false.
 * The next release consumes the flag and returns `itempop-wait` when blocked.
 * An unblocked release falls through to the atomic pop tap.
 */
export function roP6ItemPopTap(mount, pop, x, y, phase = 'release') {
  const hit = roP6TalkextrasHit(mount, x, y);
  let badHit = null;
  if (hit.refusal) badHit = hit;
  else if (!hit.hit) badHit = { refusal: `rop6-talkextras-miss (form 15 tap at ${x},${y} hits nothing)` };
  else if (hit.hit.name !== ROP6_ITEMPOP_CELLS.tap) {
    badHit = { refusal: `rop6-talkextras-dead-cell (form 15 '${hit.hit.name}' is display-only)` };
  }
  if (phase === 'press') {
    if (pop) pop.blockedPress = badHit !== null || pop.state !== 1;
    return badHit ?? { k: 'itempop-press' };
  }
  const blocked = pop ? pop.blockedPress === true : false;
  if (pop) pop.blockedPress = false;
  if (blocked) return { k: 'itempop-wait' };
  return badHit ?? pop.tap();
}

/**
 * Decode the icon halfwords from one 28-byte item record
 * (`DrawItemIdx @0x14dcac`: `LoadImgSet(s16@+0x12, u16@+0x14)`).
 * OOR/short rows refuse by name, never throw.
 */
export function roP6ItemIconFromRowBytes(row28) {
  if (!row28 || row28.length < ROP6_ITEM_LAYOUT.stride) {
    return { refusal: 'rop6-talkextras-item-short (item record needs 28 bytes @0x14dd04)' };
  }
  const lo = row28[0x12] | (row28[0x13] << 8);
  const set = lo >= 0x8000 ? lo - 0x10000 : lo;
  const img = row28[0x14] | (row28[0x15] << 8);
  if (set < 0) return { refusal: `rop6-talkextras-item-icon-neg (set id ${set} < 0; LoadImgSet @0x1a0060 returns NULL)` };
  return { set, img };
}

