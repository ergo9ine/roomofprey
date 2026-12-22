// RoP5 play loop helpers extracted from host/boot.js (P5-G22 complexity refactor):
// each function receives the shared mutable rt context of one loop instance;
// cross-helper calls go through rt.<name> bindings installed by the binder below.
import { ROP5_HUD_FORM_ID, roP5HudFormOps } from '../ui/hud.js';
import { createRoP5Backlog, createRoP5BacklogCache, roP5BacklogTouch, stepRoP5Backlog, roP5BacklogView, roP5BacklogSummary, roP5BacklogNameOf, roP5BacklogArtCfg } from '../ui/backlog.js';
import { isRoP5TypingEnd, rop5ChoiceInfoRect, rop5TalkButtonRect, rop5TalkPressStep, rop5TalkVoiceMarkOp } from '../ui/dialogue.js';
import { rop5HudTouchStep } from '../ui/hud.js';
import { createRoP5InvenModel, handleRoP5InvenTouch, rop5InvenFormGeometry, rop5InvenRequiredImages, rop5InvenRequiredSets, rop5InvenWithDrawerAnimStart } from '../ui/inven.js';
import { rop5FireInvenItemEvent } from './boot-inventory-action.js';
import { roP5AcquisitionScreenOf } from '../ui/router.js';
import { pressRoP5Staff, rop5StaffPressSkip } from '../render/staff.js';
import { rop5FieldTouchTarget, clampRoP5FieldCamera, setRoP5Cursor } from '../render/field.js';
import { noteRoP5Touch } from '../core/minigames/qte-engine.js';
import { roP5MontageAction, roP5MontagePress, roP5MontageControlAt } from '../core/minigames/montage.js';
import { cancelRoP5Jigsow, handleRoP5JigsowInput } from '../core/minigames/jigsaw.js';
import { ROP5_SCRATCH_CANCEL_RECT, ROP5_SCRATCH_STATE, cancelRoP5Scratch } from '../core/minigames/scratch.js';
import { pressRoP5Keypad, roP5KeypadSurface, hitTestRoP5Keypad } from '../core/minigames/keypad.js';
import { roP5RollTouchDown, roP5RollDrag, roP5RollFlick, roP5RollCancel, roP5RollSurface, roP5RollRows } from '../core/minigames/roll.js';
import { answerRoP5Net } from '../core/net.js';
import { applyRoP5Patch } from '../core/patches/policy.js';

export function rop5PlayFieldTouchLive(rt) {
    return Boolean(rt.world === 'ingame' && rt.fieldView && rt.session && !rt.mapLoad && rt.phase === 'done'
      && rt.session.vmInGameState().mode === 0 && rt.session.waits().length === 0 && !rt.choiceOpen
      && !rt.invenDrawer);
  }

export function rop5PlayFieldDragBegin(rt, x, y) { // [P5-G01] drag panning press record
    rt.fieldDrag = null;
    if (rt.scrollLocked) return;
    if (!rt.fieldTouchLive() || !rt.fieldView?.camera) return;
    rt.fieldDrag = Object.freeze({
      x, y, camX: rt.fieldView.camera.x ?? 0, camY: rt.fieldView.camera.y ?? 0, moved: false,
    });
  }

export function rop5PlayFieldDragMoved(rt, rec) {
    if (rt.scrollLocked) { rt.fieldDrag = null; return null; }
    if (!rt.fieldDrag || !rt.fieldTouchLive() || !rt.fieldView?.camera || !rt.fieldView?.field) {
      rt.fieldDrag = null;
      return null;
    }
    const step = rt.rop5FieldDragStep(rt.fieldDrag, rec.x, rec.y, {
      fieldW: rt.fieldView.field.width, fieldH: rt.fieldView.field.height,
      viewW: rt.fieldView.camera.viewW, viewH: rt.fieldView.camera.viewH,
    });
    if (!step) return null;
    rt.fieldDrag = step.drag;
    if (step.moved) {
      const cam = { ...rt.fieldView.camera, x: step.camX, y: step.camY, focusTarget: null };
      clampRoP5FieldCamera(cam, rt.fieldView.field.width, rt.fieldView.field.height);
      rt.fieldView = { ...rt.fieldView, camera: cam };
    }
    return rt.frozenPlay({ status: 'moved', seq: rec.seq, handled: true, verb: 'field-drag', moved: step.moved });
  }

export function rop5PlayFieldDragRelease(rt, rec, x, y) { // [P5-G01] moved release pans only
    if (!rt.fieldTouchLive()) { rt.fieldDrag = null; return null; }
    const dragMoved = rt.fieldDrag?.moved === true;
    rt.fieldDrag = null;
    if (dragMoved) return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'field-drag-release' });
    return rt.fieldTouch(rec, x, y);
  }

function rop5PlayDoorCursorMot(rt, hit) {
  if (!hit) return 1;
  let sw = null;
  try {
    sw = rt.gameSwitch?.getSwitchObjDoorOpen?.(rt.fieldMap, hit.uid) ?? null;
  } catch { /* expected: door lane read refusal leaves the plain hit cursor */ sw = null; }
  if (sw === true || sw === 1 || sw === 3) return 2;
  if (hit.door === true) return 2;
  const objects = rt.fieldView?.objects;
  if (Array.isArray(objects)) {
    const direct = Number.isInteger(hit.index) ? objects[hit.index] : null;
    const at = direct && direct.uid === hit.uid ? direct : objects.find((o) => o && o.uid === hit.uid);
    if (at?.doorOpen === true) return 2;
  }
  return 0;
}

function rop5PlayItemCursorSetNo(rt) {
  try {
    const snap = typeof rt.item?.snapshot === 'function' ? rt.item.snapshot() : null;
    if (snap && typeof snap === 'object') {
      // The Item snapshot is authoritative: an explicitly empty cursor
      // (consumed/force-removed/unequipped, or the row-0 placeholder)
      // must never be overridden by a stale HUD equipped copy.
      const equipped = rop5PlayEquippedItem(rt, snap);
      if (equipped && Number.isInteger(equipped.imgSet) && equipped.imgSet >= 0) return equipped.imgSet;
      const cursorItem = rt.item?.isItemCursorState?.() ? rt.item.cursorItem?.() : null;
      if (Number.isInteger(cursorItem) && cursorItem > 0) {
        const ref = rop5PlayTableImgRef(rt, cursorItem);
        if (Number.isInteger(ref.imgSet) && ref.imgSet >= 0) return ref.imgSet;
      }
      return -1;
    }
    // No readable snapshot lane at all (not-yet-queried): only then may
    // a directly published equipped value stand.
    const direct = rt.equippedItem ?? rt.hudState?.equippedItem;
    const directIdx = direct?.itemIdx;
    if (Number.isInteger(directIdx) && directIdx <= 0) return -1;
    const directSet = direct?.itemSetNo ?? direct?.imgSet;
    if (Number.isInteger(directSet) && directSet >= 0) return directSet;
  } catch { /* expected: partial item mock leaves the cursor item set unset */ }
  return -1;
}

export function rop5PlayFieldTouch(rt, rec, x, y) {
    const hit = rop5FieldTouchTarget(rt.fieldView, x, y, {
      phase: rt.frames,
      objShow: (uid) => rt.objShowBit(rt.fieldMap, uid),
      spriteSet: (n) => rt.mount?.parsed?.(n) ?? null,
      patchPolicy: rt.playPatchPolicy,
    });
    // mot: 0 = hit (container returns 1), 1 = miss (0), 2 = door-open hit
    // (GetSwitchObjDoorOpen @0x194388 / parsed door flag).
    // PlusCntValueByGoal(2|1) @0x194c9a/@0x194cbc: gClUserData unmodelled (S25).
    const mot = rop5PlayDoorCursorMot(rt, hit);
    rt.lastFieldTouch = Object.freeze({ x, y, mot });
    rt.fieldCursor = setRoP5Cursor(rt.fieldCursor, mot, x, y, {
      spriteSetNo: 69,
      spriteDataIdx: mot,
      itemSetNo: rop5PlayItemCursorSetNo(rt),
      itemImgNo: rt.item.isItemCursorState() ? rt.item.cursorItem() : -1,
    });
    rt.fieldTouchLog.push({ x, y, map: rt.fieldMap, uid: hit?.uid ?? null, event: hit?.event ?? null });
    if (!hit) return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: false, where: 'field-miss' });
    let fired = null;
    try {
      fired = rt.session.runEventScript(hit.event, false); // RunEventScript(state, event, 0, 0, 0) @0x1943fe (b3=0: + [0x20])
    } catch (err) {
      rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    rt.eventLog.push(`field-touch:uid${hit.uid}:ev${hit.event}`);
    if (fired === 'fired') {
      rt.itemChangeBlock = null;
      rt.phase = 'scene';
      rt.world = 'ingame';
    }
    return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'field-event', uid: hit.uid, event: hit.event, fired });
  }

// [p5-S12 mfix A-03] The Auto-mark config lives in SET_40 row 0 (gClGameUtilXls+0x94 lane): sprite set
  // s16@+0x10 = 12 (SetAutoModeSpr create @0x13ed9e), motions s8@+0x12 = 0 / s8@+0x16 = 1 (on, print/panel
  // callers @0x13eea8/@0x13eea4), s8@+0x1a = 2 / s8@+0x1e = 3 (off @0x13eec6/@0x13eeca). Shipped values are
  // the defaults; the live sheet wins when present.
export function rop5PlayAutoMarkCfg(rt) {
    const rows = rt.tables?.sheets?.SET_40?.rows;
    if (!rows || rows.byteLength < 0x20) return { set: 12, onPrint: 0, onPanel: 1, offPanel: 2, offPrint: 3 };
    const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    return {
      set: dv.getInt16(0x10, true), onPrint: dv.getInt8(0x12), onPanel: dv.getInt8(0x16),
      offPanel: dv.getInt8(0x1a), offPrint: dv.getInt8(0x1e),
    };
  }

/** SetAutoModeSpr(a) @0x13ed68: a > 3 ignored; a == 3 destroys the sprite; else create/change motion a. */
export function rop5PlaySetAutoModeSpr(rt, a) { if (Number.isInteger(a) && a <= 3) rt.autoSprMotion = a; }

/** SetAutoMode(on, flag) @0x13ee5c: flag set + unchanged -> return (@0x13ee64-6a). On: [0xa]=1,
   *  SetAutoModeSpr(flag? [0x16] : [0x12]) @0x13eeae, SetAutoModeFrm(1) @0x13eeb6 ([0xc]=30, gated on
   *  [0xa] @0x13ee50). Off: [0xa]=0, SetAutoModeSpr(flag? [0x1a] : [0x1e]) @0x13eed0. */
export function rop5PlaySetAutoMode(rt, on, flag) {
    if (flag && rt.autoMode === on) return;
    rt.autoMode = on;
    const cfg = rt.autoMarkCfg();
    if (on) {
      rt.setAutoModeSpr(flag ? cfg.onPanel : cfg.onPrint);
      rt.autoFrm = rt.ROP5_PLAY_AUTO_FRAMES;
    } else {
      if (applyRoP5Patch(rt.playPatchPolicy, 'ROP5-B10', 'boot.setAutoModeClear', {})) rt.autoFrm = 0;
      rt.setAutoModeSpr(flag ? cfg.offPanel : cfg.offPrint);
    }
  }

/** DrawAutoModeSpr @0x13edd8 as a scene fx op: draws only while [0xa] and the sprite exists
   *  (@0x13ede2-0x13edea), on the autoMark stage (@0x1516aa). Motion 1 is the toggle transition;
   *  its end settles to cfg [0x12] (@0x13ee1a tail) — unclocked here, it settles after one publish. */
export function rop5PlayAutoMarkFx(rt) {
    if (!rt.autoMode || rt.autoSprMotion === 3) return [];
    const cfg = rt.autoMarkCfg();
    const op = Object.freeze({
      kind: 'sprite', stage: 'autoMark', role: 'auto-mark', x: 0, y: 0,
      sprite: Object.freeze({ setNo: cfg.set, dataIdx: rt.autoSprMotion, cutIdx: 0 }),
    });
    if (rt.autoSprMotion === cfg.onPanel) rt.autoSprMotion = cfg.onPrint;
    return [op];
  }

/** [2차 2026-10-22] The play-loop popup verb: the acquisition card's
   * AllTouch leg (form 28 @0x1433d8 / form 29 @0x1440a2, TouchSkip
   * @0x14338c/@0x144070) as a host-callable dismissal. Runs the native
   * order — ClosePopup @0x1440c8 (form teardown) then the OnSpriteEnd
   * InitShowPopup @0x13fce0 clear ([ev+0xcf] @0x13fce2, `session.closePopup`).
   * The 109-112 poll also needs [eng+0x36d] (@0x110314), which
   * SetSwitchCollData's callback re-arms (resolveParks keeps that gate).
   * No mounted card -> named refusal, never a form-less bypass (the
   * engine has none: SetShowPopup @0x1461dc always mounts the form). */
