// @ts-check
/** Pack 2 VM session lifecycle: init fields, loader replays and entry. */
import { ROP2_GEOMETRY } from '../../domain/opcode.js';
import { createProfile } from '../../../../platform/classic/profile.js';

import { mapNpcSwitchSlot, NPC_ROWS_PER_MAP } from '../../domain/saves.js';
import { extendRoP2State, getSwitchDoor, mapDoorSwitchBase, getSwitchNpcRow, DOOR_BANK_CAPACITY as DOOR_SWITCH_BITS, createRoP2CameraFx as createCameraFx } from '../../domain/state.js';
import { createCursorBlock, mapMoveCameraX, mapMoveCameraY } from '../../domain/camera.js';
import { rop2MapViewRect } from '../../domain/cursor.js';
import { createRoP2Sky, freeRoP2Sky, rop2SkyHoldByte } from '../../domain/sky.js';
import { OPTION_DEFAULTS } from '../../domain/options.js';
import { defaultRop2Rng, mapBackImgIdxOf } from './shared.js';
import { setOp70Clock } from './core-factory.js';

/** @param {any} options @returns {any}
 * @this {any}
 */
export function _initRop2CoreFieldsImpl(options) {
  // VM-owned game time (ms). The native clocks read MC_knlCurrentTime
  // @0x79b6c (wall-clock); the port advances this ONLY through
  // `tick(deltaMs)` / `advanceGameClock` / `advanceGameTime`, so skip-drive
  // and tick-acceleration move the chapter timer and the select countdown
  // honestly and a QA lane can expire them deterministically.
  this.gameTimeMs = 0;
  this.patchPolicy = options.patchPolicy ?? options.policy ?? null;
  this.onTimerAlarm = typeof options.onTimerAlarm === 'function' ? options.onTimerAlarm : null;
  // ME-3 one-shot: the entry-sampled remain (<= 0) of the render-path poll
  // that expired the chapter timer, painted as 00:00:00 by the next overlay
  // pass (native draws the digits BEFORE the @0x457c0 expiry tail in the
  // SAME drawTimer call). Session-level, never saved: the host consumes it
  // via takeTimerExpiryPaint(); a fresh op28 arm clears it.
  this._timerExpiryPaint = null;
  this._roomTimerPaintRemainMs = null;
  // `_eventManager+0xbe` DSC fade counter: EventMgr_initValue @0x3e70c
  // writes 0 per map load; ONLY the setTextBoxWithFace empty-slot-A arm
  // @0x3e1f8 writes 2 (the first face of an event); every
  // EventMgr_drawTextFrame call decays it by one (@0x3c9ac-0x3c9c0,
  // boot.paintDialogue). It fades the DSC sheet (60-20n %) and the name
  // tag (80-20n %) in — it never gates them (the gate is the mode<=1 flag).
  this.textDsc = 0;
  this.textFaceByte = null; // legacy mirror of face slot A's name byte (+0xb3)
  // Face slots A (+0xae..0xb4) / B (+0xb5..0xbb): {face, motion, motionCur,
  // side, slide, name, flag} or null (face byte -1). Emptied by
  // EventMgr_releaseFaceAll @0x3bc40 (event end @0x3f900, initTemp
  // @0x3bd0c, initValue @0x3e71c) and op40 releaseAllFaceData @0x3bd60.
  this.faceSlots = [null, null];
  // EventMgr_setPrintPDir @0x394b0 state: +0xbc last dir byte, +0xbd side
  // (1 = left tag). EventMgr_resetPrintPDir @0x39500 (-1/-1) runs at every
  // EventMgr_checkAndDoEvent @0x3f954.
  this.printPDir = { last: -1, side: -1 };
  // Synthetic frame index; its bit 0 mirrors MainFrame[0] parity, which
  // gates the select close-phase increment (@0x3dc00 `tst r3,#1`).
  this.gameFrameCount = 0;
  this._playtimePausedByModal = false;
  this.rng = typeof options.rng === 'function' ? options.rng : defaultRop2Rng();
  this.scriptGeometry = ROP2_GEOMETRY;
  // 4-byte / 30-ending persistent profile bank (registry endings layout).
  this.endingLayout = {
    bankBytes: this.gamePack?.endings?.bankBytes ?? 4,
    maxId: this.gamePack?.endings?.maxId ?? 29,
  };
  this.profile = createProfile({}, this.endingLayout);
  this.profile.didAgreeSmsCnt = 0;
  // Pack-owned option RAM — the live `_iOptionSel @0xa1854` mirror (EIGHT
  // bytes, OptMenu_setFirst @0x4681c defaults). Only bytes 0..6 persist
  // ("sob" bytes 0..6, OptMenu_saveFile @0x466b0 `cmp r3,#7`); index 7 is
  // the inert 게임데이터관리 cursor row (RAM-only, never persisted, never
  // applied). Lives HERE and not in src/game/profile.js: that file's
  // 5-option DEFAULT_OPTIONS is RoP1's OptionMenu_FirstSetting @0x5b370
  // shape — correct for RoP1 and byte-frozen — so RoP2 keeps its own
  // vector and exports the persisted 7 itself (exportProfile below).
  // `this.profile.options` stays the untouched RoP1-shaped construction
  // vestige; nothing RoP2 reads options from it.
  this.rop2Options = Array.from(OPTION_DEFAULTS);
}

