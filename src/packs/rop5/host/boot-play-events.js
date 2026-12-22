// RoP5 play loop helpers extracted from host/boot.js (P5-G22 complexity refactor):
// each function receives the shared mutable rt context of one loop instance;
// cross-helper calls go through rt.<name> bindings installed by the binder below.
import { getRoP5Text, getRoP5SubsClue, getRoP5SubsAns, getRoP5InsightStr, getRoP5InsightRightIdx } from '../core/tables.js';
import { createRoP5Choice } from '../ui/dialogue.js';
import { popupSet39Text } from '../ui/screens.js';
import { roP5SubsClueImageSet } from '../ui/inquiry.js';
import { rop5BeginSubfield, rop5EndSubfield } from './boot-play-subfield.js';
import { roP5SetCutIn, createRoP5CutIn, roP5SetCloseup } from '../render/cutin.js';
import { roP5InquirySetAnswers, roP5InquiryClose, roP5InquiryDamage, roP5InquiryGaugePreview, roP5InquiryAnsRecord, createRoP5Inquiry, createRoP5SubsView, roP5SubsSetQuestion, roP5SubsAnswer, roP5SubsReveal, roP5SubsRevealCount, roP5InsightAnswerKey, roP5SubsDamage, roP5SubsSetEndSucMot, rop5SubsChangeFilmMot, roP5InsightContinue, ROP5_INSIGHT_NATIVE } from '../ui/inquiry.js';
import { rop5InfoPopupContent, rop5ItemPopupContent } from '../ui/item-info-popup.js';
import { roP5AcquisitionScreenOf } from '../ui/router.js';
import { createRoP5Staff, startRoP5Staff } from '../render/staff.js';
import { applyRoP5BgEffectEvent, rop5ApplyAutoObjSetting, roP5FieldSetShake, rop5FieldCameraFocusTarget, rop5FieldCameraMove, rop5FieldCameraJump, rop5FieldCameraSetZoom, roP5FieldObjectIndex, rop5RecordAutoObjState, rop5FieldSetObjMove, rop5FieldSetScrollLock } from '../render/field.js';
import { createRop5CameraSpotlight, rop5CameraSpotlightOff, rop5CameraSpotlightOn } from '../core/field-state.js';
import { roP5QteExit } from '../core/minigames/qte-engine.js';
import { rop5MinigameForOp, mountRoP5MinigameController, roP5FightArt, roP5FightStep, setRoP5FightSpr, createRoP5DeadScreen, setRoP5DeadScreen } from '../core/minigames/minigame.js';
import { createRoP5Montage } from '../core/minigames/montage.js';
import { createRoP5LockPick } from '../core/minigames/lockpick.js';
import { createRoP5Scratch, roP5ScratchRowFromTables } from '../core/minigames/scratch.js';
import { createRoP5Keypad } from '../core/minigames/keypad.js';
import { createRoP5RollNumberLock } from '../core/minigames/roll.js';
import { createRoP5DialLock } from '../core/minigames/dial.js';
import { ROP5_NETCBS, answerRoP5Net, findRoP5Net } from '../core/net.js';

function rop5EventS16(v) {
  return ((Number(v) & 0xffff) ^ 0x8000) - 0x8000;
}

// ---- events (the only script->host channel, J-vm §6) ----
  // [p5-S04] P5-C05 / [p5-S05] A-03: SET_23 column strings for an insight row.
  // GetSpInsightStr @0x18d727 stores the row in [form+0x38e]/[0x390] @0x17cde4;
  // GetExcelDataCnt @0x17ca50 mounts exactly the columns whose signed marker
  // (GetSpInsightRightIdx @0x18d6ae, sxtb @0x18d722) is >= 0. [p5-S06] P5-C27:
  // the shipped counts are 3/4/5 with the marks a contiguous prefix (never 6;
  // col 5 is always -1), so the displayed index == the native column index and
  // the cursor compare (@0x17d900) stays valid.
export function rop5PlayInsightCols(rt, row) {
    const out = [];
    for (let c = 0; c < 6; c += 1) {
      if (getRoP5InsightRightIdx(rt.tables, row, c) < 0) break; // sxtb marker -1 ends the row
      const s = getRoP5InsightStr(rt.tables, row, c);
      if (typeof s === 'string') out.push(s);
    }
    return out;
  }

export function rop5PlayApplySelectAnswerEvent(rt, e) {
    // RunSelectEvent @0x140520 -> SetSwitchSelectCur @0x14054a (GS+0x257ce m4 & GS+0x2588a k10)
    // -> RunEventScript CODE 0x150ea4: branch ([0x114+sel*4] or default [0xfc]) + defOffset
    // (@0x150f0e `ldr r3,[r4,#0x20]; adds r5,r5,r3`) fired through FireScript (@0x150f14 -> 0x10a295).
    // [p5-S01] P5-C18: RunSelectEvent passes b3=0 (@0x14056a-70) — ALWAYS add [0x20]; the +0x24 write
    // lock is never consulted on this path.
    if (rt.choiceState && Number.isInteger(rt.choiceState.kind) && Number.isInteger(e.index) && e.index >= 0) {
      rt.gameSwitch.setSwitchSelectCur(rt.choiceState.kind, e.index, 1, rt.choiceState.mode === 1 ? 3 : 2);
    }
    const branch = Number.isInteger(e.value) && e.value + 1 !== 0
      ? e.value
      : (rt.choiceState?.defaultBranch ?? -1);
    rt.choiceOpen = false;
    rt.choiceState = null;
    rt.selectDraft = null;
    if (Number.isInteger(branch) && branch + 1 !== 0) rt.session.runEventScript(branch, false);
  }

export function rop5PlayApplyCameraEvent(rt, e) { // [P5-G01] op90/91 spotlight + receipt (never cancels an op89 zoom pan)
    const focus = rt.fieldView ? rt.rop5CameraFocusPoint(rt.fieldView, e) : null;
    if (!rt.cameraSpotlight) rt.cameraSpotlight = createRop5CameraSpotlight();
    const frames = Math.max(1, e.frames ?? e.speed ?? 1);
    if (e.on === false) {
      rt.cameraSpotlight = rop5CameraSpotlightOff(rt.cameraSpotlight, { frames });
    } else {
      rt.cameraSpotlight = rop5CameraSpotlightOn(rt.cameraSpotlight, {
        target: e.targetUid ?? e.target,
        big: Boolean(e.big),
        frames,
        speed: frames,
      });
    }
    rt.cameraState = rt.rop5CameraVisualState(e, rt.fieldView ? 'field' : 'unmounted', focus);
  }

export function rop5PlayApplyWorldMapEvent(rt, e) { // [P5-G06] op77 -> form 35 mount
    const model = rt.rop5BuildWorldMapModel(rt.tables, e.map, {
      curMap: rt.session?.mapState?.().cur ?? -1,
      fieldMap: rt.fieldMap,
      chapter: rt.chapter,
      cleared: rt.serverData.clearedChapters(),
    });
    const opened = model ? rt.router?.vmOpen?.('worldmap', model) : null;
    if (opened?.opened) {
      rt.worldMapPark = { map: e.map };
      rt.eventLog.push(`worldmap-open:map${e.map}`);
    } else {
      rt.worldMapPark = null;
      rt.eventLog.push(`worldmap-unmounted:map${e.map}:${opened?.refusal ?? 'no-model'}`);
    }
  }

export function rop5PlayApplyEvent(rt, e) {
  if (e.op >= 113 && e.op <= 115) rt.itemChangeBlock = e.block;
  rt.eventLog.push(`${e.op}:${e.k}`);
  const handler = ROP5_PLAY_EVENT_HANDLERS[e.k];
  if (handler) return handler(rt, e);
  rt.applySceneMediaEvent(e);
}

const ROP5_PLAY_EVENT_HANDLERS = {
  "print": rop5PlayEventCasePrint,
  "print-window": rop5PlayEventCasePrintWindow,
  "select-start": rop5PlayEventCaseSelectStart,
  "select-q": rop5PlayEventCaseSelectQ,
  "select-a": rop5PlayEventCaseSelectA,
  "select-show": rop5PlayEventCaseSelectShow,
  "select-answer": rop5PlayEventCaseSelectAnswer,
  "select-timeout": rop5PlayEventCaseSelectTimeout,
  "sound": rop5PlayEventCaseSound,
  "effsprite": rop5PlayEventCaseEffsprite,
  "effsprite-del": rop5PlayEventCaseEffspriteDel,
  "loading-view": rop5PlayEventCaseLoadingView,
  "def-offset": rop5PlayEventCaseDefOffset,
  "save-data": rop5PlayEventCaseSaveData,
  "load-data": rop5PlayEventCaseLoadData,
  "network": rop5PlayEventCaseNetwork,
  "chapter-clear": rop5PlayEventCaseChapterClear,
  "goal-net": rop5PlayEventCaseGoalNet,
  "load-next-map": rop5PlayEventCaseLoadNextMap,
  "popup": rop5PlayEventCasePopup,
  "extra-popup": rop5PlayEventCaseExtraPopup,
  "coll-gain-stalled": rop5PlayEventCaseCollGainStalled,
  "popup-char": rop5PlayEventCasePopupChar,
  "menu-lock": rop5PlayEventCaseMenuLock,
  "fadestate": rop5PlayEventCaseFadestate,
  "field-shake": rop5PlayEventCaseFieldShake,
  "field": rop5PlayEventCaseField,
  "subfield": rop5PlayEventCaseSubfield,
  "tutorial": rop5PlayEventCaseTutorial,
  "scene": rop5PlayEventCaseScene,
  "fixeffspr": rop5PlayEventCaseFixEff,
  "camera": rop5PlayEventCaseCamera,
  "cam-focus": rop5PlayEventCaseCamera,
  "bgeffect": rop5PlayEventCaseBgeffect,
  "goal": rop5PlayEventCaseGoal,
  "cutin": rop5PlayEventCaseCutin,
  "closeup": rop5PlayEventCaseCloseup,
  "obj-move": rop5PlayEventCaseObjMove,
  "sprite-pre": rop5PlayEventCaseSpritePre,
  "flashlight": rop5PlayEventCaseFlashlight,
  "qte": rop5PlayEventCaseQte,
  "minigame": rop5PlayEventCaseMinigame,
  "popup-timeup": rop5PlayEventCasePopupTimeup,
  "gameover-retry": rop5PlayEventCaseGameoverRetry,
  "inq-open": rop5PlayEventCaseInqOpen,
  "inq-ans": rop5PlayEventCaseInqAns,
  "inquiry-close": rop5PlayEventCaseInquiryClose,
  "inq-damage": rop5PlayEventCaseInqDamage,
  "inq-gauge": rop5PlayEventCaseInqGauge,
  "clue": rop5PlayEventCaseClue,
  "clue-get": rop5PlayEventCaseClue,
  "subs-damage": rop5PlayEventCaseSubsDamage,
  "subs-end": rop5PlayEventCaseSubsEnd,
  "subs-start": rop5PlayEventCaseSubsStart,
  "subs-question": rop5PlayEventCaseSubsQuestion,
  "subs-film-mot": rop5PlayEventCaseSubsFilmMot,
  "insight-start": rop5PlayEventCaseInsightStart,
  "insight-continue": rop5PlayEventCaseInsightContinue,
  "fight-start": rop5PlayEventCaseFightStart,
  "fight": rop5PlayEventCaseFight,
  "fight-exit": rop5PlayEventCaseFightExit,
  "staff-start": rop5PlayEventCaseStaffStart,
  "deadscreen": rop5PlayEventCaseDeadscreen,
  "timer": rop5PlayEventCaseTimer,
  "timer-expire": rop5PlayEventCaseTimerExpire,
  "timer-checkpoint": rop5PlayEventCaseTimerCheckpoint,
};

function rop5PlayEventCasePrint(rt, e) {
rt.mountLine(e);
        return;
}

function rop5PlayEventCasePrintWindow(rt, e) {
rt.setAutoMode(rt.autoMode, false); // SetAutoMode([0xa],0) @0x14751e
        // vm-session op69 always emits show:0 (ShowPrintWindow(0, closeType):
        // op69(1) HIDES); the box model below is the closing-box park (ticks 0
        // holds one drawn frame in resolveSimplePark), and the next print
        // event reopens the window in mountLine.
        rt.printWindow = e.show ? 1 : 0;
        rt.printBox = rt.rop5PrintBoxModel(true, rt.surface);
        if (!rt.printWindow) rt.print = null; // hide path clears [0x2c] (ShowPrintWindow @0x1472cc)
        return;
}