export function rop5PlayDismissPopup(rt) {
    if (!rt.session || !rt.popupPark || !rt.session.waits().includes('popup')) {
      return rt.frozenPlay({ dismissed: false, reason: 'rop5-play-popup-not-parked' });
    }
    const { kind, id } = rt.popupPark;
    rt.closeAcquisitionPopup(); // ClosePopup @0x1440c8
    rt.session.closePopup(); // InitShowPopup @0x13fce0
    return rt.frozenPlay({ dismissed: true, kind, id, via: 0x13fce0 });
  }

/** ClosePopup @0x1440c8 (form 29 @0x14403c / form 28 @0x1439a2): tear the acquisition card down. */
export function rop5PlayCloseAcquisitionPopup(rt) {
    if (!rt.popupPark) return false;
    const { kind, id, screen } = rt.popupPark;
    rt.popupPark = null;
    if (kind !== 5) rt.eventLog.push(`popup-release:${kind}:id${id}`);
    const scr = screen ?? (kind === 5 ? 'popupChar' : roP5AcquisitionScreenOf(kind));
    if (rt.router?.vmClose) rt.router.vmClose(scr);
    else if (rt.router?.stackOf?.().some((f) => f.screen === scr)) rt.router.close();
    return true;
  }

/** [p5-S12] cGameInGameEvent::KeyProcPrint @0x13ef80 (talk panel, skip panel @0x142a20, ProcAutoMode @0x144154). */
export function rop5PlayKeyProcPrint(rt) {
    const waits = rt.session ? rt.session.waits() : [];
    if (!waits.includes('text')) return { handled: false, where: 'no-text-wait' }; // [0x30]==0 @0x13ef90
    if (rt.autoMode) rt.autoFrm = rt.ROP5_PLAY_AUTO_FRAMES; // SetAutoModeFrm(1) @0x13efa8
    if (rt.print && !isRoP5TypingEnd(rt.print.tw)) {
      const last = Math.max(0, rt.print.tw.widths.length - 1);
      rt.print.tw.current = last;
      rt.print.tw.revealed = rt.print.tw.widths[last] ?? 0;
      rt.print.tw.cursorX = (rt.print.tw.xs[last] ?? 0) + (rt.print.tw.widths[last] ?? 0);
      return { verb: 'reveal-skip' }; // SetInputTypingSkip @0x13efb4 (no ack)
    }
    if (typeof rt.audio.playAudioEvent === 'function') { // StopVoice @0x13ef88 -> @0x13e98c, on every advancing tap
      try { rt.audio.playAudioEvent({ k: 'advance' }); } catch { /* expected: reducer refusal: the ack stands */ }
    }
    rt.session.advanceText(); // [0xec]=1 @0x13efbc
    return { verb: 'advanceText' };
  }

/** [P5-UI-11] Which TalkS corner control contains the point, using the
   *  same `dialogue.js` rects the painter highlights. */
export function rop5PlayTalkCornerAt(rt, x, y) {
    for (const name of ['backlog', 'auto', 'skip']) {
      if (rt.rectHit(rop5TalkButtonRect(name, rt.surface), x, y)) return name;
    }
    return null;
  }

/** Feed one pointer phase into the TalkS corner tracker. Modal router frames,
   *  BackLog (form 9), Inven, and staffroll sit above TalkS, so a press there
   *  captures no TalkS control. */
export function rop5PlayTrackTalkPress(rt, rec) {
    const modalRouterUp = (rt.router?.stackOf?.()?.length ?? 0) > 0 && !rt.vmScreenYieldsTouch();
    const active = !rt.backlogExists() && !rt.invenDrawer?.open && !rt.staff && !modalRouterUp
      && !rt.talkButtonsHidden() // [P5-G19] hidden buttons capture no press
      && Boolean(rt.print && rt.printWindow) && rt.printFormOf() === 'S';
    const name = active && (rec.phase === 'press' || rec.phase === 'moved')
      ? rt.talkCornerAt(rec.x, rec.y)
      : null;
    rop5TalkPressStep(rt.talkPressTracker, rec.phase, name);
  }

/** [p5-S12] P5-C47 + the S10 hand-off: the GameMenu enters ONLY through its own control — natively cFormInGame::
   *  _pnlMenuBut__OnKeypress @0x14b778 (HUD form 1, S19 P5-C45): CloseThisForm(0) @0x14b7c6 (+ PlayUISoundFx(0x11)
   *  @0x14b7d4, [form+0x235]=1), then LoadState(5) @0x150d48 -> ShowForm<cGameInGameMenu> @0x150a2c. This is that
   *  LoadState(5) half, unchanged from S10: router.open + the CloseThisForm timer pause (@0x14b5a6) + timerMenuReturnMode
   *  + SetGameState(5). S19 binds the HUD control to it; hosts and tests call play.openGameMenu(). */
export function rop5PlayOpenInGameMenu(rt, via = 'host') {
    if (rt.world !== 'ingame' || !rt.session) return { status: 'refused', reason: 'rop5-play-gamemenu-not-ingame' };
    if (rt.mapLoad) return { status: 'refused', reason: 'map-load-pending' };
    if (!rt.router?.open) return { status: 'refused', reason: 'rop5-play-gamemenu-no-router' };
    if ((rt.router.stackOf?.() ?? []).length > 0) return { status: 'refused', reason: 'rop5-play-gamemenu-form-on-top (cFormInGame must be the top form @0x14ad62-66)' };
    const opened = rt.router.open('gameMenu');
    if (!opened?.opened) return { status: 'refused', reason: `rop5-play-gamemenu-unported:${opened?.refusal ?? 'open-failed'}` };
    rt.session.pauseAllTimers(true, rt.now()); // CloseThisForm @0x14b5a6
    rt.timerMenuReturnMode = rt.session.vmInGameState().mode;
    rt.session.setInGameState(5); // LoadState(5) -> GameMenu @0x150d48
    rt.eventLog.push(`router-open:gameMenu:via:${via}`);
    return { status: 'router-open', screen: 'gameMenu', via };
  }

/**
   * [P5-UI-07] `도구 >` (`_pnlItemBut__OnKeypress @0x14b82c`) opens the F03
   * Inven drawer (`cFormInven`, LoadState(3)) — never the GameMenu and never a
   * field hotspot. With no unlocked slot the press stays a visible locked
   * state (`no-item @0x14b838`), handled by hud.js before this point.
   */
function rop5PlayKickInvenForm(rt) {
  if (rt.invenForm?.form || rt.invenForm) return;
  const fetchBytes = typeof rt.fetchBytes === 'function' ? rt.fetchBytes : null;
  if (!fetchBytes || rt.invenFormPromise) return;
  rt.invenFormPromise = rop5InvenFormGeometry(fetchBytes, rt.surface)
    .then((g) => { if (g) rt.invenForm = g; return g; })
    .catch(() => null);
}

function rop5PlayInvenFormOf(rt) {
  return rt.invenForm?.form ?? rt.invenForm ?? null;
}

export function rop5PlayOpenInvenDrawer(rt, via = 'itembut', opts = null) {
    if (rt.invenDrawer?.open) {
      return rt.frozenPlay({ status: 'drawer-open', screen: 'inven', count: rt.invenDrawer.count, via });
    }
    rop5PlayKickInvenForm(rt);
    // Explicit snapshot/form override: a host that restored its item
    // belt from save data (or a headless guest-memory seed) mounts the
    // drawer from that snapshot instead of the live inventory model.
    const snap = opts?.itemSnapshot ?? rt.item.snapshot();
    const model = createRoP5InvenModel({
      itemSnapshot: snap,
      tables: rt.tables,
      form: opts?.form ?? rop5PlayInvenFormOf(rt),
      surface: rt.surface,
      passChars: rt.passChars ?? rt.invenPassChars ?? null,
    });
    if (!model.open) {
      rt.hudState.passArt = 'rest';
      rt.eventLog.push(`hud:itembut:locked:${model.reason}`);
      return rt.frozenPlay({ status: 'locked', reason: model.reason, via });
    }
    rt.invenDrawer = model;
    rt.gameSwitch?.setTutorialSwitch?.(0, 0);
    rt.invenCapture = null;
    rt.hudState.passArt = 'open';
    for (const setId of rop5InvenRequiredSets(model)) rt.mount?.requestSet?.(setId);
    for (const img of rop5InvenRequiredImages(model)) rt.mount?.requestImage?.(img.setNo, img.imgNo);
    // Canonical Form 3 lifecycle through the router log lane (`onLog`):
    // the drawer toggle is the genuine ShowForm(3) boundary, so the
    // form_open lands ahead of every touch sound inside the drawer.
    rt.router?.noteHostForm?.(3, true, via);
    rt.eventLog.push(`inven:open:${via}:${model.count}`);
    rt.cflUiBridge?.syncInven?.({
      active: true,
      model: rt.invenDrawer,
      tables: rt.tables ?? null,
      pressedId: rt.invenPressedId ?? null,
      slideFrames: rt.invenSlideFrames ?? 0,
    });
    return rt.frozenPlay({ status: 'drawer-open', screen: 'inven', count: model.count, via });
  }

export function rop5PlayCloseInvenDrawer(rt, via = 'touch') {
    if (!rt.invenDrawer) return false;
    rt.invenDrawer = null;
    rt.invenCapture = null;
    rt.hudState.passArt = 'rest';
    rt.cflUiBridge?.syncInven?.({ active: false });
    // Canonical Form 3 close through the router log lane (`onLog`), at
    // the genuine drawer-teardown boundary (use/pass-char/cancel).
    rt.router?.noteHostForm?.(3, false, via);
    rt.eventLog.push(`inven:close:${via}`);
    return true;
  }

function rop5PlayInvenUse(rt, r, rec) {
  if (Number.isInteger(r.slot) && r.slot >= 0) rt.item.setCurSelItemSlotIdx?.(r.slot);
  if (Number.isInteger(r.itemIdx) && r.itemIdx >= 0) rt.item.useSpecificItem(r.itemIdx);
  // Reconcile the HUD badge with the authoritative cursor right away:
  // a placeholder (item 0) or a refused equip leaves it empty, never stale.
  if (rt.hudState) {
    try { rt.hudState.equippedItem = rop5PlayEquippedItem(rt); }
    catch { rt.hudState.equippedItem = null; }
  }
  rt.eventLog.push(`inven:use:${r.itemIdx}`);
  rt.gameSwitch?.setTutorialSwitch?.(1, 0);
  rt.gameSwitch?.setTutorialSwitch?.(2, 0);
  rt.closeInvenDrawer('use');
  // CloseInven use leg (@0x1540fe): queue the SET_03 +8 event through the
  // session dispatch (relative id; the session adds defOffset). Firing
  // after the equip mirrors the native close tail landing before the
  // queued block's next manager tick. Suppressed rows fire nothing.
  const actionEvent = rop5FireInvenItemEvent(rt, r.itemIdx, 'use');
  if (actionEvent.fired) rt.eventLog.push(`inven:event:${actionEvent.eventId}`);
  return rt.frozenPlay({
    status: r.status, seq: rec.seq, handled: true, blocked: true, verb: 'inven-use', slot: r.slot, itemIdx: r.itemIdx,
    useEventId: actionEvent.eventId, eventId: actionEvent.eventId, eventFired: actionEvent.fired,
  });
}

function rop5PlayInvenPassChar(rt, r, rec) {
  // The native pass strip answers the release-inside with the same UI
  // sound 15 click as the carousel arrows (guest-oracle probed).
  try { rt.audio?.playUiSound?.(15); } catch { /* expected: headless/test host without audio */ }
  // CloseInven pass leg (@0x15407a): queue the SET_03 +12 event before
  // the pass-char byte is stored; the queued block runs next tick.
  const actionEvent = rop5FireInvenItemEvent(rt, r.itemIdx, 'pass-char');
  if (Number.isInteger(r.charId) && r.charId >= 0) rt.item.setPassChar?.(r.charId);
  rt.eventLog.push(`inven:pass-char:${r.charId}`);
  if (actionEvent.fired) rt.eventLog.push(`inven:event:${actionEvent.eventId}`);
  rt.gameSwitch?.setTutorialSwitch?.(1, 0);
  rt.gameSwitch?.setTutorialSwitch?.(6, 0);
  rt.closeInvenDrawer('pass-char');
  return rt.frozenPlay({
    status: r.status, seq: rec.seq, handled: true, blocked: true, verb: 'inven-pass-char', charId: r.charId,
    passEventId: actionEvent.eventId, eventId: actionEvent.eventId, eventFired: actionEvent.fired,
  });
}