/** @this {any} */
export function _initRop2SessionFieldsImpl() {
  // G7: `_iCurPlayerIdx @0x97fa4` is 0 after `GameFrame_newGame @0x45954
  // @0x45974` (strb #0) — the hero/POV char starts at char 0, and the
  // item-use actor `_useData+3` mirrors it (initUseData @0x42018). The
  // old -1 sentinel was an engine invention with no native counterpart.
  this.game.heroChar = 0;
  this.game.useDataChar = 0;
  this.rop2RoomId = null;
  this._rop2Text = null;
  this.minigameSlot = null;
  this.minigameBackImgIdx = null;
  this.pendingMinigame = null;
  // op21 park-and-dispatch latch (@0x3ec78): the condition-chunk id stashed
  // by a yielding op21 and consumed by postDrain (initTemp resets it, so the
  // latch is one-shot).
  this.pendingEventDispatch = null;
  // S01-V01: EventMgr_tickEvent @0x3fa4c-0x3fa68 returns 0 on the frame that
  // services op21 even when checkAndDoEvent (@0x3fa58) ran a child's first
  // batch, so EventMgr_Render @0x3fb60-0x3fb64 skips drawing that frame.
  this.op21HandoffFrame = false;
  // N2 — the [_eventManager+0x45a] byte (banked by op24's SM_ReleaseBgSnd
  // path, read by the post-drain tickEvent for the setLoadWhat 4 -> 5
  // override). Session-side, NOT game state: it is interpreter struct, so
  // it never enters checkpoints/snapshots of the run banks.
  this.ev45a = 0;
  this.pendingLoader = null;
  this.playTimePaused = false; // GameFrame struct +0x38 (GameFrame_PlaytimePause @0x42f98)
  // Event effect layer (opening-cinematic.md): EvtSpr slots (ev+0x3c8/
  // +0x410, loadEvtSpr 0x3e7b4), the 0x459 play latch, the ptone
  // (0x4a4..0x4ae) + mosaic (0x4b1..0x4b3) cells with their busy/kind pair
  // (0x4ac/0x4b0), and the map-side delete (0x3b/0x48) + fade
  // (0x4c/0x4d/0x48/0x2c/0x50/0x27) cells. All interpreter struct:
  // session-side, never checkpointed (native quicksave holds banks only).
  // The resolver answers record-existence + maxFrame per EVT id (boot
  // injects the manifest-backed one); resolver-less sessions fail closed
  // (unloaded slots: counted, never drawn, op12-matchable — the native
  // missing-file shape at 0x3be7c).
  this.evtSpr = [null, null];
  this.evtSprCount = 0; // ev[0x458]: load index / occupancy
  this.evtSprFlag = 0;
}

/** @param {any} options @returns {any}
 * @this {any}
 */