function rop5PlaySyncChoiceQuestion(rt, question) {
  rt.choiceAnimTick = 0;
  if (!rt.choiceState || typeof rt.choiceState !== 'object') return;
  const next = question ?? null;
  if (Object.isFrozen(rt.choiceState)) rt.choiceState = { ...rt.choiceState, question: next };
  else rt.choiceState.question = next;
}

function rop5PlayEventCaseSelectStart(rt, e) {
  rt.selectDraft = {
    kind: e.a, mode: e.b, timerSec: e.c, default: e.d, a5: e.e,
    q: null, answers: [],
  };
  rop5PlaySyncChoiceQuestion(rt, rt.selectDraft.q);
  rt.choiceOpen = false;
  rt.choiceState = null;
  rt.choicePressedIdx = -1;
  rt.printWindow = 0;
  rt.print = null;
  return;
}

function rop5PlayEventCaseSelectQ(rt, e) {
  if (rt.selectDraft) rt.selectDraft.q = e.text;
  rop5PlaySyncChoiceQuestion(rt, rt.selectDraft?.q ?? e.text);
  return;
}

function rop5PlayEventCaseSelectA(rt, e) {
if (rt.selectDraft) rt.selectDraft.answers.push({ text: e.text, branch: e.value });
        return;
}

function rop5PlayEventCaseSelectShow(rt, _e) {
  rt.choiceState = createRoP5Choice({
    kind: rt.selectDraft?.kind,
    mode: rt.selectDraft?.mode,
    timerSec: rt.selectDraft?.timerSec,
    defaultBranch: rt.selectDraft?.default,
    a5: rt.selectDraft?.a5,
    question: rt.selectDraft?.q,
    answers: (rt.selectDraft?.answers ?? []).map((a) => ({ text: a.text, branch: a.branch })),
  });
  rt.choiceOpen = true;
  rt.choiceAnimTick = 0;
  return;
}

function rop5PlayEventCaseSelectAnswer(rt, e) {
rt.applySelectAnswerEvent(e);
        return;
}

function rop5PlayEventCaseSelectTimeout(rt, e) {
{
        // [p5-S02] P5-C01: the SAME RunSelectEvent @0x140520 with sel = -1
        // (ETimerDraw @0x14027c -> SetCloseMot @0x14495c -> SetSelectDead(-1)
        // -> RunSelectEvent): default branch [0xfc] fired with b3=0 (ADD
        // [0x20], @0x14056a-70). -1 skips the fire (RunEventScript @0x150ef6)
        // and only the release stands. The VM verb already released the
        // op105 wait; this leg only fires, guarded like the QTE/game-over
        // fire legs so an unloadable band target becomes the caller's named
        // `rop5-play-event:` refusal, never a throw out of frame().
        const branch = Number.isInteger(e.branch) ? e.branch : -1;
        rt.choiceOpen = false;
        rt.choiceState = null;
        rt.choicePressedIdx = -1;
        rt.selectDraft = null;
        if (branch + 1 !== 0) rt.session.runEventScript(branch, false);
        return;
      }
}

function rop5PlayEventCaseSound(rt, e) {
if (e.audio) {
          rt.audio.playAudioEvent(e.audio, { patchPolicy: rt.playPatchPolicy });
          rt.audioLog.push(`${e.audio.k}:${e.audio.bus}:${e.audio.ch ?? ''}:${e.audio.id ?? ''}`);
        } else {
          rt.audioLog.push(`skip:${e.op}`); // engine-skipped (op65 voice -1 / suppressed @0x110d32)
        }
        return;
}

function rop5PlayEventCaseEffsprite(rt, e) {
  if (e.op === 189) rt.rop5SetEffSlot(rt.effState, e, rt.tables, rt.surface, rt.mount);
  else if (e.op === 190) rt.rop5ChangeEffSlot(rt.effState, e, rt.mount);
  return;
}

function rop5PlayEventCaseEffspriteDel(rt, e) {
rt.rop5DeleteEffSlots(rt.effState, e);
        return;
}

function rop5PlayEventCaseLoadingView(rt, e) {
rt.loadingGuard = e.show ? 1 : 0;
        return;
}

function rop5PlayEventCaseDefOffset(_rt, _e) {
return;
}

function rop5PlayEventCaseSaveData(rt, e) {
if (!e.applied) rt.doSave({ via: `op${e.op}`, saveType: e.saveType ?? e.mode, arg: e.arg ?? 0 });
        return;
}

function rop5PlayEventCaseLoadData(rt, e) {
if (!e.applied) rt.loadDataType(e.loadType, e.arg ?? 0, { via: `op${e.op}` });
        return;
}

function rop5PlayEventCaseNetwork(rt, e) {
rt.answerNetwork(e);
        return;
}

function rop5PlayEventCaseChapterClear(rt, e) {
rt.applyChapterClear(e);
        return;
}

function rop5PlayEventCaseGoalNet(rt, e) {
{
        // op238 @0x113452 mode 2 (Q-progress §3): the case clears `[eng+0x36d]`
        // (@0x1134fe) then the StartNetwork leg (@0x183dac) re-arms it. Offline
        // the host owns that leg, so THIS loop restores the flag the same way
        // the chapter-clear release does (resolveNet = [0x36d]=1): the op238
        // poll (@0x11043c `!bigoal && netFlag`, tbh 01c6) then clears on the
        // next tick. Without this the `bigoal` park never lifts — the exact
        // stall the first boot-loop 3012/3015 walks hit (P5-Y).
        if (Number.isInteger(e?.idx)) rop5PlayPushSmallGoalToast(rt, e.idx, true);
        if (e?.op === 238 && rt.goalBanner?.kind === 'big') {
          rt.goalBanner = { ...rt.goalBanner, achieved: true };
        }
        rt.netLog.push('goal-net:offline');
        rt.session.resolveNet();
        return;
      }
}

function rop5PlayEventCaseLoadNextMap(_rt, _e) {
return;
}

function rop5PlayEventCasePopup(rt, e) {
{
        // [p5-C12] SetShowPopup(kind, id) @0x1461dc:
        // - kind 0 (op113): form 28 (`popupItem`) via SetItemIdx(id) @0x145ed4 -> SetLive;
        // - kinds 1..4 (op109..112): form 29 (`popupInfo`) via SetInfoIdx(kind, id) @0x143ce8 -> SetLive;
        // - PlayUISoundFx(0) @0x1462b4 after SetLive @0x14629a and [ev+0xcf]=1 @0x1462a6.
        if (e.shown) {
          rt.setAutoMode(rt.autoMode, false); // SetAutoMode([0xa],0) @0x1462a8 (SetShowPopup)
          const screen = roP5AcquisitionScreenOf(e.kind);
          const content = e.kind === 0
            ? rop5ItemPopupContent(rt.tables, e.popupId)
            : rop5InfoPopupContent(rt.tables, e.kind - 1, e.popupId);
          const opened = screen ? rt.router?.vmOpen?.(screen, { ...content }) : null;
          if (opened?.opened) {
            rt.popupPark = { kind: e.kind, op: e.op, id: e.popupId, screen };
            rt.eventLog.push(`popup-open:${e.kind}:id${e.popupId}${content.refusals.length ? `:${content.refusals[0]}` : ''}`);
            try { rt.audio.playUiSound(0); } catch { /* expected: PlayUISoundFx(0) @0x1462b4 best-effort */ }
          } else {
            rt.refuse(`rop5-play-wait-unported:popup(op${e.op}:id${e.popupId})${opened?.refusal ? `:${opened.refusal}` : ''}`);
          }
        }
        return;
      }
}

function rop5PlayEventCaseExtraPopup(rt, e) {
try { rt.audio.playUiSound(e.sound); } catch { /* expected: PlayUISoundFx @0x11c120 best-effort */ }
        if (!rt.extraPop.add(e.kind, e.idx, rt.extraPopCB)) rt.refuse(`rop5-play-extrapop-unqueued:${e.kind}:${e.idx}`); // 2c.3
        rt.eventLog.push(`extra-popup:${e.kind}:${e.idx}`);
        return;
}

function rop5PlayEventCaseCollGainStalled(rt, e) {
rt.collStall = { kind: e.collKind, idx: e.idx };
        return;
}

function rop5PlayEventCaseMenuLock(rt, e) { // op116 SetSwitchExtraMenuLock(idx, 1) @0x111866
  rt.gameSwitch?.setSwitchExtraMenuLock?.(e.v, 1);
  return;
}

function rop5PlayEventCasePopupChar(rt, e) {
{
        rt.gameSwitch?.setSwitchPassChar?.(e.id, e.flag); // SetSwitchPassChar tail @0x112c84 (unconditional)
        if (!e.shown) return;
        const c = rop5InfoPopupContent(rt.tables, 4, e.id); // page 4 = kind 5 (SetInfoIdx [0xd4]=kind-1 @0x143cfc)
        const opened = rt.router?.vmOpen?.('popupChar', { ...c });
        if (opened?.opened) {
          rt.popupPark = { kind: 5, op: e.op, id: e.id, screen: 'popupChar' };
          rt.eventLog.push(`popup-char-open:id${e.id}${c.refusals.length ? `:${c.refusals[0]}` : ''}`);
          try { rt.audio.playUiSound(0); } catch { /* expected: PlayUISoundFx(0) @0x1462b4 best-effort */ }
        } else {
          rt.refuse(`rop5-play-wait-unported:popup-char(op204:id${e.id})${opened?.refusal ? `:${opened.refusal}` : ''}`);
        }
        return;
      }
}

function rop5PlayEventCaseFadestate(_rt, _e) {
return;
}

function rop5PlayEventCaseFieldShake(rt, e) {
if (rt.fieldView) { rt.fieldView = roP5FieldSetShake(rt.fieldView, e.on, e.amp); return; }
        rt.withheld.push({ k: 'field-shake', on: e.on, amp: e.amp, name: 'rop5-play-surface-unmounted:camera' });
        return;
}

function rop5PlayEventCaseCamera(rt, e) {
rt.applyCameraEvent(e);
        return;
}

function rop5PlayEventCaseField(rt, e) {
rt.applyFieldEvent(e);
        return;
}

function rop5PlayEventCaseSubfield(rt, e) {
rt.applySubfieldEvent(e);
        return;
}

function rop5TutorialIconDataIdx(rt, e, tutorialId) {
  if (Number.isInteger(e?.sprite?.dataIdx)) return e.sprite.dataIdx;
  if (Number.isInteger(e?.dataIdx)) return e.dataIdx;
  const entry = Number.isInteger(tutorialId)
    ? (rt.tables?.tutorialIcons?.[tutorialId] ?? rt.tables?.tutorial?.[tutorialId] ?? null)
    : null;
  if (Number.isInteger(entry?.dataIdx)) return entry.dataIdx;
  if (Number.isInteger(entry)) return entry;
  return Number.isInteger(tutorialId) && tutorialId >= 0 ? tutorialId : 0;
}

function rop5PlayApplyScrollLockEvent(rt, e) {
  const args = Array.isArray(e.args) ? e.args : [];
  const mode = Number.isFinite(args[0]) ? args[0] | 0 : (e.locked ? 1 : 0);
  const halfW = Number.isFinite(args[1]) ? args[1] : 0;
  const halfH = Number.isFinite(args[2]) ? args[2] : 0;
  rt.scrollLocked = mode !== 0;
  if (rt.fieldView) rt.fieldView = rop5FieldSetScrollLock(rt.fieldView, mode, halfW, halfH);
}

function rop5PlayApplyTutorialIconEvent(rt, e) {
  if (!e.enable) {
    rt.tutorialIcon = null;
    return;
  }
  const args = Array.isArray(e.args) ? e.args : [];
  const uid = args.length > 0 ? args[0] : (e.uid ?? e.tutorialId);
  const tutorialId = e.tutorialId ?? (args.length > 1 ? rop5EventS16(args[1]) : null);
  const dataIdx = rop5TutorialIconDataIdx(rt, e, tutorialId);
  const sprite = { setNo: 813, dataIdx, cutIdx: 0 };
  rt.mount?.requestSet?.(813);
  rt.tutorialIcon = {
    uid, targetUid: uid, tutorialId: tutorialId ?? null, enable: true,
    setNo: 813, dataIdx, sprite,
  };
}