/** Carousel arrow touch rects of the open drawer model (the native
 *  `pnlLArrowTouch`/`pnlRArrowTouch` strips play UI sound 15 on the
 *  release-inside select, probe-verified in the guest oracle). */
function rop5PlayInvenArrowHit(model, rec) {
  const rects = model?.rects;
  if (!rects || !Number.isFinite(rec?.x) || !Number.isFinite(rec?.y)) return false;
  const inside = (rect) => Boolean(rect && rec.x >= rect.x && rec.x < rect.x + rect.w
    && rec.y >= rect.y && rec.y < rect.y + rect.h);
  return inside(rects.RArrowTouch ?? rects.RArrow) || inside(rects.LArrowTouch ?? rects.LArrow);
}

/** Stamp the drawer-sweep start on a select model (the touch rec may
 *  already carry it; otherwise the live drawer clock stamps it). */
function rop5PlayInvenStampDrawerAnim(rt, model) {
  return model?.drawerAnimStart != null || !Number.isFinite(rt.invenTick)
    ? model
    : rop5InvenWithDrawerAnimStart(model, rt.invenTick);
}

function rop5PlayInvenPassStrip(rt, r, rec) {
  // Unassigned pass panel: same UI click as the arrows, drawer
  // stays open (no pass-char handoff, no cancel-zone fallthrough).
  rt.invenDrawer = rop5PlayInvenStampDrawerAnim(rt, r.model);
  try { rt.audio?.playUiSound?.(15); } catch { /* expected: headless/test host without audio */ }
  rt.eventLog.push(`inven:pass-strip:${r.selected}`);
  return rt.frozenPlay({
    status: r.status, seq: rec.seq, handled: true, blocked: true, verb: 'inven-pass-strip', selected: r.selected,
  });
}

/** Canonical Form 3 consumes every touch phase, so no field hotspot can fire. */
export function rop5PlayInvenTouch(rt, rec) {
    if (!rt.invenDrawer?.open) return null;
    const arrowHit = rop5PlayInvenArrowHit(rt.invenDrawer, rec);
    const r = handleRoP5InvenTouch(rt.invenDrawer, rec, rt.invenCapture);
    if (!r) return null;
    rt.invenCapture = r.captured ?? r.capture ?? r.nextCaptured ?? null;
    if (r.status === 'release') rt.downPoint = null;
    if (r.action === 'select') {
      rt.invenDrawer = rop5PlayInvenStampDrawerAnim(rt, r.model);
      rt.eventLog.push(`inven:select:${r.selected}`);
      if (arrowHit) {
        try { rt.audio?.playUiSound?.(15); } catch { /* expected: headless/test host without audio */ }
      }
      return rt.frozenPlay({
        status: r.status, seq: rec.seq, handled: true, blocked: true, verb: 'inven-select', selected: r.selected,
      });
    }
    if (r.action === 'pass-strip') return rop5PlayInvenPassStrip(rt, r, rec);
    if (r.action === 'use') return rop5PlayInvenUse(rt, r, rec);
    if (r.action === 'pass-char') return rop5PlayInvenPassChar(rt, r, rec);
    if (r.close || r.action === 'cancel') {
      rt.closeInvenDrawer('touch');
      return rt.frozenPlay({ status: r.status, seq: rec.seq, handled: true, blocked: true, verb: 'inven-close' });
    }
    return rt.frozenPlay({ status: r.status, seq: rec.seq, handled: true, blocked: true, verb: 'inven-touch' });
  }

// the constructed cFormInGame (MakeInGameForm @0x150814 on each return to state 0)
export function rop5PlayHudSync(rt) {
    const serial = rt.session ? rt.session.vmInGameState().formSerial : -1;
    if (serial === rt.hudFormSerial) return;
    rt.hudFormSerial = serial;
    Object.assign(rt.hudState, rt.rop5InitPlayHudState());
    // The fresh-Form-1 state carries no equipped key: clear any stale
    // badge explicitly instead of letting it survive the reset.
    rt.hudState.equippedItem = null;
  }

function rop5PlayHudBacklogUp(rt) {
  if (typeof rt.backlogExists === 'function' && rt.backlogExists() === true) return true;
  if (rt.backlogExists === true) return true;
  return Boolean(rt.backlog);
}

function rop5PlayHudModelActive(model) {
  if (!model) return false;
  if (model === true) return true;
  if (typeof model !== 'object') return false;
  return model.torn !== true && model.active !== false;
}

function rop5PlayHudSessionFadeActive(rt) {
  try {
    const st = rt.session?.state?.();
    if (st?.fadeBusy || st?.ev?.fadeBusy) return true;
    const runner = rt.session?.vmRunnerState?.();
    return Boolean(runner?.fadeBusy);
  } catch { /* expected: headless session state refusal keeps the gate closed */ return false; }
}

function rop5PlayHudFadeBusy(rt) {
  if (rt.fadeBusy || rt.fadeStateBusy || rt.session?.fadeBusy) return true;
  return rop5PlayHudSessionFadeActive(rt);
}

function rop5PlayHudBigGoalActive(rt) {
  const banner = rt.goalBanner;
  if (banner?.kind === 'big' && banner.active !== false) return true;
  return rt.bigGoal === true || rt.bigGoal?.active === true || rt.bigGoalActive === true;
}

function rop5PlayHudOverlayUp(rt) {
  if (rop5PlayHudBacklogUp(rt)) return true;
  if (rt.invenDrawer && rt.invenDrawer.open !== false) return true;
  if (rt.invenOpen === true) return true;
  const stack = rt.router?.stackOf?.();
  if (rt.routerOpen === true || (stack?.length ?? 0) > 0) return true;
  if (rt.monoState?.active === true || rt.mapNameState?.active === true) return true;
  if (rop5PlayHudBigGoalActive(rt)) return true;
  if (rop5PlayHudModelActive(rt.cutin) || rop5PlayHudModelActive(rt.closeup)) return true;
  if (rt.staff === true || rt.staff?.active === true) return true;
  if (rt.bgEffect?.coverTransition || rt.bgEffect?.coverHoldBlack) return true;
  return rop5PlayHudFadeBusy(rt);
}

export function rop5PlayHudMenuButLive(rt) {
    return Boolean(rt.world === 'ingame' && rt.session && !rt.mapLoad && rt.phase === 'done'
      && rt.session.vmInGameState().mode === 0 && rt.session.waits().length === 0 && !rt.choiceOpen
      && !rop5PlayHudOverlayUp(rt));
  }

function rop5PlayPassEntryHas(entry, index) {
  if (Number.isInteger(entry)) return entry >= 0;
  if (!entry || typeof entry !== 'object') return false;
  const raw = entry.charId ?? entry.id ?? entry.char ?? entry.index ?? index;
  return Number.isInteger(raw) && raw >= 0;
}

function rop5PlayPassListHas(list) {
  if (Array.isArray(list)) {
    for (let i = 0; i < list.length; i += 1) {
      if (rop5PlayPassEntryHas(list[i], i)) return true;
    }
    return false;
  }
  if (Number.isInteger(list)) return list >= 0;
  if (list && typeof list === 'object') {
    if (Array.isArray(list.passChars)) return rop5PlayPassListHas(list.passChars);
    if (Array.isArray(list.chars)) return rop5PlayPassListHas(list.chars);
    if (Number.isInteger(list.mask)) {
      for (let bit = 0; bit < 31; bit += 1) {
        if ((list.mask >>> bit) & 1) return true;
      }
    }
  }
  return false;
}

function rop5PlayPassByteVisible(gs) {
  for (let i = 0; i < 6; i += 1) {
    const raw = gs.getSwitchByte(0x2c + i) & 0xff;
    const signed = raw > 127 ? raw - 256 : raw;
    if (signed > 0) return true;
  }
  return false;
}

function rop5PlayPassIndexVisible(gs) {
  for (let i = 0; i < 6; i += 1) {
    const v = gs.getPassCharIndex(i);
    if (Number.isInteger(v) && v >= 0) return true;
  }
  return false;
}

function rop5PlayPassCountVisible(gs) {
  if (typeof gs.checkCntExistPassChar === 'function') return gs.checkCntExistPassChar() > 0;
  if (typeof gs.getPassCharCount === 'function') return gs.getPassCharCount() > 0;
  return null;
}

function rop5PlayPassCallVisible(gs, name) {
  if (typeof gs[name] !== 'function') return null;
  return rop5PlayPassListHas(gs[name]());
}

function rop5PlayGameSwitchPassVisible(gs) {
  const count = rop5PlayPassCountVisible(gs);
  if (typeof count === 'boolean') return count;
  if (typeof gs.getPassCharIndex === 'function') return rop5PlayPassIndexVisible(gs);
  let listSeen = false;
  for (const name of ['getSwitchPassChar', 'getSwitchPassChars', 'getPassChars']) {
    const list = rop5PlayPassCallVisible(gs, name);
    if (list === null) continue;
    listSeen = true;
    if (list) return true;
  }
  if (gs.passChars !== undefined && gs.passChars !== null) {
    listSeen = true;
    if (rop5PlayPassListHas(gs.passChars)) return true;
  }
  if (listSeen) return false;
  if (typeof gs.getSwitchByte === 'function') {
    return rop5PlayPassByteVisible(gs) ? true : null;
  }
  return null;
}

function rop5PlayPassVisible(rt) {
  const gs = rt.gameSwitch;
  let gsState = null;
  if (gs) {
    try {
      gsState = rop5PlayGameSwitchPassVisible(gs);
    } catch { /* expected: pass lane read refusal hides the panel */ return false; }
  }
  if (typeof gsState === 'boolean') return gsState;
  if (rt.passChars !== undefined && rt.passChars !== null) return rop5PlayPassListHas(rt.passChars);
  if (rt.invenPassChars !== undefined && rt.invenPassChars !== null) return rop5PlayPassListHas(rt.invenPassChars);
  if (Number.isInteger(rt.passChar)) return rt.passChar >= 0;
  const snap = typeof rt.item?.snapshot === 'function' ? rt.item.snapshot() : null;
  return Boolean(snap && Number.isInteger(snap.passChar) && snap.passChar >= 0);
}

export function rop5PlayHudTutoAvailable(rt, idx = -1) {
  return rt.gameSwitch.availableTouchForTuto(idx);
}

export function rop5PlayActiveHudForm(rt) { return rt.hudForm?.form ?? rt.hudForm ?? rt.router?.formOf?.(ROP5_HUD_FORM_ID) ?? null; }

/** Raw `SET_03` image ref for `itemIdx` (`+0x10` s16 `imgSet`, `+0x12` s16
 *  `imgNo` clamped `>= 0`, default `0`); invalid sheet/index -> `{-1, 0}`. */
function rop5PlayTableImgRef(rt, itemIdx) {
  const fallback = Object.freeze({ imgSet: -1, imgNo: 0 });
  const sheet = rt.tables?.sheets?.SET_03;
  if (!sheet?.rows || !Number.isInteger(itemIdx) || itemIdx < 0 || itemIdx >= sheet.count) return fallback;
  if (itemIdx * sheet.stride + 0x14 > sheet.rows.byteLength) return fallback;
  try {
    const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    const rawNo = view.getInt16(itemIdx * sheet.stride + 0x12, true);
    return Object.freeze({
      imgSet: view.getInt16(itemIdx * sheet.stride + 0x10, true),
      imgNo: rawNo >= 0 ? rawNo : 0,
    });
  } catch { return fallback; }
}

export function rop5PlayEquippedItem(rt, snap = null) {
  const s = snap ?? rt.item.snapshot();
  if (!s || typeof s !== 'object') return null;
  // Authoritative cursor only: `IsItemCursorState` needs a live slot
  // (`curSlot != -1` @0x14f1cc) with useMode 1, and the row-0 placeholder
  // (item 0, `none`) is never an equipped tool — it is the empty-belt
  // sentinel the carousel draws in blank slots. Consumption and script
  // force-removal land here as curItem -1 / curSlot -1, i.e. empty.
  if (s.useMode !== 1 || !Number.isInteger(s.curItem) || s.curItem <= 0) return null;
  if (Number.isInteger(s.curSlot) && s.curSlot < 0) return null;
  if (Number.isInteger(s.curSlot) && Array.isArray(s.slots)
    && Number.isInteger(s.slots[s.curSlot]) && s.slots[s.curSlot] !== s.curItem) return null;
  const tableRef = rop5PlayTableImgRef(rt, s.curItem);
  const givenSet = Number.isInteger(s.curSlot) && s.curSlot >= 0 ? s.imgSets?.[s.curSlot] : -1;
  const givenNo = Number.isInteger(s.curSlot) && s.curSlot >= 0 ? s.imgNos?.[s.curSlot] : undefined;
  const imgSet = Number.isInteger(givenSet) && givenSet >= 0 ? givenSet : tableRef.imgSet;
  const imgNo = Number.isInteger(givenNo) && givenNo >= 0 ? givenNo : tableRef.imgNo;
  return Object.freeze({ itemIdx: s.curItem, imgSet, imgNo });
}

