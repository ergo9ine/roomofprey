// RoP5 play loop helpers extracted from host/boot.js (P5-G22 complexity refactor):
// each function receives the shared mutable rt context of one loop instance;
// cross-helper calls go through rt.<name> bindings installed by the binder below.
import { ROP5_LOOP_INFINITE, ROP5_TITLE_BGM_ID } from '../core/audio.js';
import { createRoP5Session, freshRoP5EandDLanes } from '../core/vm.js';
import { isRoP5TypingEnd, layoutRoP5Dialogue, tickRoP5Typewriter } from '../ui/dialogue.js';
import { roP5InquiryTick, roP5InquiryTimerRuns, roP5InquiryTimerShown, roP5SubsTick, rop5InsightTick } from '../ui/inquiry.js';
import { lineHeightRoP5 } from '../render/text.js';
import { ROP5_CURSOR_ITEM_TICKS, createRoP5BgEffectState, createRoP5CursorState, rop5FieldCameraStep, rop5FieldObjEventPending, stepRoP5BgEffect, stepRoP5CursorAnim, stepRoP5DoorAnim, stepRoP5FieldView } from '../render/field.js';
import { stepRoP5HudAnims } from '../ui/hud.js';
import { stepRoP5RouterAnimations } from '../render/form-paint.js';
import { createRop5CameraSpotlight, stepRop5CameraSpotlight } from '../core/field-state.js';
import { unlockRoP5Touch, roP5QteExit } from '../core/minigames/qte-engine.js';
import { rop5MinigameForWaitKind, stepRoP5MinigameController } from '../core/minigames/minigame.js';
import { roP5MontageTick } from '../core/minigames/montage.js';
import { stepRoP5LockPick } from '../core/minigames/lockpick.js';
import { createRoP5Jigsow, handleRoP5JigsowInput, roP5JigsowFormGeometry, stepRoP5Jigsow, takeRoP5JigsowSounds } from '../core/minigames/jigsaw.js';
import { setRoP5ScratchForeSizes, stepRoP5Scratch, roP5ScratchSurface } from '../core/minigames/scratch.js';
import { pressRoP5Keypad, tickRoP5Keypad, takeRoP5KeypadSounds } from '../core/minigames/keypad.js';
import { stepRoP5RollNumberLock } from '../core/minigames/roll.js';
import { stepRoP5DialLock } from '../core/minigames/dial.js';
import { ROP5_SAVE_FORMAT, ROP5_SAVE_TOMBSTONE_FORMAT, ROP5_SAVE_TYPES, createRoP5EandDPass, createRoP5EmptyPayload, isLegacyRoP5EandD, parseRoP5SfAEnvelope, patchRoP5SfA, readRoP5Dg, readRoP5Save, rop5Int64FromLE, rop5Int64LE, rop5SaveKey, rop5SfASlot, rop5StorageDelete, rop5StorageSet, rop5WriteEnabled, writeRoP5Agree, writeRoP5Dg, writeRoP5SfA } from '../core/save.js';
import { ROP5_HOST_PROFILE_KEY } from '../core/net.js';

export function rop5PlayStaffRowHeight(rt, bytes, wrapW) {
  return lineHeightRoP5(
    rt.slotFonts.slot1.height,
    rt.slotFonts.slot1.lineHeight,
    layoutRoP5Dialogue(bytes, { maxWidth: wrapW, measure: rt.staffMeasure, patchPolicy: rt.playPatchPolicy }).lines.length,
  );
}

// [p5-S08] K save-lane passthrough byte with no live GS lane (k3);
// k0 (ExtraMenuLock GS+0x259ae), k1 (ExtraNewRead), k2 (ProfileNewRead,
// cGameProfileMenu dtor @0x16d85e), k4-k9 (collection) and k10 (SwitchSelectBef,
// RunSelectEvent @0x14054a) live directly on `gameSwitch`.
export function rop5PlayFreshKPass(_rt) {
  return { k3: [0, 0] };
} // InitSaveKGameData @0x119e5c

// GameSwitch excel providers, resolved lazily from the live tables like
// rop5CollSheets (boot.js constructs the switch before the sheets bind here):
// SET_08 rows (kind u16@+4, arg u16@+6 @0x11a5a8-aa) for SetSwitchGoalState,
// SET_06 rows (passable s16@+0x24 @0x11a85e) for IsAddablePassChar.
export function rop5PlayGoalSheet(tables) {
  const sheetOf = () => tables?.sheets?.SET_08 ?? null;
  return {
    count: () => sheetOf()?.count ?? 0,
    row: (idx) => {
      const sh = sheetOf();
      if (!sh || !Number.isInteger(idx) || idx < 0 || idx >= sh.count) return { kind: 0, arg: 0 };
      const dv = new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength);
      return { kind: dv.getUint16(idx * sh.stride + 4, true), arg: dv.getUint16(idx * sh.stride + 6, true) };
    },
  };
}
export function rop5PlayPassSheet(tables) {
  const sheetOf = () => tables?.sheets?.SET_06 ?? null;
  return {
    count: () => sheetOf()?.count ?? 0,
    passableField: (charId) => {
      const sh = sheetOf();
      if (!sh || !Number.isInteger(charId) || charId < 0 || charId > sh.count) return -1;
      if (charId === sh.count) return 0; // zero padding past the last row (native reads it)
      const dv = new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength);
      return dv.getInt16(charId * sh.stride + 0x24, true);
    },
  };
}

// [cGameInGameState+0x2f]: only RunEnding @0x1517f0 sets it (EXTRA ending replay, S24)
export function rop5PlayGuestFlag(rt) {
  return rt.ROP5_OFFLINE_NET_GUARD;
} // [GameSwitch+0x27]: the title guest flag, 0 on the v5 offline login

export function rop5PlayNoteSaveFailure(rt, f) {
    rt.lastSaveFailure = Object.freeze({ ...f, at: rt.now() });
    rt.pendingSaveFailure = rt.lastSaveFailure;
    rt.unconsumedSaveFailure = rt.lastSaveFailure;
    if (typeof rt.onSaveFailure === 'function') rt.onSaveFailure(rt.lastSaveFailure);
  }

export function rop5PlayTakeSaveFailure(rt) { const f = rt.pendingSaveFailure; rt.pendingSaveFailure = null; return f; }

export function rop5PlayConsumeSaveFailure(rt) { const f = rt.unconsumedSaveFailure; rt.unconsumedSaveFailure = null; return f; }

export function rop5PlayPersistHost(rt, via = 'host') {
    if (!rt.storage || typeof rt.storage.setItem !== 'function') return null;
    const r = rop5StorageSet(rt.storage, ROP5_HOST_PROFILE_KEY, JSON.stringify(rt.hostProfile.toJSON()));
    if (!r.ok) {
      rt.netLog.push(`host-profile-write-refused:${r.reason.slice(0, 60)}`);
      rt.noteSaveFailure({ via, saveType: null, keys: [r.key], reason: r.reason });
    }
    return r;
  }

export function rop5PlayUploadExtras(rt, via) { // GetExtra 0x42 (bridge @0x20ca80)
    const pairs = rt.serverData.drainExtraDataList();
    if (pairs.length) { rt.hostProfile.mergeExtras(pairs); rt.persistHost(); rt.netLog.push(`offline-upload:extra:${pairs.length}:${via}`); }
  }

export function rop5PlayUploadCollection(rt, via) { // GetCollection 0x40 (bridge @0x20c7a8)
    const pairs = rt.serverData.drainCollDataList();
    if (pairs.length) { rt.hostProfile.mergeCollection(pairs); rt.persistHost(); rt.netLog.push(`offline-upload:coll:${pairs.length}:${via}`); }
  }

export function rop5PlayExtraPopCB(rt) { rt.presentHold = false; rt.session.resolveNet(); }

// [p5-S07] CollectionList + ExtraList replies (OnHttpSuccess @0x187bfe / @0x187cc8 ->
  // SetCollSwitchServerToClient @0x11c684 / SetExtraSwitchServerToClient @0x11c454 per pair).
  // Idempotent; S08 re-runs it after restoring the K newread bits (k6).
export function rop5PlayHydrateCollection(rt) {
    for (let k = 0; k < 4; k += 1) for (const idx of rt.hostProfile.data.collection[k]) rt.gameSwitch.setCollSwitchServerToClient(k, idx, 1);
    for (let k = 0; k < 4; k += 1) for (const idx of rt.hostProfile.data.extra[k]) rt.gameSwitch.setExtraSwitchServerToClient(k, idx, 1);
  }

export function rop5PlayInGameMenuUp(rt) {
  return (rt.router?.stackOf?.() ?? []).some((f) => rt.ROP5_INGAME_MENU_SCREENS.has(f.screen));
}

export function rop5PlaySuspendTimers(rt) {
    if (rt.timerSuspended) return;
    rt.session?.pauseAllTimers(true, rt.now());
    rt.timerSuspended = true;
  }

export function rop5PlayResumeTimers(rt) {
    if (!rt.timerSuspended) return;
    rt.session?.resumeAllTimers(rt.now());
    rt.timerSuspended = false;
  }

export function rop5PlayRefuse(rt, what) {
    rt.refusal = rt.refusal ?? what;
    rt.phase = 'refused';
  }

export function rop5PlayNewSession(rt) {
    if (rt.gameState && typeof rt.gameState.objEventPending !== 'function') {
      rt.gameState.objEventPending = () => rop5FieldObjEventPending(rt.fieldView);
    }
    rt.gameSwitch?.bindSheets?.({ goalSheet: rop5PlayGoalSheet(rt.tables), passSheet: rop5PlayPassSheet(rt.tables) });
    rt.session = createRoP5Session({ chunks: rt.boot.script.streams, gameState: rt.gameState, rng: rt.rng, patchPolicy: rt.playPatchPolicy });
    rt.session.setEndingReplay?.(rt.endingReplay === true); // [state+0x2f] op80 gate (@0x1517f0)
    rt.timerFormDrawn = -1;
    rt.timerMenuReturnMode = null;
    rt.extraPop.reset();
    rt.presentHold = false;
  }

export function rop5PlayApplyPendingVmLanes(rt) {
    if (!rt.pendingVmLanes || !rt.session) return;
    const p = rt.pendingVmLanes;
    rt.pendingVmLanes = null;
    if (p.kind === 'full') rt.session.loadEandDLanes(p.lanes);
    else { rt.session.loadScvars(p.scvars); rt.session.setDefScriptOffset(p.def, true); } // legacy Dg (§2.4f)
  }

export function rop5PlayResetSceneState(rt) {
    rt.print = null;
    rt.printWindow = 0;
    rt.selectDraft = null;
    rt.choiceState = null;
    rt.choiceOpen = false;
    rt.choicePressedIdx = -1;
    rt.rollCancelDown = false;
    rt.effState = rt.rop5CreateEffState();
    rt.monoState = null;
    rt.mapNameState = null;
    rt.bgEffect = createRoP5BgEffectState();
    rt.screenFx = rt.rop5CreateScreenFx();
    rt.printBox = null;
    rt.goalBanner = null;
    rt.cameraState = null;
    rt.cameraSpotlight = createRop5CameraSpotlight();
    rt.tutorialIcon = null;
    rt.tutorialOn = false;
    rt.scrollLocked = false;
    rt.fieldObservable = true;
    rt.flashMove = null;
    rt.subfield = null;
    rt.parentField = null;
    rt.itemChangeBlock = null;
    rt.bgEffectParkTicks = 0;
    rt.invenDrawer = null;
    rt.invenCapture = null;
    rt.invenOpen = false;
    rt.invenTick = 0;
    rt.invenSlideFrames = 0;
    rt.smallGoalToasts = [];
    rt.talkAnimTick = 0;
    rt.choiceAnimTick = 0;
    rt.backlogAppearTick = 0;
    rt.observeCutIdx = 0;
    rt.observeTick = 0;
    rt.observeDone = false;
    rt.talkCharAnims = [null, null, null, null, null];
    rt.popupPark = null; // [p5-AA] X-H4: a new fire never inherits an open form
    rt.collStall = null;
    rt.printPark = false; // [p5-DA] CC H-CC2: same rule for the op71 card
    rt.subsIntro = null; // [p5-DA] plan B: a new fire never inherits the intro
    rt.cutin = null; // [p5-CA] BB H-A: a new fire never inherits a mounted cut-in
    rt.closeup = null;
    rt.closeupPark = false;
    rt.fightSpr = [null, null, null, null]; // [p5-S14] P5-C70: ... nor fight sprites
    rt.deadScreen = null; // [p5-S14] P5-C70: ... nor a dead screen
    rt.staff = null; // [p5-S14] P5-C71: ... nor a staff roll
    rt.staffCapture = null;
    rt.lastRenderPaint = { dead: [], fight: [], staff: null };
    roP5QteExit(rt.qteEngine); // [p5-S13] a new fire never inherits a live QTE (ExitQTE: [0x1a] kept)
    rt.jigsow = null; // [P5-C31] a new fire never inherits a mounted Jigsaw
    rt.jigsowPending = null;
    rt.jigsowInputs = [];
    rt.jigsowGeom = null;
    rt.minigameMounted = null; // [p5-S01] P5-C06: same rule for a minigame mount
    rt.minigamePress = null;
    rt.minigameRefusal = null;
    rt.montage = null; // (P5-C07) a new fire never inherits a montage form
    rt.lockpickGame = null; // [G-MG-2] a new fire never inherits a LockPick game
    rt.lockpickTouch = null;
    rt.dialMachine = null;
    rt.dialPointer = { down: null, move: null, up: false, cancel: false };
    rt.dialSoundsPlayed = 0;
    rt.dialCancelRect = null;
    rt.scratchGame = null; // [P5-C32] a new fire never inherits a scratch card
    rt.scratchPointer = [];
    rt.scratchRefusal = null;
    rt.keypadMachine = null; // [p5-C33] a new fire never inherits a keypad
    rt.keypadQueue = [];
    rt.rollCtl = null; // [P5-C34] a new fire never inherits the roll lock
    rt.rollDrag = null;
    rt.backlog = null; // [G-BL] a new fire/world never inherits form 9 (the event UI is torn down with the scene)
    rt.withheld = []; // [p5-CA] F-BD5: fresh surface-gap note list per fire
    // [p5-HA] GB: a new fire never inherits a mounted field (dialogue scenes
    // start with no room; the field is re-requested on the map/field load).
    rt.fieldView = null;
    rt.fieldMap = null;
    rt.requestedFieldMap = null;
    rt.lastFieldTouch = null;
    rt.fieldCursor = createRoP5CursorState();
    rt.inGame = null;
    rt._fieldDoorSteppedView = null;
    rt.lastBlock = null;
    rt.finishedBlock = null;
    rt.pump = 'idle';
    rt.refusal = null;
  }

export function rop5PlayEnterFire(rt) {
    if (!rt.session) rt.newSession();
    if (rt.phase === 'menu' || rt.phase === 'refused') {
      // A refused session is broken mid-park (the port halted where the
      // engine would have run unknown code): restart it fresh rather than
      // stacking a fire on a stuck pump.
      if (rt.phase === 'refused') rt.newSession();
      rt.resetSceneState();
    }
    rt.applyPendingVmLanes();
  }

/** [p5-S11] cEnvironmentWorld::Pop(1,-1) + Push(5,1,0) -> a fresh cGameInGameState (CreateInstance @0x14f0a4) and
   *  cflUi::CloseUI (vtbl+0x14 @0x199b4e): intro CloseProc @0x158970-0x158994 / @0x1589c6-0x1589ec, route case 2
   *  @0x1600b6-0x1600dc. Scene mounts and the script session start fresh; GameSwitch/Item/K/host profile are globals. */
export function rop5PlayEnterInGame(rt, via) {
    if (rt.router?.closeUI) rt.router.closeUI(via);
    rt.resetSceneState();
    rt.newSession();
    rt.mapLoad = null;
    rt.pendingVmLanes = null;
    rt.world = 'ingame';
    rt.phase = 'done'; // on top, nothing fired yet; the app keeps pumping the loop (scene/done/refused)
    rt.worldLog.push({ world: rt.world, via });
  }