function rop5PlayEventCaseTutorial(rt, e) {
  if (e.op === 254 || e.name === 'SetScrollLock') {
    rop5PlayApplyScrollLockEvent(rt, e);
    return;
  }
  if (e.op === 253 || e.name === 'EnableTutorialIcon') {
    rop5PlayApplyTutorialIconEvent(rt, e);
  }
}

function rop5PlayStoreHalfValue(e) {
  const args = Array.isArray(e.args) ? e.args : [];
  if (args.length > 1) return args[0] === 0 ? -1 : rop5EventS16(args[1]);
  if (Number.isFinite(e.value)) return rop5EventS16(e.value);
  return -1;
}

function rop5PlayEventCaseScene(rt, e) {
  if (e.op === 206 || e.name === 'StoreHalf28') {
    rt.dPass = rt.dPass ?? {};
    rt.dPass.gs28 = rop5PlayStoreHalfValue(e);
    return;
  }
  if (e.op === 207 || e.name === 'StoreHalf2A') {
    rt.dPass = rt.dPass ?? {};
    rt.dPass.gs2a = rop5PlayStoreHalfValue(e);
    return;
  }
  if (e.op === 257 || e.name === 'SetCurrentFieldObservable') {
    rt.fieldObservable = Boolean(e.observable);
  }
}

function rop5PlayEventCaseFixEff(rt, e) {
  rt.rop5ApplyFixedEff(rt.effState, e, rt.mount, rt.surface);
  return;
}

function rop5PlayEventCaseBgeffect(rt, e) {
rt.bgEffect = applyRoP5BgEffectEvent(rt.bgEffect, e);
rt.bgEffectParkTicks = 0;
        return;
}

const ROP5_SMALL_GOAL_TOAST_CAP = 5;

function rop5PlaySmallGoalText(rt, idx) {
  if (!Number.isInteger(idx) || idx < 0) return '';
  if (typeof rt.rop5GoalBannerModel === 'function') {
    const model = rt.rop5GoalBannerModel(rt.tables, { idx, kind: 'goal' });
    if (model && typeof model.text === 'string') return model.text;
  }
  const sheet = rt.tables?.sheets?.SET_08;
  if (!sheet?.rows || idx >= sheet.count) return '';
  try {
    const rows = sheet.rows;
    const dv = rows instanceof ArrayBuffer
      ? new DataView(rows)
      : new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    return getRoP5Text(rt.tables, 'pool', dv.getUint32(idx * sheet.stride, true));
  } catch { /* expected: an out-of-range SET_08 pool row stays blank */ return ''; }
}

function rop5SmallGoalLaneY(list) {
  const usedYs = new Set(list.map((it) => it?.y));
  for (let lane = 0; lane < ROP5_SMALL_GOAL_TOAST_CAP; lane += 1) {
    const y = 92 + lane * 44;
    if (!usedYs.has(y)) return y;
  }
  return 92 + (ROP5_SMALL_GOAL_TOAST_CAP - 1) * 44;
}

function rop5PlayPushSmallGoalToast(rt, idx, cleared = false, counter = -1) {
  if (!Number.isInteger(idx) || idx < 0) return null;
  let list = Array.isArray(rt.smallGoalToasts) ? rt.smallGoalToasts : [];
  if (!Array.isArray(rt.smallGoalToasts) || Object.isFrozen(rt.smallGoalToasts)) {
    list = [...list];
    rt.smallGoalToasts = list;
  }
  const width = Number.isFinite(rt.surface?.width) && rt.surface.width > 0 ? rt.surface.width : 960;
  const text = rop5PlaySmallGoalText(rt, idx);
  const boxW = Math.min(width - 40, Math.max(240, text.length * 22 + 72));
  while (list.length >= ROP5_SMALL_GOAL_TOAST_CAP) list.shift();
  const entry = {
    text,
    cleared: Boolean(cleared),
    checked: false,
    checkboxDataIdx: 6,
    counter: Number.isInteger(counter) ? counter : -1,
    state: 1,
    phase: 'slide',
    phaseTick: 0,
    tick: 0,
    boxW,
    targetX: Math.max(16, width - boxW),
    startX: width,
    x: width,
    y: rop5SmallGoalLaneY(list),
    alphaPct: 100,
  };
  list.push(entry);
  return entry;
}

function rop5PlaySmallGoalItem(value, index) {
  if (Number.isInteger(value)) return value >= 0 ? { idx: value, cleared: false } : null;
  if (!value || typeof value !== 'object') return null;
  const idx = [value.idx, value.goalIdx, value.goal, value.id, value[0], index]
    .find((v) => Number.isInteger(v));
  if (!Number.isInteger(idx) || idx < 0) return null;
  const rawState = Number.isInteger(value.state) ? value.state : null;
  const cleared = value.cleared === true || value.done === true
    || value.completed === true || rawState === 2;
  return { idx, cleared };
}

const ROP5_SMALL_GOAL_ACCESSORS = Object.freeze([
  'smallGoalStates', 'getSmallGoalStates', 'smallGoalSlots', 'getSmallGoalSlots',
  'smallGoals', 'getSmallGoals', 'getSwitchSmallGoals', 'getSwitchSmallGoalStates',
  'getSwitchGoalStates', 'goalStates', 'smallGoalStateMap',
]);

function rop5PlayAddSmallGoalSource(add, source) {
  if (source == null) return;
  if (Array.isArray(source)) { source.forEach((value, index) => add(value, index)); return; }
  if (source instanceof Set) { source.forEach((value) => add(value)); return; }
  if (source instanceof Map) {
    source.forEach((value, key) => {
      const idx = Number(key);
      add({ ...(value && typeof value === 'object' ? value : {}), idx }, idx);
    });
    return;
  }
  if (typeof source === 'object') {
    for (const [key, value] of Object.entries(source)) {
      const idx = Number(key);
      if (!Number.isInteger(idx)) continue;
      add(typeof value === 'object' && value !== null ? { ...value, idx } : { idx, state: value }, idx);
    }
  }
}

function rop5PlayShowAllGoalRecords(rt, e) { // op237 ShowAllLastSmallGoal records [idx, 0, -1] @0x11a4d8
  if (Array.isArray(e?.smallGoals)) return e.smallGoals;
  if (e?.op !== 237) return null;
  try {
    const recs = rt.gameSwitch?.showAllLastSmallGoal?.();
    return Array.isArray(recs) ? recs : null;
  } catch { /* expected: live switch showAll refusal leaves the scavenged list */ return null; }
}

function rop5PlayScavengeSmallGoalSources(rt, add) {
  for (const holder of [rt, rt.gameSwitch]) {
    for (const name of ROP5_SMALL_GOAL_ACCESSORS) {
      try {
        const raw = holder?.[name];
        rop5PlayAddSmallGoalSource(add, typeof raw === 'function' ? raw.call(holder) : raw);
      } catch { /* expected: optional small-goal accessor refusal skips the source */ }
    }
  }
}

function rop5PlaySmallGoalList(rt, e) {
  const out = [];
  const seen = new Set();
  const add = (value, index) => {
    const parsed = rop5PlaySmallGoalItem(value, index);
    if (!parsed || seen.has(parsed.idx)) return;
    seen.add(parsed.idx);
    out.push(parsed);
  };
  const showAll = rop5PlayShowAllGoalRecords(rt, e);
  if (showAll) {
    showAll.forEach((value, index) => add(value, index));
    if (out.length) return out;
  }
  if (Array.isArray(e?.args)) e.args.forEach((value, index) => add(value, index));
  if (Number.isInteger(e?.idx)) add(e.idx);
  if (Number.isInteger(rt.goalIdx)) add(rt.goalIdx);
  try { add(rt.gameSwitch?.getSwitchGoalIdx?.()); } catch { /* expected: fresh switch answers -1 */ }
  rop5PlayScavengeSmallGoalSources(rt, add);
  if (out.length === 0) {
    try {
      const scalars = rt.gameSwitch?.goalScalars?.();
      if (Array.isArray(scalars)) scalars.forEach((value, index) => add(value, index));
    } catch { /* expected: optional goal scalar read refusal leaves the toast empty */ }
  }
  return out;
}

function rop5PlayGoalResolveIdx(rt, e) {
  const argIdx = Array.isArray(e?.args) && Number.isInteger(e.args[0]) ? e.args[0] : null;
  let idx = Number.isInteger(e?.idx) ? e.idx : argIdx;
  if (idx === null) {
    try { idx = rt.gameSwitch?.getSwitchGoalIdx?.() ?? -1; } catch { idx = -1; }
  }
  return Number.isInteger(idx) ? idx : -1;
}

function rop5PlayGoalApplyIndex(rt, idx) {
  rt.goalIdx = idx;
  if (rt.hudState && typeof rt.hudState === 'object') rt.hudState.goalIdx = idx;
  rt.fieldHudState = { ...(rt.fieldHudState ?? {}), goalIdx: idx };
  if (rt.goalBanner?.kind !== 'big') rt.goalBanner = null;
}

function rop5PlayGoalShowSmall(rt, idx) {
  rop5PlayPushSmallGoalToast(rt, idx, false);
}

function rop5PlayGoalClearSmall(rt, idx) {
  rop5PlayPushSmallGoalToast(rt, idx, true);
}

function rop5PlayGoalShowBig(rt, e, prevGoalIdx) {
  const goals = rop5PlaySmallGoalList(rt, e);
  if (goals.length === 0 && prevGoalIdx >= 0) goals.push({ idx: prevGoalIdx, cleared: false });
  for (const goal of goals) {
    rop5PlayPushSmallGoalToast(rt, goal.idx, goal.cleared);
  }
  try { rt.audio?.playUiSound?.(173); } catch { /* expected: UI sound best-effort */ }
}

function rop5PlayEventCaseGoal(rt, e) {
  const prevGoalIdx = Number.isInteger(rt.goalIdx) ? rt.goalIdx : -1;
  const idx = rop5PlayGoalResolveIdx(rt, e);
  rop5PlayGoalApplyIndex(rt, idx);
  if (e?.op === 235) {
    rop5PlayGoalShowSmall(rt, idx);
    return;
  }
  if (e?.op === 238) {
    rop5PlayGoalClearSmall(rt, idx);
    return;
  }
  if (e?.op === 237 || e?.name === 'ShowAllLastSmallGoal' || e?.k === 'goal') {
    rop5PlayGoalShowBig(rt, e, prevGoalIdx);
  }
}

function rop5PlayPrefetchSet(rt, setNo) {
  if (Number.isInteger(setNo) && setNo >= 0) rt.mount?.requestSet?.(setNo);
}

function rop5PlayPrefetchSets(rt, sets) {
  for (const setNo of sets) rop5PlayPrefetchSet(rt, setNo);
}

function rop5PlayEventCaseCutin(rt, e) {
{ // op197..200 SetCutIn @0x1417c5: {style, char, side}
        const rec = roP5SetCutIn(rt.tables, {
          busy: !!(rt.cutin && !rt.cutin.torn),
          style: e.style,
          char: e.char,
          side: e.side,
        });
        // [p5-S14] P5-C70 F-06: the attack's second sprite draws read the anim one NextCut ahead.
        if (rec && !rec.slotTaken) {
          rop5PlayPrefetchSet(rt, rec.spriteSet);
          rt.mount?.requestImage?.(rec.art, 0);
          rt.mount?.requestImage?.(rec.art, 1);
          rt.cutin = createRoP5CutIn(rec, {
            cutData1: rt.mount ? rt.mount.cutData(rec.spriteSet, rec.img1) : null,
            cutData2: rt.mount ? rt.mount.cutData(rec.spriteSet, rec.img2) : null,
          });
        }
        else if (rec?.slotTaken) rt.cutin = { torn: true }; // busy-slot jam: done at once
        return;
      }
}

function rop5PlayEventCaseCloseup(rt, e) {
  const next = roP5SetCloseup(rt.tables, { show: e.show, id: e.id, model: rt.closeup });
  rt.closeup = next;
  rop5PlayPrefetchSet(rt, next?.baseSet);
  if (next?.show && Number.isInteger(next.art)) rt.mount?.requestImage?.(next.art, 0);
  rt.closeupPark = next?.active === true && !next?.torn;
}