const ROP5_HUD_TOGGLE_OFF = Object.freeze({ x: 109, y: 52, w: 55, h: 108 });
const ROP5_HUD_TOGGLE_ON = Object.freeze({ x: 0, y: 52, w: 164, h: 56 });
const ROP5_HUD_TOGGLE_SFX = 0x10;

function rop5PlayHudFormArg(rt) {
  const routed = rt.router?.formOf?.(ROP5_HUD_FORM_ID);
  const form = routed ?? rt.hudForm ?? null;
  return form?.form ?? form ?? null;
}

function rop5PlayPassCharEntrySetNo(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const value = entry.charSetNo ?? entry.setNo;
  return Number.isInteger(value) && value >= 0 ? value : null;
}

function rop5PlayPassCharEntryId(entry) {
  const raw = typeof entry === 'number' ? entry
    : (entry?.charId ?? entry?.id ?? entry?.char ?? entry?.index ?? null);
  return Number.isInteger(raw) && raw >= 0 ? raw : null;
}

function rop5PlayPassCharFromArray(entries) {
  for (const entry of entries) {
    const explicit = rop5PlayPassCharEntrySetNo(entry);
    if (explicit !== null) return { setNo: explicit, charId: null };
    const raw = rop5PlayPassCharEntryId(entry);
    if (raw !== null) return { setNo: null, charId: raw };
  }
  return { setNo: null, charId: null };
}

function rop5PlayPassCharFromMask(mask) {
  for (let bit = 0; bit < 31; bit += 1) {
    if ((mask >>> bit) & 1) return { setNo: null, charId: bit };
  }
  return null;
}

function rop5PlayPassCharFromSnapshot(rt) {
  const snap = typeof rt.item?.snapshot === 'function' ? rt.item.snapshot() : null;
  if (snap && Number.isInteger(snap.passChar) && snap.passChar >= 0) {
    return { setNo: null, charId: snap.passChar };
  }
  return null;
}

function rop5PlayPassCharIdOf(passChars, rt) {
  if (Array.isArray(passChars)) return rop5PlayPassCharFromArray(passChars);
  if (Number.isInteger(passChars) && passChars >= 0) return { setNo: null, charId: passChars };
  if (passChars && Number.isInteger(passChars.mask)) {
    const masked = rop5PlayPassCharFromMask(passChars.mask);
    if (masked) return masked;
  }
  return rop5PlayPassCharFromSnapshot(rt) ?? { setNo: null, charId: null };
}

function rop5PlayPassCharSetNo(rt, st) {
  const direct = [st?.passCharSetNo, rt.passCharSetNo, rt.hudState?.passCharSetNo]
    .find((v) => Number.isInteger(v) && v >= 0);
  if (Number.isInteger(direct)) return direct;
  const passChars = rt.passChars ?? rt.hudState?.passChars ?? null;
  const parsed = rop5PlayPassCharIdOf(passChars, rt);
  if (parsed.setNo !== null) return parsed.setNo;
  const charId = parsed.charId ?? rt.passCharId ?? rt.hudState?.passCharId ?? null;
  const sheet = rt.tables?.sheets?.SET_06;
  if (!Number.isInteger(charId) || charId < 0 || !sheet?.rows || charId >= sheet.count) return null;
  try {
    const rows = sheet.rows;
    const dv = rows instanceof ArrayBuffer
      ? new DataView(rows)
      : new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    const setNo = dv.getUint16(charId * sheet.stride + 0x26, true);
    return Number.isInteger(setNo) && setNo >= 0 ? setNo : null;
  } catch { /* expected: malformed SET_06 row leaves the pass char box hidden */ return null; }
}

function rop5ValidHudEquipped(equipped) {
  if (!equipped || typeof equipped !== 'object') return null;
  if (Number.isInteger(equipped.itemIdx) && equipped.itemIdx <= 0) return null;
  const setNo = equipped.itemSetNo ?? equipped.imgSet;
  if (!Number.isInteger(setNo) || setNo < 0) return null;
  return equipped;
}

function rop5PlayHudEquipped(rt, st) {
  // Explicit live props win — including an explicit `null`, which is the
  // authoritative "nothing equipped" after consumption, script
  // force-removal, or manual unequip. Falling back to the cached HUD
  // copy there resurrected the consumed tool and trapped `itemBut` in
  // its unequip branch forever.
  if (st && typeof st === 'object' && 'equippedItem' in st && st.equippedItem !== undefined) {
    return rop5ValidHudEquipped(st.equippedItem);
  }
  // No live props yet (not-yet-queried): derive from the Item snapshot.
  // Only an unreadable snapshot lane may fall back to the cached copy.
  try { return rop5ValidHudEquipped(rop5PlayEquippedItem(rt)); }
  catch { return rop5ValidHudEquipped(rt.hudState?.equippedItem); }
}

function rop5PlayHudToggleTouch(rt, rec, touchPhase, state) {
  if (!state?.equippedItem) return null;
  const rect = rt.hudState.passOpen === true ? ROP5_HUD_TOGGLE_ON : ROP5_HUD_TOGGLE_OFF;
  const inside = rop5PlayRectContains(rect, rec.x, rec.y);
  const captured = rt.hudState.capturedControl === 'hudItemToggle';
  if (touchPhase === 'press') {
    if (!inside) return null;
    rt.hudState.capturedControl = 'hudItemToggle';
    return rt.frozenPlay({ status: 'down', seq: rec.seq, handled: true, panel: 'passToggle', verb: 'pass-toggle-press', type: 1 });
  }
  if (touchPhase === 'moved') {
    if (!captured) return null;
    return rt.frozenPlay({ status: 'moved', seq: rec.seq, handled: true, panel: 'passToggle', verb: 'pass-toggle-move', type: inside ? 1 : 2 });
  }
  if (touchPhase === 'cancelled') {
    if (!captured) return null;
    rt.hudState.capturedControl = null;
    return rt.frozenPlay({ status: 'cancelled', seq: rec.seq, handled: true, panel: 'passToggle' });
  }
  if (touchPhase !== 'release') return null;
  if (!captured && !inside) return null;
  rt.hudState.capturedControl = null;
  if (!inside) return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, panel: 'passToggle', verb: 'pass-toggle-cancel', type: 4 });
  const nextOpen = rt.hudState.passOpen !== true;
  rt.hudState.passOpen = nextOpen;
  try { rt.audio?.playUiSound?.(ROP5_HUD_TOGGLE_SFX); } catch { /* expected: UI click audio is best-effort */ }
  rt.eventLog?.push?.(`hud:passtoggle:${nextOpen ? 'open' : 'close'}`);
  return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, panel: 'passToggle', verb: nextOpen ? 'pass-open' : 'pass-close', type: 3 });
}

export function rop5PlayHudLiveProps(rt) {
    const mapBackScp = rt.fieldMap !== null ? rt.gameSwitch.getSwitchMapBackScpIdx(rt.fieldMap) : -1;
    const talkEvent = rt.dPass.gs28;
    const snap = rt.item.snapshot();
    const equippedItem = rop5PlayEquippedItem(rt, snap);
    // Decode the equipped raw image now; the badge must not wait a frame.
    if (equippedItem && equippedItem.imgSet >= 0) {
      rt.mount?.requestImage?.(equippedItem.imgSet, equippedItem.imgNo ?? 0);
    }
    return {
      guestFlag: rt.guestFlag(),
      tutoAvailable: rt.hudTutoAvailable(-1),
      tutoAvailableFor: (idx) => rt.hudTutoAvailable(idx),
      itemActive: snap.slots.some((s) => s !== -1),
      equippedItem,
      backVisible: rt.fieldMap !== null && mapBackScp >= 0,
      mapBackScp,
      talkVisible: talkEvent >= 0,
      talkEvent,
      observeVisible: rt.fieldView !== null && rt.fieldObservable !== false,
      passVisible: rop5PlayPassVisible(rt),
    };
  }