export function _initRop2EffectFieldsImpl(options) {
  // The op56 focus-line overlay ([ev+0x45f] latch, [ev+0x460] staged
  // handle, [ev+0x4a0] u8 counter; loadFocusLine @0x3bde8 /
  // drawFocusLine @0x3bb84 / freeFocusLine @0x3bc00). Interpreter struct
  // like the EvtSpr slots above: session-side, never checkpointed.
  this.focusLine = { active: false, loaded: false, frame: 0 };
  this.ptone = { on: 0, mode: 0, level: 0, color: 0, target: 0, step: 0, counter: 0 };
  this.mosaic = { level: 0, step: 0, counter: 0 };
  this.screenFx = { kind: 0, active: false };
  this.mapDelete = { on: 0, color: 0 };
  this.mapFade = { level: 255, step: 0, busy: false, dir: 0, param: 0 };
  // op54 uses the camera-effect busy byte but EventMgr_tickMovie owns a
  // distinct blocking site. Keep that ownership separate from procEvt's
  // ptone/mosaic `screenFx` kind while reusing the host's auto-wait lane.
  this.mapFadeWait = false;
  // tickMovie's cursor arm (ops 7/8, Cursor_isCursorMoving @0x3df84) —
  // the same 'screenFx' host lane, a distinct owner.
  this.cursorMoveWait = false;
  // op25 sky ([ev+0x4c0..0x4e3], ./sky.js): tickMovie case 25 @0x3df50 —
  // the same 'screenFx' host lane, a distinct owner. The hold byte is
  // u8(sky-0 height) - u8(live LCD height) (@0x3e2f4-0x3e318): the host
  // resolves it from the staged image + canvas; the default is the
  // 240x400 reference with the staged 240x370 i/IMG_SKY_0 (0xe2).
  this.sky = createRoP2Sky();
  this.skyWait = false;
  this.skyHoldByte = typeof options.skyHoldByte === 'function' ? options.skyHoldByte : () => rop2SkyHoldByte(370, 400, { policy: this.patchPolicy });
  // Objects_setShow @0x6d2a0 (op36 via EventMgr_setObjScript): the
  // record +0xa byte Objects_drawObject tests before drawing kinds 1/3
  // (@0x6d88c / @0x6d708). Keyed `${kind}:${index}`; the loader writes 1
  // for every object, so a map load clears the overrides.
  this.objShow = new Map();
  // Objects_setMotion @0x6d2b4 reset generation (op33): each write bumps
  // it so the room walk can tell a NEW scripted motion (apply hold + reset
  // the frame counter) from a repeat read (advanceMotion owns the state).
  // Session-monotonic on purpose — never reset on map load (RoP3 twin).
  this._objMotionGen = 0;
  // Map_setFgiRgbType @0x5dc98 ([map+0x25] blend, [map+0x26] alpha):
  // Map_setFgi's (1,0,0) reset at the map load (@0x5de24), condition 12's
  // (0, s8 op0, s8 op1) set (@0x3f478 → DM_change255Alpha).
  this.fgiRgb = { blend: 0, alpha: 0xff };
  // RoP2 camera effect block — the [camera+0x22..0x51] cells the op49..62
  // Map_* setters write and `Map_procCamera @0x60698` walks (F4,
  // p2a-screen-effect-ops-unmodelled). Interpreter struct like the cells
  // above: session-side, never checkpointed; the loader frame
  // (`Map_initVar @0x5c41c`) clears state, [0x2d], [0x36], [0x3c].
  this.camFx = createCameraFx();
  // The native cursor block (`_iIDCursor`, Cursor_loadRes @0x322c4): its
  // POSITION half (x/y, the op8 target/step/moving flag, the dead band).
  // Scripted moves (ops 7/8/9, the camera terminals' Cursor_moveCenter(1))
  // move it; the host's world cursor reads and writes the same words
  // (getRoomCursor / setRoomCursor). Re-seeded with the camera on every
  // map load (GameFrame_changeLoadRes → Cursor_initValue @0x3126c).
  this.cursorBlock = createCursorBlock(this.camFx, this.patchPolicy);
  // Cursor's OWN item index `[cursor,#0x16]` (Cursor_setItemCursor @0x3029c,
  // Cursor_getCursorItemIdx @0x30540), independent of `_useData`.
  this.cursorItem = -1;
  this.evtSprResolver = options.evtSprResolver ?? { loadable: () => false, maxFrame: () => -1 };
  // The fixed CCTR pair's record-existence + action-0 maxFrame (boot
  // injects the manifest-backed one); resolver-less sessions fail closed
  // (loads latch but never draw or advance).
  this.focusLineResolver = options.focusLineResolver ?? { loadable: () => false, maxFrame: () => -1 };
}