function rop5PlayEventCaseFlashlight(_rt, _e) {
return;
}

function rop5PlayEventCaseQte(rt, _e) {
{
        // [p5-S13] the activation already ran INSIDE the op case (gs.qteActivate
        // -> render/rop5/qte-engine.js); this is the receipt. Every RunQTE_* /
        // AddQTE_MiniTab starter first runs SetDeadAllEventUiForm(-1) @0x1492f0
        // (bl @0x1494e0/@0x149528/@0x149574/@0x1495c4/@0x14960c/@0x149654/@0x1496a0): the router-mounted event-UI screens in the
        // dead list go — inquiry 31 + insight 22, the same two the minigame
        // leg closes (subs 34 is not in the list).
        if (rt.router?.vmClose) {
          rt.router.vmClose('inquiry');
          rt.router.vmClose('insight');
        }
        rop5PlayPrefetchSets(rt, ROP5_QTE_PREFETCH_SETS);
        for (const imgNo of ROP5_QTE_PREFETCH_IMAGES) rt.mount?.requestImage?.(70, imgNo);
        return;
      }
}

function rop5PlayMinigameMountEntry(rt, e) {
if (rt.router?.vmClose) {
          rt.router.vmClose('inquiry');
          rt.router.vmClose('insight');
        }
const entry = rop5MinigameForOp(e.op);
rt.minigameMounted = entry ? mountRoP5MinigameController(entry.game, e.params) : null;
if (!entry) {
          rt.minigameRefusal = `rop5-minigame-op-unmapped:${e.op}`;
        } else if (!rt.minigameMounted) {
          rt.minigameRefusal = 'rop5-minigame-controller-unbuilt';
        } else {
          rt.minigameRefusal = null;
        }
  return entry;
}

const ROP5_PLAY_MINIGAME_MOUNTERS = {
  "montage": rop5PlayMinigameMountMontage,
  "lockpick": rop5PlayMinigameMountLockpick,
  "jigsow": rop5PlayMinigameMountJigsow,
  "scratch": rop5PlayMinigameMountScratch,
  "keypad": rop5PlayMinigameMountKeypad,
  "roll_number_lock": rop5PlayMinigameMountRollNumberLock,
  "dial_lock": rop5PlayMinigameMountDialLock,
};

// (P5-C07) op241: the form-39 drive is loop-local (mg-montage.js);
        // SetMontageParam ([0x274]=match, [0x278]=mismatch, [0x27c]=cancel)
        // reads the S01 shared-case params {p0,p1,p2}.
function rop5PlayMinigameMountMontage(rt, e) {
rt.montage = createRoP5Montage({
            match: e.params.p0, mismatch: e.params.p1, cancel: e.params.p2, geometry: rt.montageGeometry,
          });
rt.minigameMounted = null;
rt.minigameRefusal = null;
}

// [G-MG-2] op239: mount form 36 from the SET_27 row the S01
        // shared-case params {p0=row,p1=success,p2=fail} name
        // (SetLockPickParam @0x16524c). An out-of-range row is the dead
        // game (park releases, fires nothing); a missing sheet keeps the
        // named refusal in resolveParks.
function rop5PlayMinigameMountLockpick(rt, e) {
const sheet = rt.tables?.sheets?.SET_27;
if (!sheet) {
            rt.lockpickGame = null;
            rt.minigameRefusal = 'rop5-lockpick-row-unavailable';
            rt.eventLog.push(`lockpick:row-unavailable:${e.params.p0}`);
          } else {
            rt.lockpickGame = createRoP5LockPick(
              { rowIndex: e.params.p0, successScript: e.params.p1, failScript: e.params.p2 },
              {
                row: rt.lockpickRowOf(e.params.p0), // null only when out of range
                rowCount: sheet.count,
                geometry: typeof rt.lockpickGeometry === 'function'
                  ? rt.lockpickGeometry({ ...e, row: e.params.p0, success: e.params.p1, fail: e.params.p2 })
                  : (rt.lockpickGeometry ?? {}),
              },
            );
            rt.minigameMounted = null;
            if (rt.lockpickGame.done) { // dead-form leg: fires nothing
              rt.session.resolveMinigameLockpick(null);
              rt.eventLog.push('lockpick:dead-row');
              rt.lockpickGame = null;
              rt.minigameRefusal = null;
            } else {
              rt.minigameRefusal = null;
            }
          }
}

// [P5-C31] op240: mount form 37 from the S01 params
        // {p0=row,p1=success,p2=cancel}. Geometry is FORM data (element
        // +0x1c rects), resolved by mountJigsow; until it exists the park
        // HOLDS (cut-in parsed-gate precedent) — never an invented board.
function rop5PlayMinigameMountJigsow(rt, e) {
rt.jigsowPending = { row: e.params.p0, success: e.params.p1, cancel: e.params.p2 };
rt.minigameMounted = null;
rt.minigameRefusal = null;
rt.mountJigsow();
if (rt.jigsow) rt.minigameRefusal = null;
}

// [P5-C32] op242: mount form 38 from the S01 params
        // {p0=row,p1=success,p2=cancel} (SetScratchParam @0x167ef0). The
        // SET_29 row builds the card; an unbuildable row is the named
        // refusal. Fore sizes are host art, absent = unrevealing card.
function rop5PlayMinigameMountScratch(rt, e) {
try {
            const row = roP5ScratchRowFromTables(rt.tables, e.params.p0);
            const ev = { ...e, row: e.params.p0, success: e.params.p1, cancel: e.params.p2 };
            // Fore sizes: host opt first; otherwise the art mount's image
            // sizes for cuts 2.. (native reads w/h @0x167ffe). Unloaded
            // sets resolve null and are late-applied in frame().
            const mountSizes = () => {
              const out = [];
              for (let i = 0; i < row.foreCount; i += 1) {
                out.push(rt.rop5MountRawImageSize(rt.mount, row.imageId, i + 2));
              }
              return out.some((s) => s) ? out : null;
            };
            const sizes = typeof rt.scratchForeSizes === 'function'
              ? rt.scratchForeSizes(ev) : rt.scratchForeSizes ?? mountSizes();
            rt.scratchGame = createRoP5Scratch({
              row, success: e.params.p1, cancel: e.params.p2,
              foreSizes: sizes ?? undefined, origin: rt.scratchOrigin ?? rt.scratchGeometry?.origin ?? undefined,
              geometry: rt.scratchGeometry,
            });
            rt.scratchPointer = [];
            rt.scratchRefusal = null;
            rt.minigameMounted = null;
            rt.minigameRefusal = null;
            rt.eventLog.push(`scratch:row${e.params.p0}:img${row.imageId}`);
          } catch (err) {
            rt.scratchGame = null;
            rt.scratchRefusal = `rop5-scratch-row-unbuildable:${String(err?.message ?? err)}`;
          }
}

// [p5-C33] op243: mount form 40 from the S01 params
        // {text=code,p1=ok,p2=fail} (SetKeypadParam @0x16476c). It
        // releases on its OWN exit edge through the S01 verb below.
function rop5PlayMinigameMountKeypad(rt, e) {
rt.keypadMachine = createRoP5Keypad({
            code: e.params.text, okScript: e.params.p1, failScript: e.params.p2,
          });
rt.keypadMachine.geometry = rt.keypadGeometry;
rt.keypadQueue = [];
rt.minigameMounted = null;
rt.minigameRefusal = null;
}

// [P5-C34] op244: mount form 41 from the S01 params
        // {p0=target,p1=success,p2=cancel} (SetRollNumberLockParam
        // @0x1678b0). Stepped below; terminal fires [0xd8] via the verb.
function rop5PlayMinigameMountRollNumberLock(rt, e) {
rt.rollCtl = createRoP5RollNumberLock({
            target: e.params.p0, success: e.params.p1, cancel: e.params.p2,
            patchPolicy: rt.playPatchPolicy,
          });
rt.rollCtl.geometry = rt.rollGeometry;
rt.rollDrag = null;
rt.minigameMounted = null;
rt.minigameRefusal = null;
rt.eventLog.push(`roll-open:target${e.params.p0}`);
}

// [G-MG-7] op245: mount form 42 from the S01 params
        // {dial,b,p5,p6} (SetDialLockParam @0x1628c0). Geometry is
        // host-published (dialCenter), surface centre for presentation.
function rop5PlayMinigameMountDialLock(rt, e) {
const ev = {
            ...e, enabled: e.params.dial === 1, targets: e.params.b,
            success: e.params.p5, cancel: e.params.p6,
          };
const host = typeof rt.dialCenter === 'function' ? rt.dialCenter(ev) : null;
rt.dialMachine = createRoP5DialLock(
            {
              enabled: ev.enabled,
              targets: Array.isArray(e.params.b) ? e.params.b : [],
              successScript: e.params.p5,
              cancelScript: e.params.p6,
            },
            {
              cx: host && Number.isFinite(host.cx) ? host.cx : rt.surface.width / 2,
              cy: host && Number.isFinite(host.cy) ? host.cy : rt.surface.height / 2,
              radius: host && Number.isFinite(host.radius) && host.radius > 0
                ? host.radius
                : Math.min(rt.surface.width, rt.surface.height) / 3,
              geometry: host?.geometry ?? null,
              patchPolicy: rt.playPatchPolicy,
            },
          );
rt.dialPointer = { down: null, move: null, up: false, cancel: false };
rt.dialSoundsPlayed = 0;
rt.dialCancelRect = host && host.cancelRect ? host.cancelRect : null;
rt.minigameMounted = null;
rt.minigameRefusal = null;
}

function rop5PlayEventCaseMinigame(rt, e) {
  const entry = rop5PlayMinigameMountEntry(rt, e);
  const mounter = ROP5_PLAY_MINIGAME_MOUNTERS[entry?.game];
  if (mounter) mounter(rt, e);
  rt.eventLog.push(`minigame:${entry ? entry.game : e.op}`);
}

function rop5PlayEventCasePopupTimeup(rt, e) {
{ // op256 SetPopupTimeUp @0x142554: {a:yes, b:no}
        const opened = rt.router?.vmOpen?.('timeup', {
          yesScript: e.a, noScript: e.b, tables: rt.tables,
        });
        if (!opened?.opened) {
          rt.withholdOrRefuse('timeup', `rop5-play-wait-unported:timeup(player-answer-pending)${opened?.refusal ? `:${opened.refusal}` : ''}`);
        }
        return;
      }
}

function rop5PlayEventCaseGameoverRetry(rt, e) {
{ // op255 SetGameOverRetryPop @0x1423bc: {a:retry, b:giveup}
        const opened = rt.router?.vmOpen?.('gameover', {
          retryScript: e.a, giveUpScript: e.b, tables: rt.tables,
        });
        if (!opened?.opened) {
          rt.withholdOrRefuse('gameover', `rop5-play-wait-unported:retry(player-answer-pending)${opened?.refusal ? `:${opened.refusal}` : ''}`);
        }
        return;
      }
}

function rop5PlayEventCaseInqOpen(rt, e) {
{ // op150 StartInquiry @0x14908c: {text,a,b,c,d}
        const model = {
          question: typeof e.text === 'string' ? e.text : null,
          timeMs: (e.b | 0) * 1000, // secs operand @0x1490d4
          // [p5-S06] P5-C28: StartInquiry stores [ev+0x15a]=c / [ev+0x15c]=d
          // (@0x149108/@0x149110) — the L-empty / timeout fail scripts.
          failScripts: { c: e.c, d: e.d },
          oppCharId: e.a,
          mainCharId: rt.session?.getMainCharacter?.() ?? 1,
          tables: rt.tables,
        };
        const existing = rt.router?.vmViewOf?.('inquiry');
        if (existing) {
          // StartInquiry reuses form 0x1f @0x1490ac-c0 -> SetInquiryState(0);
          // the gauges [0x27e]/[0x280] live on the reused form.
          rt.router.vmSetView('inquiry', createRoP5Inquiry({ ...model, gauges: existing.gauges }));
        } else {
          const opened = rt.router?.vmOpen?.('inquiry', model);
          if (!opened?.opened) {
            rt.withholdOrRefuse('inq-open', `rop5-play-wait-unported:inq-open${opened?.refusal ? `:${opened.refusal}` : ''}`);
          }
        }
        return;
      }
}