export function rop5PlayHudControlTouch(rt, rec, touchPhase) {
    rt.hudSync();
    if (touchPhase !== 'press' && !rt.hudState.capturedControl) return null;
    if (!rt.hudMenuButLive()) { rt.hudState.capturedControl = null; return null; }
    const props = rt.hudLiveProps();
    const equipped = rop5PlayHudEquipped(rt, props);
    const liveState = Object.assign(rt.hudState, props);
    liveState.equippedItem = equipped;
    const toggleHit = rop5PlayHudToggleTouch(rt, rec, touchPhase, liveState);
    if (toggleHit) {
      rt.cflUiBridge?.syncHud?.(rop5PlayHudBridgeState(rt) ?? { active: false });
      return toggleHit;
    }
    const capturedBefore = rt.hudState.capturedControl ?? null;
    const res = rt.rop5StepHudControl(liveState, touchPhase, rec, {
      surface: rt.surface,
      form: rop5PlayHudFormArg(rt),
      playSound: (id) => {
        if (typeof rt.audio.playUiSound !== 'function') return;
        try { rt.audio.playUiSound(id); } catch { /* expected: : headless/test host without audio element or unloaded SET_31 */ }
      },
      openMenu: (via) => (via === 'itembut' ? rt.frozenPlay(rt.openInvenDrawer(via)) : rt.openInGameMenu(via)),
      unequipItem: () => {
        rt.item.useSpecificItem(-1);
        // Manual unequip is authoritative immediately: drop the cached
        // badge so the next `itemBut` press opens the drawer instead of
        // repeating the unequip branch against a stale equipped copy.
        if (rt.hudState) rt.hudState.equippedItem = null;
        rt.eventLog.push('inven:unequip');
      },
      runScript: (id) => {
        if (!Number.isInteger(id) || id < 0) return;
        try { rt.session.runEventScript(id, false); } catch (err) { rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      },
      logEvent: (msg) => rt.eventLog.push(msg),
      logNet: (msg) => rt.netLog.push(msg),
      // [P5-G26] the offline grant policy for req 0x13 (NetCB_UseObserve,
      // consumable): answerRoP5Net grants unlimited; spend one watch token
      // when the profile carries any, then latch the magnifier on.
      grantObserve: () => {
        let ans = null;
        try {
          ans = answerRoP5Net('cFormInGame::NetCB_UseObserve');
        } catch {
          return false;
        }
        if (ans?.data?.granted !== true) return false;
        if (Number.isInteger(rt.hostProfile.data.watch) && rt.hostProfile.data.watch > 0) {
          rt.hostProfile.data.watch -= 1;
          rt.persistHost('observe');
        }
        rt.gameSwitch?.setTutorialSwitch?.(19, 0);
        rt.netLog.push('offline-grant:observe:req0x13');
        try { rt.audio?.playUiSound?.(0xa8); } catch { /* expected: : headless/test host without audio element */ }
        return true;
      },
    });
    if (res) {
      rt.cflUiBridge?.syncHud?.(rop5PlayHudBridgeState(rt) ?? { active: false });
      return rt.frozenPlay(res);
    }
    // Gate-blocked HUD taps are consumed by the HUD form, never leaked
    // to the field hotspot behind the panel (tutorial-gated pause at
    // 916,51 fired uid12 in the audit). The bound step lane normally
    // answers these itself; this lane keeps the guarantee for hosts
    // whose step returns null on a gated verdict. Pure `null` (outside
    // every HUD rect) still falls through to normal field taps.
    if (capturedBefore) liveState.capturedControl = capturedBefore;
    const gated = rop5HudTouchStep(liveState, touchPhase, rec.x, rec.y, rt.surface, rop5PlayHudFormArg(rt));
    if (gated && gated.consumed && !gated.fallthrough && gated.gate) {
      rt.hudState.capturedControl = gated.nextCaptured;
      const status = touchPhase === 'press' ? 'down' : touchPhase === 'moved' ? 'moved' : 'release';
      rt.cflUiBridge?.syncHud?.(rop5PlayHudBridgeState(rt) ?? { active: false });
      return rt.frozenPlay({
        status, seq: rec.seq, handled: true, blocked: true,
        panel: gated.control, verb: `${gated.control}-gated`, type: 0, gate: gated.gate,
      });
    }
    return null;
  }

function rop5PlayHudPressedPanel(hudState) {
  if (!hudState) return null;
  if (hudState.menuArt === 'pressed' || hudState.menuArt === 'press') return 'menuBut';
  if (hudState.passArt === 'pressed' || hudState.passArt === 'press') return 'itemBut';
  if (hudState.backArt === 'pressed' || hudState.backArt === 'press') return 'backBtn';
  if (hudState.observeArt === 'pressed' || hudState.observeArt === 'activatedPressed' || hudState.observeArt === 'press') {
    return 'observeBtn';
  }
  if (hudState.talkArt === 'pressed' || hudState.talkArt === 'press') return 'talkBtn';
  return null;
}

/** Live Form-1 (`cFormInGame`) snapshot for `cflUiBridge.syncHud`. */
export function rop5PlayHudBridgeState(rt) {
  if (typeof rt.hudSync === 'function') rt.hudSync();
  const live = typeof rt.hudMenuButLive === 'function' ? rt.hudMenuButLive() : rop5PlayHudMenuButLive(rt);
  if (!live) return null;
  const st = typeof rt.hudLiveProps === 'function' ? rt.hudLiveProps() : rop5PlayHudLiveProps(rt);
  const passVisible = typeof st.passVisible === 'boolean' ? st.passVisible : rop5PlayPassVisible(rt);
  const equippedItem = rop5PlayHudEquipped(rt, st);
  const smallUi = typeof rt.rop5IsSmallUi === 'function'
    ? rt.rop5IsSmallUi(rt.surface)
    : (rt.surface?.width < 960 || rt.surface?.height < 640);
  return {
    active: true,
    hudVisible: true,
    menuVisible: true,
    itemVisible: true,
    backVisible: Boolean(st.backVisible),
    talkVisible: Boolean(st.talkVisible),
    observeVisible: Boolean(st.observeVisible),
    observeActive: rt.hudState?.observeActive === true,
    observeCount: rt.hostProfile?.data?.watch ?? null,
    guestFlag: st.guestFlag ?? 0,
    tutorialActive: Boolean(rt.tutorialActive),
    itemActive: Boolean(st.itemActive),
    equippedItem,
    passCharSetNo: rop5PlayPassCharSetNo(rt, st),
    passToggleVisible: Boolean(equippedItem) || passVisible,
    passOpen: rt.hudState?.passOpen === true,
    smallUi: Boolean(smallUi),
    unreadCount: typeof rt.rop5UnreadCount === 'function' ? rt.rop5UnreadCount(rt.gameSwitch, rt.tables) : 0,
    pressedPanel: rop5PlayHudPressedPanel(rt.hudState),
  };
}

/** Real Form-1 (`cFormInGame`, `1_0.bin`) HUD painter ops on `uiOverlay` (@0x114dd8). */
export function rop5PlayHudFx(rt) {
    if (typeof rt.hudSync === 'function') rt.hudSync();
    const live = typeof rt.hudMenuButLive === 'function' ? rt.hudMenuButLive() : rop5PlayHudMenuButLive(rt);
    if (!live) return [];
    const st = typeof rt.hudLiveProps === 'function' ? rt.hudLiveProps() : rop5PlayHudLiveProps(rt);
    const passVisible = typeof st.passVisible === 'boolean' ? st.passVisible : rop5PlayPassVisible(rt);
    const smallUi = typeof rt.rop5IsSmallUi === 'function'
      ? rt.rop5IsSmallUi(rt.surface)
      : (rt.surface?.width < 960 || rt.surface?.height < 640);
    return roP5HudFormOps({
      form: rop5PlayHudFormArg(rt),
      surface: rt.surface,
      hudState: rt.hudState,
      tables: rt.tables,
      guestFlag: st.guestFlag,
      menuArt: rt.hudState.menuArt,
      passVisible,
      passArt: rt.hudState.passArt,
      passOpen: rt.hudState.passOpen,
      passChars: rt.passChars ?? rt.invenPassChars ?? null,
      passCharSetNo: rop5PlayPassCharSetNo(rt, st),
      smallUi,
      tutorialActive: Boolean(rt.tutorialActive),
      itemActive: st.itemActive,
      equippedItem: rop5PlayHudEquipped(rt, st),
      unreadCount: rt.rop5UnreadCount(rt.gameSwitch, rt.tables),
      observeCount: rt.hostProfile?.data?.watch ?? null,
      notificationCount: rt.rop5UnreadCount(rt.gameSwitch, rt.tables),
      backVisible: st.backVisible,
      backArt: rt.hudState.backArt,
      observeVisible: st.observeVisible,
      observeActive: rt.hudState.observeActive,
      observeArt: rt.hudState.observeArt,
      talkVisible: st.talkVisible,
      talkArt: rt.hudState.talkArt,
    });
  }

function rop5PlayVoiceMarkPlaying(rt) {
  if (typeof rt.voicePlaying === 'boolean') return rt.voicePlaying;
  if (rt.print?.voicePlaying === true || rt.voiceMark?.playing === true) return true;
  try {
    const snap = typeof rt.audio?.snapshot === 'function' ? rt.audio.snapshot() : null;
    if (snap?.voicePlaying === true || snap?.ch?.[4]?.playing === true) return true;
  } catch { /* expected: headless audio snapshot refusal leaves the idle mark */ }
  return false;
}

function rop5PlayVoiceMarkPressed(rt) {
  if (rt.voicePressed === true || rt.voiceMarkPressed === true || rt.voicePress === true) return true;
  if (rt.print?.voicePressed === true || rt.voiceMark?.pressed === true) return true;
  return rt.talkPressTracker?.pressed === 'voice' || rt.talkPressTracker?.voice === true;
}

export function rop5PlayVoiceMarkState(rt) {
  return {
    playing: rop5PlayVoiceMarkPlaying(rt),
    pressed: rop5PlayVoiceMarkPressed(rt),
  };
}

/** DrawVoiceMark indicator (voiceMark stage): only while the line has voice. */
export function rop5PlayVoiceMarkFx(rt) {
  if (!rt.print || !rt.printWindow) return [];
  const op = rop5TalkVoiceMarkOp(rt.print.voice, rt.surface, {
    playing: rop5PlayVoiceMarkPlaying(rt),
    pressed: rop5PlayVoiceMarkPressed(rt),
  });
  return op ? [op] : [];
}

// ---- [/p5-S12 seam: hud] ----

  // ---- [G-BL seam: backlog] form 9 cGameInBackLogMenu (P5-C58); model ui/rop5/backlog.js, paint ui/cfl-ui/ingame/backlog-form.js ----
  /** CheckExistForm(9) @0x13eae8: FindFormWithType @0x13e5ac skips 0x1800000-flagged forms (SetDead -> ProcClose |= 0x1000000 @0x1a05ee). */
export function rop5PlayBacklogExists(rt) { return rt.backlog !== null; }

/** The model's audio fx through the loop's audio host (log shape of the `sound` event leg). */
export function rop5PlayBacklogAudio(rt, fx, why) {
    for (const f of fx ?? []) {
      if (f.type !== 'audio') continue;
      const e = f.event;
      if (typeof rt.audio.playAudioEvent === 'function') {
        try { rt.audio.playAudioEvent(e); } catch { /* expected: reducer refusal: the UI verb stands */ }
      }
      rt.audioLog.push(`${e.k}:${e.bus}:${e.ch ?? ''}:${e.id ?? ''}`);
      rt.eventLog.push(`backlog:${why}:${e.k}${e.id !== undefined ? `:${e.id}` : ''}`);
    }
  }

const ROP5_BACKLOG_DECODER = new TextDecoder();

function rop5PlayBacklogBridgeView(rt, baseView = null) {
  if (!rt.backlog) return null;
  const view = baseView ?? roP5BacklogView(rt.backlog);
  const entries = Array.isArray(rt.backlog.records)
    ? rt.backlog.records.map((rec) => ({
      speaker: Number.isInteger(rec?.speaker) ? rec.speaker : -1,
      speakerName: rec?.nameBytes instanceof Uint8Array ? ROP5_BACKLOG_DECODER.decode(rec.nameBytes) : null,
      voice: Number.isInteger(rec?.voice) ? rec.voice : -1,
      text: typeof rec?.text === 'string' ? rec.text : '',
    }))
    : [];
  const hasOffset = Number.isFinite(rt.backlog.offset);
  return {
    ...view,
    entries,
    patchPolicy: rt.playPatchPolicy,
    ...(hasOffset ? { scrollOffset: rt.backlog.offset } : {}),
  };
}

/** ShowForm<cGameInBackLogMenu>(9) @0x145d68: CreateForm @0x145ca0 -> Construct @0x19dd2c (SetSize(viewBox) @0x19de18,
   *  OnConstruct @0x13d8cc via vt+0x120 @0x19de36) -> SetFocusedForm @0x145d96. Records: the live store (addBackLogData @0x13cf50). */
export function rop5PlayBacklogOpen(rt, via) {
    if (rt.backlog) return false;
    const records = rt.session ? rt.session.vmPrintState().backlog : [];
    if (rt.backlogMeasure.session !== rt.session) rt.backlogMeasure = { session: rt.session, cache: createRoP5BacklogCache() };
    const made = createRoP5Backlog({
      records,
      surface: { width: rt.surface.width, height: rt.surface.height },
      fontHeight: rt.slotFonts.slot0.height, // SetCurFont(0) @0x13d9f0 + cflFont vt+0x30 @0x13da04
      measure: rt.measureBytes,
      nameOf: (speaker) => roP5BacklogNameOf(rt.tables, speaker),
      cache: rt.backlogMeasure.cache,
      art: roP5BacklogArtCfg(rt.tables),
      patchPolicy: rt.playPatchPolicy,
    });
    rt.backlog = made.state;
    rt.cflUiBridge?.syncBackLog?.({
      active: true,
      view: rt.backlog ? rop5PlayBacklogBridgeView(rt) : null,
      tables: rt.tables ?? null,
    });
    if (rt.choiceOpen) rt.session?.choiceTimerPause?.(true, rt.now());
    rt.eventLog.push(`backlog:open:${via}`);
    rt.backlogAudio(made.fx, 'open'); // OnConstruct tail ChStopVoice(0) @0x13da84
    return true;
  }

/** Form 9 is the focused form while it exists: every touch is its own (UI panels per record + parser mask per frame). */
export function rop5PlayBacklogTouch(rt, rec) {
    if (!rt.backlog) return null;
    const r = roP5BacklogTouch(rt.backlog, rec, { now: rt.now(), classifyFlick: rt.classifyRoP5Flick });
    if (r.verb) rt.eventLog.push(`backlog:${r.verb}`);
    rt.backlogAudio(r.fx, r.verb ?? 'touch');
    if (r.close) {
      rt.backlog = null; // SetDead(1) @0x13d206
      if (rt.choiceOpen) rt.session?.choiceTimerPause?.(false, rt.now());
    }
    const statusByPhase = { press: 'down', moved: 'moved', release: 'release' };
    const status = statusByPhase[rec.phase] ?? 'ignored';
    return rt.frozenPlay({ status, seq: rec.seq, handled: true, where: 'backlog', panel: r.panel, verb: r.verb, type: r.type });
  }

/** [P5-UI-10] Escape/back dismisses form 9 through its native BackBtn
   *  release-inside leg (VOICE_STOP @0x13d1fe -> SetDead(1) @0x13d206).
   *  Before the appear sprite ends the BackBtn is not hittable yet, so the
   *  same teardown is applied directly — never a stranded log. */
export function rop5PlayBacklogClose(rt, via = 'host') {
    if (!rt.backlog) return false;
    const back = rt.backlog.geom?.back ?? null;
    if (back) {
      const x = Math.floor(back.x + back.w / 2);
      const y = Math.floor(back.y + back.h / 2);
      rt.backlogTouch(Object.freeze({ seq: 0, kind: 'touch', phase: 'press', x, y }));
      if (rt.backlog) rt.backlogTouch(Object.freeze({ seq: 0, kind: 'touch', phase: 'release', x, y }));
    }
    if (rt.backlog) {
      rt.backlog = null;
      rt.cflUiBridge?.syncBackLog?.({ active: false });
      if (rt.choiceOpen) rt.session?.choiceTimerPause?.(false, rt.now());
      rt.eventLog.push(`backlog:close:${via}:fallback`);
      return true;
    }
    rt.cflUiBridge?.syncBackLog?.({ active: false });
    rt.eventLog.push(`backlog:close:${via}`);
    return true;
  }

export function rop5PlayBacklogStep(rt) {
    if (!rt.backlog) return;
    try {
      const r = stepRoP5Backlog(rt.backlog);
      rt.backlogAudio(r.fx, 'voice');
    } catch (err) { // never a throw out of frame(): drop the form by name instead
      rt.eventLog.push(`backlog:error:${String(err?.message ?? err).slice(0, 80)}`);
      rt.backlog = null;
    }
    rt.cflUiBridge?.syncBackLog?.({
      active: Boolean(rt.backlog),
      view: rt.backlog ? rop5PlayBacklogBridgeView(rt) : null,
      tables: rt.tables ?? null,
    });
  }

export function rop5PlayBacklogPaint(rt, ctx, assets) {
    if (!rt.backlog) {
      rt.cflUiBridge?.syncBackLog?.({ active: false });
      return 0;
    }
    if (typeof rt.cflUiBridge?.paintBackLog !== 'function') return 0;
    const painted = rt.cflUiBridge.paintBackLog(ctx, rop5PlayBacklogBridgeView(rt), assets, {
      tables: rt.tables ?? null,
    });
    return painted >= 0 ? painted : 0;
  }

export function rop5PlayBacklogSummary(rt) { return rt.backlog ? roP5BacklogSummary(rt.backlog) : null; }

// ---- [/overlay pass] ----

  /** [p5-S12] cGameInGameEvent::ProcAutoMode @0x1440fc (Proc's first call @0x149708). */
export function rop5PlayProcAutoMode(rt) {
    if (!rt.session || rt.mapLoad || rt.inGameMenuUp()) return;
    if (!rt.session.waits().includes('text')) {
      // [p5-S12 mfix A-02] popup arm @0x144158 ([ev+0x30]==0 @0x144100-06): IsPopupOpenState @0x143dd0
      // ([ev+0xcf] @0x143df2 + form 29/28 live), isAutoModeEndFrm @0x144160, tail ClosePopup @0x14416c.
      // No [0xa] check here: the counter (armed only while Auto was on, SetAutoModeFrm @0x13ee50) gates it.
      // Kind 5 (popupChar) is not a SetShowPopup acquisition card and stays manual.
      if (!rt.popupPark || rt.popupPark.kind === 5) return;
      if (!rt.autoMode && applyRoP5Patch(rt.playPatchPolicy, 'ROP5-B10', 'boot.procAutoModePopup', {})) return;
      if (rt.autoFrm <= 0) return; // isAutoModeEndFrm @0x13edc0: [0xc] <= 0 -> 0
      rt.autoFrm -= 1;
      if (rt.autoFrm !== 0) return;
      rt.eventLog.push('auto:popup-close');
      rt.session.closePopup(); // @0x13fce2 clears [ev+0xcf] alongside router dismissal
      rt.closeAcquisitionPopup(); // ClosePopup @0x1440c8
      return;
    }
    if (!rt.autoMode) return; // [ev+0xa] @0x144108-0c
    if (!(rt.print && isRoP5TypingEnd(rt.print.tw))) return; // IsPrintTextTypingEnd @0x144138
    const v0 = typeof rt.audio.snapshot === 'function' ? rt.audio.snapshot()?.ch?.[4] : null;
    if (v0 && v0.playing) return; // ProcEventVoiceSound @0x14412c (line voice still sounding)
    if (rt.autoFrm <= 0) return; // isAutoModeEndFrm @0x13edc0: [0xc] <= 0 -> 0
    rt.autoFrm -= 1;
    if (rt.autoFrm !== 0) return;
    rt.eventLog.push('auto:advance');
    rt.keyProcPrint(); // KeyProcPrint(ev, 0) tail @0x144154
  }

/**
   * [p5-S14] P5-C71: cFormStaffroll (form 72) is the focused form while the roll runs
   * (StartStaff ManageShowForm(1,0x48) @0x14996e .. InitStaff ManageShowForm(0,0x48) @0x149814).
   * Two touch panels (rop5StaffFormRects): the later-z TouchSkip (_pnlTouchSkip__OnKeypress
   * @0x145c3c: release inside -> SetSkip(ev,1) @0x145c5c; its button sprites sit under a hidden
   * panel and never draw) and the AllTouch (_pnlAllTouch__OnKeypress @0x141744: PressStaff(
   * CheckAreaTouchTypeState == 1) @0x141750-5c -> speed 10 while pressed / moved inside, 5 else).
   * The panel captured on press receives the moves and the release (CheckAreaTouchTypeState @0x1a067e).
   */
function rop5PlayStaffAllTouch(rt, rec, R, status) {
  const inside = rt.rectHit(R.allTouch, rec.x, rec.y);
  let type;
  if (rec.phase === 'press') type = 1;
  else if (rec.phase === 'moved') type = inside ? 1 : 2;
  else type = inside ? 3 : 4;
  rt.staff = pressRoP5Staff(rt.staff, type === 1); // PressStaff((type == 1)) @0x14175c
  return rt.frozenPlay({ status, seq: rec.seq, handled: true, verb: type === 1 ? 'staff-fast' : 'staff-normal', speed: rt.staff.speed });
}

function rop5PlayStaffSkipTouch(rt, rec, R, status) {
  const inside = rt.rectHit(R.touchSkip, rec.x, rec.y);
  if (rec.phase === 'release' && inside) { // type 3 @0x145c4a
    rt.staff = rop5StaffPressSkip(rt.staff, false);
    const was = Boolean(rt.session?.state().skip);
    rt.session?.setSkip(true); // SetSkip(ev,1) @0x145c5c -> strb [ev+8] @0x13e9fc
    if (!was && typeof rt.audio.playAudioEvent === 'function') { // ChStopVoice(0) @0x13ea0a
      try { rt.audio.playAudioEvent({ k: 'skipStart' }); } catch { /* expected: reducer refusal: the skip stands */ }
    }
    rt.eventLog.push('staff:skip');
    return rt.frozenPlay({ status, seq: rec.seq, handled: true, verb: 'staff-skip' });
  }
  rt.staff = rop5StaffPressSkip(rt.staff, rec.phase === 'moved' && inside);
  return rt.frozenPlay({ status, seq: rec.seq, handled: true, verb: 'staff-skip-button' }); // ChangeMotSpr legs @0x145c62-74 (hidden art)
}

export function rop5PlayStaffTouch(rt, rec) {
    if (!rt.staff || !rt.staff.active) return null;
    const R = rt.rop5StaffFormRects(rt.surface.width, rt.surface.height);
    if (rec.phase === 'press') {
      let capture = null;
      if (rt.rectHit(R.touchSkip, rec.x, rec.y)) capture = 'skip';
      else if (rt.rectHit(R.allTouch, rec.x, rec.y)) capture = 'all';
      rt.staffCapture = capture;
      if (rt.staffCapture === 'skip') rt.staff = rop5StaffPressSkip(rt.staff, true); // ChangeMotSpr @0x145bf4 + Show(1) @0x13e302
    }
    const cap = rt.staffCapture;
    if (rec.phase === 'release' || rec.phase === 'cancelled') rt.staffCapture = null;
    const status = rec.phase === 'press' ? 'down' : rec.phase;
    if (cap === 'all') return rop5PlayStaffAllTouch(rt, rec, R, status);
    if (cap === 'skip') return rop5PlayStaffSkipTouch(rt, rec, R, status);
    return rt.frozenPlay({ status, seq: rec.seq, handled: false, where: 'staff-form-outside' });
  }

function rop5PlayCancelKeypadPress(rt, downPoint) {
  if (!rt.keypadMachine || !rt.session?.waits?.().includes('minigame-keypad') || !downPoint) return;
  const surf = roP5KeypadSurface(rt.keypadMachine, { width: rt.surface.width, height: rt.surface.height });
  const held = hitTestRoP5Keypad(surf, downPoint.x, downPoint.y);
  if (held !== null && held !== undefined) pressRoP5Keypad(rt.keypadMachine, held, 2);
}

export function rop5PlayHandlePlayCancelledTouch(rt, rec) {
    const downPoint = rt.downPoint;
    rop5PlayCancelKeypadPress(rt, downPoint);
    rt.downPoint = null;
    rt.fieldDrag = null; // [P5-G01] a cancelled press never becomes a tap or a pan
    rt.choicePressedIdx = -1;
    rt.rollDrag = null;
    rt.invenCapture = null;
    if (rt.rollCancelDown && rt.rollCtl) roP5RollCancel(rt.rollCtl, 2);
    rt.rollCancelDown = false;
    rt.lockpickTouch = null;
    if (rt.dialMachine) rt.dialMachine.cancelPressed = false;
    rt.dialPointer = { down: null, move: null, up: false, cancel: false };
    if (rt.montage) rt.montage = roP5MontagePress(rt.montage, null);
    if (rt.jigsow) {
      rt.jigsowInputs.length = 0;
      handleRoP5JigsowInput(rt.jigsow, { type: 'clear' });
    }
    const r = rt.routerHandles(rec);
    const b = rt.backlogTouch(rec);
    const h = rt.hudControlTouch(rec, 'cancelled');
    return r ?? b ?? h ?? rt.frozenPlay({ status: 'cancelled', seq: rec.seq, handled: true });
  }

export function rop5PlayHandleScratchTouch(rt, rec) {
    if (rec.phase === 'press') {
      rt.downPoint = rt.scratchGame.state === ROP5_SCRATCH_STATE.PLAY ? { x: rec.x, y: rec.y } : null;
      rt.scratchPointer.push({ phase: 'down', x: rec.x, y: rec.y });
      return rt.frozenPlay({ status: 'down', seq: rec.seq, handled: true, verb: 'scratch-down' });
    }
    if (rec.phase === 'moved') {
      rt.scratchPointer.push({ phase: 'move', x: rec.x, y: rec.y });
      return rt.frozenPlay({ status: 'moved', seq: rec.seq, handled: true, verb: 'scratch-move' });
    }
    const cancelRect = typeof rt.scratchCancelRect === 'function'
      ? rt.scratchCancelRect() : rt.scratchCancelRect ?? rt.scratchGeometry?.cancelRect ?? ROP5_SCRATCH_CANCEL_RECT;
    const captured = rt.downPoint && cancelRect && rt.rectHit(cancelRect, rt.downPoint.x, rt.downPoint.y);
    rt.downPoint = null;
    if (captured && rt.rectHit(cancelRect, rec.x, rec.y)) {
      const fx = cancelRoP5Scratch(rt.scratchGame);
      if (fx.length > 0) {
        rt.rop5EmitScratchFxSounds(fx, rt.audio, rt.eventLog, 'scratch:cancel');
        return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'scratch-cancel' });
      }
    }
    rt.scratchPointer.push({ phase: 'up', x: rec.x, y: rec.y });
    return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'scratch-up' });
  }