/** @this {any} */
export function _initHostClockFieldsImpl() {
  this._evtSprOrder = [0, 0];
  this._evtSprSeq = 0;
  this._mainFramePreStepped = false;
  this._preSteppedFrameTail = 0;
  this._roomTimerRenderPrechargedMs = 0;
  this._playtimeMidFrameOffsetMs = 0;
  this._selectMidFrameOffsetMs = 0;
  this._selectRenderPrechargedMs = 0;
  this._chapterMidFrameOffsetMs = 0;
  this._minigameResumedTimerThisCall = false;
  this._timerArmGen = 0;
  this._activeWallNowFn = null;
  this._hostWallNowFn = null;
  this._lastCallClockAnchors = { playtimeAt: null, selectAt: null, chapterAt: null };
  this.selectRetiredThisFrame = false;
}

/** @this {any} */
export function resetTransientImpl() {
  const retainedPause = this.playTimePaused;
  const retainedOffset = this._playtimeMidFrameOffsetMs;
  this.core.resetTransient();
  // S18-R4-05: preserve process-lifetime pause byte G+0x38 across transient reset
  this.playTimePaused = retainedPause;
  this.pendingMinigame = null;
  this._roomTimerPaintRemainMs = null;
  this._roomTimerRenderPrechargedMs = 0;
  this._playtimeMidFrameOffsetMs = retainedOffset;
  this._selectMidFrameOffsetMs = 0;
  this._selectRenderPrechargedMs = 0;
  this._chapterMidFrameOffsetMs = 0;
  this._minigameResumedTimerThisCall = false;
  this._lastCallClockAnchors = { playtimeAt: null, selectAt: null, chapterAt: null };
  this.selectRetiredThisFrame = false;
}

/** The camera2.js context over the live blocks (skip = _eventManager+0x17).
 * @this {any}
 */
export function _camCtxImpl() {
  return { cam: this.camFx, cur: this.cursorBlock, skip: this.skipping === true, policy: this.patchPolicy };
}

/* The LIVE Map camera [camera+0x14]/[+0x16] (Map_getCameraX/Y @0x5d0c4/
 *  @0x5d0e8) — what Map_drawMap paints with and the touch path converts
 *  through. */
/** @this {any} */
export function getRoomCameraImpl() {
  return { x: this.camFx.camX, y: this.camFx.camY };
}

/* Host write of the live camera (the world cursor's Cursor_moveX/Y dead
 *  band scrolled it): lands through Map_moveCameraX/Y (@0x5c580/@0x5c5e8),
 *  i.e. clamped into [0, maxCam] on a scrolling axis only. */
/** @param {any} x @param {any} y @returns {any}
 * @this {any}
 */
export function setRoomCameraImpl(x, y) {
  const cam = this.camFx;
  if (Number.isFinite(x)) mapMoveCameraX(cam, (x | 0) - cam.camX);
  if (Number.isFinite(y)) mapMoveCameraY(cam, (y | 0) - cam.camY);
  return this.getRoomCamera();
}

/** The cursor block's position words ([+0xa]/[+0xc]) + the op8 flag.
 * @this {any}
 */
export function getRoomCursorImpl() {
  const c = this.cursorBlock;
  return { x: c.x, y: c.y, moving: c.moving, recentered: c.recentered === true };
}

/* Clear the pending Cursor_moveCenter object-only handoff marker once the
 *  host has applied Cursor_checkObject @0x306fc without Cursor_checkMapEdge. */
/** @this {any} */
export function clearRoomCursorRecenteredImpl() {
  if (this.cursorBlock) this.cursorBlock.recentered = false;
}

/** Host write of the cursor position (a tap / key step already ran the
 *  Cursor_moveX/Y clamps through cursor2.js). */
/** @param {any} x @param {any} y @returns {any}
 * @this {any}
 */
export function setRoomCursorImpl(x, y) {
  const c = this.cursorBlock;
  if (Number.isFinite(x)) c.x = ((x | 0) << 16) >> 16;
  if (Number.isFinite(y)) c.y = ((y | 0) << 16) >> 16;
  return this.getRoomCursor();
}