function rop5PlayEventCaseInqAns(rt, e) {
{ // op152 SetInquiryAns @0x17f548: inject the 7 answers
        const view = rt.router?.vmViewOf?.('inquiry');
        // [p5-S05] P5-C02: SelectCurAns @0x17f0b6-c0 reads s16 SET_26[id*12];
        // resolve the static table per slot so the QuestBut verb can carry the
        // consequence result (ExitInquiryAns @0x140c80).
        const answers = e.answers ?? [];
        const records = answers.map((id) => id === -1 ? null : roP5InquiryAnsRecord(rt.tables, id));
        const results = records.map((rec) => rec?.result ?? null);
        const texts = records.map((rec) => rec?.text ?? '');
        if (!view || !rt.router.vmSetView('inquiry', roP5InquirySetAnswers(view, answers, results, texts))) {
          rt.session.resolveInquiryOpen();
          rt.session.resolveInquiryAns(); // no frame mounted: don't strand the walk
        }
        return;
      }
}

function rop5PlayEventCaseInquiryClose(rt, _e) {
{ // op154 CloseInquiry @0x149494 (the 'inquiry' park)
        // [p5-S06] P5-C28: CloseInquiry enters state 3 (the [0x98] closing
        // motion); its end runs InitInquiry + RunEventScript([0x266]) + SetDead
        // through roP5InquiryTick -> session.inquiryClosed (frame teardown).
        const view = rt.router?.vmViewOf?.('inquiry');
        if (view) rt.router.vmSetView('inquiry', roP5InquiryClose(view));
        return;
      }
}

function rop5PlayEventCaseInqDamage(rt, e) {
{ // op153 SetInquiryDamage @0x14944c: gauge + flash
        const view = rt.router?.vmViewOf?.('inquiry');
        if (e.armed && view) {
          const r = roP5InquiryDamage(view, e.a, e.b); // TakeDamage @0x17f0d4
          rt.router.vmSetView('inquiry', r.view);
          // [p5-S06] P5-C28: a heal at full gauge / zero delta never reaches
          // CheckAndSetGaugeMot's release and re-arms [0x162] @0x149474 — a
          // native hang, unshipped; refuse by name instead of stranding.
          if (r.stuck) rt.refuse(`rop5-play-inquiry-damage-unanimated:side${e.a}:delta${e.b} (TakeDamage @0x17f0d4 never reaches CheckAndSetGaugeMot's release; [ev+0x162] re-armed @0x149474 — a native hang, unshipped)`);
        }
        return;
      }
}

function rop5PlayEventCaseInqGauge(rt, e) {
{ // [p5-S04] P5-C22 op151 SetInquiryGauge @0x140c3c:
        // SetGaugeMot(0,1,v) op==1 = the cell-preview arm (the gauge is not
        // stored). applied iff the inquiry form (0x1f) exists @0x140c50.
        const view = rt.router?.vmViewOf?.('inquiry');
        if (e.applied && view) rt.router.vmSetView('inquiry', roP5InquiryGaugePreview(view, e.v));
        return;
      }
}

function rop5PlayEventCaseClue(rt, e) {
{ // [p5-S04] P5-C05 op155/156 UI sound
        // (op155 0x4d @0x17faec; op156 0x4e @0x17fb6e; a duplicate GetClue
        // carries soundId null and is silent @0x17fb46). 'clue-end' is recorded
        // only (no sound @0x17fb08).
        if (Number.isInteger(e.soundId)) {
          try { rt.audio.playUiSound(e.soundId); } catch { /* expected: UI-table channel unproven (G §1.4), like SelectAns */ }
        }
        return;
      }
}

function rop5PlaySubsViewOf(rt) {
  return rt.router?.vmViewOf?.('subs') ?? null;
}

function rop5PlaySetSubsView(rt, view) {
  if (!view) return;
  if (rt.router?.vmViewOf?.('subs')) { rt.router.vmSetView('subs', view); return; }
  if (typeof rt.router?.vmSetView === 'function') rt.router.vmSetView('subs', view);
}

function rop5PlayIsLiveSurface(rt) {
  return Boolean(rt.ctx2d || typeof rt.art?.loadImage === 'function');
}

function rop5PlaySubsFailView(view, meter = null) {
  const base = view && typeof view === 'object' ? view : createRoP5SubsView({});
  const extra = Number.isFinite(meter) ? { meter } : {};
  return Object.freeze({
    ...base,
    ...extra,
    stage: 'fail',
    state: 13,
    phase: 'mot',
    fresh: true,
    done: false,
    busy: true,
    animKey: 'fail:13:mot',
    animFrame: 0,
    stateFrame: 0,
    fx: Object.freeze([]),
  });
}

function rop5PlayOpenSubsView(rt) {
  let view = rop5PlaySubsViewOf(rt);
  if (view) return view;
  if (rt.router?.vmOpen) {
    const meter = rt.session?.subsState?.().meter;
    const intro = { ...(rt.subsIntro ?? { idx: -1, text: null, n: 0, clueTexts: [], clueAns: [] }) };
    if (Number.isFinite(meter)) intro.meter = meter;
    const opened = rt.router.vmOpen('subs', intro);
    if (opened?.opened === true) view = rt.router.vmViewOf?.('subs') ?? null;
  }
  return view ?? createRoP5SubsView(rt.subsIntro ?? {});
}

function rop5PlayEventCaseSubsDamage(rt, e) {
{ // [p5-S04] op161 AddSubsDamage @0x140e0c
        rop5PlayPrefetchSets(rt, [289, 290, 300]);
        const view = rop5PlaySubsViewOf(rt);
        let next = null;
        if (view) {
          const damaged = roP5SubsDamage(view, e.delta);
          next = Object.freeze({ ...damaged, meter: Number.isFinite(e.meter) ? e.meter : damaged.meter });
          if (rop5PlayIsLiveSurface(rt) && next.meter <= 0) {
            next = rop5PlaySubsFailView(next, next.meter);
          }
          rop5PlaySetSubsView(rt, next);
        }
        const meter = Number.isFinite(e.meter) ? e.meter : (next?.meter ?? view?.meter ?? 10);
        const step = roP5FightStep(meter); // SetFightSpr(1) @0x140964 / GetStepValue @0x1408f0 danger border
        if (step > 0) {
          rt.fightSpr = setRoP5FightSpr(rt.fightSpr ?? [null, null, null, null], step, roP5FightArt(rt.tables).big);
        }
        rt.subsDamage = { delta: e.delta, meter, step, fightSpr: e.fightSpr ?? 1, shake: e.shake ?? 8 };
        return;
      }
}

function rop5PlayEventCaseSubsEnd(rt, e) {
{ // [p5-S04] op162 EndSubs @0x149b5c
        // SetDeadAllEventUiForm(0x22) @0x149b64 closes the inquiry/insight
        // forms; a b==0 close also tears the subs form down (@0x149b82-8e).
        rt.router?.vmClose?.('inquiry');
        rt.router?.vmClose?.('insight');
        const live = rop5PlayIsLiveSurface(rt);
        if (!e.success) {
          rt.subsIntro = null;
          rt.subsFilmMot = null;
          if (live) {
            const view = rop5PlayOpenSubsView(rt);
            if (view) {
              rop5PlaySetSubsView(rt, rop5PlaySubsFailView(view));
              return;
            }
          }
          rt.router?.vmClose?.('subs');
        } else {
          const view = rop5PlaySubsViewOf(rt) ?? (live ? rop5PlayOpenSubsView(rt) : null);
          if (view) {
            rop5PlaySetSubsView(rt, roP5SubsSetEndSucMot(view));
            // [p5-S04] the state-12 ChangeMotSpr(5,[0xf8]) motion is form art,
            // withheld by name. [p5-S06] P5-C26: the [0xf8] end loops (5,[0xf4])
            // (@0x180c0e) and the chain now WAITS for the player's AllTouch
            // (@0x180086 -> (5,[0xfc])); the [0xfc] end runs CloseSubs(-1)
            // (@0x180c2a), whose `close:true` resolveSubs tears the form down.
            if (!live) rt.withheld.push({ k: 'subs-end', name: 'rop5-play-surface-unmounted:subs-end-success-motion' });
          }
        }
        return;
      }
}

function rop5PlayEventCaseSubsStart(rt, e) {
{ // op158 StartSubs @0x149b98: {idx,text,n} — the 5 clue rows
        // [p5-DA] PLAN B (record DA §6): the NATIVE opens form 0x22 here
        // (@0x149bcc) but the script keeps playing dialogue above it (block
        // 9382 runs 10 op65 lines between op158 and op160) and the engine's
        // subs park PASSES at op158 (state 0 -> ProcSubs 1 @0x10d8ce
        // default). The port's stacked screen would swallow every touch of
        // that dialogue (router hold), so the SCREEN mounts at op160 — the
        // first park that owns it — from this stashed intro payload. The
        // form's PAINT was never mounted here anyway (art lane, P5-BB).
        // [p5-S05] A-01: StartSubs @0x149b98 re-inits the form (idx + lanes) even
        // when it is already open, so always stash the new band's model — a
        // retained quiz view (state 10) is re-seeded by the next op160.
        const clueTexts = [0, 1, 2, 3, 4].map((col) => getRoP5SubsClue(rt.tables, e.idx, col));
        const clueAns = [0, 1, 2, 3, 4].map((col) => getRoP5SubsAns(rt.tables, e.idx, col));
        rt.subsIntro = { idx: e.idx, text: e.text, n: e.n, clueTexts, clueAns };
        rt.subsFilmMot = null;
        return;
      }
}

function rop5PlayEventCaseSubsQuestion(rt, e) {
{ // op160 SetSubsQuestion @0x1493ac
        // [p5-S05] SetSubsQuestion acts only on an existing form 0x22
        // (CheckExistForm @0x1493c6, cbz @0x1493ca): with the form gone the op
        // passes without mounting. A-01: the form is now RETAINED across the
        // quiz (state 10), so this only trips when there is truly no form.
        if (!rt.router?.vmViewOf?.('subs') && !rt.session.subsState().open) {
          rt.subsIntro = null;
          rt.withheld.push({ k: 'subs-question', name: 'rop5-play-subs-question-no-form (SetSubsQuestion @0x1493ca: no form 0x22)' });
          return;
        }
        // [p5-DA] CC H-CC3 + plan B: mount the screen (stashed intro model)
        // and inject the two byte-lanes of SetQuestion @0x18045c: a = the
        // ANSWER COLUMN -> [form+0x13a] via GetSpSubsAns @0x18d82a (@0x180560)
        // and the reveal ceiling u16[SET_25 row*24 + 2] -> [form+0x130]
        // (@0x18048e). The clue tap then runs the plain-ADC == verdict
        // (@0x18035e-62) and `roP5SubsTick` counts the 100/-10 chain
        // (@0x1806fe) to the state-10 release (@0x1803e4-8).
        const hadIntro = rt.subsIntro !== null;
        const intro = {
          ...(rt.subsIntro ?? { idx: -1, text: null, n: 0, clueTexts: [], clueAns: [] }),
          // [p5-S04] carry the op158-armed [ev+0x182] meter into the view.
          meter: rt.session.subsState().meter,
        };
        rt.subsIntro = null;
        let v = rt.router?.vmViewOf?.('subs');
        if (!v) {
          const opened = rt.router?.vmOpen?.('subs', intro);
          if (opened?.opened === true) v = rt.router.vmViewOf('subs');
        } else if (hadIntro) {
          // [p5-S05] A-01: a NEW band opened over the retained form re-seeds the
          // row model (StartSubs @0x149b98 re-runs on the still-open form 0x22).
          v = Object.freeze({
            ...v,
            idx: intro.idx,
            text: intro.text,
            n: intro.n,
            clueTexts: Object.freeze([...intro.clueTexts]),
            clueAns: Object.freeze([...intro.clueAns]),
            meter: intro.meter,
          });
        }
        if (v) {
          // Every op160 re-runs SetQuestion: the wrong-answer continuation
          // CallBlocks the op160 (9386 -> 9383) and the correct film leg leads
          // to the NEXT op160 (9385 -> 9387) on the same open form.
          v = roP5SubsSetQuestion(v, e.a, e.text, e.b, e.c, e.d);
          v = roP5SubsAnswer(v, getRoP5SubsAns(rt.tables, v.idx, e.a));
          const clueImgSet = roP5SubsClueImageSet(rt.tables, v.idx);
          if (clueImgSet !== null && clueImgSet >= 0) v = { ...v, clueImgSet, filmSetNo: clueImgSet };
          const rv = roP5SubsRevealCount(rt.tables, v.idx);
          if (rv !== null) v = roP5SubsReveal(v, rv);
          if (Number.isInteger(rt.subsFilmMot)) {
            v = rop5SubsChangeFilmMot(v, rt.subsFilmMot);
            rt.subsFilmMot = null;
          }
          rop5PlaySetSubsView(rt, v);
        } else {
          rt.withholdOrRefuse('subs', 'rop5-play-wait-unported:subs(no-form)');
        }
        return;
      }
}