export function rop5PlayHandleRollTouch(rt, rec) {
    const rows = roP5RollRows(roP5RollSurface(rt.rollCtl), rt.surface.width, rt.surface.height);
    const wheelRow = rows.find((r) => r.kind === 'roll-wheel' && rt.rectHit(r.rect, rec.x, rec.y));
    const cancelRow = rows.find((r) => r.kind === 'roll-cancel');
    if (rec.phase === 'press') {
      if (rt.rollCtl.state !== 0) {
        rt.rollDrag = null; rt.downPoint = null; rt.rollCancelDown = false;
        return rt.frozenPlay({ status: 'down', seq: rec.seq, handled: true, verb: 'roll-hidden' });
      }
      rt.downPoint = { x: rec.x, y: rec.y, seq: rec.seq };
      if (wheelRow) {
        roP5RollTouchDown(rt.rollCtl, wheelRow.wheel);
        rt.rollDrag = {
          wheel: wheelRow.wheel, lastY: rec.y,
          downX: rec.x, downY: rec.y, downT: Math.trunc(rt.now()),
        };
        return rt.frozenPlay({ status: 'down', seq: rec.seq, verb: 'roll-press', wheel: wheelRow.wheel });
      }
      if (cancelRow && rt.rectHit(cancelRow.rect, rec.x, rec.y)) {
        rt.rollCancelDown = true;
        roP5RollCancel(rt.rollCtl, 1); // visual only (@0x16786e)
        return rt.frozenPlay({ status: 'down', seq: rec.seq, verb: 'roll-cancel-press' });
      }
      return rt.frozenPlay({ status: 'down', seq: rec.seq });
    }
    if (rec.phase === 'moved') {
      if (rt.rollDrag) {
        const dy = rec.y - rt.rollDrag.lastY;
        rt.rollDrag.lastY = rec.y;
        roP5RollDrag(rt.rollCtl, rt.rollDrag.wheel, dy, { patchPolicy: rt.playPatchPolicy });
        return rt.frozenPlay({ status: 'moved', seq: rec.seq, verb: 'roll-drag', wheel: rt.rollDrag.wheel });
      }
      if (rt.rollCancelDown && cancelRow) {
        roP5RollCancel(rt.rollCtl, rt.rectHit(cancelRow.rect, rec.x, rec.y) ? 1 : 2);
      }
      return rt.frozenPlay({ status: 'moved', seq: rec.seq });
    }
    const wasDown = rt.downPoint;
    const wasCancelDown = rt.rollCancelDown;
    rt.downPoint = null;
    rt.rollCancelDown = false;
    if (rt.rollDrag) {
      const wheel = rt.rollDrag.wheel;
      const flick = rt.classifyRoP5Flick(
        rec.x - rt.rollDrag.downX, rec.y - rt.rollDrag.downY, rt.now() - rt.rollDrag.downT,
      );
      rt.rollDrag = null;
      if (flick) {
        roP5RollFlick(rt.rollCtl, wheel, { stepsByte: flick.pctY, dyTotal: flick.dyTotal });
        return rt.frozenPlay({
          status: 'release', seq: rec.seq, handled: true, verb: 'roll-flick', wheel,
          stepsByte: flick.pctY,
        });
      }
      return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'roll-release', wheel });
    }
    if (wasCancelDown && cancelRow && rt.rectHit(cancelRow.rect, rec.x, rec.y)
      && wasDown && rt.rectHit(cancelRow.rect, wasDown.x, wasDown.y)) {
      const fx = roP5RollCancel(rt.rollCtl, 3);
      for (const f of fx) {
        if (f.type === 'sound') {
          try { rt.audio.playUiSound(f.sound); } catch { /* expected: : UI click audio is best-effort */ }
        }
      }
      return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'roll-cancel' });
    }
    if (wasCancelDown) roP5RollCancel(rt.rollCtl, 2);
    return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: false, where: 'roll-outside' });
  }