/** [p5-S11] cEnvironmentWorld::Push(3,1,0) -> cGameMainMenuState::Initialize @0x160398 (+ MainMenuForm::OnConstruct's BGM leg). */
export function rop5PlayEnterMainMenu(rt, { via, openRoute = true, focus = -1 } = {}) {
    rt.resetSceneState();
    rt.newSession();
    rt.mapLoad = null;
    rt.pendingVmLanes = null;
    rt.world = 'mainmenu';
    rt.phase = 'done'; // the loop owns the frame: the route rows take the touches
    rt.focusChapter = focus;
    rt.worldLog.push({ world: rt.world, via, focus });
    // Initialize: s_isReplayEnding (0x2b6c14, set only by the S24 ending replay) -> ExtraMenu_Ending @0x1603e4: never set offline.
    if (rt.clearReturnBoast) { // [GS+0x2c1c8] @0x1603b0 -> BoastingMenu::CreateForm @0x1603c4, then strb 0 @0x1603ce
      // [2차 2026-10-22] Native sequence (Initialize @0x160398, re-derived):
      // s_isReplayEnding -> ExtraMenu_Ending form 0x31 (@0x1603e4, never set
      // offline); else GS+0x2c1c8 -> BoastingMenu::CreateForm @0x1236b8 =
      // ShowForm<BoastingMenu>(0x43=67) @0x1236d2 + SetNetworkCB @0x1856bc
      // + StartNetwork(req 0x26, 0,0,0) @0x183dac — and Initialize RETURNS
      // without MainMenuForm::CreateForm (@0x1603c0 is the else tail only).
      // Req 0x26 is the Kakao friend-score fetch (NetCB_Boasting): Kakao is
      // ignored offline (PORT-PLAN §10), so the friend list answers empty
      // and the form stands until its cancel (__CloseForm @0x122a24 outro)
      // — `dismissBoast()` runs that leg and opens the route. The router
      // has no form-67 screen (screens.js: 'boasting' unmounted), so the
      // mount is recorded here, never painted with invented friends.
      rt.eventLog.push('boast-createform:67 (@0x1236b8)');
      rt.netLog.push('boast-net:0x26:offline-empty');
      rt.clearReturnBoast = false; // strb 0 @0x1603ce
      rt.boastPending = true;
    }
    if (openRoute && !rt.boastPending && rt.router?.open) {
      if (Number.isInteger(focus) && focus >= 0) rt.router.open('route', { focusChapter: focus });
      else rt.router.open('route'); // MainMenuForm::CreateForm(-1|row); boast leg returns first (@0x1603c4)
    }
    // MainMenuForm::OnConstruct @0x15e3f6-0x15e418 runs inside CreateForm's
    // ShowForm (form_open 43) leg: no BGM -> ChStopAll + ChSetVolBgm(100,0)
    // + ChPlayBgm(1,0,-1), so the stop/play land AFTER the route opens
    // (native req order: form_open 43 -> bgm_stop 0 -> bgm_play 1).
    const ch0 = typeof rt.audio.snapshot === 'function' ? rt.audio.snapshot().ch?.[0] : null;
    if (!(ch0 && ch0.playing && ch0.index !== -1) && typeof rt.audio.playAudioEvent === 'function') {
      try {
        rt.audio.stopAllForChapter?.();
        rt.audio.playAudioEvent({ k: 'vol', bus: 0, ch: 0, vol: 100 }, { patchPolicy: rt.playPatchPolicy });
        rt.audio.playAudioEvent({ k: 'play', bus: 0, ch: 0, id: ROP5_TITLE_BGM_ID, loop: ROP5_LOOP_INFINITE }, { patchPolicy: rt.playPatchPolicy });
      } catch { /* expected: reducer refusal: the world switch stands */ }
    }
  }

/** [2차 2026-10-22] BoastingMenu cancel: `_pnlTouch_CancelBtn__OnKeypress`
   * -> `__CloseForm` @0x122a24 (visibility outro + FriendScore Hide
   * @0x18c2f8 + BG alpha restore @0x157378); the form dies on its sprite
   * end and the main-menu route takes the touches again. No boast form
   * up -> named refusal. */
export function rop5PlayDismissBoast(rt) {
    if (!rt.boastPending) return rt.frozenPlay({ dismissed: false, reason: 'rop5-play-boast-not-open' });
    rt.boastPending = false;
    rt.eventLog.push('boast-closeform (@0x122a24)');
    if (rt.world === 'mainmenu' && rt.router?.open) rt.router.open('route');
    return rt.frozenPlay({ dismissed: true, via: 0x122a24 });
  }

/** [p5-S11] P5-C13: cGameInGameState::Finalize @0x150310 — slm ResetObserveMode_AllField @0x15031e (no port model),
   *  ChStopAll @0x15032a, FreeState @0x150334, DTor @0x15033a — then the main menu. Router-driven exits may already
   *  have mounted the route. Script-driven exits still own stale forms. */
export function rop5PlayLeaveInGame(rt, via) {
    if (typeof rt.audio.stopAllForChapter === 'function') { try { rt.audio.stopAllForChapter(); } catch { /* expected: best effort */ } }
    const stack = rt.router?.stackOf?.() ?? [];
    const routed = stack.length === 1 && stack[0].screen === 'route';
    if (!routed) rt.router?.closeUI?.(via);
    rt.enterMainMenu({ via, openRoute: !routed });
  }

/** Chapter-clear op83 leaves [ev+0xe8] pending; the host lane returns to RouteMap
 *  only when that pending goMainMenu came from op83. */
export function rop5PlayTakeChapterClearGoMainMenu(rt) {
    if ((rt.session?.goMainMenuOpOf?.() ?? 0) !== 83) return false;
    return rt.session?.takeGoMainMenu?.() === true;
  }

/** OnSpriteEnd_MainForm @0x15fe70 ([GS+0x2c1ac]>15 @0x15fea6-ac is 0 offline): GetMainMenuClearEffect @0x15ff14
   *  -> PlayDirection_ChapterClear @0x15ff20 (@0x15cd0a -> __ChangeState(4) @0x15ca7a, SET_40 463/57) + @0x15ff28. */
export function rop5PlayRouteAppearEnd(rt) {
    if (rt.mainMenuClearEffect !== 1) return null;
    const { setNo, dataIdx } = rt.rop5ChapterClearArtCfg(rt.tables);
    rt.mount?.requestSet(setNo);
    const cuts = rt.mount?.cutData(setNo, dataIdx)?.cuts?.length ?? 15;
    rt.chapterClearDirection = { active: true, setNo, dataIdx, cutIdx: 0, totalCuts: Math.max(1, cuts), frames: 0 };
    rt.eventLog.push(`chapter-clear-direction:start:${setNo}/${dataIdx}`);
    return rt.setMainMenuClearEffect(false, 'cGameMainMenuForm::OnSpriteEnd_MainForm @0x15ff28');
  }

/**
   * `cGameManager::FireScript(int)` CODE 0x10a295 mirror: ensure the script
   * engine exists (`InitScriptEngine` 0x10c7e9 loads file 0 = chunk 1 — the
   * session store does the same eagerly, J-vm §2) and fire one block. This
   * is also the RunEventScript tail (choice branches, @0x150f14).
   */
export function rop5PlayStartBlock(rt, id, { entered = false } = {}) {
    if (!Number.isInteger(id)) rt.playFail(`script id ${String(id)} is not an integer (FireScript 0x10a295 takes the block id directly)`);
    if (!entered) rt.enterFire();
    rt.session.fireBlock(id);
    rt.itemChangeBlock = null;
    rt.lastBlock = id;
    rt.phase = 'scene';
    rt.world = 'ingame';
    return rt.frozenPlay({ status: 'fired', block: id, firedVia: 0x10a295 });
  }

/** [p5-S12] P5-C15: RealRunNewGame(true, row.s16@0x18, -1) @0x151814 for SET_32 row `ch`. `entered`: the caller already
   *  ran the world switch (route crossing). Returns {status: fired|pending|idle|refused, block, entry, map, chapter, …}. */
export function rop5PlayRealRunNewGame(rt, { chapter: ch, via = rt.ROP5_PLAY_NEWGAME_VIA, entered = false } = {}) {
    const row = rt.rop5RouteNodes(rt.tables).find((r) => r.index === ch && r.kind !== 0);
    if (!row) {
      return rt.frozenPlay({ status: 'refused', block: null, entry: null, chapter: ch, reason: `rop5-play-newgame-row-unknown (SET_32 SUBCHAPTER has no row with index ${ch}; CloseProc reads row.s16@0x18 @0x1589ae)` });
    }
    // __Proc_NewGame @0x15a108 (req 0x1e) -> NetCB_CheckNextForm -> __CloseForm(1) -> OnSpriteEnd_CloseProc mode 1 @0x158962
    rt.netLog.push(`offline-reply:0x1e:${rt.ROP5_PLAY_NEWGAME_REPLY.callback}`);
    if (!entered) rt.enterInGame(via); // ChStopBgm @0x15896a, Pop(1,-1) @0x158978, Push(5,1,0) @0x158986, CloseUI @0x158994 (CTor: fresh session)
    rt.chapter = ch; // strh row.s16@0 -> [GS] @0x1589a4
    if (typeof rt.audio.stopAllForChapter === 'function') { try { rt.audio.stopAllForChapter(); } catch { /* expected: best effort */ } } // ChStopAll @0x151828
    rt.session.realRunNewGameState(row.chapterArg, -1); // [0x14]=row+0x18 @0x151850, [0x20]=-1 @0x151864
    rt.loadDataType(0, 0, { via }); // @0x151870: InitEandD (SetNewGame) + SaveSfAFile(2) + SaveSfDgFile(GS+0) — Dg carries [0x14], [0x20]=-1
    // LoadDataType(6) @0x15187a: User passthrough (S08 §1.3d)
    rt.loadStateMap(3, { via, firstPlay: true }); // SetGameState(3,1) @0x151888 -> LoadField @0x14f110
    const r = rt.runMapFirstExec();
    const base = { map: row.chapterArg, chapter: ch, reply: rt.ROP5_PLAY_NEWGAME_REPLY, via };
    if (r?.pending) return rt.frozenPlay({ ...base, status: 'pending', block: null, entry: null, via: 'map-load-pending' });
    if (r?.fired) return rt.frozenPlay({ ...base, status: 'fired', block: r.block, entry: r.block, firedVia: 0x150f14, via: r.via });
    const last = rt.loadLog.at(-1);
    return rt.frozenPlay({ ...base, status: 'idle', block: null, entry: null, via: r?.via ?? 'band-unstaged', reason: last?.reason ?? null });
  }

/** [p5-S12] the title New Game (intro RBB2 -> req 0x1e reply). No argument = the row the title was started for
   *  (`introChapter`: introStartUp/introRowChapter, else ROP5_BOOT_INTRO_CHAPTER). */
export function rop5PlayNewGame(rt, { chapter: ch } = {}) {
    if (rt.phase === 'scene') return rt.frozenPlay({ status: 'running', block: rt.lastBlock });
    if (ch !== undefined && !(Number.isInteger(ch) && ch >= 0 && ch <= 999)) rt.playFail(`chapter ${String(ch)} outside the s16 save range 0..999`);
    const out = rt.realRunNewGame({ chapter: ch === undefined ? rt.introChapter : ch, via: rt.ROP5_PLAY_NEWGAME_VIA });
    rt.onState({ phase: rt.phase, ...out });
    return out;
  }

// [G-MG-2] SET_27 row read (SetLockPickParam @0x165292: the xls lane
  // at [xls+0x60], 40-byte rows of 20 s16). Returns null when the sheet
  // or the row is absent — the caller keeps the named park, never a
  // guessed cylinder set.
export function rop5PlayLockpickRowOf(rt, rowIndex) {
    const sheet = rt.tables?.sheets?.SET_27;
    if (!sheet || !Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= sheet.count) return null;
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    const base = rowIndex * sheet.stride;
    return Array.from({ length: 20 }, (_, i) => dv.getInt16(base + i * 2, true));
  }

// [P5-C31] Mount the form-37 controller once geometry exists. Source
  // order: the host-published board (a bare rect: tray=board, no CancelBtn
  // rect), else the shipped form's placed rects via the router's form 37
  // (rop5RouterForms parses it; `router.formOf(37)`). No geometry yet ->
  // stay pending; the frame retries while the park holds (never a refused
  // board-unpinned, never an invented rect).
export function rop5PlayMountJigsow(rt) {
    if (rt.jigsow || !rt.jigsowPending) return;
    let geom = null;
    const pub = typeof rt.jigsowBoard === 'function' ? rt.jigsowBoard(rt.jigsowPending) : rt.jigsowBoard;
    if (pub && ['x', 'y', 'w', 'h'].every((k) => Number.isInteger(pub[k]))) {
      geom = { board: { ...pub }, tray: { ...pub }, cancel: null };
    } else {
      const form = rt.router?.formOf?.(37);
      if (form) {
        try { geom = roP5JigsowFormGeometry(form, rt.surface.width, rt.surface.height); } catch { geom = null; }
      }
    }
    if (!geom) { rt.refuse('rop5-play-jigsow-form37-unavailable'); return; }
    try {
      rt.jigsow = createRoP5Jigsow({
        tables: rt.tables, row: rt.jigsowPending.row, success: rt.jigsowPending.success,
        cancel: rt.jigsowPending.cancel, board: geom.board, tray: geom.tray,
        // the process Rand stream (cflRandom::Rand @0x1c1b30) rides the
        // session dice stream the host injected (VM RandN's own source);
        // the native per-Run Srand reseed is an unmodelled seam (mg-jigsow).
        rand: rt.rng ?? (() => Math.floor(Math.random() * 0x100000000)),
      });
      rt.jigsowGeom = geom;
      rt.jigsow.geometry = geom;
      rt.eventLog.push(`jigsow:open:row${rt.jigsowPending.row}:img${rt.jigsow.image}`);
      rt.jigsowPending = null;
    } catch (err) {
      rt.jigsowPending = null;
      rt.refuse(`rop5-play-jigsow:${String(err?.message ?? err)}`);
    }
  }

// [p5-EA DC §3] tear down a mounted VM frame BY NAME (router.vmClose),
  // so a screen layered under another still leaves when its own park
  // resolves — close() was top-of-stack only, which let a stale frame
  // swallow later touches. Falls back to close() if vmClose is absent.
export function rop5PlayTeardownRouterScreen(rt, screen) {
    if (rt.router.vmClose) { rt.router.vmClose(screen); return; }
    if (rt.router.stackOf().some((f) => f.screen === screen)) rt.router.close();
  }