function rop5PlayEventCaseSubsFilmMot(rt, e) {
  const view = rop5PlaySubsViewOf(rt);
  if (!view) {
    rt.subsFilmMot = e.mot;
    return;
  }
  rop5PlaySetSubsView(rt, rop5SubsChangeFilmMot(view, e.mot));
}

function insightPanelData(rt) {
  const intuition = rt.hostProfile?.data?.intuition;
  return {
    confirmText: rt.tables?.sheets?.SET_39?.count > 76 ? popupSet39Text(rt.tables, 76) : '',
    ...(Number.isFinite(intuition) ? { intu: intuition } : {}),
  };
}

function rop5PlayEventCaseInsightStart(rt, e) {
{ // op163 StartInsight @0x148e4c
        // [p5-S05] P5-C04: the form mounts so YES/NO are real taps; op163's
        // d/e are the success/failure scripts ([0x394]/[0x398] @0x17cde8/f6)
        // and the solution columns come from GetExcelDataCnt @0x17ca50.
        // Columns = SET_23 strings for rows a/b
        // (GetSpInsightStr @0x18d727 — SetInsight @0x148e4c stores a into
        // [form+0x38e] @0x17cde4 and renders via @0x17cd84); candles:
        // StartInsight's third s16 is the count, and c == -1 re-reads
        // [ev+0x185] (@0x148e8a `it eq; ldrsbeq r6,[r5,#0x185]` — the
        // model's default 10, createRoP5InsightView). The buy/intuition
        // lanes stay server-fed refusals inside the screen (inquiry.js).
        if (!rt.router?.vmViewOf?.('insight')) {
          const opened = rt.router?.vmOpen?.('insight', {
            ...insightPanelData(rt),
            stage: 'title', // [p5-S06] StartInsight -> SetInsightState(0) @0x148e4c
            text: typeof e.text === 'string' ? e.text : null,
            candles: e.candles, // c == -1 resolved to [ev+0x185] in the VM @0x148e82-8c
            left: rt.insightCols(e.a),
            right: rt.insightCols(e.b),
            scripts: [e.d, e.e], // [0x394]/[0x398] @0x17cde8/f6
            solution: [
              roP5InsightAnswerKey(rt.tables, e.a).solution,
              roP5InsightAnswerKey(rt.tables, e.b).solution,
            ],
          });
          if (!opened?.opened) rt.withholdOrRefuse('insight', `rop5-play-wait-unported:insight${opened?.refusal ? `:${opened.refusal}` : ''}`);
        }
        return;
      }
}

function rop5PlayEventCaseInsightContinue(rt, e) {
{ // [p5-S04] P5-C05 op164 ContinueInsight @0x148de0
        // SetInsight @0x148e2c reuses an open form 0x16 (or opens one at
        // @0x148e10) with the op's a/b columns and the current [ev+0x185]
        // candles; state 1 re-arms [ev+0x184] (the insight park).
        const model = {
          ...insightPanelData(rt),
          text: null,
          candles: e.candles, // s8 [ev+0x185] @0x148e1c
          left: rt.insightCols(e.a),
          right: rt.insightCols(e.b),
          scripts: [e.c, e.d], // op164 c/d are the success/failure scripts @0x148e1c-24
          solution: [
            roP5InsightAnswerKey(rt.tables, e.a).solution,
            roP5InsightAnswerKey(rt.tables, e.b).solution,
          ],
        };
        const cur = rt.router?.vmViewOf?.('insight');
        let entered = false;
        if (cur && !cur.done) {
          rt.router.vmSetView('insight', roP5InsightContinue(cur, model));
          entered = true;
        } else {
          const opened = rt.router?.vmOpen?.('insight', {
            stage: 'intro', // [p5-S06] ContinueInsight -> SetInsightState(1) @0x148de0
            fresh: true,
            text: null,
            candles: e.candles,
            left: model.left,
            right: model.right,
            scripts: model.scripts,
            solution: model.solution,
          });
          if (!opened?.opened) rt.withholdOrRefuse('insight', `rop5-play-wait-unported:insight${opened?.refusal ? `:${opened.refusal}` : ''}`);
          else entered = true;
        }
        // [p5-S06 mfix] A-04: ContinueInsight calls SetInsightState(1) on the
        // live or the fresh form (`movs r1,#1; bl` @0x148e32-34) and the S1 arm
        // ends in UI sound 86 with no early exit (`movs r1,#0x56` @0x17d234 ->
        // PlayUISoundFx @0x10f758) — every op164 plays it, as the op163 title
        // tap's S1 entry does.
        if (entered) {
          try { rt.audio.playUiSound(ROP5_INSIGHT_NATIVE.sounds.intro); } catch { /* expected: PlayUISoundFx best-effort */ }
        }
        return;
      }
}

function rop5PlayEventCaseFightStart(rt, _e) {
  rop5PlayPrefetchSets(rt, [289, 290, 300]);
rt.dPass = { ...rt.dPass, fightByte: 10 };
        // [p5-S14] P5-C70 F-05: the StartFight tail SetFightSpr(0) @0x140a32 meets the full gauge
        // (GetStepValue(10) = -1 @0x140956): no sprite is created or changed.
        rt.fightSpr = setRoP5FightSpr(rt.fightSpr, roP5FightStep(10), roP5FightArt(rt.tables).small);
        return;
}

function rop5PlayEventCaseFight(rt, e) {
  rop5PlayPrefetchSets(rt, [289, 290, 300]);
rt.dPass = { ...rt.dPass, fightByte: e.damage & 0xff };
        // [p5-S14] P5-C70 F-05: AddFightValue's tail SetFightSpr(0) @0x140a0a: the four sprites take the
        // gauge step's motions on set u16[SET_40+0x28] (289). GetStepValue reads the byte only under the
        // fight gate [ev+0x13d] (@0x1408f2); the inquiry/subs legs are S18's (-1 here).
        rt.fightSpr = setRoP5FightSpr(
          rt.fightSpr,
          rt.session?.vmRunnerState().fight?.gate === true ? roP5FightStep(e.damage) : -1,
          roP5FightArt(rt.tables).small,
        );
        return;
}

function rop5PlayEventCaseFightExit(rt, _e) {
rt.fightSpr = [null, null, null, null];
        return;
}

function rop5PlayEventCaseStaffStart(rt, _e) {
{ // [p5-S14] P5-C71: op196 StartStaff @0x14992c
        // ManageShowForm<cFormStaffroll>(1, 0x48) @0x14996e opens form 72 and the tail
        // SetDeadAllEventUiForm(0x48) @0x14997a closes the other event UI forms: the router-mounted
        // inquiry (31) / insight (22) go, as on every SetDeadAllEventUiForm leg this loop mirrors.
        if (rt.router?.vmClose) {
          rt.router.vmClose('inquiry');
          rt.router.vmClose('insight');
        }
        // The same tail closes the talk forms 7/6/2 (TalkN/TalkB/TalkS: ManageShowForm(ev, 0, id, 0)
        // @0x149300/@0x149310/@0x149320). That leg SetDeads the form (@0x147094-b0) and leaves [ev+0x3f]
        // alone, so the mounted line leaves the screen while printWindow stays (72007, the only op196,
        // prints no line after it).
        rt.print = null;
        rt.staffCapture = null;
        try {
          // [ev+0x1f8]=1, count = the SET_38 rows, speed 5, wrapW = W-60, row 0 at y = H (@0x149936-62)
          rt.staff = startRoP5Staff(createRoP5Staff(rt.tables, { viewW: rt.surface.width, viewH: rt.surface.height, rowHeight: rt.staffRowHeight }));
        } catch (err) {
          rt.staff = null;
          rt.refuse(`rop5-play-staff:${String(err?.message ?? err).slice(0, 120)}`);
        }
        return;
      }
}

function rop5PlayEventCaseDeadscreen(rt, e) {
  rt.deadScreen = setRoP5DeadScreen(rt.deadScreen ?? createRoP5DeadScreen(), { on: e.a === true, addend: e.b, align: e.c }, {
    tables: rt.tables, viewW: rt.surface.width, viewH: rt.surface.height,
  });
  const addend = Number.isInteger(rt.deadScreen?.addend) ? rt.deadScreen.addend : rop5EventS16(e.b ?? 0);
  rop5PlayPrefetchSet(rt, 762);
  rop5PlayPrefetchSet(rt, 763);
  rop5PlayPrefetchSet(rt, 763 + (addend + 1));
  return;
}

function rop5PlayEventCaseTimer(_rt, _e) {
return;
}

function rop5PlayEventCaseTimerExpire(rt, e) {
if (e.exitQte) roP5QteExit(rt.qteEngine); // [p5-S13] idempotent: the VM already ran gs.exitQte in DrawTimer/ProcTimer2
        return;
}

function rop5PlayEventCaseTimerCheckpoint(_rt, _e) {
return;
}

const ROP5_QTE_PREFETCH_SETS = Object.freeze([68, 71, 84, 215, 216, 217, 219]);
const ROP5_QTE_PREFETCH_IMAGES = Object.freeze([2, 5, 7]);

function rop5PlayScreenFxInitRgb(e) {
  const args = Array.isArray(e?.args) ? e.args : [];
  return [args[0] ?? 0, args[1] ?? 0, args[2] ?? 0];
}

function rop5PlayPrefetchScreenFx(rt, e) {
  const name = e?.name;
  if (e?.op === 187 || name === 'SetFireEffectEnable') rop5PlayPrefetchSet(rt, 1035);
  if (e?.op === 188 || name === 'SetVignettingEffectEnable') rop5PlayPrefetchSet(rt, 775);
  if (e?.op === 173 || e?.op === 171 || e?.k === 'focusline'
    || name === 'EnableFocusLine' || name === 'EnableFixedHorizontalFocusLine') {
    rop5PlayPrefetchSet(rt, 276);
  }
  if (e?.op === 178 || name === 'EnableOldFilm') rop5PlayPrefetchSet(rt, 200);
}

function rop5PlayApplyScreenFxEvent(rt, e) {
  const isInitRgb = e?.name === 'SetInitRGB' || e?.op === 176;
  const rgb = isInitRgb ? rop5PlayScreenFxInitRgb(e) : null;
  if (typeof rt.rop5ApplyScreenFxEvent === 'function') {
    rt.screenFx = rt.rop5ApplyScreenFxEvent(rt.screenFx, e);
  }
  if (rgb) {
    const nextRgb = [rgb[0], rgb[1], rgb[2]];
    rt.screenFx = { ...(rt.screenFx && typeof rt.screenFx === 'object' ? rt.screenFx : {}), initRgb: nextRgb };
    if (rt.dPass && typeof rt.dPass === 'object') {
      rt.dPass = { ...rt.dPass, initRgb: [nextRgb[0], nextRgb[1], nextRgb[2]] };
    }
  }
  rop5PlayPrefetchScreenFx(rt, e);
}

function rop5PlayApplyBigGoalEvent(rt, e) {
  const achieved = e.mode === 2 || e.op === 238;
  if (e.op === 235) rop5PlayPushSmallGoalToast(rt, e.idx, false);
  else if (e.op === 238) rop5PlayPushSmallGoalToast(rt, e.idx, true);
  if (e.shown === true) return;
  const model = typeof rt.rop5GoalBannerModel === 'function'
    ? rt.rop5GoalBannerModel(rt.tables, { idx: e.idx, kind: 'big', startShown: e.startShown })
    : null;
  const next = model ?? rt.goalBanner ?? null;
  if (next) rt.goalBanner = { ...next, achieved };
}