function rop5PlayMovedMontage(rt, rec) {
  if (!rt.montage || !rt.session?.waits?.().includes('minigame-montage')) return null;
  const downCtl = rt.downPoint ? roP5MontageControlAt(rt.montage, rt.downPoint.x, rt.downPoint.y, rt.surface.width, rt.surface.height) : null;
  const at = downCtl ? roP5MontageControlAt(rt.montage, rec.x, rec.y, rt.surface.width, rt.surface.height) : null;
  rt.montage = roP5MontagePress(rt.montage, at && at.id === downCtl.id ? at.id : null);
  return rt.frozenPlay({ status: 'moved', seq: rec.seq, handled: true, verb: 'montage-move' });
}

function rop5PlayMovedKeypad(rt, rec) {
  if (!rt.keypadMachine || !rt.session?.waits?.().includes('minigame-keypad')) return null;
  const surf = roP5KeypadSurface(rt.keypadMachine, rt.surface);
  const heldKey = rt.downPoint && hitTestRoP5Keypad(surf, rt.downPoint.x, rt.downPoint.y);
  if (heldKey !== null && heldKey !== undefined) {
    pressRoP5Keypad(rt.keypadMachine, heldKey, hitTestRoP5Keypad(surf, rec.x, rec.y) === heldKey ? 1 : 2);
  }
  return rt.frozenPlay({ status: 'moved', seq: rec.seq, handled: true, verb: 'keypad-move' });
}

function queueJigsowPoint(rt, type, x, y) {
  const queue = rt.jigsowInputs;
  const last = queue.at(-1);
  // Only the latest coordinates matter between two draws. Keep both
  // gesture boundaries even when the browser delivers a complete drag.
  if (last?.type === 'move' || (last?.type === 'release' && type === 'release')) queue.pop();
  queue.push({ type, x, y });
}

function rop5PlayMovedJigsowDial(rt, rec) {
  if (rt.jigsowLive()) {
    queueJigsowPoint(rt, 'move', rec.x, rec.y);
    return rt.frozenPlay({ status: 'moved', seq: rec.seq, verb: 'jigsow-move' });
  }
  if (rt.dialMachine && rt.session?.waits?.().includes('minigame-dial-lock')) {
    rt.dialPointer.move = [rec.x, rec.y];
    return rt.frozenPlay({ status: 'moved', seq: rec.seq, handled: true, verb: 'dial-move' });
  }
  return null;
}

export function rop5PlayHandleMovedOwned(rt, rec) { // moved-phase owners (extracted)
    return rt.fieldDragMoved(rec)
      ?? rop5PlayMovedMontage(rt, rec)
      ?? rop5PlayMovedKeypad(rt, rec)
      ?? rop5PlayMovedJigsowDial(rt, rec);
  }

function rop5PlayHandleTouchGate(rt, rec) {
if (rt.boot.suspendedOf()) {
      return rt.frozenPlay({ status: 'ignored', reason: 'suspended', seq: rec?.seq ?? null });
    }
if (!rec || rec.kind !== 'touch') {
      return rt.frozenPlay({ status: 'ignored', reason: 'rop5-key-path-unknown', seq: rec?.seq ?? null });
    }
noteRoP5Touch(rt.touchParser, rec, rt.now(), rt.classifyRoP5Flick);
if (rt.mapLoad) {
      return rt.frozenPlay({ status: 'ignored', reason: 'map-load-pending', seq: rec?.seq ?? null });
    }
rt.trackTalkPress(rec);
if (rec.phase === 'cancelled') return rt.handlePlayCancelledTouch(rec);
    return null;
  }

function rop5PlayHandleTouchGateB(rt, rec) {
if (rt.world === 'mainmenu') {
      // [2차] BoastingMenu form 67 is up but unpainted in the router (its
      // friend data is the offline-empty req 0x26): its only native exit
      // is the CancelBtn release-in (_pnlTouch_CancelBtn__OnKeypress ->
      // __CloseForm @0x122a24). With no mounted geometry to hit-test, a
      // release touch IS that cancel — never strand the menu touch-dead.
      if (rt.boastPending && rec.phase === 'release') {
        rt.dismissBoast();
        return rt.frozenPlay({ status: 'boast-dismissed', seq: rec.seq, handled: true, via: 0x122a24 });
      }
      if (rt.router?.stackOf && rt.router.stackOf().length > 0) return rt.routerHandles(rec);
      return rt.frozenPlay({ status: 'ignored', reason: 'rop5-play-main-menu-no-form', seq: rec.seq });
    }
if (rt.backlogExists() && rt.router?.stackOf && rt.router.stackOf().length > 0 && !rt.vmScreenYieldsTouch()) {
      if (rec.phase === 'press') rt.downPoint = { x: rec.x, y: rec.y, seq: rec.seq };
      return rt.routerHandles(rec);
    }
{ const b = rt.backlogTouch(rec); if (b) return b; }
{ const s = rt.staffTouch(rec); if (s) return s; }
{ const iv = rt.invenTouch(rec); if (iv) return iv; }
    return null;
  }

function rop5PlayHandleTouchGateC(rt, rec) {
    // [G-MG-2] while the form-36 LockPick park holds, the form owns the
    // touch: press grabs the pick, moved drags it, release lets go
    // (__Update @0x16504c). The sample is consumed by frame()'s mounted
    // step; no other lane sees the touch while the game is up.
    if (rt.lockpickGame && rt.session?.waits?.().includes('minigame-lockpick')) {
      if (rec.phase === 'press') rt.lockpickTouch = { ...(rt.lockpickTouch ?? {}), press: [rec.x, rec.y] };
      else if (rec.phase === 'moved') rt.lockpickTouch = { ...(rt.lockpickTouch ?? {}), pointer: [rec.x, rec.y] };
      else if (rec.phase === 'release') rt.lockpickTouch = { ...(rt.lockpickTouch ?? {}), pointer: [rec.x, rec.y], released: true };
      return rt.frozenPlay({ status: 'lockpick', seq: rec.seq, handled: true, phase: rec.phase });
    }
    if (rt.scratchGame && rt.session?.waits?.().includes('minigame-scratch')) return rt.handleScratchTouch(rec);
    if (rt.rollCtl && rt.session?.waits?.().includes('minigame-roll-number-lock')) return rt.handleRollTouch(rec);
    return null;
  }

function rop5PlayHandleTouchMoved(rt, rec) {
      { const mo = rt.handleMovedOwned(rec); if (mo) return mo; }
      rt.choicePressedIdx = rt.rop5SyncChoicePress(rt.choiceOpen, rt.choiceState, rec.x, rec.y, rt.downPoint);
      { const h = rt.hudControlTouch(rec, 'moved'); if (h) return h; }
      if (!rt.vmScreenYieldsTouch()) {
        const r = rt.routerHandles(rec);
        return r ?? rt.frozenPlay({ status: 'moved', seq: rec.seq });
      }
      return rt.frozenPlay({ status: 'moved', seq: rec.seq });
  }

function rop5PlayHandlePressOwners(rt, rec) {
  if (rt.jigsowLive()) { // __Update press leg @0x163784 (first-hit grab)
    rt.jigsowInputs.push({ type: 'press', x: rec.x, y: rec.y });
    return rt.frozenPlay({ status: 'down', seq: rec.seq, verb: 'jigsow-press' });
  }
  // [p5-C33 fix] touch-type 1 shows the key's press overlay (Show(1)
  // @0x19c372 in the native handler's tbb arm 0).
  if (rt.keypadMachine && rt.session?.waits?.().includes('minigame-keypad')) {
    const surf = roP5KeypadSurface(rt.keypadMachine, { width: rt.surface.width, height: rt.surface.height });
    const downKey = hitTestRoP5Keypad(surf, rec.x, rec.y);
    if (downKey !== null) pressRoP5Keypad(rt.keypadMachine, downKey, 1);
  }
  // [G-MG-7] the dial press is captured for the frame section (the
  // down capture itself is the engine's, [cflUi+0x1c]).
  if (rt.dialMachine && rt.session?.waits?.().includes('minigame-dial-lock')) {
    rt.dialPointer.down = [rec.x, rec.y];
    rt.dialMachine.cancelPressed = rt.dialMachine.state === 0 && rt.dialCancelRect && rt.rectHit(rt.dialCancelRect, rec.x, rec.y);
    return rt.frozenPlay({ status: 'down', seq: rec.seq, handled: true, verb: 'dial-press' });
  }
  return null;
}

function rop5PlayHandleTouchPress(rt, rec) {
if (rec.phase === 'press' && rt.montage && rt.session?.waits?.().includes('minigame-montage')) {
      rt.downPoint = { x: rec.x, y: rec.y, seq: rec.seq };
      const ctl = roP5MontageControlAt(rt.montage, rec.x, rec.y, rt.surface.width, rt.surface.height);
      rt.montage = roP5MontagePress(rt.montage, ctl?.id ?? null); // type1 @0x1a067e
      return rt.frozenPlay({ status: 'down', seq: rec.seq, where: 'montage' });
    }
if (rec.phase === 'press' && rt.router?.stackOf && rt.router.stackOf().length > 0
      && !rt.vmScreenYieldsTouch()) {
      rt.downPoint = { x: rec.x, y: rec.y, seq: rec.seq };
      return rt.routerHandles(rec);
    }
if (rec.phase === 'press') {
      rt.downPoint = { x: rec.x, y: rec.y, seq: rec.seq };
      rt.choicePressedIdx = rt.rop5SyncChoicePress(rt.choiceOpen, rt.choiceState, rec.x, rec.y);
      { const h = rt.hudControlTouch(rec, 'press'); if (h) return h; }
      rt.fieldDragBegin(rec.x, rec.y); // [P5-G01] HUD-owned presses never start a field drag
      const pressOwnerHit = rop5PlayHandlePressOwners(rt, rec);
      if (pressOwnerHit) return pressOwnerHit;
      return rt.frozenPlay({ status: 'down', seq: rec.seq });
    }
  }