/** Track the room (scene.header.scene) the current scene renders. */
/** @param {any} mapId @returns {any}
 * @this {any}
 */
export function enterMapImpl(mapId) {
  const scene = this._enterMapResetRunState(mapId);
  this._enterMapResetEffects();
  this._enterMapResetCamera(scene);
  const snap = this.core.enterMap(mapId);
  this._loaderReplay = null; // a map without a chunk-0 evaluation consumed nothing
  return snap;
}

/** @param {any} mapId @returns {any}
 * @this {any}
 */
export function _enterMapResetRunStateImpl(mapId) {
  const scene = this.mapsById.get(mapId);
  // `startNewGame`/`resolveGameOver` replace `this.game` with the base
  // createGameState() shape; the RoP2 banks/timer/banner must exist before
  // this loader frame touches them (idempotent).
  extendRoP2State(this.game);
  this.rop2RoomId = scene?.roomId ?? mapId;
  this._rop2Text = null;
  this.pendingLoader = null;
  this.pendingEventDispatch = null; // defensive: a fresh loader frame owns no park
  this.pendingMinigame = null;
  this.op21HandoffFrame = false;
  this.selectRetiredThisFrame = false;
  // SP4: ordinary map entry (LoadFrame_Process loadWhat 4 @0x5b734 ->
  // @0x5b7dc) calls ONLY changeFreeRes/changeLoadRes — no TimerInit, no
  // TimerPause, no rebase. The running chapter clock's duration/elapsed and
  // its pause flag ride the transition untouched, and later cond-9 reads
  // stay consistent because remaining is recomputed, never rebased. (The
  // old remaining→limit rebase + pause belonged to loadTimer @0x431cc,
  // which importCheckpoint mirrors separately.) The two ALARM bytes are the
  // exception — see below.
  // EventMgr_initValue @0x3e708: the map-title banner counter defaults to
  // -1 (world input ENABLED) on every map load.
  this.game.titleBannerStep = -1;
  // EventMgr_initValue @0x3e6f0/@0x3e700: `mvn r1,#0` then `strb r1,[r4]`
  // (r4 = GOT 0x87c = _iTimerTickEvtNum @0xa133c) and `strb r1,[ip]`
  // (ip = GOT 0x510 = _iTimerTickTime @0xa132c, the minutes threshold
  // drawTimer @0x4574c multiplies by 0xea60) write 0xFF to BOTH alarm
  // bytes. Map_loadMap @0x60f60 reaches it through EventMgr_setEventData
  // @0x3fe88 on every scene change (GameFrame_changeLoadRes @0x44c44 and
  // GameFrame_loadRes @0x44d14) BEFORE the new scene's scripts are
  // installed (Interpreter_initialize @0x3feb4), so an op29 armed in the
  // OLD scene is dropped unless the NEW entry chunk arms it again
  // (@0x3ef38/@0x3ef3c is the only in-game arm).
  this.game.timer2.tickAlarmMinutes = -1;
  this.game.timer2.tickAlarmEventId = -1;
  // G1: op46 @0x3f084 writes the native `_mapToLoad` s16 (a1606) and the
  // loader frame enters through here (base postDrain → enterMap mirrors
  // `GameFrame_changeLoadRes @0x44c2c: Map_loadMap(_mapToLoad) +
  // Cursor_initValue + GameFrame_InitValue + GameData_initUseData`).
  // G5 caveat: that loader frame ALSO re-inits the item state — the base
  // resets `cursorType` (Cursor_initValue), and RoP2's changeLoadRes
  // additionally runs `GameData_initUseData @0x41fd0`, so every equip /
  // merge / disassemble-success cursor must be armed AFTER the enter.
  // op10's [eventStruct+4] store stays consumed as a script-frame latch —
  // corpus args 1/2/5..55 are delay-like and never match a scene identity
  // (125/F0 op10[25] must not re-enter room 25).
  this.game.pendingMap = null;
  this.game.useData = [-1, -1, -1];
  this.game.liveCursorType = 0;
  // Cursor_initValue @0x3126c creates a fresh cursor block, so its own item
  // index `[cursor,#0x16]` is -1 on every map load (Cursor_setItemCursor
  // @0x3029c is the only writer). The cell lives on the session like the
  // cursor block itself, not in the persistent GameData banks.
  this.cursorItem = -1;
  // The loader frame re-inits the event struct, so op24's [ev+0x45a]
  // setLoadWhat-override latch dies here (postDrain also consumes it).
  this.ev45a = 0;
  this._playtimePausedByModal = false;
  setOp70Clock(this.game, null);
  // EventMgr_initValue @0x3e70c: `_eventManager+0xbe` (the DSC fade
  // counter) resets to 0 on the map-load frame and releaseFaceAll
  // (@0x3e71c) empties both face slots, so the next op39 takes the
  // empty-slot-A arm (@0x3e1e0) again.
  this.textDsc = 0;
  this.textFaceByte = null;
  this.releaseFaceSlots();
  return scene;
}