export function rop5PlayDrainRouterTerminalVerb(rt, v) {
    // [p5-FA] Task 4: the game-over popup's answer legs
    // (RunGameOverRetryScp @0x142454). NO (declined) is the offline-actionable
    // give-up that runs the chapter-clear; YES (retry) re-fires the
    // checkpoint (a DIFFERENT block, so this one must not `done`). The
    // SURFACE (the game-over form) is P5-FC's; it queues these verbs.
    // [p5-GA] FC H-FC1: tear the mounted frame down here too. The
    // release-inside leg ALSO closes via roP5GameOverActivate's
    // `{type:'close'}` fx (dispatchVmRow), but teardown('gameover') is
    // the by-name removal (closeForm @0x1a0634-shape, the vmClose leg
    // the inquiry/subs parks already use), so a re-entered death never
    // inherits a stale popup and anything layered above the card leaves
    // with it.
    // [p5-GA] INVARIANT: `RunGameOverRetryScp` @0x14247e fires the picked
    // id through `RunEventScript` @0x150ea4 with b3=1 (ABSOLUTE @0x14247a —
    // the add @0x150f0e never lands for retry): the absolute id itself can
    // name a block the standalone walk cannot load (a playthrough-context
    // seam, the same class as the select-answer tails). The fire is guarded and
    // named; the release ([ev+0x23c] @0x142468) already landed, so the
    // block ends at `rop5-play-event:rop5-vm: unknown-block:...` (the
    // census's branch-def-gated class) — never a throw out of frame().
    if (v.verb === 'answerGameOverRetryGiveUp' || v.verb === 'answerGameOverRetryConfirm') {
      const yes = v.verb === 'answerGameOverRetryConfirm';
      try { rt.session.answerGameOverRetry(yes); } catch (err) { rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      rt.eventLog.push(`gameover-retry:${yes ? 'retry' : 'giveup'}`);
      rt.teardownRouterScreen('gameover');
      return true;
    }
    // [p5-S02] P5-C42: the time-up card's answer legs
    // (PopupTime_PopupCB @0x13e50c). Same guarded-fire invariant as the
    // retry leg above: the picked id fires ABSOLUTE (b3=1) inside
    // `session.answerPopupTimeUp`, the release byte lands after the
    // fire, and an unloadable target becomes the named play-event
    // refusal — never a throw out of frame().
    if (v.verb === 'answerPopupTimeUpYes' || v.verb === 'answerPopupTimeUpNo') {
      const yes = v.verb === 'answerPopupTimeUpYes';
      // A stale queued verb (the public API already answered this park)
      // must not fire the other branch: the native callback runs once.
      if (!rt.session.waits().includes('timeup')) { rt.teardownRouterScreen('timeup'); return true; }
      try { rt.session.answerPopupTimeUp(yes); } catch (err) { rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      rt.eventLog.push(`popup-timeup:${yes ? 'yes' : 'no'}`);
      rt.teardownRouterScreen('timeup');
      return true;
    }
    // [p5-S05] A-01: a subs release (ProcSubs state 10 @0x1803e4-8) keeps
    // form 0x22 open — only EndSubs/state-12 (`close:true`) tears the
    // stacked SCREEN down. ExitInsight @0x140e8c always tears form 22 down.
    if (v.verb === 'resolveSubs') {
      try { rt.session.resolveSubs?.(v.close === true); } catch (err) { rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      rt.eventLog.push(`resolveSubs:${v.close === true ? 'close' : 'release'}`);
      if (v.close === true) rt.teardownRouterScreen('subs');
      return true;
    }
    return false;
  }

export function rop5PlayDrainRouterVmVerb(rt, v) {
    // [p5-DA] CC H-CC1/H-CC2: the popup-char close (@0x1440b2 -> @0x13fce0)
    // and the printpopup AllTouch release (@0x12e34a) also clear their
    // park mirrors here, so a following real op109-113 popup never
    // inherits a stale `popupPark`/`printPark`.
    if (v.verb === 'closePopup' && rt.popupPark) rt.closeAcquisitionPopup();
    if (v.verb === 'resolvePrintPopup') {
      rt.printPark = false;
      rt.teardownRouterScreen('popup'); // [p5-EA] the common-popup card frame leaves
    }
    if (v.verb === 'resolveWorldMap') {
      const a = Array.isArray(v.args) ? v.args : [-1, -1];
      rt.worldMapPark = null;
      rt.rop5SelectWorldMapLocation({
        teardown: () => rt.teardownRouterScreen('worldmap'),
        session: rt.session, loadStateMap: rt.loadStateMap, mapEdge: rt.mapEdge, mapBandOf: rt.mapBandOf,
        logEvent: (m) => rt.eventLog.push(m),
      }, a[0] ?? -1, a[1] ?? -1);
      return;
    }
    if (rt.drainRouterTerminalVerb(v)) return;
    const verbArgs = Array.isArray(v.args) ? v.args : null;
    if (verbArgs) {
      // [p5-S05] P5-C02: arg-carrying verbs FIRE (ExitInquiryAns
      // @0x140c94 / the insight S4 form SetSwitchEvent). An unloadable
      // target is the named play-event seam, never a throw out of frame().
      try { rt.session[v.verb]?.(...verbArgs); } catch (err) { rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      rt.eventLog.push(`${v.verb}:${verbArgs.join(',')}`); // e.g. 'resolveInquiryAns:14'
    } else {
      rt.session[v.verb]?.();
    }
    // [p5-DA] ExitInsight @0x140e8c tears form 22 down — the stacked SCREEN
    // must leave with its park, or it swallows every later touch.
    if (v.verb === 'resolveInsight') rt.teardownRouterScreen('insight');
  }

/** RouteMap node tap -> Form 44 Intro; seeds the tapped chapter and keeps focus for Cancel -> RouteMap. */
export function rop5PlayOpenIntroForNode(rt, enter = {}) {
  const rec = typeof enter === 'number' ? { node: enter } : (enter ?? {});
  let node = null;
  if (Number.isInteger(rec.node)) node = rec.node;
  else if (Number.isInteger(rec.nodeIndex)) node = rec.nodeIndex;
  else if (Number.isInteger(rec.chapter)) node = rec.chapter;
  if (node === null) return false;
  let rate = 0;
  if (Number.isFinite(rec.completionRate)) rate = rec.completionRate;
  else if (Number.isFinite(rec.completion)) rate = rec.completion;
  const via = rec.via ?? 'RouteMap node-select -> Form 44 Intro (cGameMainMenuIntro::CreateForm @0x160082)';
  rt.resetSceneState?.();
  rt.phase = 'menu';
  rt.world = 'title';
  rt.chapter = node;
  rt.introChapter = node;
  rt.introCompletionRate = rate;
  rt.focusChapter = node;
  try { rt.introStartUp?.({ chapter: node, completionRate: rate }); } catch { /* expected: probe refusal keeps the intro open */ }
  rt.enterIntroPending = Object.freeze({
    ...rec,
    node,
    chapter: node,
    origin: rec.origin ?? 'route',
    completionRate: rate,
    focusChapter: node,
    via,
  });
  rt.worldLog?.push(Object.freeze({ world: 'title', via }));
  rt.eventLog?.push('route-enter-intro');
  return true;
}

function rop5PlayDrainEnterGame(rt) {
  const enter = rt.router.takeEnterGame?.();
  if (!enter) return;
  const node = Number.isInteger(enter.node) ? enter.node
    : (Number.isInteger(enter.nodeIndex) ? enter.nodeIndex : null);
  if (node === null) {
    rt.routeEvent = `pending:${String(enter.via ?? '').slice(0, 40)}`;
    rt.withheld.push({
      k: 'enter-game',
      via: String(enter.via ?? '').slice(0, 60),
      name: 'rop5-play-enter-game-node-unpinned (route tap reached the crossing; the selected node id is the P5-FC route-selection handoff — never a guessed block)',
    });
    return;
  }
  if (enter.openIntro === true) {
    let opened = null;
    if (typeof rt.openIntroForNode === 'function') opened = rt.openIntroForNode(enter);
    else opened = rop5PlayOpenIntroForNode(rt, enter);
    if (opened === false) opened = rop5PlayOpenIntroForNode(rt, enter);
    if (opened === false) {
      rt.routeEvent = `pending:${String(enter.via ?? '').slice(0, 40)}`;
      return;
    }
    rt.routeEvent = `intro:${node}`;
    rt.eventLog.push(`enter-game:intro:${node}`);
    return;
  }
  const r = rt.crossChapter(node, { via: rt.ROP5_ROUTE_ENTER_GAME_VIA });
  rt.eventLog.push(`enter-game:cross:${node}->${r.leg}`);
  rt.routeEvent = `cross:${node}->${r.leg}`;
}

export function rop5PlayDrainRouterPrePump(rt) {
    // ---- [p5-GA] FC H-FC1 ordering fix: drain the router's queued park verbs
    // (and the route `enter-game` cross) BEFORE the script pump, so a tap that
    // answers a park lands in the SAME frame it was made. The engine writes the
    // answer byte in the form's own leg — `GameOverRetry_PopupCB` @0x14248d ->
    // `RunGameOverRetryScp` @0x142454 `strb #1,[ev+0x23c]` fires on the close-
    // sprite end, before the next script poll reads it (@0x1104ba). The old
    // post-paint drain made frame N refuse the (now un-mounted) park even
    // though the same frame's NO tap had already answered it — the death blocks
    // "stalled at refusal" one frame too early. ----
    if (!rt.router) return;
    // [p5-S11 mfix A-01] PopupCB_BackToMainMenu YES -> exit-4 arm @0x151efe (CloseUI @0x151f0a, Pop(1,-1) @0x151f16,
    // Push(3,1,0) @0x151f24), enter-intro, and route appear -> PlayDirection_ChapterClear (@0x15ff20) run even
    // before a script session is constructed (main-menu route screen).
    rt.drainWorldTransition();
    if (!rt.session) return;
    for (const v of rt.router.vmVerbs()) rt.drainRouterVmVerb(v);
    // RouteMap node tap -> Form 44 Intro (cGameMainMenuIntro); direct
    // crossChapter belongs only to an already-confirmed Intro play/replay start.
    rop5PlayDrainEnterGame(rt);
    // [p5-S09] P5-C44: EventProc_LoadingBtn @0x149f98 YES -> LoadDataType(1,0) @0x149fae + SetGameState(4,1) @0x149fc2.
    const loadReq = rt.router.takeLoadRequest?.();
    if (loadReq) {
      // SetGameState(4,1) -> LoadState(1) @0x150cbc -> cGameInGameEvent::Init @0x1464b4: same in-game state, fresh event layer.
      // [p5-S11] U1: 'done' (not 'menu') keeps the app's pump on the loop; 'menu' handed the frame back to the title.
      rt.resetSceneState();
      rt.newSession();
      rt.phase = 'done';
      const ld = rt.loadDataType(1, 0, { via: loadReq.via });
      const pos = rt.positionOf();
      // a loaded Dg already restored scvars/def; pos-only storage carries them (resumePosition's shape guards, posLanesOf)
      const pl = ld.dg === 'loaded' ? null : rt.posLanesOf(pos);
      rt.loadStateMap(4, { via: loadReq.via, fallback: pos && pos.chapter === rt.chapter && Number.isInteger(pos.block) && pos.block >= 1000
        ? { kind: 'pos', block: pos.block, afterItem: pos.afterItem, def: pl?.def ?? null, scvars: pl?.scvars ?? null } : null });
    }
    // [p5-S11] P5-C13: the leave-game / route-opened drain ran above (drainWorldTransition), before the enter-game leg.
  }

export function rop5PlayStepGenericAndMontageMinigames(rt) {
    // [p5-S01] P5-C06: step the mounted minigame controller once per parked
    // frame with the tap the player landed this frame (or none). On its
    // terminal the verdict runs `RunEventScript` @0x150ea4 with the result
    // id + defOffset (b3=0 at all seven fireSites) — the resolve verb owns
    // BOTH the release and the fire, so the loop just calls it. An
    // un-loadable target refuses as `rop5-play-event:` (the census
    // `branch-def-gated` seam), exactly like the QTE leg above.
    if (rt.minigameMounted && rt.session?.waits?.().some((x) => x.startsWith('minigame-'))) {
      const mgEntry = rop5MinigameForWaitKind(
        rt.session.waits().find((x) => x.startsWith('minigame-')),
      );
      rt.minigameMounted = stepRoP5MinigameController(rt.minigameMounted, { press: rt.minigamePress });
      rt.minigamePress = null;
      if (rt.minigameMounted.done && mgEntry && typeof rt.session[mgEntry.verb] === 'function') {
        const resultId = rt.minigameMounted.resultId;
        try {
          rt.session[mgEntry.verb](resultId);
        } catch (err) {
          rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`);
        }
        rt.eventLog.push(`minigame:${mgEntry.game}:${resultId === null ? 'none' : resultId}`);
        rt.minigameMounted = null;
        rt.minigameRefusal = null;
      }
    }
    // (P5-C07) tick the mounted montage form's ForeLayer fade once per
    // parked frame (_pnlForeLayer__OnDraw @0x16625c: opening -10/frame,
    // closing +10/frame). On the close terminal the S01 verb fires
    // RunEventScript([0x270]) @0x150ea4 band-relative (b3=0 @0x1662c4)
    // and releases the park (an un-loadable target refuses by name).
    if (rt.montage && rt.session?.waits?.().includes('minigame-montage')) {
      rt.montage = roP5MontageTick(rt.montage);
      if (rt.montage.finished) {
        const fired = rt.montage.fired;
        // RunEventScript @0x150f02-10 adds [state+0x20] gated only by
        // [0x4b] + the absolute-call arg (the [0x24] lock gates only the
        // offset WRITE): the S01 verb applies the band lock-on or off
        // (native: 11 + 131000 -> 131011 both ways).
        try {
          rt.session.resolveMinigameMontage(fired);
        } catch (err) {
          rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`);
        }
        rt.eventLog.push(`montage:${fired === null ? 'none' : fired}`);
        rt.montage = null;
      }
    }
  }

export function rop5PlayStepLockpickMinigame(rt) {
    // [G-MG-2] step the mounted form-36 LockPick game once per parked
    // frame with the touch sample the player fed it. On its outro the
    // S01 verb fires RunEventScript([0x110]) @0x150ea4 band-relative
    // (b3=0 @0x1654c0) and releases the park.
    if (!rt.lockpickGame || !rt.session?.waits?.().includes('minigame-lockpick')) return;
    rt.lockpickGame = stepRoP5LockPick(rt.lockpickGame, rt.lockpickTouch ?? {});
    rt.lockpickTouch = null;
    for (const id of rt.lockpickGame.sounds.splice(0)) {
      try { rt.audio.playUiSound?.(id); } catch { /* expected: : state stands */ }
      rt.eventLog.push(`lockpick-sound:${id}`);
    }
    if (!rt.lockpickGame.done) return;
    const fired = rt.lockpickGame.fired;
    try {
      rt.session.resolveMinigameLockpick(fired);
    } catch (err) {
      rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    rt.eventLog.push(`lockpick:${fired === null ? 'none' : fired}`);
    rt.lockpickGame = null;
  }

export function rop5PlayStepJigsowMinigame(rt) {
    // [P5-C31] step the mounted Jigsaw once per parked frame (the native
    // _pnlProc__OnDraw @0x163a41 cadence: draw, then the state driver).
    // On SetDead the S01 verb fires RunEventScript([0xf4]) @0x163b52
    // band-relative (b3=0); an un-loadable target refuses by name.
    // Queued PlayUISoundFx ids sound through the executor's UI channel.
    if (!rt.session?.waits?.().includes('minigame-jigsow')) return;
    if (!rt.jigsow && rt.jigsowPending) rt.mountJigsow();
    if (!rt.jigsow) return;
    // __Update @0x16374c takes only one input leg per draw. A pointerup
    // received with the press stays queued for the next frame.
    const input = rt.jigsowInputs.shift();
    if (input) handleRoP5JigsowInput(rt.jigsow, input);
    stepRoP5Jigsow(rt.jigsow);
    for (const id of takeRoP5JigsowSounds(rt.jigsow)) {
      rt.eventLog.push(`jigsow-sound:${id}`);
      try { rt.audio.playUiSound?.(id); } catch { /* expected: : the move stands */ }
    }
    if (!rt.jigsow.finished) return;
    const fired = rt.jigsow.fired;
    try {
      rt.session.resolveMinigameJigsow(fired);
    } catch (err) {
      rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    rt.eventLog.push(`jigsow:${fired === null ? 'none' : fired}`);
    rt.jigsow = null;
    rt.jigsowInputs.length = 0;
    rt.jigsowGeom = null;
  }

export function rop5PlayStepScratchMinigame(rt) {
    // [P5-C32] step the mounted scratch controller once per parked
    // frame: drain the pointer records the player landed, advance the
    // state legs, and on the exit frame fire the result script the
    // form's own draw leg fires (`RunEventScript([0xc8])` @0x150ea4,
    // mirrored by the S01 verb with the defOffset add) and release the
    // park. No input + no reveal → the card honestly waits — never a
    // fabricated completion.
    if (!rt.scratchGame || !rt.session?.waits?.().includes('minigame-scratch')) return;
    // Late host art: fore sizes that were unloaded at install land
    // here (mount imageSize kicks the load; null until it lands).
    if (rt.mount && roP5ScratchSurface(rt.scratchGame).refusals.length > 0) {
      const late = [];
      for (let i = 0; i < rt.scratchGame.fores.length; i += 1) {
        late.push(rt.rop5MountRawImageSize(rt.mount, rt.scratchGame.imageId, i + 2));
      }
      if (late.some((s) => s)) setRoP5ScratchForeSizes(rt.scratchGame, late);
    }
    if (rt.mount) rt.scratchGame.coverSizes = [0, 1].map((i) => rt.rop5MountRawImageSize(rt.mount, rt.scratchGame.imageId, i));
    // Native samples the CURRENT held position once per frame; multi-event swipe bursts sample intermediate holds before up.
    rt.rop5DrainScratchPointerQueue(rt.scratchGame, rt.scratchPointer, rt.audio, rt.eventLog);
    rt.scratchPointer = [];
    for (const f of stepRoP5Scratch(rt.scratchGame)) {
      if (f.type !== 'sound') continue;
      rt.eventLog.push(`scratch:sound${f.id}`);
      try { rt.audio.playUiSound?.(f.id); } catch { /* expected: : sound is best-effort */ }
    }
    if (!rt.scratchGame.finished) return;
    const fired = rt.scratchGame.firedScript;
    try {
      rt.session.resolveMinigameScratch(fired);
    } catch (err) {
      rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    rt.eventLog.push(`scratch:${fired === null ? 'none' : fired}`);
    rt.scratchGame = null;
    rt.scratchPointer = [];
  }

export function rop5PlayStepKeypadMinigame(rt) {
    // [p5-C33] Step the mounted keypad once per parked frame: the queued
    // release-in key first (native handlers run on the touch event),
    // then one draw tick (ForeLayer/BGLayer counters @0x16423c/0x1642d0).
    // Queued PlayUISoundFx ids (56/57/58/59) sound through the UI lane.
    // On the exit edge the draw fired RunEventScript([0x13c]) @0x1642a4
    // and closed the form — the S01 verb performs that fire
    // (defOffset add included) and releases the park.
    if (!rt.keypadMachine || !rt.session?.waits?.().includes('minigame-keypad')) return;
    // Every queued release-in lands, in arrival order (the engine runs
    // each OnKeypress on its touch event @0x1a067e).
    for (const queued of rt.keypadQueue) pressRoP5Keypad(rt.keypadMachine, queued, 3);
    rt.keypadQueue = [];
    tickRoP5Keypad(rt.keypadMachine);
    for (const id of takeRoP5KeypadSounds(rt.keypadMachine)) {
      try {
        rt.audio.playUiSound(id); // PlayUISoundFx @0x10f758
      } catch { /* expected: : UI-table channel unproven (G §1.4): the verdict stands. */ }
    }
    if (!rt.keypadMachine.finished) return;
    const fired = rt.keypadMachine.result;
    try {
      rt.session.resolveMinigameKeypad(fired);
    } catch (err) {
      rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    rt.eventLog.push(`keypad:${fired === null || fired < 0 ? 'none' : fired}`);
    rt.keypadMachine = null;
  }

export function rop5PlayStepRollMinigame(rt) {
    // [P5-C34] step the mounted RollNumberLock controller once per parked
    // frame. Sounds are the UI-table ids the native plays (60 settle /
    // 62 success / 63 cancel). On the closing draw's terminal the result
    // [0xd8] runs through RunEventScript @0x150ea4 (+defOffset @0x150f0e)
    // and the park releases through the S01 verb.
    if (!rt.rollCtl || !rt.session?.waits?.().includes('minigame-roll-number-lock')) return;
    for (const f of stepRoP5RollNumberLock(rt.rollCtl)) {
      if (f.type !== 'sound') continue;
      try { rt.audio.playUiSound(f.sound); } catch { /* expected: : click may miss; state stands */ }
    }
    if (!rt.rollCtl.closed) return;
    const fired = rt.rollCtl.fired;
    try {
      rt.session.resolveMinigameRollNumberLock(fired);
    } catch (err) {
      rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    rt.eventLog.push(`roll:${fired === null ? 'none' : fired}`);
    rt.rollCtl = null;
    rt.rollDrag = null;
  }

export function rop5PlayStepDialMinigame(rt) {
    // [G-MG-7] step the mounted dial controller once per parked frame:
    // drain the captured pointer legs (press -> rotate -> release-to-
    // enter / cancel), then the frame clock (fade-in, verdict pass,
    // fade-out). On finish the form fires RunEventScript([0x144])
    // @0x1624e8 — mirrored like the QTE leg above — and
    // `session.resolveMinigameDialLock` releases the park.
    if (!rt.dialMachine || !rt.session?.waits?.().includes('minigame-dial-lock')) return;
    rt.dialMachine = rt.rop5StepDialPointer(rt.dialMachine, rt.dialPointer);
    rt.dialPointer = { down: null, move: null, up: false, cancel: false };
    rt.dialMachine = stepRoP5DialLock(rt.dialMachine);
    // Route newly accrued tick/hint/verdict sounds (PlayUISoundFx
    // 63-67 @0x10f758) to the audio lane as they land.
    while (rt.dialSoundsPlayed < rt.dialMachine.sounds.length) {
      const id = rt.dialMachine.sounds[rt.dialSoundsPlayed];
      rt.dialSoundsPlayed += 1;
      try {
        rt.audio.playUiSound(id);
      } catch { /* expected: : UI-table channel unproven: the dial state stands (choice pattern). */ }
    }
    if (!rt.dialMachine.finished) return;
    const fired = rt.dialMachine.fired;
    try {
      rt.session.resolveMinigameDialLock(fired);
    } catch (err) {
      rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    rt.eventLog.push(`dial:${fired === null ? 'none' : fired}`);
    rt.dialMachine = null;
    rt.dialCancelRect = null;
  }

function rop5PlayStepFieldSurfaces(rt) {
  const skip = Boolean(rt.session?.state?.()?.skip);
  if (rt.fieldView) {
    rt.fieldView = rop5FieldCameraStep(
      stepRoP5FieldView(rt.fieldView, (setNo) => (rt.mount?.parsed ? rt.mount.parsed(setNo) : null)),
      { skip },
    );
    rt._fieldDoorSteppedView = rt.fieldView;
  }
  if (rt.cameraSpotlight) {
    rt.cameraSpotlight = stepRop5CameraSpotlight(rt.cameraSpotlight, { skip });
  }
  if (rt.flashMove) {
    if (skip) {
      rt.flashMove = { ...rt.flashMove, cx: rt.flashMove.tx, cy: rt.flashMove.ty, done: true };
    } else if (!rt.flashMove.done) {
      const fm = rt.flashMove;
      const stepAxis = (cur, dest) => (Math.abs(dest - cur) <= fm.speed ? dest : cur + Math.sign(dest - cur) * fm.speed);
      const cx = stepAxis(fm.cx, fm.tx);
      const cy = stepAxis(fm.cy, fm.ty);
      rt.flashMove = { ...fm, cx, cy, done: cx === fm.tx && cy === fm.ty };
    }
  }
}

export function rop5PlayStepRouterVmViews(rt) {
    // [p5-CA] BC H2: advance each mounted screen's per-frame countdowns
    // (inquiry flash/shake @0x140d74/@0x140d0c; subs film/reveal). The
    // taps' park verbs drain BEFORE the pump now ([p5-GA] FC H-FC1 fix);
    // this section owns only the per-frame screen state.
    // [p5-HA] GB: advance the mounted field's fade/motion sweep once per frame
    // (±10/frame ProcChangeFade @0x1960d8/@0x196658) — a pure runtime step,
    // never an invented operand. Per-object visible/motion/fade TARGETS are the
    // field-move / obj op→element mapping the VM does not resolve offline (GB
    // §Handoff: "op→element targeting stays the host's job"), so the room's
    // own state advances while an obj/field event without a resolved target
    // remains a recorded no-op — never a guessed element index.
    rop5PlayStepFieldSurfaces(rt);
    if (!rt.router) return;
    const iv = rt.router.vmViewOf?.('inquiry');
    if (iv) {
      // _cusCharDraw__OnDraw @0x17bfbc-ec runs before pnlTimerNum (reg 1
      // before reg 7): state-1 un-pause, then draw/expire.
      if (roP5InquiryTimerRuns(iv) && !rt.inGameMenuUp()) rt.session.inquiryTimerPause?.(false);
      const timerExpired = roP5InquiryTimerShown(iv) && rt.session.inquiryTimerExpired?.() === true;
      const n = roP5InquiryTick(iv, { timerExpired });
      rt.router.vmSetView('inquiry', n);
      for (const f of n.fx ?? []) rt.applyInquiryFx(f);
    }
    const sv = rt.router.vmViewOf?.('subs');
    if (sv) {
      // [p5-DA] CC H-CC3: `roP5SubsTick` returns the NEW VIEW carrying
      // `view.fx` (P5-CC contract, inquiry.js @613-637); the terminal
      // `{type:'vm-verb',verb:'resolveSubs'}` is drained here.
      const n = roP5SubsTick(sv);
      if (n !== sv) {
        rt.router.vmSetView('subs', n);
        for (const f of n.fx ?? []) rt.applySubsFx(f);
      }
    }
    // [p5-S05] P5-C04: advance the insight verdict machine (SetInsightState
    // @0x17cf90). Each tick is one sprite end: correct S4 -> sound 95 ->
    // the AllTouch tap @0x17c9ca -> S6 (11 frames) -> S7 ExitInsight(id)
    // @0x140e94; wrong -> candle-- and retry until empty. S7 writes the
    // candle lane ([ev+0x185] @0x17d5b2), SetDead(1) @0x17d5b6 tears the
    // form down, then ExitInsight fires the d/e script band-relative.
    const cv = rt.router.vmViewOf?.('insight');
    if (cv && !cv.done) {
      const n = rop5InsightTick(cv);
      if (n !== cv) {
        rt.router.vmSetView('insight', n);
        for (const f of n.fx) rt.applyInsightFx(f);
      }
    }
  }

const ROP5_SMALL_GOAL_SLIDE_TICKS = 5;
const ROP5_SMALL_GOAL_CHECK_TICKS = 10;
const ROP5_SMALL_GOAL_HOLD_TICKS = 40;
const ROP5_SMALL_GOAL_HOLD_COUNTER_TICKS = 50;
const ROP5_SMALL_GOAL_FADE_TICKS = 5;

function rop5PlayCutDataFn(rt) {
  if (typeof rt.mount?.cutData === 'function') return (setNo, dataIdx) => rt.mount.cutData(setNo, dataIdx);
  if (typeof rt.cutData === 'function') return (setNo, dataIdx) => rt.cutData(setNo, dataIdx);
  return () => null;
}

function rop5PlayStepInvenAnim(rt) {
  const drawerOpen = rt.invenDrawer?.open === true;
  const opened = drawerOpen && rt._invenDrawerOpen !== true;
  const wasOpen = rt.invenOpen === true;
  if (drawerOpen) rt.invenOpen = true;
  else if (rt._invenDrawerOpen === true) rt.invenOpen = false;
  rt._invenDrawerOpen = drawerOpen;
  if (rt.invenOpen !== true && !drawerOpen) return;
  rt.invenOpen = true;
  if (opened || (!wasOpen && !Number.isFinite(rt.invenSlideFrames))) rt.invenSlideFrames = 5;
  rt.invenTick = (Number.isFinite(rt.invenTick) ? rt.invenTick : 0) + 1;
  const slide = Number.isFinite(rt.invenSlideFrames) ? rt.invenSlideFrames : 0;
  if (slide > 0) rt.invenSlideFrames = slide - 1;
}

function rop5PlayStepFieldCursor(rt, cutData) {
  const source = rt.inGame !== undefined && rt.inGame !== null ? rt.inGame : rt.fieldCursor;
  if (source === undefined || source === null) return;
  const cursor = source && typeof source === 'object' ? source : null;
  const itemActive = Boolean(cursor) && Number.isInteger(cursor.itemSetNo) && cursor.itemSetNo >= 0
    && Number.isInteger(cursor.itemImgNo) && cursor.itemImgNo >= 0;
  if (cursor && cursor.mode === -1 && !itemActive) return;
  let next = stepRoP5CursorAnim(source, cutData);
  if (itemActive) {
    next = { ...next, itemTick: (cursor.itemTick ?? 0) + 1, itemOnce: false };
    if (next.itemTick >= ROP5_CURSOR_ITEM_TICKS) next.mode = -1;
  }
  rt.fieldCursor = next;
  if (rt.inGame !== undefined && rt.inGame !== null) rt.inGame = next;
}

function rop5PlayStepFieldDoor(rt) {
  if (!rt.fieldView || !Array.isArray(rt.fieldView.objects)) return;
  if (rt._fieldDoorSteppedView === rt.fieldView) return;
  const lookup = (setNo) => (rt.mount?.parsed ? rt.mount.parsed(setNo) : null);
  let changed = false;
  const objects = rt.fieldView.objects.map((o) => {
    if (!o || o.door !== true) return o;
    const next = stepRoP5DoorAnim(o, lookup);
    if (next !== o) changed = true;
    return next;
  });
  if (changed) {
    rt.fieldView = { ...rt.fieldView, objects };
    rt._fieldDoorSteppedView = rt.fieldView;
  }
}

function rop5PlayStepObserveSweep(rt) {
  if (!rt.hudState || !rt.fieldView) return;
  if (rt.hudState.observeActive !== true) {
    rt.observeCutIdx = 0;
    rt.observeTick = 0;
    rt.observeDone = false;
    rt.hudState.observeCutIdx = 0;
    rt.hudState.observeDone = false;
    if (rt.fieldView && (rt.fieldView.observeCutIdx || rt.fieldView.observeTick || rt.fieldView.observeDone)) {
      rt.fieldView = { ...rt.fieldView, observeCutIdx: 0, observeTick: 0, observeDone: false };
    }
    return;
  }
  const current = Math.max(
    Number.isFinite(rt.observeCutIdx) ? rt.observeCutIdx : 0,
    Number.isFinite(rt.hudState.observeCutIdx) ? rt.hudState.observeCutIdx : 0,
    Number.isFinite(rt.fieldView?.observeCutIdx) ? rt.fieldView.observeCutIdx : 0,
  );
  const next = current + 1;
  const done = next >= 127;
  rt.observeCutIdx = next;
  rt.observeTick = next;
  rt.observeDone = done;
  rt.hudState.observeCutIdx = next;
  rt.hudState.observeDone = done;
  if (rt.fieldView) rt.fieldView = { ...rt.fieldView, observeCutIdx: next, observeTick: next, observeDone: done };
  if (done) {
    rt.hudState.observeActive = false;
    rt.hudState.observeArt = 'rest';
  }
}

function rop5SmallGoalPhaseOf(t) {
  if (Number.isInteger(t.phase)) {
    return ['slide', 'check', 'hold', 'fade'][t.phase] ?? 'slide';
  }
  let raw = '';
  if (typeof t.phase === 'string') raw = t.phase;
  else if (typeof t.status === 'string') raw = t.status;
  else if (typeof t.state === 'string') raw = t.state;
  const key = raw.toLowerCase();
  if (key === 'slide' || key === 'slide-in' || key === 'slidein' || key === 'in') return 'slide';
  if (key === 'check' || key === 'checkmark' || key === 'checked') return 'check';
  if (key === 'hold') return 'hold';
  if (key === 'fade' || key === 'fade-out' || key === 'fadeout' || key === 'out') return 'fade';
  return 'slide';
}

function rop5SmallGoalHoldTicks(t) {
  if (Number.isFinite(t.holdTicks)) return Math.max(0, Math.trunc(t.holdTicks));
  const counter = t.counter === true || t.counting === true || t.kind === 'counter'
    || (Number.isInteger(t.counter) && t.counter >= 0);
  return counter ? ROP5_SMALL_GOAL_HOLD_COUNTER_TICKS : ROP5_SMALL_GOAL_HOLD_TICKS;
}

function rop5SmallGoalMarkChecked(t) {
  t.checked = true;
  t.checkboxDataIdx = 7;
  t.state = 'checked';
}

function rop5SmallGoalKeepUnchecked(t) {
  t.checked = false;
  t.checkboxDataIdx = 6;
  t.state = 'active';
}

function rop5SmallGoalSyncCheckState(t) {
  if (t.cleared === true) {
    rop5SmallGoalMarkChecked(t);
    return;
  }
  rop5SmallGoalKeepUnchecked(t);
}

function rop5SmallGoalSlideMove(t) {
  const targetX = Number.isFinite(t.targetX) ? t.targetX : 16;
  if (!Number.isFinite(t.x)) return targetX;
  const startX = Number.isFinite(t.startX) ? t.startX : t.x;
  const span = Math.max(0, startX - targetX);
  const stepPx = Math.max(1, Math.ceil(span / ROP5_SMALL_GOAL_SLIDE_TICKS));
  t.x = Math.max(targetX, t.x - stepPx);
  return targetX;
}

function rop5SmallGoalEnterFade(t, phaseTick) {
  t.phase = 'fade';
  t.phaseTick = phaseTick;
  rop5SmallGoalSyncCheckState(t);
  t.alphaPct = Math.max(0, 100 - Math.round((100 * phaseTick) / ROP5_SMALL_GOAL_FADE_TICKS));
  return phaseTick < ROP5_SMALL_GOAL_FADE_TICKS;
}

function rop5SmallGoalEnterHold(t, phaseTick) {
  t.phase = 'hold';
  t.phaseTick = phaseTick;
  t.alphaPct = 100;
  rop5SmallGoalSyncCheckState(t);
  if (phaseTick < rop5SmallGoalHoldTicks(t)) return true;
  return rop5SmallGoalEnterFade(t, 0);
}

function rop5SmallGoalEnterCheck(t, phaseTick) {
  t.phase = 'check';
  t.phaseTick = phaseTick;
  t.checked = false;
  t.checkboxDataIdx = 8;
  t.state = 'active';
  t.cutIdx = phaseTick % ROP5_SMALL_GOAL_CHECK_TICKS;
  if (phaseTick < ROP5_SMALL_GOAL_CHECK_TICKS) return true;
  rop5SmallGoalMarkChecked(t);
  return rop5SmallGoalEnterHold(t, 0);
}

function rop5SmallGoalStepSlide(t, phaseTick) {
  t.phase = 'slide';
  t.phaseTick = phaseTick;
  t.alphaPct = 100;
  const targetX = rop5SmallGoalSlideMove(t);
  if (phaseTick < ROP5_SMALL_GOAL_SLIDE_TICKS) return true;
  t.x = targetX;
  if (t.cleared === true) return rop5SmallGoalEnterCheck(t, 0);
  rop5SmallGoalKeepUnchecked(t);
  return rop5SmallGoalEnterHold(t, 0);
}

function rop5PlayStepSmallGoalToast(t) {
  if (!t || typeof t !== 'object') return false;
  t.tick = (Number.isFinite(t.tick) ? t.tick : 0) + 1;
  const phase = rop5SmallGoalPhaseOf(t);
  const phaseTick = (Number.isFinite(t.phaseTick) ? t.phaseTick : 0) + 1;
  if (phase === 'slide') return rop5SmallGoalStepSlide(t, phaseTick);
  if (phase === 'check') return rop5SmallGoalEnterCheck(t, phaseTick);
  if (phase === 'hold') return rop5SmallGoalEnterHold(t, phaseTick);
  if (phase === 'fade') return rop5SmallGoalEnterFade(t, phaseTick);
  t.phase = 'slide';
  t.phaseTick = 0;
  return true;
}

function rop5PlayStepSmallGoalToasts(rt) {
  if (!Array.isArray(rt.smallGoalToasts) || rt.smallGoalToasts.length === 0) return;
  const next = [];
  for (const toast of rt.smallGoalToasts) {
    if (rop5PlayStepSmallGoalToast(toast)) next.push(toast);
  }
  rt.smallGoalToasts = next;
}

function rop5PlayStepVisualCounters(rt) {
  rt.talkAnimTick = (Number.isFinite(rt.talkAnimTick) ? rt.talkAnimTick : 0) + 1;
  rt.choiceAnimTick = (Number.isFinite(rt.choiceAnimTick) ? rt.choiceAnimTick : 0) + 1;
  rt.backlogAppearTick = (Number.isFinite(rt.backlogAppearTick) ? rt.backlogAppearTick : 0) + 1;
}

function rop5PlayStepRouterAnimations(rt) {
  if (!rt.router) return;
  const assets = rt.mount ?? rt.assets ?? null;
  try {
    stepRoP5RouterAnimations(rt.router, assets);
  } catch (err) {
    if (typeof rt.refuse === 'function') {
      rt.refuse(`rop5-play-router-anim:${String(err?.message ?? err).slice(0, 120)}`);
    }
  }
  if (typeof rt.routerDrainLog === 'function') rt.routerDrainLog();
}

export function stepRoP5PlayVisualAnims(rt) {
  const cutData = rop5PlayCutDataFn(rt);
  if (typeof rt.hudSync === 'function') rt.hudSync();
  stepRoP5HudAnims(rt.hudState, cutData);
  rop5PlayStepInvenAnim(rt);
  rop5PlayStepFieldCursor(rt, cutData);
  rop5PlayStepFieldDoor(rt);
  rop5PlayStepObserveSweep(rt);
  rop5PlayStepSmallGoalToasts(rt);
  rop5PlayStepVisualCounters(rt);
  rop5PlayStepRouterAnimations(rt);
}

export function rop5PlayStepMountedControllers(rt) {
    try {
      rt.stepCutInAndCloseup();
      rt.stepGenericAndMontageMinigames();
      rt.stepLockpickMinigame();
      rt.stepJigsowMinigame();
      rt.stepScratchMinigame();
      rt.stepKeypadMinigame();
      rt.stepRollMinigame();
      rt.stepDialMinigame();
      rt.stepRouterVmViews();
      rt.rop5StepEffState(rt.effState, rt.mount);
      rt.monoState = rt.rop5StepMonoFade(rt.monoState);
      rt.mapNameState = rt.rop5StepMapName(rt.mapNameState);
      rt.bgEffect = stepRoP5BgEffect(rt.bgEffect);
      rt.screenFx = rt.rop5StepScreenFx(rt.screenFx);
      rt.printBox = rt.rop5StepPrintBox(rt.printBox);
      rt.goalBanner = rt.rop5StepGoalBanner(rt.goalBanner);
      stepRoP5PlayVisualAnims(rt);
      rt.talkCharAnims = rt.rop5StepTalkChars(
        rt.talkCharAnims,
        rt.session ? rt.session.vmCharSlots() : [],
        (slot) => rt.session?.clearCharSlot?.(slot),
      );
      rt.rop5StepChapterClear(rt.chapterClearDirection, rt.mount, rt.eventLog);
      const inGame = rt.session?.vmInGameState();
      if (inGame?.mode === 0 && inGame.formSerial !== rt.timerFormDrawn
        && (rt.phase === 'scene' || rt.phase === 'done')) {
        rt.session.pauseAllTimers(false); // _cusAfterDraw @0x14aca4, after timer paint
        rt.timerFormDrawn = inGame.formSerial; // [form+0x240]=0 @0x14aca8
      }
    } catch (err) {
      rt.refuse(`rop5-play-mount:${String(err?.message ?? err)}`);
    }
  }

export function rop5PlaySuspend(rt) {
    rt.playSuspended = true;
    rt.suspendTimers();
  }

export function rop5PlayResume(rt) {
    rt.playSuspended = false;
    rt.resumeTimers();
  }

export function rop5PlayPaintFrame(rt) {
    if (rt.boot.suspendedOf() || rt.playSuspended) {
      return rt.frozenPlay({ suspended: true, phase: rt.phase, frames: rt.frames });
    }
    const { painted, plan, view } = rt.paintSceneFrame({ repaint: true });
    const published = rt.buildPublishedFrame(view, plan, painted, []);
    rt.lastVerdict = published;
    rt.onState(published);
    return rt.frozenPlay(published);
  }

/**
   * One frame (K-scene §1 / M-play §7 order): drained input -> script pump
   * (`session.tick`, one env-Run per frame) -> event application -> park
   * releases -> reveal advance (the engine advances inside the draw,
   * DrawTypingString @0x182158) -> compose + paint -> sound tick
   * (`cSoundEngineController::Run` CODE 0x10e808).
   */
export function rop5PlayFrame(rt, inputRecords = []) {
    // [mfix] (muse A-01a) the suspend gate runs BEFORE the counter: native
    // prepareFrame (dex 0x405ec) returns while paused before paceFrame and
    // NativeBridge.frame run, so a held step advances nothing observable —
    // the counter included (it rides the held return as proof).
    if (rt.boot.suspendedOf() || rt.playSuspended) {
      rt.suspendTimers(); // also supports test/legacy boots exposing only suspendedOf
      return rt.frozenPlay({ suspended: true, phase: rt.phase, frames: rt.frames });
    }
    rt.frames += 1;
    rt.resumeTimers(); // legacy notification fallback, before any new script arm
    const verdicts = [];
    for (const rec of inputRecords) verdicts.push(rt.handleTouch(rec));
    if (rt.session && rt.timerMenuReturnMode !== null && !rt.inGameMenuUp()) {
      rt.session.setInGameState(rt.timerMenuReturnMode);
      rt.timerMenuReturnMode = null; // a return to field constructs the next one-shot form
      rt.session.pauseAllTimers(false, rt.now());
    }
    if (rt.mapLoad) rt.runMapFirstExec({ deferred: true }); // [p5-S09] the Run after LoadState(3|4)
    rt.drainRouterPrePump();
    rt.procAutoMode();
    rt.pumpScriptFrame();
    if (rt.print && rt.printWindow) tickRoP5Typewriter(rt.print.tw, { hold: rt.backlogExists() }); // once per drawn frame; [G-BL] DrawPrintText @0x13eb3a-46: [EFont+0x37] = CheckExistForm(9) freezes the reveal
    rt.backlogStep(); // [G-BL] form-9 OnDraw procs (sprite ends @0x13d220, thumb @0x13d3ec, text area @0x13df14), then cflInput::Unlock @0x1b9658
    const { painted, plan, view } = rt.paintSceneFrame();
    rt.stepMountedControllers();
    if (rt.session && rt.timerMenuReturnMode !== null && !rt.inGameMenuUp()) {
      rt.session.setInGameState(rt.timerMenuReturnMode);
      rt.timerMenuReturnMode = null;
      rt.session.pauseAllTimers(false, rt.now());
    }
    // [p5-S07] cGameManager::Run calls DrawExtraPopSpr @0x10b264 after the env draws, before the sound run.
    try { rt.extraPop.step(); } catch (err) { rt.refuse(`rop5-play-extrapop:${String(err?.message ?? err)}`); }
    try {
      rt.audio.tickSound();
    } catch (err) {
      rt.refuse(`rop5-play-sound:${String(err?.message ?? err)}`);
    }
    unlockRoP5Touch(rt.touchParser); // [p5-S13] cflInputSingleTouchParser::Unlock @0x1b8830 after Update + Draw
    const published = rt.buildPublishedFrame(view, plan, painted, verdicts);
    rt.lastVerdict = published;
    rt.lastFieldTouch = null;
    rt.onState(published);
    return rt.frozenPlay(published);
  }

/**
   * [p5-AA] X-H2/X-H4 router lane: while a mounted form (CommonPopup from
   * the VM park, GameMenu from a corner-panel tap, …) is on the router
   * stack, touches drive IT (engine rect + release-inside rules live in
   * router.js). New router log entries are scanned for the popup answer /
   * dismissal, which mirrors the flag clear @0x13fce2 (`closePopup`).
   * [p5-S07] SetSwitchCollData's callback (GameScript_ExtraPopCB @0x10fc34)
   * already re-armed `[eng+0x36d]`, so dismissal only clears `[ev+0xcf]`.
   */
export function rop5PlayRouterDrainLog(rt) {
    if (!rt.router?.logOf) return;
    const log = rt.router.logOf();
    while (rt.routerLogAt < log.length) {
      const entry = log[rt.routerLogAt];
      rt.routerLogAt += 1;
      if (entry.fx === 'refusal') {
        rt.eventLog.push(`router-refusal:${String(entry.reason ?? '').slice(0, 120)}`);
      } else if (entry.fx === 'save-failure') {
        rt.noteSaveFailure({
          via: entry.via ?? 'router-save',
          saveType: entry.saveType ?? 0,
          keys: Array.isArray(entry.keys) ? entry.keys : [],
          reason: entry.reason ?? 'rop5-router-save-failed',
        });
      }
    }
  }

export function rop5PlayVmScreenYieldsTouch(rt) {
    const stack = rt.router?.stackOf?.() ?? [];
    if (stack.length === 0 || !rt.ROP5_VM_INVESTIGATION.has(stack[stack.length - 1].screen)) return false;
    const w = rt.session?.waits?.() ?? [];
    return w.includes('text') || w.includes('choice');
  }

/** [p5-S11 mfix A-01] the exit-4 world switch of PopupCB_BackToMainMenu YES: OnSpriteEnd_MainMenuBtn @0x151efe runs
   *  CloseUI @0x151f0a, Pop(1,-1) @0x151f16 (Finalize) and Push(3,1,0) @0x151f24 in ONE step, and only then does the new
   *  main-menu state build its route map. The router mounts the route as soon as YES lands, so the world half must
   *  complete in the same input step: otherwise a route tap queued behind YES in the same frame() input array is
   *  drained as an enter-game request of the OLD world and the late Finalize destroys the session it just entered. */
export function rop5PlayDrainWorldTransition(rt) {
    const leave = rt.router?.takeLeaveGame?.();
    if (leave) rt.leaveInGame(leave.via);
    const intro = rt.router?.takeEnterIntro?.();
    if (intro) {
      rt.resetSceneState();
      rt.phase = 'menu';
      rt.world = 'title';
      // Wave 2 handoff: a route-node enterIntro names its chapter + rate so
      // the session's Form 44 StartUp probe matches the tapped node.
      if (Number.isInteger(intro.chapter)) {
        rt.introChapter = intro.chapter;
        rt.chapter = intro.chapter;
      }
      if (Number.isFinite(intro.completionRate)) rt.introCompletionRate = intro.completionRate;
      rt.enterIntroPending = intro;
      rt.worldLog.push(Object.freeze({ world: 'title', via: intro.via }));
      rt.eventLog.push('route-enter-intro');
    }
    if (rt.router?.takeRouteOpened?.()) rt.routeAppearEnd();
  }

export function rop5PlayRouterHandles(rt, rec) {
    if (!rt.router?.stackOf || rt.router.stackOf().length === 0) return null;
    if (rec.phase === 'cancelled') {
      rt.router.cancel?.();
      rt.routerDrainLog();
      rt.drainWorldTransition();
      return rt.frozenPlay({
        status: 'cancelled',
        seq: rec.seq,
        handled: true,
        screen: rt.router.top?.()?.screen ?? null,
        panel: null,
        stack: rt.router.stackOf().map((f) => f.screen),
      });
    }
    if (rec.phase !== 'press' && rec.phase !== 'moved' && rec.phase !== 'release') return null;
    const out = rec.phase === 'press' ? rt.router.press(rec.x, rec.y)
      : rec.phase === 'moved' ? rt.router.move(rec.x, rec.y)
        : rt.router.release(rec.x, rec.y);
    rt.routerDrainLog();
    rt.drainWorldTransition();
    return rt.frozenPlay({
      status: 'router',
      seq: rec.seq,
      handled: out?.handled === true,
      screen: out?.frame ?? null,
      panel: out?.panel ?? null,
      stack: rt.router.stackOf().map((f) => f.screen),
    });
  }

/**
   * Touch (M-play §3/§4): PRESS records the point (the engine's down
   * capture, [cflUi+0x1c]); RELEASE inside runs the engine's OWN verb:
   * choice open -> `hitTestRoP5Choice` over the SHIPPED row rects ->
   * `confirmRoP5Choice` (SelectAns @0x144b40, release-inside) ->
   * `session.answerChoice` (the VM validates against its own option list)
   * -> select-answer -> RunEventScript mirror. Text parked: reveal
   * incomplete -> full reveal ONLY (the [0x36] skip arm of @0x182409 —
   * KeyProcPrint returns without the ack); reveal done -> `advanceText`
   * ([0xec] ack, @0x13efba). Keys: named ignore (they never reach forms
   * through cflUi — F-ui S8; @0x199576 returns 1 for codes 4/5).
   */
  // [P5-C31] the Jigsaw owns the touch while its park holds (the native
  // form reads the touch manager in __Update @0x16374c): press grabs,
  // moved drags, release drops; the form's CancelBtn is the loop's
  // `cancelJigsow` verb (ACT3 @0x163666), not a scene tap.
export function rop5PlayJigsowLive(rt) { return !!(rt.jigsow && rt.session?.waits?.().includes('minigame-jigsow')); }

// [p5-S12] P5-C17: GameSwitch::GetSwitchObjShow @0x11a0c8 = GetBitSwitch(GS+0x554, map*0x46+uid) (@0x11a080/@0x11a0bc/@0x119bd8)
  // over the carried m6 table (dPass.m6, fresh 0xff; its live writers are S15's).
export function rop5PlayObjShowBit(rt, map, uid) {
    if (!Number.isInteger(map) || map < 0 || !Number.isInteger(uid)) return 1;
    const idx = map * 0x46 + uid;
    const byte = rt.dPass.m6[idx >> 3];
    return byte === undefined ? 0 : (byte >> (idx & 7)) & 1;
  }

// ---- checkpoint executor (M-play §6) ----
export function rop5PlayStampBytes(_rt, ms) {
    const out = new Uint8Array(8);
    let v = BigInt(Math.max(0, Math.floor(ms)));
    for (let i = 0; i < 8; i += 1) { out[i] = Number(v & 0xffn); v >>= 8n; }
    return out; // wall-clock ms LE — the native MakeDGameData clock unit is unproven (`UNKNOWN_B_STAMP`)
  }

export function rop5PlayReadSfaCached(rt) { // LoadFile @0x1898c2 for the SfA file; skips the 1.7 MB base64 decode while storage holds our last write
    let raw;
    try { raw = rt.storage.getItem(rop5SaveKey('sfa')); } catch (err) {
      return { bytes: null, refusal: `rop5-save-sfa-unreadable (${String(err?.message ?? err).slice(0, 60)})` };
    }
    if (raw !== null && raw !== undefined && rt.sfaCache && rt.sfaCache.raw === raw) return { bytes: rt.sfaCache.bytes, refusal: null };
    const p = parseRoP5SfAEnvelope(raw);
    rt.sfaCache = p.bytes ? { raw, bytes: p.bytes } : null;
    return p;
  }

/** LoadDCompareGameData @0x18ac5c (flag != 0: GS+0 s16, GS+4 26 B, SetMainMenuClearEffect(byte == 1); its type-5
   *  re-save would rewrite the bytes just read: skipped) / InitSaveCompareDGameData @0x119d18 (no slot). */
export function rop5PlayApplyDCompare(rt, dc) {
    if (!dc) { rt.chapter = null; rt.dcompareCmp = new Array(26).fill(0); rt.mainMenuClearEffect = 0; return null; }
    rt.chapter = dc.chapter >= 0 && dc.chapter <= 999 ? dc.chapter : null; // GS+0 -1 == the port's null
    rt.dcompareCmp = [...dc.cmp];
    rt.mainMenuClearEffect = dc.clearFx === 1 ? 1 : 0;
    return dc.chapter > 999 ? `rop5-play-save-dcompare-chapter-${dc.chapter}` : null;
  }

/** LoadKGameData @0x189cec (11 spans, Unicorn-run order) / InitKGameData @0x189cdc -> InitSaveKGameData @0x119e5c. */
export function rop5PlayApplyKLane(rt, k) {
    if (!k) { rt.kPass = rt.freshKPass(); rt.gameSwitch.initSaveKGameData(); return null; }
    const bad = rt.gameSwitch.restoreExtraMenuLockByte(k.k0) // GS+0x259ae (K k0) @0x189bf0
      ?? rt.gameSwitch.restoreExtraNewReadKSpan(k.k1)
      ?? rt.gameSwitch.restoreProfileNewReadKSpan(k.k2)
      ?? rt.gameSwitch.restoreCollKSpans(k)
      ?? rt.gameSwitch.restoreSelectBefKSpan(k.k10);
    if (bad) { rt.kPass = rt.freshKPass(); rt.gameSwitch.initSaveKGameData(); return `rop5-play-save-k-lane-malformed (${bad})`; }
    rt.kPass = { k3: [...k.k3] };
    return null;
  }

/** cGameProfileMenu::~cGameProfileMenu @0x16d7e8..@0x16d884: clear ProfileNewRead (k2) for viewed profiles
   *  (@0x16d85e) and persist K lane via SaveDataType(2, 0) (@0x16d880) when any profile was viewed. */
export function rop5PlayCloseProfileMenu(rt, viewedIndices = []) {
    const viewed = [];
    for (const raw of Array.isArray(viewedIndices) ? viewedIndices : []) {
      if (Number.isInteger(raw) && rt.gameSwitch.setSwitchProfileNewRead(raw, 0)) {
        viewed.push(raw);
      }
    }
    const saveResult = viewed.length > 0
      ? rt.doSave({ saveType: 2, via: 'cGameProfileMenu::~cGameProfileMenu @0x16d880' })
      : null;
    if (viewed.length > 0) rt.eventLog.push(`profile-menu-dtor:${viewed.join(',')}`);
    return rt.frozenPlay({ viewed, saved: Boolean(saveResult?.saved), saveResult });
  }

/** LoadSfAFile(3, 0): LoadDataType(1)'s tail @0x18b4dc. No storage = LoadFile NULL -> flag 0 -> InitKGameData
   *  (the S07 Item-leg rule for a missing file). NEVER followed by hydrateCollection (no CollectionList reply here). */
export function rop5PlayLoadKLane(rt) {
    if (!rt.storage) return rt.applyKLane(null);
    const r = rt.readSfaCached();
    return rt.applyKLane(rop5SfASlot(r.bytes, 3)) ?? r.refusal;
  }

export function rop5PlayLoadSaveFileForGameEnter(rt) {
    if (!rt.storage) return null; // construction: the live state is already the fresh image
    const r = rt.readSfaCached();
    const notes = [];
    const opt = rop5SfASlot(r.bytes, 0); // LoadOptData @0x18affc (vib = byte == 1 -> GameSwitch+0x2c1c0)
    if (opt && typeof rt.audio.setOption === 'function') {
      try {
        rt.audio.setOption('bg', opt.bg);
        rt.audio.setOption('eff', opt.eff);
        rt.audio.setOption('voice', opt.voice);
        rt.audio.setOption('vib', opt.vib === 1 ? 1 : 0);
      } catch (err) {
        notes.push(`opt:${String(err?.message ?? err).slice(0, 40)}`);
      }
    } // a flag-0 slot natively also re-saves InitOptData (@0x18b0b4); the bytes equal the fresh audio, so the write waits for a real type-1 save
    for (const n of [r.refusal, rt.applyDCompare(rop5SfASlot(r.bytes, 2)), rt.applyKLane(rop5SfASlot(r.bytes, 3))]) if (n) notes.push(n);
    return notes.length ? notes.join(';') : null;
  }

/** [p5-S08] P5-C08: GameUtilSave::SaveDataType(type, arg) @0x18b308 (Unicorn-run, S08 §1.1). `saveType` absent =
   *  the checkpoint (shell/tests). Writes go in native order. SfA sub-slots are patched over the RESIDENT file
   *  (SaveSfAFile @0x18af34) in one envelope write. P5-C11: every write result is reported; pos is written only when
   *  every earlier write of the save succeeded. */
function rop5PlayDoSaveGate(rt, rec, saveType, arg) {
  const row = Number.isInteger(saveType) ? ROP5_SAVE_TYPES[saveType] : undefined;
  if (!row) { // `cmp r1,#6; bhi` @0x18b328
    rt.saveLog.push({ ...rec, refused: 'rop5-play-save-type-noop' });
    return { refusal: rt.frozenPlay({ saved: false, saveType, reason: `rop5-play-save-type-noop (SaveDataType @0x18b32a: type ${String(saveType)} writes nothing)` }) };
  }
  if (!rt.storage) {
    rt.saveLog.push({ ...rec, refused: 'rop5-play-storage-unavailable' });
    rt.noteSaveFailure({ via: rec.via ?? null, saveType, keys: [], reason: 'rop5-play-storage-unavailable' });
    return { refusal: rt.frozenPlay({ saved: false, saveType, reason: 'rop5-play-storage-unavailable' }) };
  }
  if (!rop5WriteEnabled({ saveDisabled: rt.guestFlag(), saveBlocked: rt.endingReplay ? 1 : 0 }, saveType)) {
    const gate = rt.guestFlag() !== 0
      ? 'guest ([GameSwitch+0x27] @0x18b316; GetFileName @0x189b22)'
      : 'ending-replay ([cGameInGameState+0x2f] @0x18b324; RunEnding @0x1517f0)';
    rt.saveLog.push({ ...rec, gated: gate });
    return { refusal: rt.frozenPlay({ saved: false, gated: true, saveType, reason: `rop5-play-save-gated:${gate}` }) };
  }
  if (saveType === 3 && !(Number.isInteger(arg) && arg >= 0 && arg <= 9)) { // @0x18b37a bgt; negative s8 would alias SfA 0..4
    rt.saveLog.push({ ...rec, refused: 'rop5-play-save-arg' });
    return { refusal: rt.frozenPlay({ saved: false, saveType, reason: `rop5-play-save-arg (SaveDataType(3) arg ${String(arg)} outside 0..9 @0x18b37a)` }) };
  }
  return { row };
}

function rop5PlayDoSaveCollect(rt, row, arg) {
  const patches = {};
  const skipped = [];
  let dg = null;
  let ua = false;
  for (const w of row.writes) {
    if (w.file === 'sfa') {
      const sub = w.subFrom === undefined ? w.sub : w.subFrom + arg;
      if (sub === 0) patches[0] = rt.optFields();
      else if (sub === 2) patches[2] = rt.dCompareFields();
      else if (sub === 3) patches[3] = rt.kGameFields();
      else if (sub === 4) patches[4] = { keep: true }; // gClUserData @0x2b6a80: no port model (S08 §1.3d)
      else patches[sub] = rt.buildEandD().ed; // SaveEGameData @0x18aedc
    } else if (w.file === 'dg') {
      if (Number.isInteger(rt.chapter) && rt.chapter >= 0) dg = rt.buildEandD();
      else skipped.push('dg (GameSwitch+0 = -1: GetSfDgFileName @0x189b70 returns NULL)');
    } else if (w.file === 'ua') ua = true;
  }
  return { patches, skipped, dg, ua };
}

function rop5PlayDoSaveWriteSfa(rt, state, patches, t) {
  if (!Object.keys(patches).length) return;
  const resident = rt.readSfaCached();
  const bytes = patchRoP5SfA(resident.bytes, patches);
  const r = writeRoP5SfA(rt.storage, bytes, t);
  if (r.ok) { state.written.push(r.key); rt.sfaCache = { raw: r.raw, bytes }; } else state.failed.push(r);
  if (resident.refusal) state.skipped.push(`sfa-resident (${resident.refusal}: patched over a fresh buffer)`);
}

function rop5PlayDoSaveWriteDg(rt, state, dg, t) {
  if (!dg) return null;
  // SaveSfDgFile is its own void SaveFile call: the Dg write never depends on the SfA result.
  const r = writeRoP5Dg(rt.storage, rt.chapter, rt.stampBytes(t), dg.ed, t);
  if (r.ok) state.written.push(r.key); else state.failed.push(r);
  // [p5-Y] P5-C11 "saved:false + Continue 미발행": the port position lane (the port's Continue) is published only
  // when EVERY earlier write of this save landed (the SfA envelope -- DCompare GS+0 + K -- and the Dg). Otherwise
  // the previous pos stays, so pos never names a checkpoint whose DCompare/K/Dg did not all reach storage.
  if (state.failed.length === 0) {
    const pos = {
      format: rt.ROP5_LOOP_POS_FORMAT, chapter: rt.chapter, block: rt.lastBlock ?? rt.finishedBlock,
      scvars: [...dg.ed.scvars], sw: [...dg.ed.m2], item: rt.item.saveItem(), def: dg.def, at: t,
    };
    pos.afterItem = Number.isInteger(rt.itemChangeBlock)
      && (rt.itemChangeBlock === pos.block || rt.phase === 'done');
    const p = rop5StorageSet(rt.storage, rt.rop5LoopPosKey(), JSON.stringify(pos));
    if (p.ok) { state.written.push(p.key); rt.invalidatedPosChapters.delete(rt.chapter); } else state.failed.push(p);
    return p.ok;
  }
  return false; // withheld: `failed` names the write(s) that blocked it, never the pos key
}

export function rop5PlayDoSave(rt, at = {}) {
    const saveType = at.saveType ?? 0;
    const arg = at.arg ?? 0;
    const rec = { ...at, saveType, arg };
    const gate = rop5PlayDoSaveGate(rt, rec, saveType, arg);
    if (gate.refusal) return gate.refusal;
    const t = rt.now();
    const { patches, skipped, dg, ua } = rop5PlayDoSaveCollect(rt, gate.row, arg);
    const state = { written: [], failed: [], skipped };
    rop5PlayDoSaveWriteSfa(rt, state, patches, t);
    const posSaved = rop5PlayDoSaveWriteDg(rt, state, dg, t);
    const { written, failed } = state;
    if (ua) {
      const r = writeRoP5Agree(rt.storage, rt.agreementsVersion, t);
      if (r.ok) written.push(r.key); else failed.push(r);
    }
    const fails = failed.map((f) => ({ key: f.key, reason: f.reason }));
    const saved = fails.length === 0;
    rt.saveLog.push({ ...rec, chapter: rt.chapter, keys: [...written], ...(fails.length ? { failed: fails } : {}), ...(skipped.length ? { skipped: [...skipped] } : {}) });
    if (!saved) rt.noteSaveFailure({ via: rec.via ?? null, saveType, keys: fails.map((f) => f.key), reason: fails[0].reason });
    return rt.frozenPlay({ saved, saveType, chapter: rt.chapter, keys: [...written], failed: fails, skipped: [...skipped], ...(posSaved === null ? {} : { posSaved }) });
  }

/** [p5-S09] P5-C09: SaveEandDGameData @0x189df4, every lane (S09 §1.1; Unicorn R1). */
export function rop5PlayBuildEandD(rt) {
    const snap = rt.audio.snapshot();
    const vm = rt.pendingVmLanes?.kind === 'full' ? rt.pendingVmLanes.lanes : (rt.session ? rt.session.eandDLanes() : freshRoP5EandDLanes());
    const scvars = rt.pendingVmLanes?.kind === 'legacy' ? rt.pendingVmLanes.scvars : vm.scvars;
    const def = rt.pendingVmLanes?.kind === 'legacy' ? { offset: rt.pendingVmLanes.def, locked: true } : vm.def;
    const u16 = (v) => v & 0xffff;
    const rep = (c) => ({ frames: (c.repeat?.frames ?? 0) | 0, isLoop: (c.repeat?.isLoop ?? 0) & 0xff });
    const ed = createRoP5EmptyPayload('ed');
    ed.state_0x14 = vm.map.cur; ed.state_loadNextMap = vm.map.next; ed.state_defScriptOffset = def.offset;
    ed.state_0x1c = u16(vm.map.p1c); ed.state_0x1e = u16(vm.map.p1e);
    // [P5-G14] the live goal lanes, not the passthrough copy: a script-set
    // goal (op235/238) survives the save exactly like the native record.
    [ed.u16_016, ed.u16_018, ed.u16_020, ed.u16_022] = rt.gameSwitch.goalScalars().map(u16);
    ed.mainChar = rt.gameSwitch.getMainCharacter();
    ed.u16_026 = u16(rt.dPass.gs28); ed.u16_028 = u16(rt.dPass.gs2a);
    ed.bgm = [{ idx: snap.ch[0].index, vol: snap.ch[0].vol, loop: snap.ch[0].loop }];
    ed.fx = [1, 2, 3].map((i) => ({ idx: snap.ch[i].index, vol: snap.ch[i].vol, loop: snap.ch[i].loop }));
    ed.fxRepeat = [1, 2, 3].map((i) => rep(snap.ch[i]));
    [ed.u16_071, ed.u16_073, ed.u16_075] = rt.dPass.initRgb.map(u16);
    ed.u8_077 = vm.candles & 0xff;
    ed.scvars = [...scvars];
    ed.u8_206 = vm.clue.active ? 1 : 0; ed.u8_207 = vm.clue.state & 0xff;
    ed.u8_208 = vm.clue.slots & 0xff; ed.u8_209 = vm.clue.acquired & 0xff;
    ed.u16_210 = u16(vm.clue.set); ed.u16_212 = u16(vm.clue.fireId); ed.u8_214_5 = vm.clue.revealed.map((b) => b & 0xff);
    ed.u8_219 = vm.timer.show ? 1 : 0; ed.timerLimit1 = rop5Int64LE(vm.timer.limit); ed.u32_228 = vm.timer.id >>> 0;
    ed.u64_232 = rop5Int64LE(vm.timer.cpMs); ed.u8_240 = vm.timer.cpAbs ? 1 : 0; ed.u32_241 = vm.timer.cpId >>> 0;
    ed.timerLimit2 = rop5Int64LE(vm.timer2.limit); ed.u32_253 = vm.timer2.id >>> 0;
    ed.gs_2c1b0 = (vm.fight ?? rt.dPass.fightByte) & 0xff;
    ed.m1 = rt.gameSwitch.passCharBytes(); ed.m2 = rt.gameSwitch.serializeEvents(); ed.m3 = rt.gameSwitch.goalStateBytes(); ed.m4 = rt.gameSwitch.selectCurDSpan(); // live GS spans m1 (pass ids @0x18a1e6) / m3 (goal states @0x18a216)
    const a = rt.s16(vm.print.align) & 0xffff;
    ed.ingameEvt = [vm.print.type & 0xff, a & 0xff, a >>> 8, vm.print.inputMode & 0xff, vm.print.autoTimer & 0xff, ...rt.dPass.evFade];
    ed.m5 = rt.dPass.m5; ed.m6 = rt.dPass.m6; ed.m7 = rt.dPass.m7; ed.m8 = rt.dPass.m8; ed.m9 = rt.dPass.m9;
    ed.m10 = rt.gameSwitch.mapBackBytes();
    ed.m11 = rt.dPass.m11; ed.m12 = rt.dPass.m12; ed.m13 = rt.dPass.m13; ed.m14 = rt.dPass.m14; ed.m15 = rt.dPass.m15;
    ed.item = rt.item.saveItem(); // S07 hand-off
    ed.slmBg = rt.dPass.slmBg; ed.screenFx = rt.dPass.screenFx;
    return { ed, def };
  }

export function rop5PlayKGameFields(rt) {
  return { ...rt.kPass, k0: rt.gameSwitch.extraMenuLockByte(), k1: rt.gameSwitch.extraNewReadKSpan(), k2: rt.gameSwitch.profileNewReadKSpan(), ...rt.gameSwitch.collKSpans(), k10: rt.gameSwitch.selectBefKSpan() };
} // SaveKGameData @0x189bd4

// SaveKGameData @0x189bd4
export function rop5PlayDCompareFields(rt) {
  return { chapter: Number.isInteger(rt.chapter) ? rt.chapter : -1, cmp: [...rt.dcompareCmp], clearFx: rt.mainMenuClearEffect };
} // @0x18ac0c

// @0x18ac0c
export function rop5PlayOptFields(rt) { const o = rt.audio.snapshot().opt; return { vib: o.vib, bg: o.bg, eff: o.eff, voice: o.voice }; } // SaveOptData @0x18aef0

// SaveOptData @0x18aef0

  /** [p5-Y] Read the raw port-only position lane record (null when absent/corrupt/tombstoned). */
export function rop5PlayReadRawPos(rt) {
    if (!rt.storage) return null;
    let raw = null;
    try {
      raw = rt.storage.getItem(rt.rop5LoopPosKey());
    } catch {
      return null;
    }
    if (raw === null || raw === undefined) return null;
    let pos;
    try {
      pos = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!pos || pos.format !== rt.ROP5_LOOP_POS_FORMAT) return null;
    return pos;
  }

/** [p5-S08] P5-C10: ExistNonClearDGSaveFile @0x189bb0 checks ExistFile(GetSfDgFileName(GS+0)).
   *  The port's `roomofprey5.pos` is the companion of `roomofprey5.dg.<chapter>`: when the chapter Dg is
   *  tombstoned (`roomofprey5.deleted/1`), corrupt, or absent after saves have populated storage (`sfa` or
   *  the offline host profile exists), the checkpoint cannot be resumed. */
export function rop5PlayHasCompanionDg(rt, ch) {
    if (!rt.storage || typeof rt.storage.getItem !== 'function') return false;
    let raw = null;
    try {
      raw = rt.storage.getItem(rop5SaveKey('dg', ch));
    } catch {
      return false;
    }
    if (raw !== null && raw !== undefined) {
      try {
        const env = JSON.parse(raw);
        return Boolean(env && env.format === ROP5_SAVE_FORMAT && typeof env.rec === 'string');
      } catch {
        return false;
      }
    }
    try {
      if (rt.storage.getItem(rop5SaveKey('sfa')) !== null || rt.storage.getItem(ROP5_HOST_PROFILE_KEY) !== null) {
        return false;
      }
    } catch {
      return false;
    }
    return true;
  }

/** [p5-S11] GameUtilSave::ExistNonClearDGSaveFile(s16 ch) @0x189bb0: GetSfDgFileName @0x189b70 (NULL for ch < 0; the guest
   *  gate is GetFileName's, guestFlag()) -> IsExistSaveFile @0x189932 (existence only: an unreadable file still answers 1).
   *  A tombstone is a deleted file (DeleteFile @0x189958); a Dg this loop deleted (op83 @0x111182) is gone even if the
   *  storage refused the removal (S08 invalidatedPosChapters). */
export function rop5PlayDgFileExists(rt, ch) {
    if (!Number.isInteger(ch) || ch < 0 || ch > 999 || !rt.storage || typeof rt.storage.getItem !== 'function' || rt.guestFlag() !== 0) return false;
    if (rt.invalidatedPosChapters.has(ch)) return false;
    let raw = null;
    try { raw = rt.storage.getItem(rop5SaveKey('dg', ch)); } catch { return false; }
    if (raw === null || raw === undefined) return false;
    try { if (JSON.parse(raw)?.format === ROP5_SAVE_TOMBSTONE_FORMAT) return false; } catch { /* expected: not JSON: still a file */ }
    return true;
  }

/** [p5-Y / p5-S08] Read the port-only position lane back (null when absent/blocked, when the chapter's Dg
   *  was deleted in this session, or when its companion Dg save is deleted/missing). */
export function rop5PlayPositionOf(rt) {
    const pos = rt.readRawPos();
    if (!pos) return null;
    if (Number.isInteger(pos.chapter) && pos.chapter >= 0) {
      if (rt.invalidatedPosChapters.has(pos.chapter)) return null;
      if (!rt.hasCompanionDg(pos.chapter)) return null;
    }
    return rt.frozenPlay(pos);
  }

/** GameSwitch::SetMainMenuClearEffect @0x119f90 (Unicorn-run): unchanged -> nothing; changed -> GS+3 + SaveDataType(5, 0). */
export function rop5PlaySetMainMenuClearEffect(rt, on, via = 'host') {
    const v = on ? 1 : 0;
    if (rt.mainMenuClearEffect === v) return null;
    rt.mainMenuClearEffect = v;
    return rt.doSave({ via, saveType: 5, arg: 0 });
  }

/** GameUtilSave::DeleteCurChapteDGFile @0x189b80 (Unicorn-run): Dg(GS+0), nothing for GS+0 = -1. The port pos lane is
   *  the Dg's companion and goes with it only when it names this chapter. */
export function rop5PlayDeleteCurChapterDg(rt, via) {
    if (!Number.isInteger(rt.chapter) || rt.chapter < 0) return { skipped: 'GameSwitch+0 = -1 (GetSfDgFileName @0x189b70 returns NULL)' };
    if (!rt.storage) return { skipped: 'storage-unavailable' };
    if (rt.guestFlag() !== 0) return { skipped: 'guest ([GameSwitch+0x27]: GetFileName @0x189b22 returns NULL)' };
    const t = rt.now();
    rt.invalidatedPosChapters.add(rt.chapter);
    const dg = rop5StorageDelete(rt.storage, rop5SaveKey('dg', rt.chapter), t);
    const pos = rt.readRawPos();
    const p = pos && pos.chapter === rt.chapter ? rop5StorageDelete(rt.storage, rt.rop5LoopPosKey(), t) : null;
    const bad = [dg, p].filter((r) => r && !r.ok);
    if (bad.length) rt.noteSaveFailure({ via, saveType: null, keys: bad.map((r) => r.key), reason: bad[0].reason });
    return { dg, pos: p }; // recorded by applyChapterClear in clearLog, never in eventLog (§3.4)
  }

/** [p5-S08] P5-C10: the clear leg op83 @0x11109a runs (S21 reuses it for op208 @0x112d34 with op 208). S08 §1.6:
   *  the guest clear bit + sd+0x938 take the OPERAND (op208: sxth GS+0); the 0x1f ClearChapter request and the Dg
   *  delete take GameSwitch+0. Offline the bridge answers in-frame: mutate + persist (@0x20dbbc-@0x20b3e0), RST 1 ->
   *  the reply bit (@0x186c7e); the GameScript_NetCB [0x36d] release (@0x10fd28) stays with resolveParks('network'). */
export function rop5PlayApplyChapterClear(rt, e) {
    const op = e.op === 208 ? 208 : 83;
    const gs0 = Number.isInteger(rt.chapter) ? rt.chapter : -1;
    const clearIdx = op === 83 ? (Number.isInteger(e.chapter) ? e.chapter | 0 : gs0) : rt.s16(gs0);
    rt.serverData.setSwitchClearChapter(clearIdx, 1); // @0x11114e / @0x112d66
    rt.serverData.noteLastClear(clearIdx); // @0x11115a-62 / @0x112d6e-76
    const bridge = rt.hostProfile.clearChapter(gs0); // fn=ClearChapter&chapter=GS+0 (req 0x1f @0x11113a / @0x112dd2)
    const host = bridge.changed ? rt.persistHost(`op${op}-clear`) : null; // null storage -> null as well
    if (bridge.response.RST === 1) rt.serverData.setSwitchClearChapter(gs0, 1); // OnHttpSuccess 0x1f @0x186c7e
    rt.setMainMenuClearEffect(true, `op${op}-clear`); // @0x11116e / @0x112dda (type 5 only when GS+3 changes)
    rt.doSave({ via: `op${op}-clear`, saveType: 2, arg: 0 }); // @0x11117c / @0x112de8
    const del = rt.deleteCurChapterDg(`op${op}-clear`); // @0x111182 / tail @0x112df4
    if (op === 83) rt.clearReturnBoast = true; // [GS+0x2c1c8] = 1 @0x11118e
    rt.clearLog.push({
      op, gs0, clearIdx,
      rst: bridge.response.RST,
      hostWrite: host === null ? null : host.ok, // null = bridge unchanged (or no storage): nothing persisted
      dg: del.skipped ? { skipped: del.skipped } : { key: del.dg.key, via: del.dg.via, ok: del.dg.ok },
      pos: del.pos ? { via: del.pos.via, ok: del.pos.ok } : null,
    });
    // The ONLY net entry of the clear, unchanged from the base: the census (last 4 per block), the route verifier's
    // endingSignal and the headless netTail all read it.
    rt.netLog.push(`chapter-clear:${clearIdx}`);
  }

/** [p5-S09] Reverse SET_25 lookup for a saved clue's (set, slots) pair (DrawClue @0x17fbf4 needs the
   *  s16@0 set and s8@2 slots of the row, roP5ClueIconArt). -1 when none. */
export function rop5PlayClueRowOf(rt, set, slots) {
    const sh = rt.tables?.sheets?.SET_25;
    if (!sh || set < 0) return -1;
    const dv = new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength);
    for (let r = 0; r < sh.count; r += 1) {
      if (dv.getInt16(r * sh.stride, true) === set && dv.getInt8(r * sh.stride + 2) === rt.s8(slots)) return r;
    }
    return -1;
  }

export function rop5PlayLiveSession(rt) { return Boolean(rt.session) && rt.phase !== 'refused'; } // a declaration: hoisted

// a declaration: hoisted
export function rop5PlayStashOrApplyVm(rt, p) { // VM lanes go into the live session, else wait for the next fire (enterFire)
    if (rt.liveSession()) {
      rt.pendingVmLanes = null;
      if (p.kind === 'full') rt.session.loadEandDLanes(p.lanes);
      else { rt.session.loadScvars(p.scvars); rt.session.setDefScriptOffset(p.def, true); }
    } else {
      rt.pendingVmLanes = p;
    }
  }

/** [p5-S09] InitEandDGameData @0x18aa58 (Unicorn R3). Never touches K, collection, host profile or EXTRA. */
export function rop5PlayInitEandD(rt) {
    if (rt.liveSession()) rt.session.initEandDLanes(); // SetNewGame, InitTimer/2, [ev+0x185]=0
    rt.pendingVmLanes = null; // a session created later starts from the same image
    rt.gameSwitch.initSaveDGameData(); // @0x18aa8c
    rt.dPass = { ...createRoP5EandDPass(), evFade: rt.dPass.evFade }; // carried D lanes; cGameInGameEvent fades untouched
    if (typeof rt.audio.initSavedValues === 'function') { try { rt.audio.initSavedValues(); } catch { /* expected: reducer refusal: named in loads */ } }
    rt.item.initInventorySlot(); // @0x18ab1e
  }

/** [p5-S09] LoadEandDGameData(buf, off, 1) @0x18a400 (Dg @0x18b1b4 and E slots @0x18aeea both pass 1). */
export function rop5PlayLoadEandD(rt, ed) {
    const notes = [];
    const legacy = isLegacyRoP5EandD(ed);
    if (legacy) {
      // pre-S09 port Dg (S09 §2.1b): only m2/scvars/def/bgm/fx/item were written live; every other lane
      // takes InitEandDGameData's image instead of the zero bytes.
      rt.initEandD();
      rt.stashOrApplyVm({ kind: 'legacy', scvars: [...ed.scvars], def: ed.state_defScriptOffset });
    } else {
      const s = (v) => (v << 16) >> 16;
      rt.stashOrApplyVm({ kind: 'full', lanes: {
        map: { cur: ed.state_0x14, next: ed.state_loadNextMap, p1c: s(ed.state_0x1c), p1e: s(ed.state_0x1e) },
        def: { offset: ed.state_defScriptOffset, locked: ed.state_defScriptOffset !== -1 },
        print: { type: ed.ingameEvt[0], align: s(ed.ingameEvt[1] | (ed.ingameEvt[2] << 8)), inputMode: ed.ingameEvt[3], autoTimer: ed.ingameEvt[4] },
        candles: ed.u8_077,
        scvars: [...ed.scvars],
        clue: {
          active: ed.u8_206 !== 0, state: ed.u8_207, slots: rt.s8(ed.u8_208), acquired: rt.s8(ed.u8_209),
          set: s(ed.u16_210), row: rt.clueRowOf(s(ed.u16_210), ed.u8_208), fireId: s(ed.u16_212), revealed: [...ed.u8_214_5],
        },
        timer: { limit: rop5Int64FromLE(ed.timerLimit1), show: ed.u8_219 === 1, id: ed.u32_228 | 0, cpMs: rop5Int64FromLE(ed.u64_232), cpAbs: ed.u8_240 === 1, cpId: ed.u32_241 | 0 },
        timer2: { limit: rop5Int64FromLE(ed.timerLimit2), id: ed.u32_253 | 0 },
        fight: ed.gs_2c1b0,
      } });
      rt.gameSwitch.setMainCharacter(ed.mainChar & 0xff); // SetMainCharacter(sxtb) @0x18a4fe
      const goalBad = rt.gameSwitch.restoreGoalScalars([ed.u16_016, ed.u16_018, ed.u16_020, ed.u16_022].map(s)); // [P5-G14] LoadEandD goal lanes @0x189e8a
      if (goalBad) notes.push(`goal:${goalBad}`);
      const mb = rt.gameSwitch.restoreMapBackBytes(ed.m10); // @0x18a92e
      if (mb) notes.push(mb);
      const m4 = rt.gameSwitch.restoreSelectCurDSpan(ed.m4); // GS+0x257ce SwitchSelectCur
      if (m4) notes.push(m4);
      rt.dPass = {
        goal: [ed.u16_016, ed.u16_018, ed.u16_020, ed.u16_022].map(s), gs28: s(ed.u16_026), gs2a: s(ed.u16_028),
        initRgb: [ed.u16_071, ed.u16_073, ed.u16_075].map(s), fightByte: ed.gs_2c1b0,
        m1: Uint8Array.from(ed.m1), m3: Uint8Array.from(ed.m3), m4: Uint8Array.from(ed.m4), m5: Uint8Array.from(ed.m5),
        m6: Uint8Array.from(ed.m6), m7: Uint8Array.from(ed.m7), m8: Uint8Array.from(ed.m8), m9: Uint8Array.from(ed.m9),
        m11: Uint8Array.from(ed.m11), m12: Uint8Array.from(ed.m12), m13: Uint8Array.from(ed.m13),
        m14: Uint8Array.from(ed.m14), m15: Uint8Array.from(ed.m15),
        slmBg: Uint8Array.from(ed.slmBg), screenFx: Uint8Array.from(ed.screenFx), evFade: Uint8Array.from(ed.ingameEvt.slice(5)),
      };
    }
    const sw = rt.gameSwitch.restoreEvents(ed.m2); // m2 @0x18a84a
    if (sw) notes.push(sw);
    const pcb = rt.gameSwitch.restorePassCharBytes(ed.m1); // m1 pass-char ids @0x18a1e6
    if (pcb) notes.push(`pass-char:${pcb}`);
    const gst = rt.gameSwitch.restoreGoalStateBytes(ed.m3); // m3 goal states @0x18a216
    if (gst) notes.push(`goal-state:${gst}`);
    if (typeof rt.audio.loadSavedValues === 'function') {
      try {
        rt.audio.loadSavedValues({ bgm: ed.bgm, fx: ed.fx, fxRepeat: ed.fxRepeat });
      } catch (err) { notes.push(`sound:${String(err?.message ?? err).slice(0, 60)}`); }
    }
    if (rt.screenFx && rt.dPass?.initRgb != null) rt.screenFx.initRgb = [...rt.dPass.initRgb];
    const itemNote = rt.loadChapterItemLane(ed.item); // S07: the one Item path (LoadItem @0x18a9d4)
    return { legacy, itemNote, notes };
  }

/** [p5-S09] GameUtilSave::LoadDataType(type, arg) @0x18b408 — types 0, 1, 3, 4. */
function rop5PlayLoadGuest(rt, type, rec) {
  // tbh arm @0x18b42c: initialise only
  if (type === 0 || type === 1) { rt.item.initValue(); rt.applyKLane(null); rt.initEandD(); }
  else if (type === 3) rt.applyKLane(null);
  else if (type === 4) rt.initEandD();
  rec.guest = true;
}

function rop5PlayLoadType0(rt, rec) {
  // @0x18b492-0x18b4be
  rt.item.initValue(); // InitNonSaveGameData @0x18b492 -> Item::InitValue @0x119f0c
  rec.k = rt.loadKLane(); // LoadSfAFile(3) @0x18b49c (K loads, never inits: S07 hand-off)
  rt.initEandD(); // InitDGameData @0x18b4a2
  rec.writes = rt.writeLoadType0(); // SaveSfAFile(2,-1) @0x18b4ae + SaveSfDgFile(GS+0) @0x18b4be
}

function rop5PlayLoadType1(rt, rec, ctx) {
  // @0x18b4c2-0x18b4de
  rt.item.initValue();
  let ch = Number.isInteger(ctx.chapter) ? ctx.chapter : rt.chapter;
  if (!(Number.isInteger(ch) && ch >= 0) && rt.storage) { // LoadSfDgFile(-1): LoadSfAFile(2) first @0x18b17c
    rt.applyDCompare(rop5SfASlot(rt.readSfaCached().bytes, 2));
    ch = rt.chapter;
  }
  if (!(Number.isInteger(ch) && ch >= 0 && ch <= 999)) rec.dg = 'no-name'; // GetSfDgFileName NULL @0x18b198
  else {
    const r = rt.storage ? readRoP5Dg(rt.storage, ch) : { rec: null, refusal: null };
    rec.chapter = ch;
    if (r.rec) { const l = rt.loadEandD(r.rec.ed); rec.dg = 'loaded'; rec.legacy = l.legacy; rec.itemNote = l.itemNote; if (l.notes.length) rec.notes = l.notes; }
    else { rt.initEandD(); rec.dg = 'init'; rec.dgRefusal = r.refusal; } // LoadFile NULL / size 0 -> InitDGameData @0x18b1ba
  }
  rec.k = rt.loadKLane(); // LoadSfAFile(3) @0x18b4dc — never hydrateCollection (S08)
}

function rop5PlayLoadType4(rt, rec, arg) {
  // @0x18b4e2-0x18b4ea
  if (!Number.isInteger(arg) || arg < 0 || arg > 9) rec.refused = `rop5-play-load-arg (LoadDataType(4) arg ${String(arg)}: bgt @0x18b4ea; a negative s8 aliases SfA 0..4)`;
  else {
    const r = rt.storage ? rt.readSfaCached() : { bytes: null, refusal: null };
    const slot = rop5SfASlot(r.bytes, 5 + arg); // flag 0 / no file -> LoadEGameData's cbnz @0x18aee6
    if (slot) { const l = rt.loadEandD(slot); rec.slot = 'loaded'; rec.legacy = l.legacy; rec.itemNote = l.itemNote; if (l.notes.length) rec.notes = l.notes; }
    else { rec.slot = 'uninit'; if (r.refusal) rec.sfaRefusal = r.refusal; }
    rt.item.initValue(); // Item::InitValue @0x18b108, every E sub
  }
}

export function rop5PlayLoadDataType(rt, type, arg = 0, ctx = {}) {
    const rec = { via: ctx.via ?? 'host', type, arg };
    if (rt.guestFlag() !== 0) rop5PlayLoadGuest(rt, type, rec);
    else if (type === 0) rop5PlayLoadType0(rt, rec);
    else if (type === 1) rop5PlayLoadType1(rt, rec, ctx);
    else if (type === 3) rec.k = rt.loadKLane();
    else if (type === 4) rop5PlayLoadType4(rt, rec, arg);
    else rec.refused = `rop5-play-load-type-unported:${String(type)}`;
    rt.loadLog.push(rec);
    return rt.frozenPlay(rec);
  }

/** LoadDataType(0)'s two writes, gated only by [GS+0x27] (S08 §1.4): SaveSfAFile(2,-1) @0x18b4ae + SaveSfDgFile(GS+0) @0x18b4be. */
export function rop5PlayWriteLoadType0(rt) {
    if (!rt.storage) return { skipped: 'storage-unavailable' };
    const t = rt.now();
    const written = [];
    const failed = [];
    const resident = rt.readSfaCached();
    const bytes = patchRoP5SfA(resident.bytes, { 2: rt.dCompareFields() });
    const r = writeRoP5SfA(rt.storage, bytes, t);
    if (r.ok) { written.push(r.key); rt.sfaCache = { raw: r.raw, bytes }; } else failed.push(r);
    if (Number.isInteger(rt.chapter) && rt.chapter >= 0) {
      const d = writeRoP5Dg(rt.storage, rt.chapter, rt.stampBytes(t), rt.buildEandD().ed, t);
      if (d.ok) written.push(d.key); else failed.push(d);
      const pos = rt.readRawPos(); // the port Continue record named the replaced checkpoint: drop it
      if (pos && pos.chapter === rt.chapter) {
        const p = rop5StorageDelete(rt.storage, rt.rop5LoopPosKey(), t);
        if (p.ok) written.push(p.key); else { failed.push(p); rt.invalidatedPosChapters.add(rt.chapter); }
      }
    }
    const fails = failed.map((f) => ({ key: f.key, reason: f.reason }));
    rt.saveLog.push({ via: 'LoadDataType(0)', saveType: null, chapter: rt.chapter, keys: [...written], ...(fails.length ? { failed: fails } : {}) });
    if (fails.length) rt.noteSaveFailure({ via: 'LoadDataType(0)', saveType: null, keys: fails.map((f) => f.key), reason: fails[0].reason });
    return { keys: [...written], failed: fails };
  }

/** [p5-S07] LoadDataType(1, 0)'s Item leg (§1.1a, Unicorn-run): InitNonSaveGameData @0x18b4c2 ->
   *  Item::InitValue @0x119f0c, then LoadSfDgFile: a readable Dg -> LoadEandDGameData @0x18b1b4 ->
   *  Item::LoadItem @0x18a9d4; no Dg -> InitDGameData @0x18b1ba -> InitEandDGameData ->
   *  InitInventorySlot @0x18ab1e. `lane` = the Dg record's `ed.item`, undefined when there is no
   *  record. InitValue and LoadItem write disjoint bytes. Returns null or a named refusal, never throws. */
export function rop5PlayLoadChapterItemLane(rt, lane) {
    rt.item.initValue();
    if (!Array.isArray(lane)) { rt.item.initInventorySlot(); return null; }
    // 15 [0,0] pairs = a pre-S07 record (doSave never wrote the lane). SaveItem cannot produce it: no
    // SET_03 row has image set 0 (SET_03 +0x10 is 15 or 981..1108). Never fifteen item-0s, and never
    // the store of whatever chapter ran before.
    if (lane.every((p) => p[0] === 0 && p[1] === 0)) {
      rt.item.initInventorySlot();
      return 'rop5-play-save-item-lane-legacy-zero';
    }
    const bad = rt.item.loadItem(lane);
    if (bad) { rt.item.initInventorySlot(); return `rop5-play-save-item-lane-malformed (${bad})`; }
    return null;
  }

/** Reload side: read the lanes back, re-seed the option volumes
   *  (`LoadDataType` type-2 analog), arm the SAVED BGM index+loop through
   *  the `CheckAndPlayForFirstPlay` @0x10f363 resume model, and prove the
   *  `scvars` round-trip. [p5-AA] W handoff: the inject verb is LANDED —
   *  `resumePosition` feeds the read-back lane through `session.loadScvars`
   *  (the `LoadScpVariable` @0x10c4f8 mirror) before the scene runs. */
export function rop5PlayRestoreSave(rt, chapters = rt.chapter === null ? [] : [rt.chapter]) {
    if (!rt.storage) rt.playFail('rop5-play-storage-unavailable');
    const { state, missing } = readRoP5Save(rt.storage, chapters);
    const opt = state.sfa?.[0];
    if (opt) {
      rt.audio.setOption('bg', opt.bg);
      rt.audio.setOption('eff', opt.eff);
      rt.audio.setOption('voice', opt.voice);
    }
    let bgmResume = null;
    let scvars = null;
    let swRefusal = null; // [p5-DA] named refusal for a malformed m2 lane (never a throw)
    let itemRefusal = null;
    let legacy = null;
    // The engine loads ONE lane: the CURRENT chapter's Dg (LoadDataType(1)
    // reads Dg(GameSwitch+0)). [p5-Y] When the port's position lane names a
    // chapter with a Dg record, that IS the current chapter — prefer it over
    // the enumerated first.
    const pos = rt.positionOf();
    let lanes = Object.keys(state.dg ?? {});
    if (pos && state.dg?.[String(pos.chapter)]) {
      lanes = [String(pos.chapter), ...lanes.filter((c) => c !== String(pos.chapter))];
    }
    if (lanes.length > 0) {
      const ch = lanes[0];
      const rec = state.dg[ch];
      if (rec?.ed?.scvars) scvars = rec.ed.scvars;
      if (rec?.ed) {
        rt.item.initValue(); // InitNonSaveGameData's Item leg (LoadDataType(1) @0x18b4c2)
        const l = rt.loadEandD(rec.ed);
        itemRefusal = l.itemNote;
        legacy = l.legacy;
        if (l.notes.length) swRefusal = `rop5-play-save-${l.notes.join(';').slice(0, 80)}`;
        // CheckAndPlayForFirstPlay @0x10f362 over the loaded slots (the p5-M boot resume; A02 moves it)
        if (typeof rt.audio.resumeSavedSound === 'function') {
          const res = rt.audio.resumeSavedSound();
          if (res.bgm) bgmResume = { chapter: ch, ...res.bgm };
        } else {
          const first = rec.ed.bgm?.[0];
          if (first && first.idx >= 0 && rt.audio.playBgmFromSaved) bgmResume = { chapter: ch, ...rt.audio.playBgmFromSaved(first.idx, first.loop) };
        }
      }
    }
    const kRefusal = rt.loadKLane(); // LoadDataType(1) tail LoadSfAFile(3) @0x18b4dc
    return rt.frozenPlay({
      state, missing, opt: opt ?? null, bgmResume, scvars, position: pos,
      switches: rt.gameSwitch.snapshot(), swRefusal, itemRefusal, kRefusal, legacy, item: rt.item.snapshot(),
    });
  }

export function rop5PlayStatus(rt) {
    rt.hudSync();
    return rt.frozenPlay({
      hud: { live: rt.hudMenuButLive(), art: rt.hudState.menuArt, closeMode: rt.hudState.closeMode, tuto: rt.gameSwitch.tutorialState() },
      chapterClearDirection: rt.chapterClearDirection ? { ...rt.chapterClearDirection } : null,
      phase: rt.phase,
      world: rt.world,
      worldLog: rt.worldLog.map((w) => ({ ...w })),
      pump: rt.pump,
      entry: rt.ROP5_PLAY_ENTRY_BLOCK,
      block: rt.lastBlock,
      finishedBlock: rt.finishedBlock,
      waits: rt.session ? rt.session.waits() : [],
      text: rt.printableText(),
      typingEnd: rt.print ? isRoP5TypingEnd(rt.print.tw) : null,
      choice: rt.choiceState
        ? { open: rt.choiceOpen, mode: rt.choiceState.mode, q: rt.choiceState.question, answers: rt.choiceState.answers.map((a) => a.text) }
        : null,
      chapter: rt.chapter,
      introChapter: rt.introChapter,
      clearedChapters: rt.serverData.clearedChapters(),
      highestCleared: rt.serverData.lastClear(),
      mainMenuClearEffect: rt.mainMenuClearEffect,
      clearReturnBoast: rt.clearReturnBoast,
      boastPending: rt.boastPending, // [2차] form-67 mount record (CreateForm @0x1236b8, req 0x26 offline-empty)
      lastSaveFailure: rt.lastSaveFailure,
      saveGates: { guest: rt.guestFlag(), endingReplay: rt.endingReplay },
      clears: [...rt.clearLog],
      fieldTouches: [...rt.fieldTouchLog],
      autoMode: rt.autoMode,
      backlogRequests: rt.backlogRequests.length,
      backlog: rt.backlogSummary(), // [G-BL] P5-C58
      loads: [...rt.loadLog],
      mapLoad: rt.mapLoad ? { mode: rt.mapLoad.mode, map: rt.mapLoad.map, via: rt.mapLoad.via } : null,
      vmLanesPending: rt.pendingVmLanes !== null,
      // [p5-DA] live flag-store view (count + set ids of GameSwitch+0x32).
      switches: rt.gameSwitch.snapshot(),
      coll: rt.gameSwitch.collState(),
      item: rt.item.snapshot(),
      host: rt.hostProfile.toJSON(),
      serverData: rt.serverData.snapshot(),
      extraPop: rt.extraPop.snapshot(),
      refusal: rt.refusal,
      frames: rt.frames,
      events: [...rt.eventLog],
      audio: [...rt.audioLog],
      saves: [...rt.saveLog],
      net: [...rt.netLog],
      lastVerdict: rt.lastVerdict,
    });
  }

export function rop5BindPlayCore(rt) {
  rt.staffRowHeight = rop5PlayStaffRowHeight.bind(null, rt);
  rt.freshKPass = rop5PlayFreshKPass.bind(null, rt);
  rt.guestFlag = rop5PlayGuestFlag.bind(null, rt);
  rt.noteSaveFailure = rop5PlayNoteSaveFailure.bind(null, rt);
  rt.takeSaveFailure = rop5PlayTakeSaveFailure.bind(null, rt);
  rt.consumeSaveFailure = rop5PlayConsumeSaveFailure.bind(null, rt);
  rt.persistHost = rop5PlayPersistHost.bind(null, rt);
  rt.uploadExtras = rop5PlayUploadExtras.bind(null, rt);
  rt.uploadCollection = rop5PlayUploadCollection.bind(null, rt);
  rt.extraPopCB = rop5PlayExtraPopCB.bind(null, rt);
  rt.hydrateCollection = rop5PlayHydrateCollection.bind(null, rt);
  rt.inGameMenuUp = rop5PlayInGameMenuUp.bind(null, rt);
  rt.suspendTimers = rop5PlaySuspendTimers.bind(null, rt);
  rt.resumeTimers = rop5PlayResumeTimers.bind(null, rt);
  rt.refuse = rop5PlayRefuse.bind(null, rt);
  rt.newSession = rop5PlayNewSession.bind(null, rt);
  rt.applyPendingVmLanes = rop5PlayApplyPendingVmLanes.bind(null, rt);
  rt.resetSceneState = rop5PlayResetSceneState.bind(null, rt);
  rt.enterFire = rop5PlayEnterFire.bind(null, rt);
  rt.enterInGame = rop5PlayEnterInGame.bind(null, rt);
  rt.enterMainMenu = rop5PlayEnterMainMenu.bind(null, rt);
  rt.dismissBoast = rop5PlayDismissBoast.bind(null, rt);
  rt.leaveInGame = rop5PlayLeaveInGame.bind(null, rt);
  rt.takeChapterClearGoMainMenu = rop5PlayTakeChapterClearGoMainMenu.bind(null, rt);
  rt.routeAppearEnd = rop5PlayRouteAppearEnd.bind(null, rt);
  rt.startBlock = rop5PlayStartBlock.bind(null, rt);
  rt.realRunNewGame = rop5PlayRealRunNewGame.bind(null, rt);
  rt.newGame = rop5PlayNewGame.bind(null, rt);
  rt.lockpickRowOf = rop5PlayLockpickRowOf.bind(null, rt);
  rt.mountJigsow = rop5PlayMountJigsow.bind(null, rt);
  rt.teardownRouterScreen = rop5PlayTeardownRouterScreen.bind(null, rt);
  rt.drainRouterTerminalVerb = rop5PlayDrainRouterTerminalVerb.bind(null, rt);
  rt.drainRouterVmVerb = rop5PlayDrainRouterVmVerb.bind(null, rt);
  rt.openIntroForNode = rop5PlayOpenIntroForNode.bind(null, rt);
  rt.drainRouterPrePump = rop5PlayDrainRouterPrePump.bind(null, rt);
  rt.stepGenericAndMontageMinigames = rop5PlayStepGenericAndMontageMinigames.bind(null, rt);
  rt.stepLockpickMinigame = rop5PlayStepLockpickMinigame.bind(null, rt);
  rt.stepJigsowMinigame = rop5PlayStepJigsowMinigame.bind(null, rt);
  rt.stepScratchMinigame = rop5PlayStepScratchMinigame.bind(null, rt);
  rt.stepKeypadMinigame = rop5PlayStepKeypadMinigame.bind(null, rt);
  rt.stepRollMinigame = rop5PlayStepRollMinigame.bind(null, rt);
  rt.stepDialMinigame = rop5PlayStepDialMinigame.bind(null, rt);
  rt.stepRouterVmViews = rop5PlayStepRouterVmViews.bind(null, rt);
  rt.stepMountedControllers = rop5PlayStepMountedControllers.bind(null, rt);
  rt.stepVisualAnims = stepRoP5PlayVisualAnims.bind(null, rt);
  rt.suspend = rop5PlaySuspend.bind(null, rt);
  rt.resume = rop5PlayResume.bind(null, rt);
  rt.paintFrame = rop5PlayPaintFrame.bind(null, rt);
  rt.frame = rop5PlayFrame.bind(null, rt);
  rt.routerDrainLog = rop5PlayRouterDrainLog.bind(null, rt);
  rt.vmScreenYieldsTouch = rop5PlayVmScreenYieldsTouch.bind(null, rt);
  rt.drainWorldTransition = rop5PlayDrainWorldTransition.bind(null, rt);
  rt.routerHandles = rop5PlayRouterHandles.bind(null, rt);
  rt.jigsowLive = rop5PlayJigsowLive.bind(null, rt);
  rt.objShowBit = rop5PlayObjShowBit.bind(null, rt);
  rt.stampBytes = rop5PlayStampBytes.bind(null, rt);
  rt.readSfaCached = rop5PlayReadSfaCached.bind(null, rt);
  rt.applyDCompare = rop5PlayApplyDCompare.bind(null, rt);
  rt.applyKLane = rop5PlayApplyKLane.bind(null, rt);
  rt.closeProfileMenu = rop5PlayCloseProfileMenu.bind(null, rt);
  rt.loadKLane = rop5PlayLoadKLane.bind(null, rt);
  rt.loadSaveFileForGameEnter = rop5PlayLoadSaveFileForGameEnter.bind(null, rt);
  rt.doSave = rop5PlayDoSave.bind(null, rt);
  rt.buildEandD = rop5PlayBuildEandD.bind(null, rt);
  rt.kGameFields = rop5PlayKGameFields.bind(null, rt);
  rt.dCompareFields = rop5PlayDCompareFields.bind(null, rt);
  rt.optFields = rop5PlayOptFields.bind(null, rt);
  rt.readRawPos = rop5PlayReadRawPos.bind(null, rt);
  rt.hasCompanionDg = rop5PlayHasCompanionDg.bind(null, rt);
  rt.dgFileExists = rop5PlayDgFileExists.bind(null, rt);
  rt.positionOf = rop5PlayPositionOf.bind(null, rt);
  rt.setMainMenuClearEffect = rop5PlaySetMainMenuClearEffect.bind(null, rt);
  rt.deleteCurChapterDg = rop5PlayDeleteCurChapterDg.bind(null, rt);
  rt.applyChapterClear = rop5PlayApplyChapterClear.bind(null, rt);
  rt.clueRowOf = rop5PlayClueRowOf.bind(null, rt);
  rt.liveSession = rop5PlayLiveSession.bind(null, rt);
  rt.stashOrApplyVm = rop5PlayStashOrApplyVm.bind(null, rt);
  rt.initEandD = rop5PlayInitEandD.bind(null, rt);
  rt.loadEandD = rop5PlayLoadEandD.bind(null, rt);
  rt.loadDataType = rop5PlayLoadDataType.bind(null, rt);
  rt.writeLoadType0 = rop5PlayWriteLoadType0.bind(null, rt);
  rt.loadChapterItemLane = rop5PlayLoadChapterItemLane.bind(null, rt);
  rt.restoreSave = rop5PlayRestoreSave.bind(null, rt);
  rt.status = rop5PlayStatus.bind(null, rt);
}