function rop5PlayRectContains(rect, x, y) {
  if (!rect || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  return x >= rect.x && y >= rect.y && x <= rect.x + rect.w && y <= rect.y + rect.h;
}

function rop5PlayDismissMono(rt, rec) {
  rt.monoState = null;
  rt.cflUiBridge?.syncTalk?.({ active: false });
  try { rt.session?.resolveMonoFade?.(); } catch { /* expected: resolver refusal still clears the overlay */ }
  if (typeof rt.resolveMono === 'function') {
    try { rt.resolveMono(); } catch { /* expected: host resolveMono hook is best-effort */ }
  }
  rt.eventLog?.push?.('mono:skips');
  return rt.frozenPlay({
    status: 'release', seq: rec.seq, handled: true, verb: 'mono-skip',
    panel: 'skip', key: 'resolveMonoFade', via: 'Form7TalkNaTouchSkip',
  });
}

function rop5PlayDismissMapName(rt, rec) {
  rt.mapNameState = null;
  rt.cflUiBridge?.syncMapName?.({ active: false });
  try { rt.session?.resolveMapName?.(); } catch { /* expected: resolver refusal still clears the banner */ }
  rt.eventLog?.push?.('mapname:close');
  return rt.frozenPlay({
    status: 'release', seq: rec.seq, handled: true, verb: 'mapname-close',
    panel: 'AllTouch', via: 'Form26MapName',
  });
}

function rop5PlayDismissBigGoal(rt, rec) {
  rt.goalBanner = null;
  if (rt.bigGoal) rt.bigGoal = null;
  if (rt.bigGoalActive === true) rt.bigGoalActive = false;
  rt.cflUiBridge?.syncGoalBanner?.({ active: false });
  try { rt.session?.resolveBigGoal?.(); } catch { /* expected: resolver refusal still clears the banner */ }
  rt.eventLog?.push?.('bigoal:close');
  return rt.frozenPlay({
    status: 'release', seq: rec.seq, handled: true, verb: 'biggoal-close',
    panel: 'AllTouch', via: 'Form27BigGoal',
  });
}

function rop5PlayHandleOverlayRelease(rt, rec) {
  const x = rec?.x;
  const y = rec?.y;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const waits = rt.session?.waits?.() ?? [];
  if (waits.includes('mono') && rop5PlayRectContains(rop5TalkButtonRect('skip', rt.surface), x, y)) {
    rt.downPoint = null;
    rt.fieldDrag = null;
    return rop5PlayDismissMono(rt, rec);
  }
  if (waits.includes('mapname') && rt.mapNameState?.active === true) {
    rt.downPoint = null;
    rt.fieldDrag = null;
    return rop5PlayDismissMapName(rt, rec);
  }
  if (waits.includes('bigoal') && rop5PlayHudBigGoalActive(rt)) {
    rt.downPoint = null;
    rt.fieldDrag = null;
    return rop5PlayDismissBigGoal(rt, rec);
  }
  return null;
}

function rop5PlayHandleTouchRelease(rt, rec) {
const x = rec.x;
const y = rec.y;
const wasDown = rt.downPoint;
rt.downPoint = null;
    const montageHit = rop5PlayHandleReleaseMontage(rt, rec, x, y, wasDown);
    if (montageHit) return montageHit;
    const ownerHit = rop5PlayHandleReleaseOwners(rt, rec, x, y, wasDown);
    if (ownerHit) return ownerHit;
    const overlayHit = rop5PlayHandleOverlayRelease(rt, rec);
    if (overlayHit) return overlayHit;
    const sessionHit = rop5PlayHandleReleaseSession(rt, rec, x, y, wasDown);
    if (sessionHit) return sessionHit;
{ const h = rt.hudControlTouch(rec, 'release'); if (h) return h; }
{ const fd = rt.fieldDragRelease(rec, x, y); if (fd) return fd; }
{ const tp = rt.rop5HandleTalkPanelsRelease({ printForm: rt.printFormOf(), surface: rt.surface, x, y, wasDown, rec, talkPanel: rt.talkPanel, hide: rt.talkButtonsHidden() }); if (tp) return tp; }
if (!rt.rectHit(rt.ROP5_PLAY_TALK_RECT, x, y)) {
      return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: false, where: 'outside-talk' });
    }
if (!wasDown || !rt.rectHit(rt.ROP5_PLAY_TALK_RECT, wasDown.x, wasDown.y)) {
      return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: false, where: 'talk-not-pressed-inside' });
    }
const k = rt.keyProcPrint();
if (k.handled === false) return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: false, where: k.where });
return rt.frozenPlay({ status: 'release', seq: rec.seq, verb: k.verb });
  }

function rop5PlayHandleReleaseMontage(rt, rec, x, y, wasDown) {
if (rt.montage && rt.session?.waits?.().includes('minigame-montage')) {
      const ctl = roP5MontageControlAt(rt.montage, x, y, rt.surface.width, rt.surface.height);
      const downCtl = wasDown
        ? roP5MontageControlAt(rt.montage, wasDown.x, wasDown.y, rt.surface.width, rt.surface.height)
        : null;
      if (!ctl || !downCtl || ctl.id !== downCtl.id) {
        rt.montage = roP5MontagePress(rt.montage, null); // type4: idle
        return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, where: 'montage' });
      }
      const acted = roP5MontageAction(rt.montage, { ...ctl.action, patchPolicy: rt.playPatchPolicy });
      rt.montage = roP5MontagePress(acted.state, null); // type3: idle + act
      for (const id of acted.sounds) {
        try {
          rt.audio.playUiSound?.(id); // PlayUISoundFx @0x10f758
        } catch { /* expected: best-effort boundary failure is ignored here */ }
      }
      return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: `montage:${ctl.id}` });
    }
    return null;
  }

function rop5PlayHandleReleaseOwners(rt, rec, x, y, wasDown) {
if (rt.router?.stackOf && rt.router.stackOf().length > 0 && !rt.vmScreenYieldsTouch()) {
      return rt.routerHandles(rec);
    }
if (rt.jigsowLive() && rt.jigsowGeom?.cancel
      && rt.rectHit(rt.jigsowGeom.cancel, x, y) && wasDown
      && rt.rectHit(rt.jigsowGeom.cancel, wasDown.x, wasDown.y)) {
      // CancelBtn ACT3 @0x163666 (release-inside, the ACT @0x1a067e rule):
      // arms the cancel id and starts the exit fade (controller gate:
      // INTRO/PLAYING only — ChangeState(1) disables the button).
      rt.jigsowInputs.length = 0;
      cancelRoP5Jigsow(rt.jigsow);
      return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'jigsow-cancel' });
    }
if (rt.jigsowLive()) { // __Update release leg @0x163844 (snap-or-stay)
      queueJigsowPoint(rt, 'release', x, y);
      return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'jigsow-release' });
    }
if (rt.dialMachine && rt.session?.waits?.().includes('minigame-dial-lock')) {
      rt.dialMachine.cancelPressed = false;
      if (rt.dialCancelRect && rt.rectHit(rt.dialCancelRect, x, y)
        && wasDown && rt.rectHit(rt.dialCancelRect, wasDown.x, wasDown.y)) {
        rt.dialPointer.cancel = true;
        return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'dial-cancel' });
      }
      rt.dialPointer.up = true;
      return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'dial-release' });
    }
    return null;
  }

function rop5PlayChoiceBacklogTouch(rt, rec) {
  if (!rt.choiceOpen || !rt.choiceState) return null;
  // Native `_pnlInfoBut` rect (Form 18 reg 62 / Form 19 reg 80) via dialogue.js.
  if (!rop5PlayRectContains(rop5ChoiceInfoRect(rt.choiceState.mode), rec.x, rec.y)) return null;
  const opened = typeof rt.backlogOpen === 'function' ? rt.backlogOpen('choice') : false;
  return rt.frozenPlay({
    status: 'release', seq: rec.seq, handled: true, verb: 'choice-backlog',
    panel: 'backlog', opened,
    backlog: typeof rt.backlogSummary === 'function' ? rt.backlogSummary() : null,
  });
}

function rop5PlayHandleReleaseSession(rt, rec, x, y, wasDown) {
if (rt.choiceOpen && rt.choiceState) {
      const backlogHit = rop5PlayChoiceBacklogTouch(rt, rec);
      if (backlogHit) return backlogHit;
      rt.choicePressedIdx = -1;
      return rt.rop5HandleChoiceRelease(rt.choiceState, x, y, wasDown, rec.seq, {
        playUiSound: (sound) => rt.audio.playUiSound(sound),
        answerChoice: (idx) => rt.session.answerChoice(idx),
      });
    }
if (rt.qteEngine.state !== -1 && rt.session?.waits?.().includes('qte')) {
      return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'qte-press' });
    }
if (rt.minigameMounted && rt.session?.waits?.().some((wk) => wk.startsWith('minigame-'))) {
      rt.minigamePress = [x, y];
      return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'minigame-press' });
    }
if (rt.keypadMachine && rt.session?.waits?.().includes('minigame-keypad')) {
      const surf = roP5KeypadSurface(rt.keypadMachine, { width: rt.surface.width, height: rt.surface.height });
      const key = hitTestRoP5Keypad(surf, x, y);
      const downKey = wasDown ? hitTestRoP5Keypad(surf, wasDown.x, wasDown.y) : null;
      if (key !== null && key === downKey) {
        rt.keypadQueue.push(key); // arrival order preserved (never overwritten)
        return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'keypad-press', key });
      }
      if (downKey !== null) pressRoP5Keypad(rt.keypadMachine, downKey, 4); // release-out hides the overlay
      return rt.frozenPlay({ status: 'release', seq: rec.seq, handled: true, where: 'keypad-no-key' });
    }
    return null;
  }

export function rop5PlayHandleTouch(rt, rec) {
    const gateHit = rop5PlayHandleTouchGate(rt, rec);
    if (gateHit) return gateHit;
    const gateBHit = rop5PlayHandleTouchGateB(rt, rec);
    if (gateBHit) return gateBHit;
    const gateCHit = rop5PlayHandleTouchGateC(rt, rec);
    if (gateCHit) return gateCHit;
    if (rec.phase === 'moved') return rop5PlayHandleTouchMoved(rt, rec);
    if (rec.phase === 'press') return rop5PlayHandleTouchPress(rt, rec);
    return rop5PlayHandleTouchRelease(rt, rec);
  }

export function rop5BindPlayInput(rt) {
  rt.fieldTouchLive = rop5PlayFieldTouchLive.bind(null, rt);
  rt.fieldDragBegin = rop5PlayFieldDragBegin.bind(null, rt);
  rt.fieldDragMoved = rop5PlayFieldDragMoved.bind(null, rt);
  rt.fieldDragRelease = rop5PlayFieldDragRelease.bind(null, rt);
  rt.fieldTouch = rop5PlayFieldTouch.bind(null, rt);
  rt.autoMarkCfg = rop5PlayAutoMarkCfg.bind(null, rt);
  rt.setAutoModeSpr = rop5PlaySetAutoModeSpr.bind(null, rt);
  rt.setAutoMode = rop5PlaySetAutoMode.bind(null, rt);
  rt.autoMarkFx = rop5PlayAutoMarkFx.bind(null, rt);
  rt.dismissPopup = rop5PlayDismissPopup.bind(null, rt);
  rt.closeAcquisitionPopup = rop5PlayCloseAcquisitionPopup.bind(null, rt);
  rt.keyProcPrint = rop5PlayKeyProcPrint.bind(null, rt);
  rt.talkCornerAt = rop5PlayTalkCornerAt.bind(null, rt);
  rt.trackTalkPress = rop5PlayTrackTalkPress.bind(null, rt);
  rt.openInGameMenu = rop5PlayOpenInGameMenu.bind(null, rt);
  rt.openInvenDrawer = rop5PlayOpenInvenDrawer.bind(null, rt);
  rt.closeInvenDrawer = rop5PlayCloseInvenDrawer.bind(null, rt);
  rt.invenTouch = rop5PlayInvenTouch.bind(null, rt);
  rt.hudSync = rop5PlayHudSync.bind(null, rt);
  rt.hudMenuButLive = rop5PlayHudMenuButLive.bind(null, rt);
  rt.hudTutoAvailable = rop5PlayHudTutoAvailable.bind(null, rt);
  rt.activeHudForm = rop5PlayActiveHudForm.bind(null, rt);
  rt.hudLiveProps = rop5PlayHudLiveProps.bind(null, rt);
  rt.hudControlTouch = rop5PlayHudControlTouch.bind(null, rt);
  rt.hudBridgeState = rop5PlayHudBridgeState.bind(null, rt);
  rt.hudFx = rop5PlayHudFx.bind(null, rt);
  rt.voiceMarkState = rop5PlayVoiceMarkState.bind(null, rt);
  rt.voiceMarkFx = rop5PlayVoiceMarkFx.bind(null, rt);
  rt.backlogExists = rop5PlayBacklogExists.bind(null, rt);
  rt.backlogAudio = rop5PlayBacklogAudio.bind(null, rt);
  rt.backlogOpen = rop5PlayBacklogOpen.bind(null, rt);
  rt.backlogTouch = rop5PlayBacklogTouch.bind(null, rt);
  rt.backlogClose = rop5PlayBacklogClose.bind(null, rt);
  rt.backlogStep = rop5PlayBacklogStep.bind(null, rt);
  rt.backlogPaint = rop5PlayBacklogPaint.bind(null, rt);
  rt.backlogSummary = rop5PlayBacklogSummary.bind(null, rt);
  rt.procAutoMode = rop5PlayProcAutoMode.bind(null, rt);
  rt.staffTouch = rop5PlayStaffTouch.bind(null, rt);
  rt.handlePlayCancelledTouch = rop5PlayHandlePlayCancelledTouch.bind(null, rt);
  rt.handleScratchTouch = rop5PlayHandleScratchTouch.bind(null, rt);
  rt.handleRollTouch = rop5PlayHandleRollTouch.bind(null, rt);
  rt.handleMovedOwned = rop5PlayHandleMovedOwned.bind(null, rt);
  rt.handleTouch = rop5PlayHandleTouch.bind(null, rt);
}