/** @this {any} */
export function _enterMapResetEffectsImpl() {
  // EventMgr_initValue @0x3e710 zeroes the EvtSpr occupancy ([ev+0x458])
  // on every map load, BEFORE the freeAllSpr tail (@0x3e720) — which then
  // early-returns on the zero count (@0x3e68c/@0x3e694) WITHOUT releasing
  // the handles. So the slot RECORDS (and their live handles) survive the
  // load while the next op13/14 reuses slot 0 (count*0x48 @0x3e844):
  // reset the count alone, never freeAllEvtSpr() here. The focus line is
  // freed outright instead (@0x3e714 bl EventMgr_freeFocusLine).
  this._resetEvtSprOnMapLoad();
  this.freeFocusLine();
  // EventMgr_initValue @0x3e724 frees the op25 sky on the load frame;
  // Objects_loadObject re-shows every object (+0xa := 1); Map_eventSceneInfo
  // → Map_setFgi → Map_setFgiRgbType(1,0,0) (@0x5de24) resets the fgi blend.
  freeRoP2Sky(this.sky);
  this.skyWait = false;
  this.objShow = new Map();
  // Objects_loadObject re-inits every object (loader action 0, hold 1), so
  // the live op33 motion records die on the load frame like the show bytes
  // (the kind-3 ACTION replays from the NPC bank below; holds do not — the
  // replay passes hold 1, exactly like the native setMotion(3, i, bank, 1)).
  this.game.objMotion = Object.create(null);
  this.fgiRgb = { blend: 0, alpha: 0xff };
  // The entry event runs through EventMgr_onMsgMapEvent @0x3fe20 →
  // checkAndDoEvent → resetPrintPDir (@0x3f954).
  this.printPDir = { last: -1, side: -1 };
  // Map_initVar @0x5c41c: every map load clears map-delete and parks the
  // fade level at 0xff (overlay off). The EvtSpr slot RECORDS (ptone,
  // mosaic likewise) survive loads — but their occupancy does not:
  // EventMgr_initValue DOES run on the load path (setEventData @0x3fe88)
  // and zeroes [ev+0x458] (see above).
  this.mapDelete = { on: 0, color: 0 };
  this.mapFade = { level: 255, step: 0, busy: false, dir: 0, param: 0 };
  this.mapFadeWait = false;
  this.cursorMoveWait = false;
}

/** @param {any} scene @returns {any}
 * @this {any}
 */