export function rop5PlayApplySceneMediaEvent(rt, e) {
    switch (e.k) {
      case 'mono':
        rt.monoState = rt.rop5MonoFadeModel(e, rt.scriptTextIndex);
        break;
      case 'bigoal':
        rop5PlayApplyBigGoalEvent(rt, e);
        break;
      case 'map-name': {
        const curMap = rt.session?.mapState?.()?.cur;
        const mapNo = Number.isInteger(curMap) && curMap >= 0 ? curMap : rt.fieldMap;
        rt.mapNameState = rt.rop5BeginMapName(rt.tables, mapNo);
        break;
      }
      case 'focusline':
      case 'fx':
      case 'screenfx':
        if (e.name === 'SetTutorialOn') rt.tutorialOn = (e.args?.[0] ?? 0) !== 0;
        rop5PlayApplyScreenFxEvent(rt, e);
        break;
      case 'world-map': // [P5-G06] op77 -> form 35 (extracted leg)
        rt.applyWorldMapEvent(e);
        break;
      case 'field':
        rt.applyFieldEvent(e);
        break;
      case 'obj':
        rt.applyObjMediaEvent(e);
        break;
      case 'obj-move':
        rop5PlayEventCaseObjMove(rt, e);
        break;
      case 'sprite-pre':
        rop5PlayEventCaseSpritePre(rt, e);
        break;
      default:
        break;
    }
  }

function rop5FieldFocusTarget(rt, target, args) {
  return rt.fieldView ? rt.rop5CameraFocusPoint(rt.fieldView, { on: true, target, args }) : null;
}

function rop5FieldOffsetTarget(rt, args) {
  const cam = rt.fieldView.camera;
  const cx = (cam.x ?? 0) + (cam.viewW ?? 960) / 2;
  const cy = (cam.y ?? 0) + (cam.viewH ?? 640) / 2;
  return { tx: Math.round(cx + (args[0] ?? 0)), ty: Math.round(cy + (args[1] ?? 0)) };
}

function rop5ApplyFieldFlashMove(rt, e, args) {
  const focus = rop5FieldFocusTarget(rt, args[0], args);
  if (!focus) return;
  const cam = rt.fieldView.camera;
  rt.flashMove = {
    uid: args[0] ?? focus.uid ?? null,
    tx: focus.tx,
    ty: focus.ty,
    speed: Number.isFinite(args[1]) && args[1] > 0 ? args[1] : 30,
    cx: rt.flashMove?.cx ?? Math.round((cam.x ?? 0) + (cam.viewW ?? 960) / 2),
    cy: rt.flashMove?.cy ?? Math.round((cam.y ?? 0) + (cam.viewH ?? 640) / 2),
    done: false,
  };
}

function rop5FieldApplyCameraMove(rt, e, args) {
  if (e.op === 84 || e.op === 86) {
    const focus = rop5FieldFocusTarget(rt, args[0], args);
    if (!focus) return;
    const speed = e.op === 86 ? 2 : args[1];
    const easeMode = e.op === 86 ? ((args[1] | 0) + 1) : 0;
    rt.fieldView = rop5FieldCameraMove(rt.fieldView, focus.tx, focus.ty, speed, easeMode);
    return;
  }
  if (e.op === 85) {
    const t = rop5FieldOffsetTarget(rt, args);
    rt.fieldView = rop5FieldCameraMove(rt.fieldView, t.tx, t.ty, args[2], 0);
    return;
  }
  if (e.op === 87) {
    const t = rop5FieldOffsetTarget(rt, args);
    rt.fieldView = rop5FieldCameraMove(rt.fieldView, t.tx, t.ty, 2, (args[2] | 0) + 1);
  }
}

/** op84..89/92/94 field camera events (SetMove/Jump/Zoom/Align/FlashLight). */
export function rop5PlayApplyFieldEvent(rt, e) {
  if (!rt.fieldView) return;
  const args = Array.isArray(e.args) ? e.args : [];
  if (e.op === 92 || e.name === 'AlignToCameraCenter') {
    rt.fieldView = rop5FieldCameraJump(rt.fieldView, rt.fieldView.field.width / 2, rt.fieldView.field.height / 2);
    return;
  }
  if (e.op === 94 || e.name === 'SetMoveFlashLightEvent') {
    rop5ApplyFieldFlashMove(rt, e, args);
    return;
  }
  if (e.op === 88 || e.name === 'SetJumpFieldEvent') {
    const focus = rop5FieldFocusTarget(rt, args[0], args);
    if (focus) rt.fieldView = rop5FieldCameraJump(rt.fieldView, focus.tx, focus.ty);
    return;
  }
  if (e.op === 89 || e.name === 'SetZoomFieldEvent') {
    const focus = rop5FieldFocusTarget(rt, args[0], args);
    if (focus) rt.fieldView = rop5FieldCameraFocusTarget(rt.fieldView, focus.tx, focus.ty);
    const zoomPct = Number.isFinite(args[1]) ? args[1] : null;
    if (zoomPct !== null && zoomPct >= 1 && zoomPct <= 1000) {
      rt.fieldView = rop5FieldCameraSetZoom(rt.fieldView, zoomPct, args[2]);
    }
    return;
  }
  rop5FieldApplyCameraMove(rt, e, args);
}

/** Back-compat binder name: the zoom leg now routes through the general field handler. */
export function rop5PlayApplyZoomFieldEvent(rt, e) {
  return rop5PlayApplyFieldEvent(rt, e);
}

/** op250/251 sub-field push/pop: separate inset overlay view; parent field stays mounted. */
export function rop5PlayApplySubfieldEvent(rt, e) {
  if (e.show) rop5BeginSubfield(rt, e);
  else rop5EndSubfield(rt);
}

function rop5PickObjFields(p, keys) {
  const out = {};
  for (const k of keys) if (k in p) out[k] = p[k];
  return out;
}

const ROP5_OBJ_EVENT_MODE_BY_OP = Object.freeze({ 127: 2, 128: 0, 129: 1 });

/**
 * Settled-state fallback for a lightweight `rt` that only carries
 * `rop5ObjEventPatch` (unit-test mocks): derive the post-countdown slice
 * from the live patch so a fade-in start (`fade: 0`, `eventActive: true`)
 * is never persisted as revisit state.
 */
function rop5DefaultSettledPatch(e, visible, patch) {
  const p = patch ?? {};
  const mode = p.eventMode ?? ROP5_OBJ_EVENT_MODE_BY_OP[e?.op] ?? null;
  if (mode === 0) return { visible: false, fade: 0 };
  if (mode === 1) {
    return {
      visible: true, fade: 100,
      ...rop5PickObjFields(p, ['motion', 'loop']),
    };
  }
  if (mode === 2) return rop5PickObjFields(p, ['motion', 'loop']);
  const settled = rop5PickObjFields(p, ['visible', 'fade', 'motion', 'loop', 'doorOpen', 'observable', 'shake']);
  if (!('visible' in settled) && visible !== undefined) settled.visible = visible;
  return settled;
}

function rop5PlayObjMovePayload(e) {
  const args = Array.isArray(e?.args) ? e.args : [];
  const uid = Number.isInteger(e?.uid) ? e.uid : args[0];
  if (!Number.isInteger(uid) || uid < 0) return null;
  const v = Array.isArray(e?.values) ? e.values : (args.length >= 7 ? args.slice(1, 7) : null);
  if (v) {
    return {
      uid,
      x1: Number.isFinite(v[0]) ? v[0] : 0,
      y1: Number.isFinite(v[1]) ? v[1] : 0,
      x2: Number.isFinite(v[2]) ? v[2] : 0,
      y2: Number.isFinite(v[3]) ? v[3] : 0,
      delay: Math.max(0, rop5EventS16(v[4] ?? 0)),
      loop: v[5] ? 1 : 0,
    };
  }
  const payload = { uid };
  for (const k of ['x1', 'y1', 'x2', 'y2', 'delay', 'loop', 'enabled']) {
    if (e?.[k] !== undefined) payload[k] = e[k];
  }
  return payload;
}

function rop5PlayEventCaseObjMove(rt, e) {
  const payload = rop5PlayObjMovePayload(e);
  if (!payload) return;
  if (rt.fieldView && roP5FieldObjectIndex(rt.fieldView, payload.uid) >= 0) {
    rt.fieldView = rop5FieldSetObjMove(rt.fieldView, payload);
    return;
  }
  const clear = payload.enabled === 0 || payload.enabled === false;
  const patch = clear ? { moveData: null } : { x: payload.x1, y: payload.y1, moveData: payload };
  rop5RecordAutoObjState(rt.autoObjState, rt.fieldMap, payload.uid, patch);
}

function rop5PlayEventCaseSpritePre(rt, e) {
  for (const id of e.args ?? []) {
    if (Number.isInteger(id) && id >= 0) rt.mount?.requestSet?.(id);
  }
}

export function rop5PlayApplyObjMediaEvent(rt, e) {
    if (e.op === 134 || e.name === 'SetEventMoveData' || e.k === 'obj-move') {
      rop5PlayEventCaseObjMove(rt, e);
      return;
    }
    const uid = Number.isInteger(e.uid) ? e.uid : e.args?.[0];
    if (!rt.fieldView || !Number.isInteger(rt.fieldMap) || !Number.isInteger(uid)) return;
    const visible = rt.objShowBit(rt.fieldMap, uid) === 1;
    const patch = rt.rop5ObjEventPatch(e, visible);
    const settled = (rt.rop5ObjSettledPatch ?? rop5DefaultSettledPatch)(e, visible, patch);
    rop5RecordAutoObjState(rt.autoObjState, rt.fieldMap, uid, settled);
    rt.fieldView = rop5ApplyAutoObjSetting(rt.fieldView, rt.autoObjState, rt.fieldMap, {
      objShow: (uid2) => rt.objShowBit(rt.fieldMap, uid2),
      tables: rt.tables,
    });
    const idx = roP5FieldObjectIndex(rt.fieldView, uid);
    if (idx >= 0) {
      const objects = rt.fieldView.objects.slice();
      objects[idx] = { ...objects[idx], ...patch };
      rt.fieldView = { ...rt.fieldView, objects };
    }
  }

// [p5-CA] A park a mounted screen owns: with a router the frame is up and
  // the tap will drain the verb (the park simply waits); without one the named
  // unported refusal stands (it must not strand the walk as a silent pass).
export function rop5PlayWithholdOrRefuse(rt, kind, refusalMsg) {
    if (rt.router?.vmViewOf?.(kind)) return; // screen is mounted: the tap releases it
    rt.refuse(refusalMsg);
  }

/** [p5-S07] op258 req 0x4c: bridge Present @0x20c74c -> OnHttpSuccess @0x188266 ->
   *  GameScript_NetCB @0x10fd2e. Same-frame offline reply (the port's net policy). */
export function rop5PlayAnswerPresent(rt, e) {
    const idx = Number.isInteger(e.itemIndex) ? e.itemIndex : (Array.isArray(e.args) ? e.args[0] | 0 : -1);
    const { response, changed } = rt.hostProfile.present(idx);
    if (changed) rt.persistHost(); // @0x20c8d0 persists before the reply
    rt.netLog.push(`present:${idx}:RST${response.RST}`);
    if (response.RST === 1 && (response.QTY ?? 0) > 0) { // @0x1882ca ble skips GetItem
      rt.serverData.createItem(1); // @0x1882dc
      rt.serverData.getItem(0, response.ITEM_TYPE ?? 0, response.QTY, response.TOTAL_QTY ?? 0, response.PROFILE_CARD_IDX ?? 0); // @0x1882f4
    }
    if (response.RST === -2) { rt.session.resolveNet(); return; } // beq.w @0x10fd4c -> @0x10fe98
    if (response.RST !== 1) { rt.refuse(`rop5-play-present-no-release:${idx}:RST${response.RST} (GameScript_NetCB @0x10fd46 never re-arms [0x36d])`); return; }
    const it = rt.serverData.item(0);
    if (!it || it.type !== 3) { rt.session.resolveNet(); return; } // @0x10fd5e
    const card = rt.s16(it.card); // ldrsh [r3,#8] @0x10fd64
    const art = rt.rop5ProfileArtIdx(rt.tables, card);
    if (art === null || !rt.extraPop.add(2, art, rt.extraPopCB)) { // AddExtraPopup(2, art, this, GameScript_ExtraPopCB)
      rt.refuse(`rop5-play-present-artwork-unqueued:${card} (AddExtraProfileArtworkPop @0x10bb7c returns without a callback)`);
      return;
    }
    rt.presentHold = true; // [0x36d] now waits for the popup's end, not for this reply
    rt.netLog.push(`present-artwork:${card}->${art}`);
  }