export function _enterMapResetCameraImpl(scene) {
  // Map_loadMap @0x60fa8 callocs the WHOLE camera block fresh (so the move
  // cells — flashlight, zoom latch, smooth speed — and every ramp cell start
  // at 0) and Map_initVar @0x5c334 seeds the view words + live camera from
  // the map image and writes [+0x3d] := -1, [+0x3c] tone-on, [+0x36]
  // reverse, [+0x3b] delete, [+0x2d] covered := 0 and [+0x4c] := -1
  // (@0x5c41c-0x5c438): a skipped cover-out's covered flag never survives a
  // map change. GameFrame_changeLoadRes then runs Cursor_initValue @0x3126c
  // (dead band + Cursor_moveCenter(0)) — both BEFORE the entry chunk runs.
  // [round-2 item 5] The procCamera STATE is not a block cell: it is the
  // global `_iCameraState @0xa2d18` (Map_setCameraState @0x5c4a8), which no
  // load path writes — Map_initVar's `strh r5,[r3]` @0x5c374 clears the
  // block's own [+0], a different cell. A state still running when the map
  // changes keeps running on the fresh block (the new room's first
  // GameFrame_Render procCamera ends a count-0 ramp at once; a move state
  // can freeze there — tests/fixtures/rop2-parity-vm-residuals, emulated).
  // [round-2] The view is the ROOM's image (IMG_M_[map+4], header byte 3),
  // never the catalog imageId (FILE_M byte 1) — see mapBackImgIdxOf.
  const carriedCameraState = this.camFx?.state ?? 0;
  const backIdx = mapBackImgIdxOf(scene);
  const loadDims = (Number.isInteger(backIdx) ? this.imageDims.get(backIdx) : undefined)
    ?? (scene ? this.imageDims.get(scene.imageId) : undefined);
  const loadView = loadDims ? rop2MapViewRect(loadDims.w, loadDims.h) : null;
  this.camFx = createCameraFx(loadView);
  this.camFx.state = carriedCameraState;
  this.cursorBlock = createCursorBlock(this.camFx, this.patchPolicy);
  // S03-04: Map_loadMap @0x60f60 unconditionally allocates a fresh map block
  // and Objects_loadObject @0x6dbb4 resets object animation cells (desc+0x1a:=0, hold:=1).
  this.loaderGeneration = (this.loaderGeneration ?? 0) + 1;
  // Map_loadMap @0x61050/@0x61054: GameData_setNpcObjectIdx +
  // setDoorObjectIdx replay the banks into the fresh objects BEFORE the
  // entry chunk runs (the base enterMap evaluates chunk 0 right after its
  // own resets — evaluateAndQueue applies this pending replay first).
  this._loaderReplay = { backIdx };
  // G7: `GameData_initUseData @0x42018` (this loader frame) also re-homes
  // the item-use ACTOR on the hero: `ldrb r2,[_iCurPlayerIdx];
  // strb r2,[_useData,#3]`. The actor only leaves the hero through
  // `GameData_setUseChar @0x400d0` (CharSelMenu OK / equip / pass) later in
  // the room.
  this.game.useDataChar = Number.isInteger(this.game.heroChar) ? this.game.heroChar : 0;
}

/*
 * The Map_loadMap replays (@0x61050 / @0x61054), run on the fresh objects
 * before the entry chunk:
 *  - `GameData_setNpcObjectIdx @0x41d30`: m = s8 Map_getMapBackImgIdx; m >
 *    50 → nothing (@0x41d48); else every ani object i < Map_getAniObjCnt
 *    (the room's kind-3 sprites) takes `Objects_setMotion(3, i,
 *    s8 getSwitchNpc(base + i), 1)` (@0x41d74-0x41db0) — unwritten rows
 *    replay motion 0, the loader default.
 *  - `GameData_setDoorObjectIdx @0x41ca4`: same guard (@0x41cbc); every
 *    door i takes `Objects_setDoorState(i, getSwitchDoor(base + i) > 0)`.
 */
/** @this {any} */
export function _applyLoaderReplaysImpl() {
  const pending = this._loaderReplay;
  this._loaderReplay = null;
  if (!pending) return;
  const m = pending.backIdx;
  if (!Number.isInteger(m) || m > 50) return;
  const npcBase = mapNpcSwitchSlot(m & 0xff) * NPC_ROWS_PER_MAP; // getMapSwitchNpc @0x40448
  const aniCount = (this.mapsById.get(this.mapId)?.sprites ?? []).length;
  for (let i = 0; i < aniCount; i += 1) {
    const v = getSwitchNpcRow(this.game, npcBase + i);
    if (v !== 0) this.game.spriteMotions[i] = v;
    else delete this.game.spriteMotions[i]; // motion 0 = the loader default (room.js / hit test)
  }
  const doorBase = mapDoorSwitchBase(m);
  this.game.doors.forEach(/** @param {any} door @param {any} i @returns {any} */ (door, i) => {
    if (doorBase + i < 0 || doorBase + i >= DOOR_SWITCH_BITS) return;
    door.state = getSwitchDoor(this.game, doorBase + i) > 0 ? 1 : 0;
  });
}