/** Net stub execution (PORT-PLAN §10 + G §3): locate the enumerated row
   *  by its head-pinned req id, answer from local data, release the wait
   *  (the reply sets `[eng+0x36d]` — `resolveNet`). Unknown req = named
   *  refusal; never a silent success. */
export function rop5PlayAnswerNetwork(rt, e) {
    if (e.op === 208 || e.clearChapter === true) {
      rt.applyChapterClear(e);
      rt.session.resolveNet();
      return;
    }
    if (e.req === 0x4c) { rt.answerPresent(e); return; }
    if (typeof e.req === 'number') {
      const explicit = typeof e.cb === 'string' && e.cb.length > 0 ? findRoP5Net(e.cb) : null;
      if (explicit && explicit.req === e.req) {
        answerRoP5Net(explicit.name);
        rt.netLog.push(explicit.name);
        rt.session.resolveNet();
        return;
      }
      const rows = ROP5_NETCBS.filter((r) => r.req === e.req);
      if (rows.length === 0) {
        rt.refuse(`rop5-play-netcb-unknown-req:0x${e.req.toString(16)}`);
        return;
      }
      const row = rows.find((r) => r.name.startsWith('cGameScript::')) ?? rows[0];
      answerRoP5Net(row.name); // shape-validating answer (throws by name)
      rt.netLog.push(row.name);
      rt.session.resolveNet();
      return;
    }
    if (e.req === 'save119' || e.req === 'save121') {
      rt.netLog.push(`offline-save:${e.req}`);
      rt.uploadExtras(e.req);
      rt.uploadCollection(e.req);
      rt.session.resolveNet(); // the save leg completed through `doSave`
      return;
    }
    rt.refuse(`rop5-play-netcb-unknown-req:${String(e.req)}`);
  }

function rop5PlayInquiryFxSound(rt, f) {
  try { rt.audio.playUiSound?.(f.id); } catch { /* expected: : UI table best-effort */ }
}

function rop5PlayInquiryFxPopup(rt, f) {
  // [p5-S06 mfix] A-02: owner-tagged — only this confirm leg's YES/NO
  // reaches GameEvSpInquiry::SelectPopYesNo (@0x12e46c-72).
  const o = rt.router.showScriptPopup?.(f.popupType, f.text ?? null, 0, 'inquiry');
  if (o?.opened) rt.eventLog.push(`inq-confirm-popup:${f.popupType}`);
  else rt.refuse(`rop5-play-mount:inquiry-popup${o?.refusal ? `:${o.refusal}` : ''}`);
}

function rop5PlayInquiryFxVmVerb(rt, f) {
  const args = Array.isArray(f.args) ? f.args : [];
  try { rt.session[f.verb]?.(...args); } catch (err) { rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
  rt.eventLog.push(args.length ? `${f.verb}:${args.join(',')}` : `inq:${f.verb}`); // resolveInquiryOpen/Ans:<id>/Damage
}

function rop5PlayInquiryFxScreen(rt, f) {
  if (f.screen !== 'collection') return;
  const o = rt.rop5OpenCollectionFx(rt.router, f.owner ?? 'inquiry', rt.eventLog);
  if (o.opened) rt.session?.inquiryTimerPause?.(true, rt.now());
  else rt.refuse(o.refusal);
}

function rop5PlayInquiryFxClosed(rt, f) {
  try { rt.session.inquiryClosed?.(f.fire); } catch (err) { rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
  rt.eventLog.push(`inquiry-closed:${f.fire}`);
  rt.teardownRouterScreen('inquiry'); // SetDead @0x17f83c
}

const ROP5_PLAY_INQUIRY_FX_HANDLERS = {
  sound: rop5PlayInquiryFxSound,
  popup: rop5PlayInquiryFxPopup,
  'vm-verb': rop5PlayInquiryFxVmVerb,
  screen: rop5PlayInquiryFxScreen,
  'inquiry-closed': rop5PlayInquiryFxClosed,
};

export function rop5PlayApplyInquiryFx(rt, f) {
    // [p5-S06] P5-C28: drain a tick-carried vm-verb (resolveInquiryOpen /
    // resolveInquiryAns:<id> / resolveInquiryDamage / resolveSubs).
    const handler = ROP5_PLAY_INQUIRY_FX_HANDLERS[f.type];
    if (handler) handler(rt, f);
  }

function rop5PlaySubsFxRunEventScript(rt, f) {
  try { rt.session.runEventScript(f.id, false); } catch (err) { rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
  rt.eventLog.push(`subs-fire:${f.id}`);
}

function rop5PlaySubsFxSound(rt, f) {
  try { rt.audio.playUiSound?.(f.id); } catch { /* expected: : UI table best-effort */ }
}

function rop5PlaySubsFxPopup(rt, f) {
  const o = rt.router.showScriptPopup?.(f.popupType, f.text ?? null, 0, 'subs');
  if (o?.opened) rt.eventLog.push(`subs-confirm-popup:${f.popupType}`);
  else rt.refuse(`rop5-play-mount:subs-popup${o?.refusal ? `:${o.refusal}` : ''}`);
}

function rop5PlaySubsFxMeter(rt, f) {
  rt.session.setSubsMeter?.(f.meter);
}

function rop5PlaySubsFxScreen(rt, f) {
  if (f.screen !== 'collection') return;
  const o = rt.rop5OpenCollectionFx(rt.router, f.owner ?? 'subs', rt.eventLog);
  if (!o.opened) rt.refuse(o.refusal);
}

function rop5PlaySubsFxVmVerb(rt, f) {
  if (f.verb === 'resolveSubs') {
    rt.session.resolveSubs?.(f.close === true);
    if (f.close === true) rt.teardownRouterScreen('subs');
  } else {
    rt.session[f.verb]?.();
  }
}

const ROP5_PLAY_SUBS_FX_HANDLERS = {
  'run-event-script': rop5PlaySubsFxRunEventScript,
  sound: rop5PlaySubsFxSound,
  popup: rop5PlaySubsFxPopup,
  'subs-meter': rop5PlaySubsFxMeter,
  screen: rop5PlaySubsFxScreen,
  'vm-verb': rop5PlaySubsFxVmVerb,
};

export function rop5PlayApplySubsFx(rt, f) {
    const handler = ROP5_PLAY_SUBS_FX_HANDLERS[f.type];
    if (handler) handler(rt, f);
  }

export function rop5PlayApplyInsightFx(rt, f) {
    if (f.type === 'sound') {
      try { rt.audio.playUiSound?.(f.id); } catch { /* expected: : PlayUISoundFx best-effort */ }
    } else if (f.type === 'candle-writeback') {
      rt.session.setInsightCandles?.(f.candles); // strb [ev+0x185] @0x17d5b2
    } else if (f.type === 'set-dead') {
      rt.teardownRouterScreen('insight'); // SetDead(1) @0x17d5b6
    } else if (f.type === 'screen' && f.screen === 'collection') {
      const o = rt.rop5OpenCollectionFx(rt.router, f.owner ?? 'insight', rt.eventLog);
      if (!o.opened) rt.refuse(o.refusal);
    } else if (f.type === 'vm-verb') { // ExitInsight @0x140e94
      const args = Array.isArray(f.args) ? f.args : [];
      try { rt.session[f.verb]?.(...args); } catch (err) { rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      rt.eventLog.push(`insight-exit:${args.length ? args[0] : 'none'}`);
    }
  }

// [p5-FA] Task 4: the game-over decision the player can act on. When the
  // game-over popup (P5-FC's surface) answers, the host calls this to release
  // the op255 retry park (RunGameOverRetryScp @0x142454): NO -> the GIVE-UP
  // script (the chapter-clear death path); YES -> the RETRY checkpoint (a
  // different block). Refused while no retry park is held (the park's own
  // network gate stays named — offline the 0x33/0x1d replies never land).
export function rop5PlayAnswerGameOverRetry(rt, yes = false) {
    if (!rt.session || !rt.session.waits().includes('retry')) {
      return rt.frozenPlay({ answered: false, reason: 'rop5-play-retry-not-parked' });
    }
    // [p5-GA] same RunEventScript-fire guard as the verb drain: the release
    // lands, an unloadable target is a NAMED refusal (`rop5-play-event:`, the
    // playthrough-context class) — never a throw out of the caller.
    let fireError = null;
    try { rt.session.answerGameOverRetry(yes); } catch (err) { fireError = String(err?.message ?? err); rt.refuse(`rop5-play-event:${fireError}`); }
    rt.eventLog.push(`gameover-retry:${yes ? 'retry' : 'giveup'}`);
    return rt.frozenPlay({ answered: true, yes, chapter: rt.chapter, refusal: rt.refusal, refused: fireError !== null });
  }

// [p5-S02] P5-C42: the time-up decision the player can act on. When the
  // form-59 card answers, the host calls this to release the op256 park
  // (PopupTime_PopupCB @0x13e50c): YES -> [ev+0x240], NO -> [ev+0x244],
  // fired ABSOLUTE, then [ev+0x248]=1.
export function rop5PlayAnswerPopupTimeUp(rt, yes = false) {
    if (!rt.session || !rt.session.waits().includes('timeup')) {
      return rt.frozenPlay({ answered: false, reason: 'rop5-play-timeup-not-parked' });
    }
    let fireError = null;
    try { rt.session.answerPopupTimeUp(yes); } catch (err) { fireError = String(err?.message ?? err); rt.refuse(`rop5-play-event:${fireError}`); }
    rt.eventLog.push(`popup-timeup:${yes ? 'yes' : 'no'}`);
    // Single completion path with the queued-tap leg: the answered card
    // leaves the input stack (native __CloseForm @0x175f90), so no later
    // tap can re-fire the stale branch through the mounted frame.
    if (rt.router?.vmClose) rt.router.vmClose('timeup');
    else if (rt.router?.stackOf?.().some((f2) => f2.screen === 'timeup')) rt.router.close();
    return rt.frozenPlay({ answered: true, yes, chapter: rt.chapter, refusal: rt.refusal, refused: fireError !== null });
  }

export function rop5BindPlayEvents(rt) {
  rt.insightCols = rop5PlayInsightCols.bind(null, rt);
  rt.applySelectAnswerEvent = rop5PlayApplySelectAnswerEvent.bind(null, rt);
  rt.applyCameraEvent = rop5PlayApplyCameraEvent.bind(null, rt);
  rt.applyWorldMapEvent = rop5PlayApplyWorldMapEvent.bind(null, rt);
  rt.applyEvent = rop5PlayApplyEvent.bind(null, rt);
  rt.applySceneMediaEvent = rop5PlayApplySceneMediaEvent.bind(null, rt);
  rt.applyZoomFieldEvent = rop5PlayApplyZoomFieldEvent.bind(null, rt);
  rt.applyFieldEvent = rop5PlayApplyFieldEvent.bind(null, rt);
  rt.applySubfieldEvent = rop5PlayApplySubfieldEvent.bind(null, rt);
  rt.applyObjMediaEvent = rop5PlayApplyObjMediaEvent.bind(null, rt);
  rt.withholdOrRefuse = rop5PlayWithholdOrRefuse.bind(null, rt);
  rt.answerPresent = rop5PlayAnswerPresent.bind(null, rt);
  rt.answerNetwork = rop5PlayAnswerNetwork.bind(null, rt);
  rt.applyInquiryFx = rop5PlayApplyInquiryFx.bind(null, rt);
  rt.applySubsFx = rop5PlayApplySubsFx.bind(null, rt);
  rt.applyInsightFx = rop5PlayApplyInsightFx.bind(null, rt);
  rt.answerGameOverRetry = rop5PlayAnswerGameOverRetry.bind(null, rt);
  rt.answerPopupTimeUp = rop5PlayAnswerPopupTimeUp.bind(null, rt);
}
