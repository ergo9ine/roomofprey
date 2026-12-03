/** GAME-PACK 5 (RoP5, 회색도시/Gray City) boot: census -> tables -> script ->
 * surface mount -> frame + input. Pack-scoped; no RoP1..4 path reads this.
 *
 * Native ground (guest `.analysis/rop5/native/assets/guest/
 * libmyst.original.arm32`, THUMB; SYM = symbol value, CODE = SYM-1; full
 * derivation in `.analysis/rop5/audit/H-boot.md` §§1-5):
 * - one frame `cGfMain::Run` CODE 0x101200: this+8 gate (skip frame, return
 *   0) -> graphics begin (+0x6c) -> `cGameManager::Run` CODE 0x10b4a0 ->
 *   media tick (+0x8) -> graphics present (+0x30) -> input flush (+0x20).
 * - `cGameManager::Run`: input poll (+0x24) -> script tick (+0x80, cbz-gated
 *   +0x28 arm) -> `foreach_env_keyproc` CODE 0x10a0da -> `foreach_env_run`
 *   CODE 0x10a0e4 -> reverse `for_each` CODE 0x10adee x2
 *   (`foreach_env_drawproc` 0x109c7a, `foreach_env_afterdraw` 0x109c84) ->
 *   `DrawExtraPopSpr` CODE 0x10b264 -> `cSoundEngineController::Run` CODE
 *   0x10e808 -> input post (+0x20). Returns 1.
 * - load order `cGameManager::InitOnStartUp` CODE 0x109f2c (this module
 *   mirrors it): LoadSpriteImageBasicInfo (0x18ffb0) -> LoadXlsxBasicInfo
 *   (0x18fdf4) -> sound CreateInstance (0x10ed4c) -> media +0x28(1) -> xlsx
 *   sets 1..2 IsLoaded/LoadXlsxData/GetDataInfoCount (0x1931a8/0x193164/
 *   0x1931b6) -> SetSoundInfos (0x10e4fc) -> UI CreateInstance (0x10f950)
 *   -> tail Slm CreateInstance (0x10cfd0).
 * - input: `HandleTouchPress` CODE 0x100f94 (uxth coords, tag-1 struct ->
 *   cflInput +0x30); `HandleKeyPress/Release` CODE 0x100fe4/0x100fcc
 *   (keycode+0x20, types 4/5 -> cflInput +0x2c).
 * - suspend/resume: `HandleAppSuspend` CODE 0x101038 (NotifySuspend 0x10a120,
 *   input +0x18, graphics +0x48, this+4 = 1) / `HandleAppResume` CODE
 *   0x101084 (graphics +0x4c, input +0x1c, NotifyResume 0x10a0f0,
 *   this+4 = 0). `NotifyDisplayChanged` CODE 0x10a150 is a 2-byte stub:
 *   native never re-lays-out after setup, so the port sizes once at boot.
 * - display: Ux == Phy (`flGetPhyWidth/Height` 0x1b0ff8/0x1b0ffc,
 *   `flGetUxWidth/Height` 0x1b1000/0x1b1004); size comes from the Java
 *   surface via `cflOpenglSurface::flSetup` CODE 0x1bb898. The port sizes
 *   the canvas 1:1 from the live surface rect (never a baked LCD).
 * - Intro: `cBaseFormIntro::ID` @0x2b6084 = 44; Cancel thunk CODE 0x1052dc
 *   -> handler CODE 0x159504; `cGameMainMenuIntro::StartUp()` CODE 0x159574.
 *
 * What this module drives (round-1 modules, contracts unchanged):
 * - `src/game/rop5/tables.js` — `parseRoP5Tables` over the staged xlsx bytes
 *   (`public/assets5/blobs/xlsx.png/container.bin`, byte-identical to the
 *   pack entry: sha256 88a83c9a…f7bde8, 101,615 B).
 * - `src/game/rop5/script.js` + `lzma.js` — `decodeRoP5File` over the staged
 *   script000 bytes. STAGED BYTES, not the streams fixture: the browser and
 *   Node share one source of truth (servable file bytes incl. the
 *   magic/version/total/count framing the fixture does not carry); the
 *   streams fixture stays the decoder's pin. Staging emits script000
 *   (H-boot-1, `scripts/rop5-stage.mjs` pass 4b); when the staged bytes are
 *   missing the browser arm throws the named `rop5-script-bytes-unstaged`
 *   refusal. Node tests may back `fetchBytes` with the pack entry
 *   (702,642 B, sha256 ef76bd75…cdf7b).
 * - `public/assets5/{manifest.json,image-index.json}` — the staged census.
 *
 * Sibling seams (P5-E/F/G; see ROP5_SEAMS): injected via `hosts`, called BY
 * NAME, absence throws a named `rop5-<seam>-unavailable` error — never a
 * silent stub, never a guessed frame. The milestone needs the form host
 * (P5-F), painters (P5-E) and audio (P5-G); until they land the boot runs
 * the pipeline and reports each missing half by name.
 *
 * Browser-safe and Node-safe: no DOM/window/document access except through
 * the injected `canvas` (reads of clientWidth/clientHeight/getBoundingClientRect
 * are guarded so structure-only probes can pass a stub or null).
 */

import { parseRoP5Tables, getRoP5SoundFileName, getRoP5TalkMot, getRoP5Text } from './tables.js';
import {
  parseRoP5Script,
  parseRoP5ScriptFile,
} from './script.js';
import { PackError } from '../../../platform/primitives/errors.js';
import { decompressLzmaAlone } from '../../../platform/primitives/lzma.js';
// P5-I title hosts (frozen round-2 modules, consumed by import only).
import {
  ROP5_LOOP_INFINITE,
  ROP5_OPT_VOL_DEFAULTS,
  ROP5_TITLE_BGM_ID,
  audioHandle,
  createRoP5Audio,
  rop5DuckVol,
  rop5MixVol,
  rop5UiSoundFromTable,
} from './audio.js';
import { parseRoP5Form, ROP5_ID_HIDDEN } from '../ui/forms.js';
import {
  ROP5_HUD_FORM_ID,
  rop5HudTouchStep,
  roP5HudFormOps,
} from '../ui/hud.js';
import { createRoP5Backlog, createRoP5BacklogCache, roP5BacklogTouch, stepRoP5Backlog, roP5BacklogView, roP5BacklogSummary, roP5BacklogNameOf, roP5BacklogArtCfg } from '../ui/backlog.js'; // [G-BL] P5-C58 form 9
import { paintRoP5Backlog } from '../render/backlog-paint.js'; // [G-BL] P5-C58
import { roP5MinigameLayout } from './minigames/form.js';
import { wiringForForm } from '../ui/wiring.js';
import { createUiSession, dispatchKeypress } from '../ui/input.js';
import { formRectAfterShow, roP5AnchoredLayout } from '../ui/coords.js';
import {
  ROP5_DESIGN_SURFACE,
  rop5IntroActiveRegs,
  rop5IntroPanelDrawCall,
  rop5IntroPanelSpriteIds,
  rop5IntroRowMeta,
  rop5LoadTitleSpriteAssets,
  rop5PaintTitleCalls,
  rop5WithDesignTransform,
} from '../render/title-paint.js';
import {
  paintRoP5ChapterClearDirection,
  paintRoP5ExtraPop,
  paintRoP5RouterStack,
  rop5BuildPlayTalkOverlay,
  rop5WarmPlayMount,
} from '../render/form-paint.js';
import {
  describeRoP5Cut,
  describeRoP5Frame,
  describeRoP5NextCut,
  freshRoP5Anim,
  paintRoP5Frame,
  parseRoP5SpriteSet,
} from '../render/sprite.js';
// P5-M play-loop consumers (frozen sibling modules, import-only).
import {
  ROP5_VM_BOOT_BLOCK,
  ROP5_VM_GLOBAL_SLOTS,
  ROP5_VM_WAITS,
  createRoP5GameSwitch, // [p5-DA] the GameSwitch flag store model (vm.js, byte-settled)
  createRoP5Item, // [p5-S07] P5-C23: the Item singleton model (gClItem @0x2b6a88)
  createRoP5Session,
  freshRoP5EandDLanes,
} from './vm.js';
import {
  ROP5_CHARACTER_ROWS,
  ROP5_CHOICE_COLORS,
  ROP5_CHOICE_ROWS,
  ROP5_NAME_COLORS,
  ROP5_TYPE_MAX_LINES,
  boxKindForPrintType,
  choiceRowColors,
  confirmRoP5Choice,
  createRoP5Choice,
  createRoP5Typewriter,
  hitTestRoP5Choice,
  getRoP5ChoiceRows,
  setRoP5ChoiceSurface,
  isRoP5SmallUi,
  isRoP5TypingEnd,
  layoutRoP5Dialogue,
  normalizeRoP5PrintAlign,
  normalizeRoP5PrintForm,
  printAnchorFor,
  printTextBox,
  resolveRoP5Speaker,
  stripRoP5Line,
  tickRoP5Typewriter,
  typewriterLineClip,
} from '../ui/dialogue.js';
import {
  advanceRoP5Bounce,
  paintRoP5Scene,
  planRoP5Scene,
  resolveRoP5MarkerSprite,
  resolveRoP5EffSprite,
  resolveRoP5CharSprite,
} from '../render/scene.js';
// [p5-HE] HB-H1: the render lane owns the art cache (`render/rop5/mount.js`,
// P5-HB); the boot MOUNTS it and hands its `assets` (imageAt/spriteSet/
// spriteImage/imageSize) straight to the painters — the old private cache left
// `imageAt: () => null`, so a cut-in/close-up character art, a field `image`
// element and a clue blit drew ZERO pixels while still counting as painted.
import { createRoP5ArtMount } from '../resources/mount.js';
import { BoundedAssetCache, releaseDrawable } from '../../../platform/adapters/resource-scope.js';

const ROP5_SESSION_LOG_CAP = 512;
function boundedLogArray(limit = ROP5_SESSION_LOG_CAP) {
  const arr = [];
  arr.push = function pushBounded(...items) {
    const len = Array.prototype.push.apply(this, items);
    if (len > limit) Array.prototype.splice.call(this, 0, len - limit);
    return this.length;
  };
  return arr;
}
// [p5-CA] BB-cutin H-A: the loop mounts + ticks the cut-in / close-up models
// (render/rop5/cutin.js, byte-settled by P5-BB). The scene plan consumes
// `view.cutin`/`view.closeup`; the model advances after paint (draw-then-tick).
import {
  roP5SetCutIn,
  createRoP5CutIn,
  stepRoP5CutIn,
  roP5CutInDone,
  roP5SetCloseup,
  stepRoP5Closeup,
  roP5CloseupDone,
} from '../render/cutin.js';
// [p5-CA] BC-inquiry H1/H2: the investigation screens mount through the P5-X
// form router (inquiry.js screens) and drain their park verbs per frame; the
// clue/answer strings resolve through tables.js. Import-only — the screens and
// the router are the UI lane's.
import {
  roP5InquirySetAnswers,
  roP5InquiryClose,
  roP5InquiryDamage,
  roP5InquiryGaugePreview,
  roP5InquiryTick,
  roP5InquiryAnsRecord,
  // [p5-S06] P5-C28: the ETimer lane-1 run/visibility gates + a fresh model.
  roP5InquiryTimerRuns,
  roP5InquiryTimerShown,
  createRoP5Inquiry,
  roP5SubsTick,
  roP5SubsSetQuestion,
  // [p5-DA] CC H-CC3/4: the subs verdict injection + the insight verdict machine.
  roP5SubsAnswer,
  roP5SubsReveal,
  roP5SubsRevealCount,
  // [p5-S05] P5-C04: the insight verdict machine (op163 d/e + S4..S7).
  rop5InsightTick,
  roP5InsightAnswerKey,
  // [p5-S04] P5-C05: op161 subs damage + op162 end-success + op164 continue.
  roP5SubsDamage,
  roP5SubsSetEndSucMot,
  roP5InsightContinue,
  ROP5_INSIGHT_NATIVE, // [p5-S06 mfix] A-04: the S1 entry sound (86)
} from '../ui/inquiry.js';
import { getRoP5SubsClue, getRoP5SubsAns, getRoP5InsightStr, getRoP5InsightRightIdx } from './tables.js';
// [p5-S10] P5-C12: acquisition popup content lanes (form 28 SET_03, form 29 SET_17/20/19/18/06).
import { rop5InfoPopupContent, rop5ItemPopupContent } from '../ui/item-info-popup.js';
// [p5-AA] X-H2: the play loop consumes the P5-X form router (injected by the
// host) and its screen/form table; the router module is P5-X's, import-only.
import { ROP5_ROUTER_SCREENS, roP5AcquisitionScreenOf, roP5FormBlobIndex } from '../ui/router.js';
import { roP5TimeUpPlan } from '../ui/screens.js'; // [p5-S02] P5-C42 card paint plan
// P5-Y (V-assets §6 handoff): the title image sets load through the runtime
// asset loader (hot JSON byte-identical, every other set from the shipped ftt
// containers). The loader is P5-V's module — called here, never changed.
import { createRop5AssetLoader } from '../resources/assets.js';
import { alignCflX as alignRoP5X } from '../../../platform/primitives/cfl-draw.js';
import { lineHeightRoP5 } from '../render/text.js';
// [p5-S14] P5-C71: the op196 staff roll (DrawStaff @0x149878) the Render stage draws and steps.
import { createRoP5Staff, startRoP5Staff, stepRoP5Staff, pressRoP5Staff } from '../render/staff.js';
// [p5-HA] GB field-view play-loop mount (render/rop5/field.js, P5-GB's surface):
// the loop keeps a `fieldView` built on the field-load event (only when a host
// supplies a `loadField` adapter — the offline census passes none, so its scenes
// stay `slm:false`/`field:null`, byte-identical), folds the field/obj/camera
// events into the reducers, advances the objects once per frame, and merges the
// bridge's `{slm,field,fx}` fragment into the scene view. Import-only — the field
// surface is P5-GB's, and `roP5FieldPollDone` returns the same done flag the obj
// park already uses, so wiring it never changes the census.
import {
  applyRoP5BgEffectEvent,
  createRoP5BgEffectState,
  createRoP5CursorState,
  createRoP5FieldView,
  parseRoP5SlmRecord,
  rop5ApplyAutoObjSetting,
  rop5FieldTouchTarget,
  roP5FieldSceneView,
  roP5FieldStepObjects,
  roP5FieldSetShake,
  rop5RecordAutoObjState,
  // [p5-HE]/[p5-S04]: the clue strip paints as scene-composer fx (stage 'clue'
  // @0x15166e) from the DrawClue record (dim + base + revealed passes).
  roP5ClueDrawFx,
  // [p5-S03] P5-C20: SET_40 timer art (motion set/action + digit strip) the
  // DrawTimer stage and the VM's SetTimerMotion query both resolve.
  roP5TimerArt,
  setRoP5Cursor,
  stepRoP5BgEffect,
  stepRoP5Cursor,
} from '../render/field.js';
// [p5-S13] P5-C48/C49/C50: the native QTE singleton + elements + touch parser
// (render/rop5/qte-engine.js). Every kind (rush, release, timing, slide,
// mini-rush, tab) is WON or LOST by the player's own touches through the
// guest's own rules; the terminal RunEventScript id releases the park.
import {
  createRoP5QteEngine,
  createRoP5TouchParser,
  noteRoP5Touch,
  unlockRoP5Touch,
  roP5QteActivate,
  roP5QteUpdate,
  roP5QteDraw,
  roP5QteExit,
  roP5QteArtTables,
} from './minigames/qte-engine.js';
// [p5-S01] P5-C06: the loop mounts minigame launches (op239-245) through the
// per-game dispatch registry + its controller wiring (G-MG registers the
// input/state machines; S01 leaves every slot empty, so every mount refuses
// by name). createRoP5Minigame stays the verdict-MODEL check (roll only).
import {
  rop5MinigameForOp,
  rop5MinigameForWaitKind,
  mountRoP5MinigameController,
  stepRoP5MinigameController,
  // [p5-S14] P5-C70 F-05: the fight gauge sprites (SetFightSpr @0x140964 / DrawFight @0x140ae8)
  roP5FightArt,
  roP5FightStep,
  setRoP5FightSpr,
  planRoP5Fight,
  stepRoP5FightSprites,
  // [p5-S14] P5-C70 F-02/F-03/F-04: the op186 dead screen (SetDeadScreen @0x142308 / DrawDeadScreen @0x1421e4)
  createRoP5DeadScreen,
  setRoP5DeadScreen,
  drawRoP5DeadScreen,
} from './minigames/minigame.js';
// [p5-S13] the scene view carries the live engine surface as `runner.qte`
// (kind/phase/feedback/target/gaugeFrac/timeLeftFrac — the fields app.js and
// the headless walkers read). Import-only — the surface is the UI lane's.
import { roP5QteLiveSurface } from '../ui/qte.js';
// (P5-C07) G-MG-1: the form-39 Montage controller (op241). Like the QTE
// verdict machine it is NOT a router screen — the loop mounts it on the
// S01 VM `minigame` event, drains real release-inside taps itself, ticks
// the native fades per frame, and releases the park through
// `session.resolveMinigameMontage(fired)` (verdict vector @0x27d9ad).
import {
  createRoP5Montage,
  roP5MontageAction,
  roP5MontageTick,
  roP5MontagePress,
  roP5MontageSurface,
  roP5MontageControlAt,
  roP5MontagePaintOps,
} from './minigames/montage.js';
// [G-MG-2] P5-C30: the form-36 LockPick controller (op239). The loop
// mounts it on the S01 VM `minigame` event, steps it once per parked
// frame with the player's touch sample, and releases through
// `session.resolveMinigameLockpick(fired)`.
import {
  createRoP5LockPick,
  stepRoP5LockPick,
  roP5LockPickGeometry,
  roP5LockPickPlan,
} from './minigames/lockpick.js';
// [P5-C31] the form-37 Jigsaw controller (ui/rop5/mg-jigsow.js): the loop
// mounts it on the S01 VM minigame event, steps it per frame, routes the
// touch phases into it, and answers via `session.resolveMinigameJigsow`.
import {
  cancelRoP5Jigsow,
  createRoP5Jigsow,
  moveRoP5Jigsow,
  planRoP5Jigsow,
  pressRoP5Jigsow,
  releaseRoP5Jigsow,
  roP5JigsowFormGeometry,
  stepRoP5Jigsow,
  takeRoP5JigsowSounds,
} from './minigames/jigsaw.js';
// [P5-C32] the form-38 scratch controller (op242): the loop mounts it on
// the S01 VM minigame event, feeds it pointer records, steps it per
// parked frame, and releases via `session.resolveMinigameScratch`.
import {
  ROP5_SCRATCH_CANCEL_RECT,
  ROP5_SCRATCH_STATE,
  createRoP5Scratch,
  handleRoP5ScratchPointer,
  cancelRoP5Scratch,
  sampleRoP5ScratchHeld,
  setRoP5ScratchForeSizes,
  stepRoP5Scratch,
  roP5ScratchPlan,
  roP5ScratchSurface,
  roP5ScratchRowFromTables,
} from './minigames/scratch.js';
// [p5-C33] op243 keypad: the form-40 controller (ui/rop5/mg-keypad.js,
// cMiniGame_Keypad @0x1648d4). The loop mounts it on the S01 minigame event,
// event, steps it per parked frame (its draws drive the timers), feeds
// feeds release-inside key taps, and releases via resolveMinigameKeypad
// on the controller's own exit edge (ForeLayer @0x16428e).
import {
  createRoP5Keypad,
  pressRoP5Keypad,
  tickRoP5Keypad,
  takeRoP5KeypadSounds,
  roP5KeypadSurface,
  roP5KeypadFx,
  hitTestRoP5Keypad,
} from './minigames/keypad.js';
// [P5-C34] op244 RollNumberLock: the form-41 controller (ui/rop5/mg-roll.js)
// behind the decimal helper. The loop mounts it on the VM `roll` event,
// steps it per frame, feeds it wheel drags + the cancel release, and on its
// terminal fires the [0xd8] result through RunEventScript exactly like the
// QTE leg, releasing via `session.resolveMinigameRollNumberLock(fired)`.
import {
  createRoP5RollNumberLock,
  stepRoP5RollNumberLock,
  roP5RollTouchDown,
  roP5RollDrag,
  roP5RollFlick,
  roP5RollCancel,
  roP5RollSurface,
  roP5RollRows,
  roP5RollPlan,
} from './minigames/roll.js';

// [P5-C34 audit fix] The native flick classifier constants, from the
// cflInput ctor @0x1b93c1: [input+0x44]=0x1f4 max elapsed (@0x1b940c),
// [input+0x48]=0x10 min distance px (@0x1b9404), [input+0x4c]=0x50
// velocity-percent divisor (@0x1b9426). ProcIncomingTouchImpl
// @0x1b9cfa-34: flick iff elapsed < maxElapsed AND dx*dx+dy*dy >=
// minDist*minDist; percent(d) = elapsed<=0 ? 100 :
// min(100, 100 * trunc(|d|*10/elapsed) / velDiv) (@0x1b9d52-9a, integer
// division); the flick event stores pctX @+0x18 / pctY @+0x19
// (@0x1b9dd2/da). Elapsed is the touch-session tick delta
// (@0x1b9cf2); the port reads it in ms from host.now().
export const ROP5_FLICK_GATE = Object.freeze({
  maxElapsed: 0x1f4, minDist: 0x10, velDiv: 0x50,
});
export function classifyRoP5Flick(dx, dy, elapsed) {
  elapsed = Math.trunc(elapsed); // native timer word subtraction, integer divides
  if (!(elapsed < ROP5_FLICK_GATE.maxElapsed)) return null;
  if (dx * dx + dy * dy < ROP5_FLICK_GATE.minDist * ROP5_FLICK_GATE.minDist) return null;
  const pct = (d) => (elapsed <= 0
    ? 100
    : Math.min(100, Math.trunc((100 * Math.trunc((Math.abs(d) * 10) / elapsed)) / ROP5_FLICK_GATE.velDiv)));
  return Object.freeze({ pctX: pct(dx), pctY: pct(dy), dyTotal: dy });
}
// [G-MG-7] P5-C35: the form-42 rotary dial controller (op245). The loop
// mounts it on the S01 VM `minigame` event, feeds it held-pointer
// rotation, and releases the park through `session.resolveMinigameDialLock`
// (the [0x144] result, RunEventScript @0x1624e8) — the QTE pattern.
import {
  createRoP5DialLock,
  stepRoP5DialLock,
  pressRoP5DialLock,
  moveRoP5DialLock,
  releaseRoP5DialLock,
  cancelRoP5DialLock,
  roP5DialSurface,
  roP5DialPlan,
} from './minigames/dial.js';
import {
  ROP5_SAVE_FORMAT,
  ROP5_SAVE_NS,
  ROP5_SAVE_TOMBSTONE_FORMAT,
  ROP5_SAVE_TYPES,
  createRoP5EandDPass,
  createRoP5EmptyPayload,
  isLegacyRoP5EandD,
  parseRoP5SfAEnvelope,
  patchRoP5SfA,
  readRoP5Dg,
  readRoP5Save,
  rop5Int64FromLE,
  rop5Int64LE,
  rop5SaveKey,
  rop5SfASlot,
  rop5StorageDelete,
  rop5StorageSet,
  rop5WriteEnabled,
  writeRoP5Agree,
  writeRoP5Dg,
  writeRoP5SfA,
} from './save.js';
import {
  ROP5_HOST_PROFILE_KEY,
  ROP5_NETCBS,
  answerRoP5Net,
  createRoP5ServerData,
  findRoP5Net,
  loadRoP5HostProfile,
} from './net.js';
import { createRoP5ExtraPop } from '../ui/extra-unlock-popup.js';
import { applyRoP5Patch } from './patches/policy.js';

const s8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;

/** Boot descriptor format tag. */
export const ROP5_BOOT_FORMAT = 'roomofprey5-boot-v1';

/** Served data base for pack 5 (mirrors ROP4_PACK.dataBase 'assets4/'). */
export const ROP5_DATA_BASE = 'assets5/';

/** Staged census kinds (scripts/rop5-stage.mjs). */
export const ROP5_MANIFEST_KIND = 'rop5.manifest';
export const ROP5_IMAGE_INDEX_KIND = 'rop5.imageIndex';

/** Pack facts (city1.offline.pack, 405,902,408 B, 4,394 entries). */
export const ROP5_PACK_ENTRIES = 4394;
export const ROP5_MP3_COUNT = 4177;

/** xlsx pack facts (entry `xlsx.png`, 101,615 B). */
export const ROP5_XLSX_BYTES = 101615;
export const ROP5_XLSX_SET_COUNT = 41;
export const ROP5_SOUND_ROWS = 4177;

/** script000 pack facts (entry `script000.png`, 702,642 B). */
export const ROP5_SCRIPT_BYTES = 702642;
export const ROP5_SCRIPT_CHUNKS = 216;
export const ROP5_SCRIPT_BLOCKS = 23754;
export const ROP5_SCRIPT_COMMANDS = 193004;

/** Intro form id: `cBaseFormIntro::ID` @0x2b6084 (u32 read = 44). */
export const ROP5_INTRO_FORM_ID = 44;

/**
 * Derived boot chain, CODE addresses (THUMB; SYM = CODE+1). Pinned by
 * `.analysis/rop5/audit/H-boot.md` §§1-5; `tests/rop5-boot.test.js` freezes
 * the table so a silent edit fails loudly.
 */
export const ROP5_BOOT_CHAIN = Object.freeze({
  gfMainRun: 0x101200,
  gfMainRunGateThisOff: 0x08,
  gameManagerRun: 0x10b4a0,
  foreachKeyproc: 0x10a0da,
  foreachRun: 0x10a0e4,
  foreachDraw: 0x10adee,
  foreachDrawproc: 0x109c7a,
  foreachAfterdraw: 0x109c84,
  drawExtraPopSpr: 0x10b264,
  soundRun: 0x10e808,
  initOnStartUp: 0x109f2c,
  loadSpriteImageBasicInfo: 0x18ffb0,
  loadXlsxBasicInfo: 0x18fdf4,
  soundCreateInstance: 0x10ed4c,
  xlsxIsLoaded: 0x1931a8,
  xlsxLoadData: 0x193164,
  xlsxDataInfoCount: 0x1931b6,
  setSoundInfos: 0x10e4fc,
  uiCreateInstance: 0x10f950,
  slmCreateInstance: 0x10cfd0,
  touchPress: 0x100f94,
  touchMoved: 0x100f20,
  touchRelease: 0x100f5a,
  keyPress: 0x100fe4,
  keyRelease: 0x100fcc,
  keyCodeOffset: 0x20,
  keyPressType: 4,
  keyReleaseType: 5,
  touchEventType: 1,
  appSuspend: 0x101038,
  appResume: 0x101084,
  notifySuspend: 0x10a120,
  notifyResume: 0x10a0f0,
  suspendFlagThisOff: 0x04,
  notifyDisplayChanged: 0x10a150,
  flGetPhyWidth: 0x1b0ff8,
  flGetPhyHeight: 0x1b0ffc,
  flGetUxWidth: 0x1b1000,
  flGetUxHeight: 0x1b1004,
  flSetup: 0x1bb898,
  introFormIdAddr: 0x2b6084,
  introCancelThunk: 0x1052dc,
  introCancelHandler: 0x159504,
  introStartUp: 0x159574,
});

/**
 * Sibling-seam contract: name -> { owner, factory, methods }. `hosts[name]`
 * must be an object carrying every listed method; `requireRoP5Seam` throws
 * `rop5-<name>-unavailable` otherwise. Method shapes:
 * - formHost.enterForm(id): mount a form by numeric id (44 = Intro).
 * - formHost.handleInput(evt): consume one queued input event; returns the
 *   dispatch verdict (form-owned shape).
 * - formHost.drawList(): current frame draw list (painter-owned shape).
 * - painters.paint(ctx2d, drawList, surface): paint one frame.
 * - audio.playBgmBySheetId(id): play SOUND sheet row id as BGM.
 */
export const ROP5_SEAMS = Object.freeze({
  formHost: Object.freeze({
    owner: 'P5-F',
    factory: 'createRoP5FormHost',
    methods: Object.freeze(['enterForm', 'handleInput', 'drawList']),
  }),
  painters: Object.freeze({
    owner: 'P5-E',
    factory: 'createRoP5Painters',
    methods: Object.freeze(['paint']),
  }),
  audio: Object.freeze({
    owner: 'P5-G',
    factory: 'createRoP5AudioHost',
    methods: Object.freeze(['playBgmBySheetId']),
  }),
});

/** Named fail-closed refusal for a missing sibling seam. */
export function rop5SeamUnavailable(seam) {
  const spec = ROP5_SEAMS[seam];
  if (!spec) throw new Error(`rop5 boot: unknown seam '${String(seam)}' (want ${Object.keys(ROP5_SEAMS).join('/')})`);
  const slug = String(seam).replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
  return new Error(
    `rop5-${slug}-unavailable (${spec.owner} ${spec.factory} has not landed; `
    + `needs methods ${spec.methods.join(', ')})`,
  );
}

function requireRoP5Seam(hosts, seam) {
  const spec = ROP5_SEAMS[seam];
  if (!spec) throw new Error(`rop5 boot: unknown seam '${String(seam)}'`);
  const host = hosts?.[seam] ?? null;
  if (!host || typeof host !== 'object') throw rop5SeamUnavailable(seam);
  for (const method of spec.methods) {
    if (typeof host[method] !== 'function') throw rop5SeamUnavailable(seam);
  }
  return host;
}

function fail(what) {
  throw new Error(`rop5 boot: ${what}`);
}

/**
 * Resolve the framebuffer size. Native reads it from the Java surface
 * (`flSetup` CODE 0x1bb898); the port reads it from the live surface: an
 * explicit `{ width, height }` (CSS px, read by the caller from the live
 * canvas rect) wins, else the canvas's own live rect. There is NO default
 * LCD: a non-positive or unreadable surface throws `rop5-surface-size-
 * unknown`. Returns `{ width, height, via }`.
 */
export function rop5SurfaceSize({ surface = null, canvas = null } = {}) {
  const take = (w, h, via) => {
    if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
      fail(`rop5-surface-size-unknown (via ${via}: got ${String(w)}x${String(h)}; `
        + 'native sizes from the Java surface in flSetup CODE 0x1bb898 — the port '
        + 'sizes from the live surface, never a baked LCD)');
    }
    return { width: w, height: h, via };
  };
  if (surface !== null && surface !== undefined) {
    return take(surface.width, surface.height, 'explicit');
  }
  if (canvas) {
    let rect = null;
    try {
      rect = typeof canvas.getBoundingClientRect === 'function'
        ? canvas.getBoundingClientRect()
        : null;
    } catch { rect = null; }
    if (rect && Number.isFinite(rect.width) && Number.isFinite(rect.height)) {
      return take(Math.floor(rect.width), Math.floor(rect.height), 'canvas-rect');
    }
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (Number.isFinite(cw) && Number.isFinite(ch)) {
      return take(Math.floor(cw), Math.floor(ch), 'canvas-client');
    }
  }
  return take(0, 0, 'none');
}

function checkManifest(manifest) {
  if (!manifest || manifest.kind !== ROP5_MANIFEST_KIND) {
    fail(`manifest kind '${manifest?.kind}' (want '${ROP5_MANIFEST_KIND}')`);
  }
  if (manifest.packEntries !== ROP5_PACK_ENTRIES) {
    fail(`manifest packEntries ${manifest.packEntries} (want ${ROP5_PACK_ENTRIES})`);
  }
  if (manifest.counts?.nonPng?.mp3 !== ROP5_MP3_COUNT) {
    fail(`manifest mp3 count ${manifest.counts?.nonPng?.mp3} (want ${ROP5_MP3_COUNT})`);
  }
  return manifest;
}

function checkImageIndex(imageIndex, manifest) {
  if (!imageIndex || imageIndex.kind !== ROP5_IMAGE_INDEX_KIND) {
    fail(`image-index kind '${imageIndex?.kind}' (want '${ROP5_IMAGE_INDEX_KIND}')`);
  }
  // Cross-file consistency (not a baked number): the staged set count must
  // agree with the manifest's own census.
  if (imageIndex.setCount !== manifest.counts?.imageSets) {
    fail(`image-index setCount ${imageIndex.setCount} != manifest imageSets ${manifest.counts?.imageSets}`);
  }
  return imageIndex;
}

function checkTables(tables, byteLength) {
  if (byteLength !== ROP5_XLSX_BYTES) {
    fail(`xlsx bytes ${byteLength} (want ${ROP5_XLSX_BYTES})`);
  }
  if (tables.setCount !== ROP5_XLSX_SET_COUNT) {
    fail(`xlsx setCount ${tables.setCount} (want ${ROP5_XLSX_SET_COUNT})`);
  }
  const sound = tables.sheets?.SET_01;
  if (!sound || sound.count !== ROP5_SOUND_ROWS) {
    fail(`SOUND rows ${sound?.count} (want ${ROP5_SOUND_ROWS})`);
  }
  return tables;
}

function lzmaDecompressChecked(payload, expectedLen) {
  const out = decompressLzmaAlone(payload);
  if (!(out instanceof Uint8Array) || out.length !== expectedLen) {
    fail(`script LZMA decoded ${out?.length} bytes (want ${expectedLen})`);
  }
  return out;
}

function checkScript(decoded, byteLength) {
  if (byteLength !== ROP5_SCRIPT_BYTES) {
    fail(`script000 bytes ${byteLength} (want ${ROP5_SCRIPT_BYTES})`);
  }
  if (decoded.file.count !== ROP5_SCRIPT_CHUNKS) {
    fail(`script000 chunks ${decoded.file.count} (want ${ROP5_SCRIPT_CHUNKS})`);
  }
  let blocks = 0;
  let commands = 0;
  for (const chunk of decoded.chunks) {
    blocks += chunk.blocks.length;
    for (const block of chunk.blocks) commands += block.commands.length;
  }
  if (blocks !== ROP5_SCRIPT_BLOCKS || commands !== ROP5_SCRIPT_COMMANDS) {
    fail(`script000 decoded ${blocks} blocks / ${commands} commands `
      + `(want ${ROP5_SCRIPT_BLOCKS} / ${ROP5_SCRIPT_COMMANDS})`);
  }
  return { decoded, blocks, commands };
}

/**
 * Full-file script decode that KEEPS the decompressed streams (P5-M): the
 * round-1 `decodeRoP5File` recipe (chunk 0 info check + per-chunk
 * `parseRoP5Script` at bank = hdrA-8, count = hdrB) run over a single
 * `parseRoP5ScriptFile` framing, additionally collecting
 * `streams: Map<chunkIdx, {bytes, bank, count}>` — the exact
 * `createRoP5Session` chunk-store input (vm.js `createChunkStore`, which
 * re-parses lazily like the engine's `MapScriptMem` @0x1d7a35 per load).
 * The `decoded` return is byte-identical in shape to `decodeRoP5File`'s
 * (`{file:{magic,version,total,count}, chunks:[{index,info?,blocks}]}`), so
 * every round-1/2 pin keeps its meaning.
 */
export function rop5DecodeScript(bytes, { decompress }) {
  const file = parseRoP5ScriptFile(bytes, { decompress });
  const chunks = [];
  const streams = new Map();
  for (const c of file.chunks) {
    if (c.index === 0) {
      if (c.flag !== 0 || c.dstLen !== 4 || c.hdrB !== 0) {
        throw new PackError('ROP5_SCRIPT', 'bad-info-chunk: chunk 0 must be the 4-byte info chunk', {
          kind: 'bad-info-chunk',
          detail: { chunkIndex: 0 },
          info: { chunkIndex: 0 },
          props: { chunkIndex: 0 },
        });
      }
      const view = new DataView(c.payload.buffer, c.payload.byteOffset, c.payload.byteLength);
      chunks.push({ index: 0, info: view.getUint32(0, true), blocks: [] });
      continue;
    }
    if (!c.stream) {
      throw new PackError('ROP5_SCRIPT', `no-stream: chunk ${c.index}: LZMA with no decompress fn`, {
        kind: 'no-stream',
        detail: { chunkIndex: c.index },
        info: { chunkIndex: c.index },
        props: { chunkIndex: c.index },
      });
    }
    const bank = c.hdrA - 8;
    const { blocks } = parseRoP5Script(c.stream, { bank, count: c.hdrB, chunkIndex: c.index });
    chunks.push({ index: c.index, blocks });
    streams.set(c.index, { bytes: c.stream, bank, count: c.hdrB });
  }
  const decoded = {
    file: { magic: file.magic, version: file.version, total: file.total, count: file.count },
    chunks,
  };
  return { decoded, streams };
}

function asU8(bytes, what) {
  if (bytes instanceof Uint8Array) return bytes;
  if (bytes instanceof ArrayBuffer) return new Uint8Array(bytes);
  if (ArrayBuffer.isView(bytes)) {
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  fail(`${what}: fetchBytes must resolve bytes (got ${typeof bytes})`);
  return null;
}

function checkU16(n, what) {
  // Native truncates with `uxth` (HandleTouchPress @0x100f9a/0x100f9c); the
  // port rejects instead of wrapping: a wrapped touch would mis-hit panels.
  if (!Number.isInteger(n) || n < 0 || n > 0xffff) {
    fail(`${what} ${String(n)} outside u16 device pixels (native uxth truncates; the port refuses)`);
  }
  return n;
}

/**
 * Build the game-5 controller. `fetchJson(path)` / `fetchBytes(path)` read
 * against the game-5 data base (`assets5/`); `canvas` is the host canvas
 * (mounted 1:1 to the resolved surface; null/stub allowed for
 * structure-only probes); `surface` is the explicit live size
 * `{ width, height }` (wins over the canvas rect); `hosts` carries the
 * sibling seams by ROP5_SEAMS name; `setStatus` writes the visible status.
 */
export async function createRoP5Boot({
  fetchJson,
  fetchBytes,
  canvas = null,
  surface = null,
  hosts = {},
  setStatus = () => {},
} = {}) {
  if (typeof fetchJson !== 'function') fail('fetchJson required');
  if (typeof fetchBytes !== 'function') fail('fetchBytes required');

  // Load order mirrors InitOnStartUp CODE 0x109f2c (xlsx -> sound index ->
  // UI): fetch all 4 independent boot artifacts concurrently (BR-07) and
  // validate/unwrap in exact native order so error precedence is preserved.
  const [manifestRes, imageIndexRes, xlsxRes, scriptRes] = await Promise.allSettled([
    Promise.resolve().then(() => fetchJson('manifest.json')),
    Promise.resolve().then(() => fetchJson('image-index.json')),
    Promise.resolve().then(() => fetchBytes('blobs/xlsx.png/container.bin')),
    Promise.resolve().then(() => fetchBytes('blobs/script000.png/container.bin')),
  ]);
  if (manifestRes.status === 'rejected') throw manifestRes.reason;
  const manifest = checkManifest(manifestRes.value);
  if (imageIndexRes.status === 'rejected') throw imageIndexRes.reason;
  const imageIndex = checkImageIndex(imageIndexRes.value, manifest);
  setStatus('회색도시 표를 읽는 중…');

  if (xlsxRes.status === 'rejected') throw xlsxRes.reason;
  const xlsxBytes = asU8(xlsxRes.value, 'xlsx');
  const tables = checkTables(parseRoP5Tables(xlsxBytes), xlsxBytes.length);

  let scriptBytes;
  if (scriptRes.status === 'rejected') {
    const err = scriptRes.reason;
    throw new Error(
      'rop5-script-bytes-unstaged (expected the staged script000 container at '
      + "'blobs/script000.png/container.bin' (H-boot-1); the pack holds 702,642 B "
      + `under 'script000.png': ${err?.message ?? err})`,
      { cause: err },
    );
  }
  scriptBytes = asU8(scriptRes.value, 'script000');
  const { decoded: scriptDecoded, streams: scriptStreams } = rop5DecodeScript(
    scriptBytes,
    { decompress: lzmaDecompressChecked },
  );
  const script = checkScript(scriptDecoded, scriptBytes.length);
  setStatus('회색도시 대본을 읽는 중…');

  const resolved = rop5SurfaceSize({ surface, canvas });
  if (canvas) {
    canvas.width = resolved.width;
    canvas.height = resolved.height;
  }
  let ctx2d = null;
  if (canvas) {
    try {
      ctx2d = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    } catch { ctx2d = null; }
  }

  // cGfMain this+4 (suspend flag; Run's this+8 gate short-circuits the frame
  // while set — tick()/paintFrame() return { suspended: true } untouched).
  let suspended = false;
  let gameLifecycle = null; // current in-game state receives NotifySuspend/Resume synchronously
  let introHooks = null;
  let formId = null;
  const inputQueue = [];
  let inputSeq = 0;

  function enqueue(evt) {
    inputSeq += 1;
    const record = Object.freeze({ seq: inputSeq, ...evt });
    inputQueue.push(record);
    return record;
  }

  /** Dispatch one queued event to the form host (P5-F owns the logic). */
  function dispatch(record) {
    const formHost = requireRoP5Seam(hosts, 'formHost');
    return formHost.handleInput(record);
  }

  function touchPress(x, y) {
    return enqueue({
      kind: 'touch', phase: 'press',
      x: checkU16(x, 'touch x'), y: checkU16(y, 'touch y'),
      native: ROP5_BOOT_CHAIN.touchPress, type: ROP5_BOOT_CHAIN.touchEventType,
    });
  }

  function touchMoved(x, y) {
    return enqueue({
      kind: 'touch', phase: 'moved',
      x: checkU16(x, 'touch x'), y: checkU16(y, 'touch y'),
      native: ROP5_BOOT_CHAIN.touchMoved, type: ROP5_BOOT_CHAIN.touchEventType,
    });
  }

  function touchRelease(x, y) {
    return enqueue({
      kind: 'touch', phase: 'release',
      x: checkU16(x, 'touch x'), y: checkU16(y, 'touch y'),
      native: ROP5_BOOT_CHAIN.touchRelease, type: ROP5_BOOT_CHAIN.touchEventType,
    });
  }

  function keyPress(code) {
    if (!Number.isInteger(code)) fail(`key code ${String(code)} is not an integer`);
    return enqueue({
      kind: 'key', phase: 'press', code,
      native: ROP5_BOOT_CHAIN.keyPress, type: ROP5_BOOT_CHAIN.keyPressType,
      wire: code + ROP5_BOOT_CHAIN.keyCodeOffset,
    });
  }

  function keyRelease(code) {
    if (!Number.isInteger(code)) fail(`key code ${String(code)} is not an integer`);
    return enqueue({
      kind: 'key', phase: 'release', code,
      native: ROP5_BOOT_CHAIN.keyRelease, type: ROP5_BOOT_CHAIN.keyReleaseType,
      wire: code + ROP5_BOOT_CHAIN.keyCodeOffset,
    });
  }

  /**
   * One frame in `cGameManager::Run` CODE 0x10b4a0 order: drain the input
   * queue through the form host (keyproc/run), then report the draw-list
   * step. The script-tick slot (+0x80) has no runner yet: with script
   * decoded but no VM, the tick covers input + form only (recorded in the
   * return; a runner lands in a later round, never as a silent advance).
   */
  function tick() {
    if (suspended) return Object.freeze({ suspended: true });
    const formHost = requireRoP5Seam(hosts, 'formHost');
    const verdicts = [];
    while (inputQueue.length > 0) {
      verdicts.push(formHost.handleInput(inputQueue.shift()));
    }
    // [p5-S11] P5-C53: the forms' sprite-end leg after input (cGameManager::Run @0x10b4a0): the intro's CloseProc
    let closeProc = null;
    if (typeof formHost.process === 'function') {
      const p = formHost.process();
      if (p?.closeProc) {
        const routed = typeof introHooks?.closeProc === 'function' ? introHooks.closeProc(p.closeProc) : null;
        closeProc = Object.freeze({ ...p.closeProc, routed });
        if (routed && routed.ok === false) enterIntro(); // a refused destination never strands the player on a dead title
      }
    }
    return Object.freeze({
      suspended: false,
      dispatched: verdicts.length,
      verdicts: Object.freeze(verdicts),
      scriptTick: 'no-runner',
      formId,
      ...(closeProc ? { closeProc } : {}),
    });
  }

  /** Current frame draw list (form host shape; painters consume it). */
  function drawList() {
    if (suspended) return Object.freeze({ suspended: true });
    return requireRoP5Seam(hosts, 'formHost').drawList();
  }

  /**
   * Paint one frame: draw list (form host, P5-F) through the painters
   * (P5-E) onto the mounted canvas. Without a 2d context (structure-only
   * probe) the list is returned unpainted; without the seams the named
   * refusal throws — never a guessed frame.
   */
  function paintFrame() {
    if (suspended) return Object.freeze({ suspended: true });
    const list = requireRoP5Seam(hosts, 'formHost').drawList();
    const painters = requireRoP5Seam(hosts, 'painters');
    if (!ctx2d) return Object.freeze({ painted: false, calls: list });
    painters.paint(ctx2d, list, { ...resolved });
    return Object.freeze({ painted: true, calls: list });
  }

  /** Mount the title form (Intro id 44) through the form host. */
  function enterIntro() {
    const formHost = requireRoP5Seam(hosts, 'formHost');
    formId = ROP5_INTRO_FORM_ID;
    const entered = formHost.enterForm(formId);
    // [p5-S11] P5-C53: NetCB_InitIntro's tail -> cGameMainMenuIntro::StartUp @0x159574 over the bound play loop's probe
    if (typeof formHost.startUp === 'function' && typeof introHooks?.startUp === 'function') formHost.startUp(introHooks.startUp());
    return entered;
  }

  /**
   * Play the title BGM by SOUND sheet row id. The id is a required explicit
   * argument: its value is UNPROVEN (no default, no guess), and it is
   * range-checked against the loaded SOUND sheet before the audio host
   * (P5-G) is even asked.
   */
  function startTitleBgm(id = null) {
    if (!Number.isInteger(id)) {
      fail('rop5-title-bgm-id-unknown (the title BGM sheet-1 id is unproven; '
        + 'pass an explicit SOUND row id — never a guessed number)');
    }
    if (id < 0 || id >= ROP5_SOUND_ROWS) {
      fail(`title BGM id ${id} outside SOUND rows 0..${ROP5_SOUND_ROWS - 1}`);
    }
    return requireRoP5Seam(hosts, 'audio').playBgmBySheetId(id);
  }

  function suspend() {
    suspended = true;
    gameLifecycle?.suspend(); // cGameInGameState::NotifySuspend @0x1505d4
    // Lifecycle forwards are OBSERVED, never silent: the return names which
    // hosts were actually notified (HandleAppSuspend CODE 0x101038 order:
    // manager-notify, input, graphics).
    const formNotified = typeof hosts?.formHost?.suspend === 'function'
      ? (hosts.formHost.suspend(), true) : false;
    const audioNotified = typeof hosts?.audio?.suspend === 'function'
      ? (hosts.audio.suspend(), true) : false;
    return Object.freeze({ suspended: true, formNotified, audioNotified });
  }

  function resume() {
    suspended = false;
    gameLifecycle?.resume(); // NotifyResume @0x1511b8, before the next script Run
    const formNotified = typeof hosts?.formHost?.resume === 'function'
      ? (hosts.formHost.resume(), true) : false;
    const audioNotified = typeof hosts?.audio?.resume === 'function'
      ? (hosts.audio.resume(), true) : false;
    return Object.freeze({ suspended: false, formNotified, audioNotified });
  }

  function status() {
    return Object.freeze({
      format: ROP5_BOOT_FORMAT,
      phase: 'title',
      formId,
      suspended,
      queued: inputQueue.length,
      surface: Object.freeze({ ...resolved }),
      census: Object.freeze({
        packEntries: manifest.packEntries,
        imageSets: manifest.counts.imageSets,
        stagedImages: manifest.counts.stagedImages,
        mp3: manifest.counts.nonPng.mp3,
      }),
      tables: Object.freeze({ sets: tables.setCount, soundRows: ROP5_SOUND_ROWS }),
      script: Object.freeze({
        chunks: script.decoded.file.count,
        blocks: script.blocks,
        commands: script.commands,
      }),
      ctx2d: Boolean(ctx2d),
    });
  }

  return {
    format: ROP5_BOOT_FORMAT,
    manifest,
    imageIndex,
    tables,
    script: { ...script, streams: scriptStreams },
    surface: { ...resolved },
    canvas,
    /** The 2d context the surface mount created (null without a canvas):
     *  the play loop paints through it (P5-M), structure probes skip it. */
    ctx2dOf: () => ctx2d,
    inputQueue,
    formIdOf: () => formId,
    suspendedOf: () => suspended,
    bindGameLifecycle: (host) => { gameLifecycle = host; },
    bindIntroHost: (hooks) => { introHooks = hooks; },
    tick,
    drawList,
    paintFrame,
    dispatch,
    touchPress,
    touchMoved,
    touchRelease,
    touchCancel: () => enqueue({ kind: 'touch', phase: 'cancelled' }),
    keyPress,
    keyRelease,
    enterIntro,
    startTitleBgm,
    suspend,
    resume,
    status,
  };
}

// ===========================================================================
// P5-I title hosts: the real Intro form, its paint, its BGM, its touch.
// Native ground is `.analysis/rop5/audit/I-title.md` §§1-2 (all addresses
// re-derived this round from the guest `libmyst.original.arm32`, THUMB).
// Round-2 modules are consumed by import only (frozen); `ROP5_SEAMS` above
// is untouched (pinned by `tests/rop5-boot.test.js`, not P5-I-owned), so the
// script-VM seam rides its own contract (`ROP5_VM_SEAM`) until P5-J lands.
// Browser-safe and Node-safe: every DOM/audio/pixel sink arrives injected
// (`createDrawable`, `createAudioElement`); this section touches no global.
// ===========================================================================

/** Intro gameui set index: `sl = formId-1` (`CreateForm` @0x15afcc). */
export const ROP5_INTRO_FORM_INDEX = 43;
export { ROP5_DESIGN_SURFACE };

/**
 * Staged title fonts (H-boot-1; `scripts/rop5-stage.mjs` pass 4b). `role`
 * is the engine use where proven: NanumGothic is the UI face (PORT-PLAN
 * §7); yba's role is unproven (`UNKNOWN_YBA_ROLE` — staged + loaded, never
 * selected by the milestone paint). The app must finish the `@font-face`
 * load (E-render.md §9) before the first paint that needs text.
 */
export const ROP5_TITLE_FONTS = Object.freeze([
  Object.freeze({ family: 'RoP5NanumGothic', file: 'fonts/NanumGothic.ttf', role: 'ui' }),
  Object.freeze({ family: 'RoP5Yba', file: 'fonts/yba.ttf', role: 'dialogue' }),
]);

/**
 * Milestone visibility exception (I-title.md M1): registered Intro controls
 * hidden by the offline-owned voice policy. Regs 102/103 are
 * `pnlTouch_VoiceBuyBtn` / `pnlTouch_VoiceDownloadBtn` (F-ui.md §5); the
 * pack holds every voice file, so both stay bit15-hidden and Cancel (reg97,
 * fully covered by their rects) is reachable. Every other REGISTERED
 * control is StartUp-shown (bit15 cleared); unregistered controls keep
 * authored bit15 (engine StartUp only Shows game-referenced elements).
 * [2차 2026-10-22] 확정 from original data: in the staged `1_43.bin`
 * (APK gameui bytes) regs 102/103 carry authored idWord 0xc001 (bit15
 * hidden, kind 8) — the milestone state IS the authored state; no
 * StartUp `__ChangeVisibleUICtrl` group references these panels (groups
 * cover the sprite elements, I-title §1), so nothing shows them at title
 * open. The exact later Show site stays `UNKNOWN_INTRO_ELMAP`-adjacent.
 * Follow-up: the exact StartUp subset once `UNKNOWN_INTRO_ELMAP` resolves.
 */
export const ROP5_INTRO_MILESTONE_HIDDEN_REGS = Object.freeze([102, 103]);

/**
 * Fresh `cGameMainMenuIntro` menu bytes (constructor @0x158844-0x1588a4:
 * 0x22d/0x22e/0x234/0x235/0x25b zeroed as bytes, 0x236/0x256 as halfwords;
 * 0x22f=0xff does not gate the milestone paths). Offsets are raw names —
 * their game meanings are unproven, so the RBB/`__Proc_NewGame` branches
 * switch on these bytes explicitly and tests pin fresh + explicit states.
 */
export const ROP5_INTRO_FRESH_MENU = Object.freeze({
  b22c: 0, b22d: 0, b22e: 0, b234: 0, b235: 0, h236: 0, b259: 0, h256: 0, b25b: 0,
});

/** UI-sound milestone mix (I-title.md M2): first FX channel; the 8-byte UI
 * table at [sound-singleton+0x70] (`PlayUISoundFx` @0x10f76c) is runtime
 * data, so ch/vol/loop below are the documented milestone choice (vol =
 * proven option default eff 60 @0x11b299; loop 1 = engine-observed FX
 * default @0x10f72a), never a reversed row. */
export const ROP5_UISOUND_MILESTONE_CH = 0;

/** BGM element gain = proven option default bg 40 / 100 (mix formula
 * `ChCalcOptVolAndRealVol` @0x10ea0d unproven — I-title.md M2). */
export const ROP5_BGM_MILESTONE_GAIN = ROP5_OPT_VOL_DEFAULTS.bg / 100;

/** FX element gain = proven option default eff 60 / 100 (same caveat). */
export const ROP5_FX_MILESTONE_GAIN = ROP5_OPT_VOL_DEFAULTS.eff / 100;

/**
 * Script-VM seam (sibling P5-J, `src/game/rop5/vm.js`, landing in
 * parallel). Deliberately NOT in `ROP5_SEAMS` (frozen pins): the NewGame
 * path consults `hosts.vm` by this contract and refuses with
 * `rop5-vm-unavailable` when absent (or when `fireScript` is missing).
 * `fireScript` mirrors the engine entry `cGameManager::FireScript(int)`;
 * P5-J aligns or renames by agreement (H-boot §9 precedent).
 */
export const ROP5_VM_SEAM = Object.freeze({
  name: 'vm',
  owner: 'P5-J',
  factory: 'createRoP5Vm',
  methods: Object.freeze(['fireScript']),
});

/** Named fail-closed refusal for the missing script-VM half. */
export function rop5VmUnavailable(detail) {
  return new Error(
    `rop5-vm-unavailable (P5-J ${ROP5_VM_SEAM.factory} has not landed; `
    + `needs methods ${ROP5_VM_SEAM.methods.join(', ')}${detail ? `; ${detail}` : ''})`,
  );
}

function freezeTitle(value) {
  // Session outcomes reference the same parsed control twice (control +
  // down/hover slots); the frozen guard keeps the second visit a no-op.
  if (value && typeof value === 'object' && Object.isFrozen(value)) return value;
  if (Array.isArray(value)) return Object.freeze(value.map(freezeTitle));
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) value[key] = freezeTitle(value[key]);
    return Object.freeze(value);
  }
  return value;
}

/** [p5-S11/S12] the fresh-profile title row: SET_32 index 0 (no GS+0). introRowChapter() (S11 mfix) uses the
 *  restored GS+0 row when it is a SUBCHAPTER row; New Game enters that row's s16@0x18 start map
 *  (RealRunNewGame(true,row+0x18,-1) @0x151850 -> LoadField band -> RunMapFirstExec), e.g. row 0 -> map 126 -> 126000. */
export const ROP5_BOOT_INTRO_CHAPTER = 0;
/** [p5-S11] the [0xd4] close sprite length (OnSpriteEnd_CloseProc @0x158928); zero-length stand-in until S18's motion clock. */
export const ROP5_INTRO_CLOSE_SPRITE_FRAMES = 0;
export const ROP5_INTRO_CLOSEPROC_VIA = Object.freeze({
  0: 'cGameMainMenuIntro::OnSpriteEnd_CloseProc mode 0 @0x15894a: MainMenuForm::CreateForm(row.s16@0) @0x158952',
  1: 'cGameMainMenuIntro::OnSpriteEnd_CloseProc mode 1 @0x158962: GS+0 = row.s16@0 @0x1589a4, RunNewGame(1,row.s16@0x18,-1) @0x158a0a',
  2: 'cGameMainMenuIntro::OnSpriteEnd_CloseProc mode 2 @0x1589ba: GS+0 = row.s16@0 @0x1589fc, RunNewGame(0,-1,-1) @0x158a0a',
});
/** [p5-S12] the intro CloseProc mode 1 leg New Game mirrors. */
export const ROP5_PLAY_NEWGAME_VIA = ROP5_INTRO_CLOSEPROC_VIA[1];
export const ROP5_INTRO_VIS_GROUPS = Object.freeze([
  Object.freeze([14, 15, 16, 17]), // g0 @0x158a60
  Object.freeze([1, 2, 3]), // g1 @0x158a8a
  Object.freeze([6, 7, 8, 10, 11, 12]), // g2 @0x158aa8
  Object.freeze([18, 19, 20]), // g3 @0x158aea
  Object.freeze([26, 27, 28, 29, 30, 31, 32, 33, 34]), // g4 @0x158b08
  Object.freeze([22, 23, 24]), // g5 @0x158b6e
  Object.freeze([35, 36, 37]), // g6 @0x158b8c
  Object.freeze(['rt:0x270', 'rt:0x274', 'rt:0x278']), // g7 @0x158baa
  Object.freeze(['rt:0x280', 'rt:0x284', 'rt:0x288', 'rt:0x28c']), // g8 @0x158bcc
  Object.freeze(['rt:0x298', 'rt:0x29c', 'rt:0x2a0']), // g9 @0x158bfc
  Object.freeze([61, 62, 63, 65, 66, 67]), // g10 @0x158c22
  Object.freeze([69, 70, 71, 72, 73, 74, 75, 76]), // g11 @0x158c64
]);
export const ROP5_INTRO_CLOSE_FORM = Object.freeze([
  { op: 'group', group: 0, show: 16, at: 0x15909a },
  { op: 'group', group: 1, show: 3, at: 0x1590a6 },
  { op: 'group', group: 3, show: 20, at: 0x1590b2 },
  { op: 'group', group: 5, show: 24, ifAnyShown: [23, 22], at: 0x1590d2 },
  { op: 'group', group: 6, show: 37, ifAnyShown: [36, 35], at: 0x1590f2 },
  { op: 'group', group: 2, showByKind: { 1: 8, other: 12 }, at: 0x15910a },
  { op: 'group', group: 4, showByKind: { 1: 28, 2: 31, 3: 34 }, at: 0x15913a },
  { op: 'rbb' }, // @0x15914e / @0x159166, see rop5IntroCloseVisibility
  { op: 'group', group: 7, show: 'rt:0x278', at: 0x159172 },
  { op: 'group', group: 8, show: 'rt:0x288', at: 0x15917e },
  { op: 'group', group: 9, show: 'rt:0x2a0', at: 0x15918a },
  { op: 'runtime-hide', el: 'rt:0x290', at: 0x15919a },
  { op: 'runtime-hide', el: 'rt:0x2a4', at: 0x1591a8 },
  { op: 'group', group: 10, show: 63, ifAnyShown: [61, 62], thenHide: [64], at: 0x1591c6 },
  { op: 'group', group: 10, show: 67, ifAnyShown: [65, 66], thenHide: [68], at: 0x1591f2 },
  { op: 'group', group: 11, show: 71, ifAnyShown: [69, 70, 72], thenHide: [102], at: 0x159228 },
  { op: 'group', group: 11, show: 75, ifAnyShown: [73, 74, 76], thenHide: [103], at: 0x15925e },
  { op: 'runtime-action', els: [['rt:0x238', 2], ['rt:0x240', 3], ['rt:0x23c', 2], ['rt:0x244', 2]], at: 0x159276 },
  { op: 'hide', regs: [96, 9, 13, 38, 79, 81, 98, 99], at: 0x1592a8 },
  { op: 'film-count-hide', at: 0x159304 },
  { op: 'runtime-hide', el: 'rt:0x2d0', at: 0x159312 },
  { op: 'bg-alpha', a: 1, b: 12, at: 0x159320 },
  { op: 'show', regs: [95], at: 0x15932e },
  { op: 'hide', regs: [92, 93], at: 0x15933a },
].map(Object.freeze));

/** [p5-S11] P5-C53 (TS-04): pure evaluation of `cGameMainMenuIntro::__CloseForm` @0x15908c over `menu` and `isShown(reg)`. */
export function rop5IntroCloseVisibility(menu = ROP5_INTRO_FRESH_MENU, isShown = () => true) {
  const state = new Map();
  const shownNow = (reg) => {
    if (!state.has(reg)) state.set(reg, Boolean(isShown(reg)));
    return state.get(reg);
  };
  const firstCut = [];
  const records = [];
  const b22c = menu?.b22c ?? 0;
  const b22d = menu?.b22d ?? 0;
  const b22e = menu?.b22e ?? 0;
  for (const step of ROP5_INTRO_CLOSE_FORM) {
    if (step.op === 'group') {
      if (step.ifAnyShown && !step.ifAnyShown.some(shownNow)) continue;
      let target = step.show;
      if (step.showByKind) {
        target = Object.prototype.hasOwnProperty.call(step.showByKind, b22c)
          ? step.showByKind[b22c]
          : step.showByKind.other;
        if (target === undefined) continue;
      }
      for (const m of ROP5_INTRO_VIS_GROUPS[step.group]) {
        if (typeof m === 'number') state.set(m, false);
      }
      if (typeof target === 'number') {
        state.set(target, true);
        firstCut.push(target);
      } else if (typeof target === 'string') {
        records.push(freezeTitle({ op: 'runtime-group', group: step.group, show: target, at: step.at }));
      }
      if (step.thenHide) {
        for (const r of step.thenHide) state.set(r, false);
      }
    } else if (step.op === 'rbb') {
      const idx2 = b22e ? 0xee : 0xed;
      if (b22d) {
        records.push(freezeTitle({ op: 'rbb', sprite: 'rt:0x248', idx: 0xef, mode: 2, at: 0x15914e }));
        records.push(freezeTitle({ op: 'rbb', sprite: 'rt:0x24c', idx: idx2, mode: 2, at: 0x159166 }));
      } else {
        records.push(freezeTitle({ op: 'rbb', sprite: 'rt:0x248', idx: idx2, mode: 2, at: 0x159166 }));
      }
    } else if (step.op === 'hide') {
      for (const r of step.regs) state.set(r, false);
    } else if (step.op === 'show') {
      for (const r of step.regs) state.set(r, true);
    } else {
      records.push(freezeTitle({ ...step }));
    }
  }
  const hidden = [...state].filter(([, v]) => !v).map(([r]) => r).sort((a, b) => a - b);
  const shown = [...state].filter(([, v]) => v).map(([r]) => r).sort((a, b) => a - b);
  return freezeTitle({ hidden, shown, firstCut, records });
}

/** Cancel `OnKeypress` result (CODE 0x159504, `tbb` @0x159526): type1 ->
 * show [+0xc8], type2/4 -> show [+0xbc], type3 -> show [+0xbc] + CloseForm
 * + sound 99. Element identities are `UNKNOWN_EL_*` (map unresolved);
 * `closed`/`sound` are map-free and drive the host. */
function rop5CancelResult(touchType) {
  if (touchType === 1) {
    return freezeTitle({
      acted: true, closed: false, sound: null,
      visual: { via: 0x158a38, id: 0, el: 'UNKNOWN_EL_C8', reg: 17 },
    });
  }
  if (touchType === 2 || touchType === 4) {
    return freezeTitle({
      acted: true, closed: false, sound: null,
      visual: { via: 0x158a38, id: 0, el: 'UNKNOWN_EL_BC', reg: 14 },
    });
  }
  if (touchType === 3) {
    return freezeTitle({
      acted: true, closed: true, closeVia: 0x15908c, closeArg: 0, sound: 99,
      soundVia: 0x10f758,
      visual: { via: 0x158a38, id: 0, el: 'UNKNOWN_EL_BC', reg: 14 },
    });
  }
  return freezeTitle({ acted: false }); // tbb bhi: type 0/>4 returns, no action
}

function rop5PopupBranch({ popup, textSlot, args, viaPopup, viaCb, gated99c }) {
  // Popup text = GetXlsString(pool offset at [xls+0x90]+textSlot): the SLOT
  // is proven (immediate at the call site), the VALUE is runtime data.
  return freezeTitle({
    kind: 'popup', popup, textSlot, text: 'UNKNOWN_POPUP_TEXT',
    callback: 'UNKNOWN_POPUP_CB', args: { ...args },
    via: { popup: viaPopup, cb: viaCb },
    ...(gated99c ? { extra: 'UNKNOWN_INTRO_99C_GATE' } : {}),
  });
}

/** `__Proc_NewGame` outcome (CODE 0x15a108): CostFilm/CostToken popups or
 * the req-0x1e network leg; the network leg defers to the VM seam (the
 * reply callback is `UNKNOWN_0x1E_CB`, so no NetCB name is invented). */
function rop5ProcNewGame(menu, vm) {
  const b25b = menu.b25b;
  if (b25b === 1) {
    return rop5PopupBranch({
      popup: 'CostFilm', textSlot: 0x438, args: { level: menu.h256, style: 2, flag: 0 },
      viaPopup: 0x176ba0, viaCb: 0x175b20, gated99c: false,
    });
  }
  if (b25b === 2) {
    return rop5PopupBranch({
      popup: 'CostToken', textSlot: 0x434, args: { level: menu.h256, style: 2, flag: menu.b259 },
      viaPopup: 0x176c28, viaCb: 0x175b20, gated99c: false,
    });
  }
  return freezeTitle({
    kind: 'network', req: 0x1e, via: 0x183dac, setcb: 0x1856bc,
    callback: 'UNKNOWN_0x1E_CB', next: rop5VmOutcome(vm),
  });
}

/** The VM leg of NewGame: refuse by seam name when absent; when present,
 *  the id is PROVEN — the external boot entry block (J-vm §2/§6: block 1,
 *  no in-corpus callers, calls the first scene 1001; the walk proof is
 *  `tests/fixtures/rop5-vm/boot.json` + `tests/rop5-vm.test.js` "boot
 *  routing"). This closes the round-2 `UNKNOWN_NEWGAME_SCRIPT` deferral;
 *  `fireScript` is still NEVER called from the title arm — the reply is
 *  answered offline by the play loop (M-play §2), and the reply-callback
 *  identity stays `UNKNOWN_0x1E_CB` (never a NetCB-name invention). */
function rop5VmOutcome(vm) {
  if (!vm || typeof vm !== 'object' || typeof vm.fireScript !== 'function') {
    return freezeTitle({
      kind: 'vm', status: 'refused', refusal: rop5VmUnavailable().message,
    });
  }
  return freezeTitle({
    kind: 'vm', status: 'entry', block: ROP5_PLAY_ENTRY_BLOCK, firedVia: 0x10a295,
    note: 'proven boot entry block (J-vm §6); req-0x1e reply stays UNKNOWN_0x1E_CB, answered offline by the play loop',
  });
}

/** `__Proc_Replay` outcome (CODE 0x15a9c4, 344 B; re-derived 2026-10-22
 * 2차). Both chapter bytes set (`ldrb [+0x22d]` cbz @0x15a9d0, `[+0x22e]`
 * @0x15a9d6) -> the PopupKeeper leg: `SetPopupData(0, 2,
 * GetXlsString(pool+0x424), 0, false)` @0x183948 + `SetCallBack`
 * @0x183966. Else the film leg: elapsed = now - i64[+0x264] (factory
 * clock @0x15aa12-36), remain = elapsed < i64[+0x25c] ? period-elapsed : 0
 * (@0x15aa8e-bc), then `UseFilm::Run_ReplayChapter(s16[[+0x224]+0xa],
 * s16[[+0x228]+0xa], s16[+0x256], this, cb, remain)` @0x183a10. The two
 * row pointers / i64 pair are runtime menu state the milestone menu bytes
 * do not carry: they arrive via `replayState` ({chA, chB, periodMs,
 * startMs, nowMs}); fresh constructor state zeroes +0x25c/+0x264
 * (@0x158814 zeroes 0x224..0x2a4), so the defaults yield remain 0 and the
 * chapter ids stay named UNKNOWN until a host supplies the rows. */
export function rop5ProcReplay(menu, replayState = {}) {
  if (menu.b22d !== 0 && menu.b22e !== 0) {
    return freezeTitle({
      kind: 'replay', leg: 'popup', via: 0x15a9c4,
      popup: 'PopupKeeper', textSlot: 0x424, text: 'UNKNOWN_POPUP_TEXT',
      callback: 'UNKNOWN_POPUP_CB',
      args: { type: 0, style: 2, flag: 0 },
      viaPopup: 0x183948, viaCb: 0x183966,
    });
  }
  const period = Number.isFinite(replayState.periodMs) ? replayState.periodMs : 0;
  const start = Number.isFinite(replayState.startMs) ? replayState.startMs : 0;
  const now = Number.isFinite(replayState.nowMs) ? replayState.nowMs : 0;
  const elapsed = now - start;
  const remainMs = elapsed < period ? period - elapsed : 0; // @0x15aa94-bc
  return freezeTitle({
    kind: 'replay', leg: 'run', via: 0x15a9c4, runVia: 0x183a10,
    chA: Number.isInteger(replayState.chA) ? replayState.chA : 'UNKNOWN_REPLAY_CHA',
    chB: Number.isInteger(replayState.chB) ? replayState.chB : 'UNKNOWN_REPLAY_CHB',
    level: menu.h256, remainMs,
    callback: 'UNKNOWN_REPLAY_CB',
  });
}

/** RBB2 type-3 branches (CODE 0x15ac6c, @0x15acd0 reads). Fresh menu
 * (0,0,0) takes the CostCash popup. */
function rop5Rbb2Branch(menu, vm, replayState) {
  const { b22e, b234, b235, h236 } = menu;
  const cash = (textSlot) => rop5PopupBranch({
    popup: 'CostCash', textSlot, args: { level: h236, style: 2, flag: b234 },
    viaPopup: 0x176c6c, viaCb: 0x175b20, gated99c: true,
  });
  const only = (textSlot, flag) => rop5PopupBranch({
    popup: 'OnlyText', textSlot, args: { style: 2, flag },
    viaPopup: 0x176d64, viaCb: 0x175b20, gated99c: false,
  });
  if (b22e !== 0) {
    if (b234 === 0) return cash(0x1dc); // @0x15acea
    if (b235 !== 0) return only(0x1e0, 0); // @0x15ad12, r2=0
    return rop5ProcReplay(menu, replayState); // __Proc_Replay @0x15a9c4
  }
  if (b234 === 0) return cash(0x1d8); // @0x15ad3e
  if (b235 !== 0) return only(0x1e0, b22e); // @0x15ad86, r2=r7
  return rop5ProcNewGame(menu, vm); // @0x15ada4
}

/** RBB1 type-3 branches (CODE 0x15ade5, @0x15ae3e reads). Fresh menu takes
 * the CostCash popup (@0x15aede). */
function rop5Rbb1Branch(menu, vm, replayState) {
  const { b22d, b22e, b234, b235, h236 } = menu;
  const cash = (textSlot, viaCb) => rop5PopupBranch({
    popup: 'CostCash', textSlot, args: { level: h236, style: 2, flag: b234 },
    viaPopup: 0x176c6c, viaCb, gated99c: true,
  });
  const only = (textSlot, flag) => rop5PopupBranch({
    popup: 'OnlyText', textSlot, args: { style: 2, flag },
    viaPopup: 0x176d64, viaCb: 0x175b20, gated99c: false,
  });
  if (b22d !== 0) { // @0x15ae46
    if (b234 !== 0 && b235 !== 0) return only(0x1e0, 0); // @0x15ae5e, r2=0
    return freezeTitle({ acted: true, closed: true, closeVia: 0x15908c, closeArg: 2 }); // @0x15ae72
  }
  if (b22e !== 0) { // @0x15ae7c
    if (b234 === 0) return cash(0x1dc, 0x175b20); // @0x15ae92
    if (b235 !== 0) return only(0x1e0, b22d); // @0x15aeba, r2=r8
    return rop5ProcReplay(menu, replayState); // @0x15aed6 -> __Proc_Replay @0x15a9c4 (b22d==0 here: run leg)
  }
  if (b234 === 0) return cash(0x1d8, 0x175b20); // @0x15aeee
  if (b235 !== 0) return only(0x1e0, b22e); // @0x15af36, r2=r7
  return rop5ProcNewGame(menu, vm); // @0x15af4a
}

/** RBB `OnKeypress` result: sprite visual per `tbb` + sound 98 + the type-3
 * state branch. RBB1: sprite base +0x248, idx 0xef/0xed/0xee (@0x15adf2);
 * RBB2: base +0x24c, idx 0xed/0xee (@0x15ac92). Modes: type1 -> 3, else 0. */
function rop5RbbResult(which, menu, vm, touchType, replayState) {
  const base = which === 1 ? 0x248 : 0x24c;
  const idx = which === 1
    ? (menu.b22d !== 0 ? 0xef : (menu.b22e === 0 ? 0xed : 0xee))
    : (menu.b22e === 0 ? 0xed : 0xee);
  if (touchType === 1) {
    return freezeTitle({
      acted: true, closed: false, sound: null,
      sprite: { via: 0x159030, base, idx, mode: 3 }, branch: null,
    });
  }
  if (touchType === 2 || touchType === 4) {
    return freezeTitle({
      acted: true, closed: false, sound: null,
      sprite: { via: 0x159030, base, idx, mode: 0 }, branch: null,
    });
  }
  if (touchType === 3) {
    const branch = which === 1 ? rop5Rbb1Branch(menu, vm, replayState) : rop5Rbb2Branch(menu, vm, replayState);
    return freezeTitle({
      acted: true, closed: branch.closed === true, sound: 98, soundVia: 0x10f758,
      sprite: { via: 0x159030, base, idx, mode: 0 }, branch,
    });
  }
  return freezeTitle({ acted: false });
}

/** Voice handlers (re-derived 2026-10-22 2차). Same touch-type kit as
 * Cancel (group 11 = regs 69..76 at [+0x198..+0x1b4]; `Show` via
 * `__ChangeVisibleUICtrl(11, el)` @0x158a38; type3 adds
 * `PlayUISoundFx(0x75=117)` @0x10f758).
 * VoiceBuyBtn CODE 0x158d90 (200 B): type1 -> el [+0x1a4] (reg 72);
 * type2/4 -> [+0x198] (reg 69); type3 -> reg 69 + sound 117, then
 * `ldrb [+0x234]` @0x158de0: nonzero returns; zero ->
 * `ShowPopup_CostCash(s16[+0x236], GetXlsString(pool+0x1d0), 2, 0)`
 * @0x176c6c + `SetCallBack` @0x175b20, and when the byte at
 * [xls-singleton+0x99c] is set (@0x158e18) `ShowAllVoiceBuyBtn(1,…)`
 * @0x176844 (the byte is runtime data -> `UNKNOWN_INTRO_99C_GATE`).
 * VoiceDownloadBtn CODE 0x158cdc (180 B): first
 * `ServerData::GetSwitchBuyVoice(s16[[+0x224]])` @0x120060 must be
 * nonzero (@0x158d06) or the handler returns untouched; type1 ->
 * [+0x1b4] (reg 76); type2/4 -> [+0x1a8] (reg 73); type3 -> reg 73 +
 * sound 117 + `ShowPopup_OnlyText(GetXlsString(pool+0x1d4), 2, 0)`
 * @0x176d64 + `SetCallBack` @0x175b20 (its YES leg is
 * `__Proc_VoiceDownload` @0x15a2d4 -> VoiceDownloadForm::CreateForm).
 * Offline the pack holds every voice file, so `voiceOwned` defaults true
 * (PORT-PLAN §10 owned-answer); regs 102/103 stay authored-hidden
 * (idWord 0xc001 in 1_43.bin, verified 2차), so these fire only for
 * hosts/tests that dispatch the handlers directly. */
export function rop5VoiceResult(which, menu, touchType, voiceOwned = true) {
  const buy = which === 'buy';
  if (!buy && !voiceOwned) {
    return freezeTitle({ acted: false, gated: 'buy-voice', via: 0x120060 }); // @0x158d06 beq return
  }
  const pressReg = buy ? 72 : 76; // [+0x1a4] / [+0x1b4]
  const restReg = buy ? 69 : 73; // [+0x198] / [+0x1a8]
  const visual = (reg, el) => ({ via: 0x158a38, id: 11, el, reg });
  if (touchType === 1) {
    return freezeTitle({
      acted: true, closed: false, sound: null,
      visual: visual(pressReg, buy ? 'UNKNOWN_EL_1A4' : 'UNKNOWN_EL_1B4'),
    });
  }
  if (touchType === 2 || touchType === 4) {
    return freezeTitle({
      acted: true, closed: false, sound: null,
      visual: visual(restReg, buy ? 'UNKNOWN_EL_198' : 'UNKNOWN_EL_1A8'),
    });
  }
  if (touchType === 3) {
    if (buy && menu.b234 !== 0) { // @0x158de4 cbnz -> return (visual+sound only)
      return freezeTitle({
        acted: true, closed: false, sound: 117, soundVia: 0x10f758,
        visual: visual(restReg, 'UNKNOWN_EL_198'), branch: null,
      });
    }
    const branch = buy
      ? rop5PopupBranch({
        popup: 'CostCash', textSlot: 0x1d0, args: { level: menu.h236, style: 2, flag: 0 },
        viaPopup: 0x176c6c, viaCb: 0x175b20, gated99c: true,
      })
      : rop5PopupBranch({
        popup: 'OnlyText', textSlot: 0x1d4, args: { style: 2, flag: 0 },
        viaPopup: 0x176d64, viaCb: 0x175b20, gated99c: false,
      });
    return freezeTitle({
      acted: true, closed: false, sound: 117, soundVia: 0x10f758,
      visual: visual(restReg, buy ? 'UNKNOWN_EL_198' : 'UNKNOWN_EL_1A8'), branch,
      ...(buy ? { showAllVoice: 'UNKNOWN_INTRO_99C_GATE' } : {}),
    });
  }
  return freezeTitle({ acted: false });
}

/** Fetch staged bytes with a named refusal (never a masked 404). */
async function rop5TitleBytes(fetchBytes, rel) {
  let bytes;
  try {
    bytes = await fetchBytes(rel);
  } catch (err) {
    throw new Error(
      `rop5-title-asset-missing (${rel}: ${err?.message ?? err})`,
      { cause: err },
    );
  }
  return asU8(bytes, `title asset ${rel}`);
}

function rop5ImageKey(imgSet, img) {
  return `${imgSet}/${img}`;
}

function rop5CheckMenu(menuState) {
  const menu = { ...ROP5_INTRO_FRESH_MENU };
  for (const [key, value] of Object.entries(menuState)) {
    if (!(key in menu)) {
      fail(`title menu byte '${key}' unknown (want ${Object.keys(menu).join('/')})`);
    }
    if (!Number.isInteger(value)) fail(`title menu byte ${key}=${String(value)} is not an integer`);
    menu[key] = value;
  }
  // Widths per the reading instruction: u8 via ldrb (RBB gates), s8 via
  // ldrsb (b22c @0x1590f6, b259 @0x15a158), s16 via ldrsh (h236/h256).
  for (const key of ['b22d', 'b22e', 'b234', 'b235', 'b25b']) {
    if (menu[key] < 0 || menu[key] > 255) fail(`title menu byte ${key}=${menu[key]} outside u8`);
  }
  for (const key of ['b22c', 'b259']) {
    if (menu[key] < -128 || menu[key] > 127) fail(`title menu byte ${key}=${menu[key]} outside s8`);
  }
  for (const key of ['h236', 'h256']) {
    if (menu[key] < -32768 || menu[key] > 32767) fail(`title menu ${key}=${menu[key]} outside s16`);
  }
  return menu;
}

/**
 * Build the real title hosts over staged bytes: the Intro form host (tree
 * + StartUp visibility + touch dispatch + draw lists), the painters (draw
 * lists -> canvas), and the audio host (SOUND-sheet ids -> elements).
 *
 * Mount order mirrors the engine: `ShowForm` positions the form (j=1,
 * @0x15b096) at `enterForm`, StartUp-visibility (`Show(1)` clears bit15
 * @0x19c372) applies through `idWordOf` before any touch can land, and the
 * draw walk skips bit15 subtrees (`Draw` @0x19d074) in forward order
 * (`DrawContainerImpl` @0x19b9d2). Sprite controls paint cut 0 of their
 * data (`mode:'fx'`, the `DrawCut` @0x192205 path); animation advance
 * (`NextCut` @0x192977) is a follow-up (no per-frame seam method exists).
 * Panels carry no art refs in their records, so they paint as structure
 * with `panel-game-draw-unproven` notes (the 12 OnDraw handlers are game
 * logic, I-title.md M4).
 *
 * @param {object} opts `fetchJson`/`fetchBytes` (staged paths),
 *   `manifest` (the boot's already-fetched `rop5.manifest` — the asset
 *   loader takes it straight; without it the loader fetches `manifest.json`
 *   itself over `fetchJson`),
 *   `tables` (parsed xlsx), `surface` ({width,height} live pixels),
 *   `menuState` (explicit `cGameMainMenuIntro` bytes, fresh defaults),
 *   `vm` (P5-J host or null), `createDrawable` ({key,w,h,rgba} -> drawable,
 *   may be async), `createAudioElement` ({key,domId} -> element).
 */
const ROP5_TITLE_TOUCH_PHASE = Object.freeze({
  press: 'press',
  moved: 'move',
  release: 'release',
  cancelled: 'cancel',
});

function rop5StopAndReleaseFxEntry(fxEls, elements, ch, releaseEl) {
  const entry = fxEls.get(ch);
  if (!entry) return;
  elements.delete(entry.key);
  fxEls.delete(ch);
  releaseEl(entry.el);
}

function rop5ResumeSavedFxChannel(dispatchAudio, ch, slot, policy) {
  const fixCh = ch === 0 || applyRoP5Patch(policy, 'ROP5-B11', 'boot.checkAndPlayForFirstPlay', { ch, vol: slot.vol });
  if (!fixCh) dispatchAudio({ k: 'vol', bus: 1, ch: 0, vol: slot.vol, patchPolicy: policy });
  dispatchAudio({
    k: 'play', bus: 1, ch, id: slot.index,
    ...(fixCh ? { vol: slot.vol } : {}),
    loop: ROP5_LOOP_INFINITE, patchPolicy: policy,
  });
}

export async function createRoP5TitleHosts({
  fetchJson,
  fetchBytes,
  manifest = null,
  tables,
  surface,
  menuState = {},
  replayState = {},
  voiceOwned = true,
  vm = null,
  createDrawable = null,
  createAudioElement = null,
} = {}) {
  const titlePatchPolicy = arguments[0]?.patchPolicy ?? null;
  if (typeof fetchJson !== 'function') fail('title hosts: fetchJson required');
  if (typeof fetchBytes !== 'function') fail('title hosts: fetchBytes required');
  if (!tables || !tables.sheets || !tables.sheets.SET_01) {
    fail('title hosts: parsed xlsx tables required');
  }
  if (!surface || !Number.isInteger(surface.width) || !Number.isInteger(surface.height)
    || surface.width <= 0 || surface.height <= 0) {
    fail('title hosts: live surface {width,height} required (never a baked size)');
  }
  const menuBase = { ...menuState };
  let menu = rop5CheckMenu(menuBase);

  // gameui info + the Intro blob only (P5-L loads the other 75 for later
  // screens); the info count still pins the full 76-form census.
  const [infoRes, introRes] = await Promise.allSettled([
    rop5TitleBytes(fetchBytes, 'blobs/gameui.png/0.bin'),
    rop5TitleBytes(fetchBytes, `blobs/gameui.png/1_${ROP5_INTRO_FORM_INDEX}.bin`),
  ]);
  if (infoRes.status === 'rejected') throw infoRes.reason;
  const info = infoRes.value;
  if (info.length < 12) fail(`title hosts: gameui info ${info.length} < 12`);
  const infoCount = new DataView(info.buffer, info.byteOffset, info.byteLength).getUint32(0, true);
  if (infoCount !== 76) fail(`title hosts: gameui info count ${infoCount} (want 76)`);
  if (introRes.status === 'rejected') throw introRes.reason;
  const introBytes = introRes.value;
  const form = parseRoP5Form(introBytes, { formIndex: ROP5_INTRO_FORM_INDEX });
  if (form.formId !== ROP5_INTRO_FORM_ID) fail(`title hosts: form id ${form.formId} (want 44)`);
  const { wiring, registryIndex } = wiringForForm(form);
  const hiddenSet = new Set(ROP5_INTRO_MILESTONE_HIDDEN_REGS.map((reg) => {
    const control = form.regOrder[reg];
    if (!control) fail(`title hosts: hidden reg ${reg} past ${form.regOrder.length} registered`);
    return control;
  }));
  let introMeta = rop5IntroRowMeta(tables, ROP5_BOOT_INTRO_CHAPTER);
  let activeRegs = rop5IntroActiveRegs(menu, introMeta);
  const visOverride = new Map();
  const idWordOf = (control) => {
    const base = control.idWord >>> 0;
    const reg = registryIndex.get(control);
    let w = base;
    if (reg !== undefined) {
      if (hiddenSet.has(control) || !activeRegs.has(reg)) w = (base | ROP5_ID_HIDDEN) >>> 0;
      else w = (base & ~ROP5_ID_HIDDEN) >>> 0;
    }
    if (!visOverride.has(control)) return w;
    return visOverride.get(control) ? (w & ~ROP5_ID_HIDDEN) >>> 0 : (w | ROP5_ID_HIDDEN) >>> 0;
  };

  const assets = createRop5AssetLoader({ fetchBytes, fetchJson, manifest });
  const { spriteCtrls, spriteSets, images, imagePaths } = await rop5LoadTitleSpriteAssets({
    form,
    introMeta,
    readBytes: (rel) => rop5TitleBytes(fetchBytes, rel),
    assets,
    fail,
  });

  // Runtime mount: form rect after ShowForm (j=1 @0x15b096) + anchored control
  // layout (`fnUiAdjustAreaByAnchor` @0x199e24 via `roP5AnchoredLayout`), the ui
  // session, the 5 Intro keypress handlers, and one anim state per sprite control.
  const rect = formRectAfterShow(surface.width, surface.height, { position: true });
  const origin = { x: rect.x, y: rect.y };
  const layout = roP5AnchoredLayout(form, surface.width, surface.height);
  const handlers = new Map([
    ['OnKeypress/CancelBtn', (f, e) => rop5CancelResult(e.touchType)],
    ['OnKeypress/RightBottomBtn1', (f, e) => rop5RbbResult(1, menu, vm, e.touchType, replayState)],
    ['OnKeypress/RightBottomBtn2', (f, e) => rop5RbbResult(2, menu, vm, e.touchType, replayState)],
    ['OnKeypress/VoiceBuyBtn', (f, e) => rop5VoiceResult('buy', menu, e.touchType, voiceOwned)],
    ['OnKeypress/VoiceDownloadBtn', (f, e) => rop5VoiceResult('download', menu, e.touchType, voiceOwned)],
  ]);
  let session = null;
  let entered = false;
  let closing = null;
  let dead = false;
  let introRow = null;
  let rbbPressed = 0;
  const anims = new Map();

  function enterForm(id) {
    if (id !== ROP5_INTRO_FORM_ID) {
      throw new Error(`rop5-form-unavailable (title hosts mount form 44 only; got ${id})`);
    }
    session = createUiSession(form, {
      originX: origin.x, originY: origin.y, layout, wiring, registryIndex, idWordOf,
    });
    anims.clear();
    for (const control of spriteCtrls) {
      anims.set(control, { dataIdx: control.tail.spriteIndex, anim: freshRoP5Anim(control.tail.spriteIndex) });
    }
    entered = true;
    closing = null;
    dead = false;
    rbbPressed = 0;
    visOverride.clear();
    const hiddenRegs = [];
    for (let i = 0; i < form.regOrder.length; i += 1) {
      if ((idWordOf(form.regOrder[i]) & ROP5_ID_HIDDEN) !== 0) hiddenRegs.push(i);
    }
    return freezeTitle({
      formId: ROP5_INTRO_FORM_ID,
      registered: form.regOrder.length,
      shown: form.regOrder.length - hiddenRegs.length,
      hidden: hiddenRegs,
      origin: { ...origin },
    });
  }

  /** [p5-S11] P5-C53 (TS-02): cGameMainMenuIntro::StartUp @0x159574's save-state bytes over the play loop's probe
   *  {chapter, existDg}: [0x224] = the SET_32 row (CreateForm @0x15b0d2); b22c = kind in {1,2,3} else 0 (@0x159582-96);
   *  b22d = b22c == 2 ? 0 (@0x1595b8) : ExistNonClearDGSaveFile(row.s16@0) (@0x1595a8-b2). b22e/b234/b235 keep the
   *  offline policy (server data @0x1595ec; every voice staged @0x1595c8). */
  function startUp(probe) {
    if (!probe || !Number.isInteger(probe.chapter) || typeof probe.existDg !== 'boolean') fail('title startUp: probe {chapter, existDg} required');
    const row = rop5RouteNodes(tables).find((r) => r.index === probe.chapter && r.kind !== 0);
    if (!row) fail(`title startUp: no SET_32 row with index ${probe.chapter} (MainMenuIntro::CreateForm takes a SUBCHAPTER row @0x15b0d2)`);
    const b22c = [1, 2, 3].includes(row.kind) ? row.kind : 0;
    const b22d = b22c === 2 ? 0 : (probe.existDg ? 1 : 0);
    menu = rop5CheckMenu({ ...menuBase, b22c, b22d });
    introRow = row;
    introMeta = rop5IntroRowMeta(tables, row.index) ?? introMeta;
    activeRegs = rop5IntroActiveRegs(menu, introMeta);
    for (const id of rop5IntroPanelSpriteIds(introMeta)) {
      if (spriteSets.has(id)) continue;
      // Non-blocking warm-up when startUp switches to a chapter beyond Ch0.
      void preloadIntroSprite(id);
    }
    return freezeTitle({ chapter: row.index, row: row.row, kind: row.kind, chapterArg: row.chapterArg, b22c, b22d });
  }

  async function preloadIntroSprite(setId) {
    try {
      const bytes = await rop5TitleBytes(fetchBytes, `blobs/sprite.png/1_${setId}.bin`);
      const parsed = parseRoP5SpriteSet(bytes, setId, setId === 969 ? { allowTrailing: true } : undefined);
      spriteSets.set(setId, parsed);
      const restIdx = setId === introMeta?.partNum && parsed.spriteDatas.length > 1 ? 1 : 0;
      const cut = parsed.spriteDatas?.[restIdx]?.cuts?.[0];
      const frame = cut ? parsed.frames[cut.frame] : null;
      for (const part of frame?.parts ?? []) {
        const key = rop5ImageKey(parsed.header.imageSetNo, part.image);
        if (images.has(key)) continue;
        const img = await assets.loadImage(parsed.header.imageSetNo, part.image);
        images.set(key, img);
        if (createDrawable && !drawables.has(key)) {
          drawables.set(key, await createDrawable({ key, w: img.w, h: img.h, rgba: img.rgba }));
        }
      }
    } catch (err) {
      void err; // chapter preload miss degrades gracefully to missing-art skip
    }
  }

  function beginClose(arg) {
    const plan = rop5IntroCloseVisibility(menu, (reg) => (idWordOf(form.regOrder[reg]) & ROP5_ID_HIDDEN) === 0);
    for (const reg of plan.hidden) visOverride.set(form.regOrder[reg], false);
    for (const reg of plan.shown) visOverride.set(form.regOrder[reg], true);
    for (const reg of plan.firstCut) { // cflUiSprite::ToFirstCut @0x19ec8a
      const c = form.regOrder[reg];
      if (anims.has(c)) anims.set(c, { dataIdx: c.tail.spriteIndex, anim: freshRoP5Anim(c.tail.spriteIndex) });
    }
    closing = { arg, framesLeft: ROP5_INTRO_CLOSE_SPRITE_FRAMES, records: plan.records }; // [0x22f] = arg @0x159090
  }

  /** [p5-S11] the intro's sprite-end leg: the [0xd4] close sprite (g3 -> reg 20, @0x1590b2) ends -> OnSpriteEnd_CloseProc
   *  @0x158928 -> the [0x22f] arm -> SetDead(intro,1) @0x158a12. The world half runs in the bound play loop (§2.4). */
  function process() {
    if (!entered || dead || !closing) return null;
    if (closing.framesLeft > 0) { closing.framesLeft -= 1; return null; }
    const { arg } = closing;
    closing = null;
    dead = true;
    return freezeTitle({ closeProc: {
      arg,
      chapter: introRow ? introRow.index : null,
      chapterArg: introRow ? introRow.chapterArg : null,
      via: ROP5_INTRO_CLOSEPROC_VIA[arg] ?? 'cGameMainMenuIntro::OnSpriteEnd_CloseProc: [0x22f] outside 0..2 -> SetDead only @0x158946-0x158a12',
    } });
  }

  function handleInput(evt) {
    if (!entered || !session) throw new Error('rop5 title: enterForm(44) required before handleInput');
    if (dead) return freezeTitle({ status: 'dead', seq: evt.seq });
    if (closing) return freezeTitle({ status: 'closing', seq: evt.seq });
    if (!evt || evt.kind !== 'touch') {
      return freezeTitle({
        status: 'ignored', reason: 'rop5-key-path-unknown', seq: evt?.seq ?? null,
        note: 'physical keys never reach forms through cflUi (@0x199576 returns 1 for codes 4/5); '
          + 'delivery path UNKNOWN (F-ui.md S8)',
      });
    }
    const phase = ROP5_TITLE_TOUCH_PHASE[evt.phase] ?? null;
    if (!phase) throw new Error(`rop5 title: unknown touch phase '${String(evt.phase)}' (want press/moved/release/cancelled)`);
    if (phase === 'cancel') {
      session.cancel?.();
      rbbPressed = 0;
      return freezeTitle({ status: 'cancelled', seq: evt.seq });
    }
    // Boot press/moved/release -> ui session press/move/release (engine
    // touch codes 6/7/10, `ProcTouchEvent` @0x19b0f4; `input.js` maps them).
    const out = session[phase](evt.x, evt.y);
    if (out.status !== 'fire') return freezeTitle({ ...out, seq: evt.seq });
    const fired = dispatchKeypress(form, out, handlers);
    const r = fired.result;
    if (fired.handlerId === 'OnKeypress/RightBottomBtn1') {
      rbbPressed = fired.event.touchType === 1 ? 1 : 0;
    } else if (fired.handlerId === 'OnKeypress/RightBottomBtn2') {
      rbbPressed = fired.event.touchType === 1 ? 2 : 0;
    } else if (fired.handlerId === 'OnKeypress/CancelBtn') {
      const pressed = fired.event.touchType === 1;
      visOverride.set(form.regOrder[14], !pressed);
      visOverride.set(form.regOrder[17], pressed);
    }
    if (r && r.closed === true) beginClose(Number.isInteger(r.closeArg) ? r.closeArg : r.branch?.closeArg); // __CloseForm @0x15908c
    return freezeTitle({ ...fired, seq: evt.seq });
  }

  /** Current frame draw list (anchored layout; bit15 subtrees skipped; real OnDraw panel calls). */
  function drawList() {
    if (!entered || !session) throw new Error('rop5 title: enterForm(44) required before drawList');
    const stats = {
      sprites: 0, spriteParts: 0, panels: 0, panelSprites: 0, panelTexts: 0,
      skippedHidden: 0, missingImages: 0, imageKeys: images.size,
    };
    const designSize = { width: surface.width, height: surface.height };
    if (dead) {
      return freezeTitle({
        formId: ROP5_INTRO_FORM_ID, closed: true, dead: true, origin: { ...origin }, designSize, calls: [], stats,
      });
    }
    const calls = [];
    const panelCtx = { origin, menu, introMeta, spriteSets, images, rbbPressed, completionRate: 0 };
    const visit = (control) => {
      // Container::Draw @0x19d074: a bit15 control skips its whole subtree.
      if ((idWordOf(control) & ROP5_ID_HIDDEN) !== 0) {
        stats.skippedHidden += 1;
        return;
      }
      const anchored = layout.get(control) ?? { x: control.x, y: control.y, w: control.w, h: control.h };
      if (control.kind === 3) {
        const parsed = spriteSets.get(control.tail.spriteSetId);
        const state = anims.get(control);
        const data = parsed.spriteDatas[state.dataIdx];
        const cut = data.cuts[state.anim.cutIdx];
        const pt = { x: origin.x + anchored.x, y: origin.y + anchored.y };
        const planned = describeRoP5Cut(parsed, pt, cut, { set: control.tail.spriteSetId, flipArg: 0 });
        if (!planned) {
          calls.push({ kind: 'sprite', skipped: 'cut-null', control: { offset: control.offset } });
          return;
        }
        const dims = {
          get: (i) => {
            const found = images.get(rop5ImageKey(parsed.header.imageSetNo, i));
            return found ? { w: found.w, h: found.h } : null;
          },
        };
        const framed = describeRoP5Frame(parsed, planned.frameIdx, {
          mode: 'fx', set: control.tail.spriteSetId, fx: planned.fx,
          flipXbit: planned.flipXbit, pt, extra: planned.cutExtra, images: dims,
        });
        const parts = framed.parts.map((part) => {
          const key = rop5ImageKey(parsed.header.imageSetNo, part.image);
          if (!images.has(key)) stats.missingImages += 1;
          return { ...part, image: key };
        });
        stats.sprites += 1;
        stats.spriteParts += parts.length;
        calls.push({
          kind: 'sprite',
          reg: registryIndex.get(control) ?? -1,
          control: { offset: control.offset, x: anchored.x, y: anchored.y, w: anchored.w, h: anchored.h },
          set: control.tail.spriteSetId, index: state.dataIdx,
          cut: state.anim.cutIdx, frame: planned.frameIdx, parts,
        });
        return;
      }
      const reg = registryIndex.get(control);
      const panelDraw = reg !== undefined ? rop5IntroPanelDrawCall(reg, anchored, panelCtx) : null;
      if (panelDraw) {
        if (panelDraw.kind === 'panel-sprite') {
          stats.panelSprites += 1;
          stats.spriteParts += panelDraw.parts.length;
          stats.missingImages += panelDraw.missingImages ?? 0;
        } else if (panelDraw.kind === 'panel-text') {
          stats.panelTexts += 1;
        }
        calls.push(panelDraw);
      } else {
        stats.panels += 1;
        calls.push({
          kind: 'panel',
          reg: reg ?? -1,
          control: { offset: control.offset, x: anchored.x, y: anchored.y, w: anchored.w, h: anchored.h },
        });
      }
      for (const child of control.children) visit(child);
    };
    for (const top of form.children) visit(top);
    return freezeTitle({
      formId: ROP5_INTRO_FORM_ID,
      closed: false,
      ...(closing ? { closing: { arg: closing.arg } } : {}),
      origin: { ...origin },
      designSize,
      calls,
      stats,
    });
  }

  const formHost = {
    enterForm,
    startUp,
    process,
    handleInput,
    drawList,
    menuOf: () => freezeTitle({ ...menu }),
    closeStateOf: () => freezeTitle({
      phase: dead ? 'dead' : closing ? 'closing' : 'open',
      arg: closing?.arg ?? null,
      hidden: [...visOverride].filter(([, v]) => !v).map(([c]) => form.regOrder.indexOf(c)).sort((a, b) => a - b),
      shown: [...visOverride].filter(([, v]) => v).map(([c]) => form.regOrder.indexOf(c)).sort((a, b) => a - b),
      records: closing?.records ?? [],
    }),
    suspend: () => freezeTitle({ formSuspended: true }),
    resume: () => freezeTitle({ formSuspended: false }),
  };

  // Drawables are created once (async factory, sync paint). Node structure
  // probes omit `createDrawable` and read draw lists only.
  const drawables = new Map();
  if (createDrawable) {
    const imageEntries = [...images.entries()];
    const builtDrawables = await Promise.all(
      imageEntries.map(([key, image]) => createDrawable({ key, w: image.w, h: image.h, rgba: image.rgba })),
    );
    for (let i = 0; i < imageEntries.length; i += 1) {
      drawables.set(imageEntries[i][0], builtDrawables[i]);
    }
  }

  const painters = {
    paint(ctx2d, list, surf) {
      void surf;
      if (!ctx2d || typeof ctx2d.drawImage !== 'function') {
        throw new Error('rop5 paint: ctx2d with drawImage required (structure probes must not call paint)');
      }
      if (!list || list.formId !== ROP5_INTRO_FORM_ID) {
        throw new Error(`rop5 paint: drawList for form ${String(list?.formId)} (want 44)`);
      }
      if (list.closed || list.dead) return freezeTitle({ painted: 0, closed: true });
      if (!createDrawable) {
        throw new Error('rop5 paint: title hosts built without createDrawable (drawList only)');
      }
      return freezeTitle(rop5PaintTitleCalls(ctx2d, list, drawables));
    },
  };

  // Audio: the reducer (`audio.js`) says WHAT to play; this executor sounds
  // it on injected elements. BGM defers to the first gesture exactly like
  // the engine autoplay lock (`CheckAndPlayForFirstPlay` @0x10f363): the
  // element is created eagerly (src observable) but `play()` runs only
  // after `firstGesture()` flushes the reducer's deferred BGM.
  const soundCount = tables.sheets.SET_01.count;
  let reducer = createRoP5Audio({ soundCount });
  const elements = new Map();
  const fxEls = new Map();
  const voiceEls = new Map();
  let bgm = { id: null, file: null, state: 'idle', ducked: false };
  const sfxLog = boundedLogArray();
  let sfxSeq = 0;
  let lastAudio = null;

  function releaseAudioEl(el) {
    if (!el) return;
    try { el.pause?.(); } catch { /* stub */ }
    try { el.onended = null; el.onerror = null; } catch { /* stub */ }
    try { el.src = ''; } catch { /* stub */ }
    try { el.removeAttribute?.('src'); } catch { /* stub */ }
    try { el.load?.(); } catch { /* stub */ }
    try { el.remove?.(); } catch { /* stub */ }
  }

  function audioFile(id) {
    return getRoP5SoundFileName(tables, id);
  }

  /**
   * P5-M play mix (shell-side): the reducer's action `vol` (0..100, the
   * engine's per-channel event volume, `ChGetVol*` 0x10ea60/72/84) times the
   * option volume (`InitOptionData` 0x11b299 defaults 40/60/100) /100. The
   * `ChCalcOptVolAndRealVol` 0x10ea0d arithmetic is UNPROVEN (G-audio-save
   * §1.2: "likely event*opt/100 — UNCONFIRMED") — this is the labelled shell
   * model, never asserted as native. `mix=false` keeps the title's pinned
   * M2 fixed gains (BGM 0.40 / FX 0.60).
   */
  function busOptVol(bus) {
    return bus === 0 ? reducer.opt.bg : bus === 1 ? reducer.opt.eff : reducer.opt.voice;
  }
  function optGainOf(bus) {
    return busOptVol(bus) / 100;
  }
  function playGain(action, mix) {
    if (!mix) {
      return action.bus === 0 ? ROP5_BGM_MILESTONE_GAIN
        : action.bus === 1 ? ROP5_FX_MILESTONE_GAIN : optGainOf(2);
    }
    const ev = Number.isInteger(action.vol) ? Math.min(100, Math.max(0, action.vol)) : 100;
    return rop5MixVol(ev, busOptVol(action.bus)) / 100;
  }
  let mutedState = false;
  function tryPlayEl(el) {
    if (!el || typeof el.play !== 'function') return;
    try {
      const back = el.play();
      if (back && typeof back.catch === 'function') back.catch(() => {});
    } catch {
      /* expected: browser autoplay re-lock; next gesture replays via firstGesture() */
    }
  }
  function applyElementVolume(el, vol, optVal) {
    if (!el) return;
    const clamped = Math.min(100, Math.max(0, Number.isInteger(vol) ? vol : 0));
    el.volume = rop5MixVol(clamped, optVal) / 100;
  }
  function syncOptVolumes(which) {
    if (which === 'bg') {
      applyElementVolume(elements.get('bgm'), reducer.ch[0]?.vol ?? 0, reducer.opt.bg);
      return;
    }
    if (which === 'eff') {
      for (const [ch, fxEntry] of fxEls) applyElementVolume(fxEntry.el, reducer.ch[1 + ch]?.vol ?? 0, reducer.opt.eff);
      return;
    }
    for (const [ch, vEl] of voiceEls) applyElementVolume(vEl, reducer.ch[4 + ch]?.vol ?? 0, reducer.opt.voice);
  }
  function cleanupVoiceEl(ch, el) {
    const key = `voice${ch}`;
    if (voiceEls.get(ch) === el) voiceEls.delete(ch);
    if (elements.get(key) === el) elements.delete(key);
    releaseAudioEl(el);
  }

  function playSfxEl(action, mix, src, file) {
    rop5StopAndReleaseFxEntry(fxEls, elements, action.ch, releaseAudioEl);
    sfxSeq += 1;
    const key = `sfx:${sfxSeq}`;
    const el = createAudioElement({ key, domId: `rop5-sfx-${sfxSeq}` });
    el.muted = mutedState;
    elements.set(key, el);
    fxEls.set(action.ch, { key, el });
    el.loop = action.loop === ROP5_LOOP_INFINITE;
    el.volume = playGain(action, mix);
    el.src = src;
    const rec = { id: action.id, file, key, lost: false };
    sfxLog.push(rec);
    try {
      const played = el.play();
      if (played && typeof played.then === 'function') {
        played.then(() => {}, () => { rec.lost = true; });
      }
    } catch {
      rec.lost = true;
    }
    const clearFx = () => {
      if (fxEls.get(action.ch)?.el === el) rop5StopAndReleaseFxEntry(fxEls, elements, action.ch, releaseAudioEl);
      else { elements.delete(key); releaseAudioEl(el); }
    };
    try {
      el.onended = () => {
        if (fxEls.get(action.ch)?.el !== el) return;
        dispatchAudio({ k: 'ended', bus: action.bus, ch: action.ch }, mix);
        clearFx();
      };
      el.onerror = clearFx;
    } catch {
      /* expected: stub audio elements without onended free the channel on next play */
    }
  }

  function playVoiceEl(action, mix, src) {
    const key = `voice${action.ch}`;
    let el = voiceEls.get(action.ch);
    if (!el) {
      el = createAudioElement({ key, domId: `rop5-voice-${action.ch}` });
      voiceEls.set(action.ch, el);
      elements.set(key, el);
    }
    el.muted = mutedState;
    el.loop = false;
    el.volume = playGain(action, mix);
    el.src = src;
    tryPlayEl(el);
    try {
      el.onended = () => {
        if (voiceEls.get(action.ch) !== el) return;
        dispatchAudio({ k: 'ended', bus: 2, ch: action.ch }, mix);
      };
      el.onerror = () => {
        const active = voiceEls.get(action.ch) === el;
        cleanupVoiceEl(action.ch, el);
        if (active) dispatchAudio({ k: 'ended', bus: 2, ch: action.ch }, mix);
      };
    } catch {
      /* expected: stub audio elements without onended resolve waits via timer/input */
    }
  }

  function dispatchAudio(event, mix = true, policyOverride = null) {
    const policy = policyOverride ?? event?.patchPolicy ?? titlePatchPolicy;
    const r = audioHandle(reducer, policy ? { ...event, patchPolicy: policy } : event);
    reducer = r.state;
    execActions(r.actions, mix);
    return r;
  }

  function execPlay(action, mix = false) {
    if (!createAudioElement) throw new Error('rop5 audio: createAudioElement required to sound');
    const file = audioFile(action.id);
    const src = `${ROP5_DATA_BASE}audio/${file}`;
    if (action.bus === 0) {
      let el = elements.get('bgm');
      if (!el) {
        el = createAudioElement({ key: 'bgm', domId: 'rop5-bgm' });
        elements.set('bgm', el);
      }
      el.muted = mutedState;
      el.loop = action.loop === ROP5_LOOP_INFINITE; // -1 infinite @0x15e418/@0x178d48
      el.volume = playGain(action, mix);
      el.src = src;
      bgm = { id: action.id, file, state: 'starting', ducked: bgm.ducked };
      let outcome = null;
      try {
        outcome = el.play();
      } catch (err) {
        bgm = { ...bgm, state: `refused:${err?.message ?? err}` };
        return;
      }
      if (outcome && typeof outcome.then === 'function') {
        outcome.then(
          () => { if (bgm.id === action.id) bgm = { ...bgm, state: 'playing' }; },
          (err) => {
            if (bgm.id === action.id) bgm = { ...bgm, state: `refused:${err?.name ?? err?.message ?? err}` };
          },
        );
      } else {
        bgm = { ...bgm, state: 'playing' };
      }
      return;
    }
    if (action.bus === 1) { playSfxEl(action, mix, src, file); return; }
    if (action.bus === 2) { playVoiceEl(action, mix, src); return; }
    throw new Error(`rop5 audio: unknown bus ${String(action.bus)} (want 0/1/2)`);
  }

  function execStop(action) {
    if (action.bus === 1) {
      rop5StopAndReleaseFxEntry(fxEls, elements, action.ch, releaseAudioEl);
      return;
    }
    const el = action.bus === 0 ? elements.get('bgm') : voiceEls.get(action.ch);
    if (el && typeof el.pause === 'function') {
      try {
        el.pause();
      } catch {
        // Element already gone; the reducer state is the record.
      }
    }
    if (action.bus === 0) bgm = { ...bgm, state: 'stopped' };
  }

  function execVol(action) {
    const el = action.bus === 0 ? elements.get('bgm')
      : action.bus === 1 ? fxEls.get(action.ch)?.el : voiceEls.get(action.ch);
    if (el) applyElementVolume(el, action.vol, busOptVol(action.bus));
  }

  function execVibAction(action) {
    // PlayVib 0x10e79d mirror: guarded platform call, recorded either way.
    lastAudio = { ...action };
    try {
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      if (nav && typeof nav.vibrate === 'function') {
        nav.vibrate(action.t === 'vibStop' ? 0 : [action.p0 ?? 0, action.p1 ?? 0]);
      }
    } catch {
      /* expected: navigator.vibrate refusal on restricted host; lastAudio record stands */
    }
  }

  function execDuckAction(action) {
    bgm = { ...bgm, ducked: action.on };
    const fallbackVol = action.on ? rop5DuckVol(reducer.ch[0]?.vol ?? 0) : (reducer.ch[0]?.vol ?? 0);
    const bgmVol = Number.isInteger(action.vol) ? action.vol : fallbackVol;
    applyElementVolume(elements.get('bgm'), bgmVol, reducer.opt.bg);
  }

  function execAudioAction(action, mix) {
    switch (action.t) {
      case 'play': execPlay(action, mix); return;
      case 'stop': execStop(action); return;
      case 'vol': execVol(action); return;
      case 'optVol':
        lastAudio = { ...action };
        syncOptVolumes(action.which);
        return;
      case 'denied':
        lastAudio = { ...action };
        return;
      case 'vibStart':
      case 'vibStop':
        execVibAction(action);
        return;
      case 'duck':
        execDuckAction(action);
        return;
      default:
        throw new Error(`rop5 audio: unknown action '${String(action.t)}'`);
    }
  }

  function execActions(actions, mix = false) {
    for (const action of actions) execAudioAction(action, mix);
  }

  const audio = {
    playBgmBySheetId(id) {
      if (!Number.isInteger(id) || id < 0 || id >= soundCount) {
        throw new Error(`rop5 title: BGM id ${String(id)} outside SOUND rows 0..${soundCount - 1}`);
      }
      const file = audioFile(id);
      dispatchAudio({ k: 'play', bus: 0, ch: 0, id, loop: ROP5_LOOP_INFINITE, vol: 100 }, false);
      if (!elements.has('bgm')) {
        if (!createAudioElement) throw new Error('rop5 audio: createAudioElement required to sound');
        const el = createAudioElement({ key: 'bgm', domId: 'rop5-bgm' });
        el.muted = mutedState;
        elements.set('bgm', el);
        el.loop = true;
        el.volume = ROP5_BGM_MILESTONE_GAIN;
        el.src = `${ROP5_DATA_BASE}audio/${file}`;
        bgm = { id, file, state: 'deferred', ducked: false };
      }
      return freezeTitle({ id, file, state: bgm.state });
    },
    /** PlayUISoundFx: resolve the UI index through the native SET_31 lane. */
    playUiSound(id) {
      const event = rop5UiSoundFromTable(tables, id);
      dispatchAudio(event, true);
      return freezeTitle({ id, file: audioFile(event.id) });
    },
    /** PlayUISoundFxForOption @0x10f7ac: FX channel 2 single-shot mixed with option line vol (0=bg, 1=eff, 2=voice). */
    playUiSoundForOption(line, id) {
      const raw = rop5UiSoundFromTable(tables, id);
      dispatchAudio({ k: 'uiSound', id: raw.id, ch: 2, vol: raw.vol, loop: 1 }, true);
      const optVal = line === 0 ? reducer.opt.bg : line === 2 ? reducer.opt.voice : reducer.opt.eff;
      applyElementVolume(fxEls.get(2)?.el, raw.vol, optVal);
      return freezeTitle({ id, line, file: audioFile(raw.id) });
    },
    setMuted(muted) {
      mutedState = Boolean(muted);
      for (const el of elements.values()) {
        try { el.muted = mutedState; } catch { /* expected: stub audio element without writable muted property */ }
      }
      return mutedState;
    },
    isMuted: () => mutedState,
    /** The app calls this from its first input handler (autoplay lock). */
    firstGesture() {
      dispatchAudio({ k: 'firstPlay' }, true);
      if (bgm.id !== null && (bgm.state === 'deferred' || bgm.state.startsWith('refused'))) {
        dispatchAudio({ k: 'play', bus: 0, ch: 0, id: bgm.id, loop: ROP5_LOOP_INFINITE }, true);
      }
      return freezeTitle({ ...bgm });
    },
    bgmState: () => freezeTitle({ ...bgm }),
    sfxLast: () => freezeTitle(sfxLog.length > 0 ? { ...sfxLog[sfxLog.length - 1] } : null),
    lastAction: () => freezeTitle(lastAudio ? { ...lastAudio } : null),
    // ---- P5-M play-loop entry points (script sound events + frame tick) ----
    /** One reducer event from a `sound` script event (`rop5SoundEventFrom
     *  Opcode` shape); actions execute with the shell mix model. */
    playAudioEvent(event, audioOpts = null) {
      const r = dispatchAudio(event, true, audioOpts?.patchPolicy ?? null);
      return freezeTitle({ actions: r.actions.length });
    },
    /** `cSoundEngineController::Run` CODE 0x10e808 once per frame. */
    tickSound() {
      const r = dispatchAudio({ k: 'tick' }, true);
      return freezeTitle({ actions: r.actions.length });
    },
    reportEnded(bus, ch) {
      const r = dispatchAudio({ k: 'ended', bus, ch }, true);
      return freezeTitle({ actions: r.actions.length });
    },
    /** Saved-BGM resume (`CheckAndPlayForFirstPlay` CODE 0x10f363: the
     *  persisted index+loop sounds on the first gesture after a load). */
    playBgmFromSaved(id, loop, vol) {
      if (id === null || id === undefined || id < 0) {
        return freezeTitle({ id: null, state: 'silent' });
      }
      if (!Number.isInteger(id) || id >= soundCount) {
        throw new Error(`rop5 audio: saved BGM id ${String(id)} outside SOUND rows 0..${soundCount - 1}`);
      }
      const r = dispatchAudio({
        k: 'play', bus: 0, ch: 0, id, loop: Number.isInteger(loop) ? loop : ROP5_LOOP_INFINITE,
        ...(Number.isInteger(vol) ? { vol } : {}),
      }, true);
      if (r.actions.length === 0 && r.state.deferredBgm?.id === id) {
        bgm = { id, file: audioFile(id), state: 'deferred', ducked: bgm.ducked };
      }
      return freezeTitle({ id, state: bgm.state, actions: r.actions.length });
    },
    /** [p5-S09] LoadEandDGameData's sound legs (value slots only). */
    loadSavedValues(lanes) {
      const r = audioHandle(reducer, { k: 'loadValues', ...lanes });
      reducer = r.state;
      return freezeTitle({ loaded: true });
    },
    /** [p5-S09] InitEandDGameData @0x18aab6-0x18aada. */
    initSavedValues() {
      const r = audioHandle(reducer, { k: 'initValues' });
      reducer = r.state;
      return freezeTitle({ init: true });
    },
    /** [p5-S09] RealRunNewGame's ChStopAll @0x151828 (reducer 'chapterStart' = 'stopAll'). */
    stopAllForChapter() {
      const r = dispatchAudio({ k: 'chapterStart' }, true);
      return freezeTitle({ actions: r.actions.length });
    },
    /** [p5-S09] CheckAndPlayForFirstPlay @0x10f362 over the CURRENT value slots. */
    resumeSavedSound() {
      const out = { bgm: null, fx: [] };
      const b = reducer.ch[0];
      if (b.index !== -1 && b.vol > 0) out.bgm = audio.playBgmFromSaved(b.index, b.loop, b.vol); // @0x10f368-0x10f388
      for (let c = 0; c < 3; c += 1) {
        const s = reducer.ch[1 + c];
        if (s.index !== -1 && s.vol > 0 && s.loop === ROP5_LOOP_INFINITE && s.repeat.isLoop !== 0) { // @0x10f392-0x10f3b2
          rop5ResumeSavedFxChannel((ev) => dispatchAudio(ev, true), c, s, titlePatchPolicy);
          out.fx.push({ ch: c, id: s.index });
        }
      }
      return freezeTitle(out);
    },
    setOption(which, value) {
      if (which === 'vib') {
        const r = audioHandle(reducer, { k: 'optVib', value });
        reducer = r.state;
        return freezeTitle({ which, value: r.state.opt.vib });
      }
      const r = dispatchAudio({ k: 'optVol', which, value }, true);
      return freezeTitle({ which, value: r.state.opt[which] });
    },
    /** Reducer snapshot for the checkpoint executor (`ed.bgm` / `ed.fx` / `ed.fxRepeat` lanes). */
    snapshot: () => freezeTitle({
      opt: { ...reducer.opt },
      ducked: reducer.ducked,
      firstPlayDone: reducer.firstPlayDone,
      ch: reducer.ch.map((c) => ({
        index: c.index,
        vol: c.vol,
        loop: c.loop,
        playing: c.playing,
        repeat: { frames: c.repeat.frames, isLoop: c.repeat.isLoop },
      })),
    }),
    suspend() {
      for (const el of elements.values()) {
        try {
          if (typeof el.pause === 'function') el.pause();
        } catch {
          // Element already gone; the reducer state is the record.
        }
      }
      return freezeTitle({ audioSuspended: true });
    },
    resume() {
      if (bgm.state === 'playing') tryPlayEl(elements.get('bgm'));
      for (const [ch, fxEntry] of fxEls) {
        const slot = reducer.ch[1 + ch];
        if (slot?.playing && slot.loop === ROP5_LOOP_INFINITE) tryPlayEl(fxEntry.el);
      }
      for (const [ch, vEl] of voiceEls) {
        if (reducer.ch[4 + ch]?.playing) tryPlayEl(vEl);
      }
      return freezeTitle({ audioSuspended: false });
    },
  };

  return Object.freeze({
    formHost,
    painters,
    audio,
    assets,
    dispose() {
      for (const d of drawables.values()) releaseDrawable(d);
      drawables.clear();
      images.clear();
      spriteSets.clear();
      anims.clear();
      for (const el of elements.values()) releaseAudioEl(el);
      elements.clear();
      fxEls.clear();
      voiceEls.clear();
    },
    stats: freezeTitle({
      formId: ROP5_INTRO_FORM_ID,
      registered: form.regOrder.length,
      spriteCtrls: spriteCtrls.length,
      spriteSets: spriteSets.size,
      imageKeys: images.size,
      imagePaths, // [p5-Y] loader census: hot JSON vs container decode
    }),
  });
}

// ===========================================================================
// P5-M play loop: New Game -> interpreter session -> the first scene, read
// and tap through. Ground: `.analysis/rop5/audit/M-play.md` (every address
// cited there; the load-bearing ones repeat below). Frame pump:
// `cEnvironmentScript::Run` SYM 0x114cd9 runs ONCE per `cGameManager::Run`
// CODE 0x10b4a0 frame (J-vm §1): one `session.tick` per animation frame,
// one waiter poll per parked frame, command-by-command stepping while the
// pump stays 7 — the session owns that arithmetic (vm.js); this loop owns
// the schedule, the events, the surfaces, the sound, the taps and the save.
// Pure browser/Node: DOM/canvas/audio/storage arrive injected.
// ===========================================================================

/** Port harness only: block 1 -> 1001 (the dev boot walk the dialogue tests drive). Natively unreachable:
 *  cGameManager::FireScript @0x10a294 has two callers, op127 @0x113264 and RunEventScript @0x150f14, and no
 *  New Game fires it — New Game is RealRunNewGame (S12, `newGame`). */
export const ROP5_PLAY_ENTRY_BLOCK = ROP5_VM_BOOT_BLOCK;

/** `__Proc_NewGame` CODE 0x15a108: u8[+0x25b]==0 -> request 0x1e via
 *  `StartNetwork` CODE 0x183dac + `SetNetworkCB` CODE 0x1856bc (I-title §2).
 *  The offline reply is PORT POLICY (PORT-PLAN §10: chapter-open answers
 *  open), recorded under the callback's real name — never an invented
 *  NetCB (`answerRoP5Net` throws for unknown names by design). */
export const ROP5_PLAY_NEWGAME_REQ = 0x1e;
export const ROP5_PLAY_NEWGAME_REPLY = Object.freeze({
  req: 0x1e,
  start: 0x183dac,
  setcb: 0x1856bc,
  callback: 'UNKNOWN_0x1E_CB',
  policy: 'PORT-PLAN §10 offline: chapter-open answers open',
});

/** Fresh in-game clear colour: `cGameInGameState::Draw` @0x1515e0 fills
 *  `0xff000000 | R | G<<8 | B<<16` from s16@0x44/46/48; block 1001 carries
 *  no scene-colour op, so the fresh s16s give opaque black BY THE ENGINE'S
 *  OWN FORMULA (not a picked colour). */
export const ROP5_PLAY_CLEAR_COLOR = 0xff000000;

/** Print colours, re-set every draw: `DrawPrintText` fill @0x181aa8,
 *  outline @0x181ab8. */
export const ROP5_PLAY_PRINT_STYLE = Object.freeze({
  fill: 0xffffffff,
  outline: 0xff000000,
});

/** Play fonts (`@0x109d88`): slot 0 = `RoP5Yba` 38 px normal / 28 px small UI
 *  (`IsUseSmallUi @0x18135a`: `W < 960 || H < 640`), slot 1 = `RoP5NanumGothic`
 *  20 px (`SetCurFontInOutColor(1)` for staff roll `@0x1415bc`), line-height gap 0. */
export const ROP5_PLAY_FONTS = Object.freeze({
  slot0: Object.freeze({
    big: Object.freeze({
      family: (ROP5_TITLE_FONTS.find((f) => f.role === 'dialogue') ?? { family: 'RoP5Yba' }).family,
      size: 38,
      height: 38,
      lineHeight: 0,
    }),
    small: Object.freeze({
      family: (ROP5_TITLE_FONTS.find((f) => f.role === 'dialogue') ?? { family: 'RoP5Yba' }).family,
      size: 28,
      height: 28,
      lineHeight: 0,
    }),
  }),
  slot1: Object.freeze({
    family: (ROP5_TITLE_FONTS.find((f) => f.role === 'ui') ?? { family: 'RoP5NanumGothic' }).family,
    size: 20,
    height: 20,
    lineHeight: 0,
  }),
});

export function rop5IsSmallUi(surface = null) {
  const w = surface?.width ?? 960;
  const h = surface?.height ?? 640;
  return isRoP5SmallUi(w, h);
}

export function rop5PlaySlotFonts(surface = null) {
  return Object.freeze({
    slot0: rop5IsSmallUi(surface) ? ROP5_PLAY_FONTS.slot0.small : ROP5_PLAY_FONTS.slot0.big,
    slot1: ROP5_PLAY_FONTS.slot1,
  });
}

/** TalkS touch panel: reg55 (0,0,960,640), the whole design rect
 *  (K-scene §7); its handler fires on touch RELEASE code 10 (@0x1b9c60,
 *  F-ui) into `KeyProcPrint(1)` @0x13ef80 (K-scene §3). The skip/voice/
 *  auto/backlog panels (regs 56/57/58/59, later-z, `1_1.bin` anchored `0x88`)
 *  take the taps inside their bottom-anchored rects. */
export const ROP5_PLAY_TALK_RECT = Object.freeze({ x: 0, y: 0, w: 960, h: 640, reg: 55 });
export const ROP5_PLAY_PANEL_RECTS = Object.freeze([
  Object.freeze({ name: 'backlog', reg: 59, rect: Object.freeze({ x: 625, y: 593, w: 177, h: 47 }) }),
  Object.freeze({ name: 'auto', reg: 58, rect: Object.freeze({ x: 447, y: 593, w: 177, h: 47 }) }),
  Object.freeze({ name: 'voice', reg: 57, rect: Object.freeze({ x: 0, y: 0, w: 86, h: 85 }) }),
  Object.freeze({ name: 'skip', reg: 56, rect: Object.freeze({ x: 828, y: 581, w: 132, h: 59 }) }),
]);

function roP5TalkPanelsFor(printForm, surface) {
  const W = surface?.width ?? 960;
  const H = surface?.height ?? 640;
  const key = normalizeRoP5PrintForm(printForm);
  if (key === 'NA') {
    return [{ name: 'skip', reg: 9, rect: { x: Math.max(0, W - 116), y: Math.max(0, H - 57), w: 116, h: 48 } }];
  }
  if (key === 'B') {
    return [
      { name: 'backlog', reg: 30, rect: { x: Math.max(0, Math.round(W / 2) + 145), y: Math.max(0, H - 47), w: 177, h: 47 } },
      { name: 'auto', reg: 29, rect: { x: Math.max(0, Math.round(W / 2) - 33), y: Math.max(0, H - 47), w: 177, h: 47 } },
      { name: 'voice', reg: 28, rect: { x: 0, y: 0, w: 75, h: 72 } },
      { name: 'skip', reg: 27, rect: { x: Math.max(0, W - 116), y: Math.max(0, H - 48), w: 116, h: 48 } },
    ];
  }
  return [
    { name: 'backlog', reg: 59, rect: { x: Math.max(0, Math.round(W / 2) + 145), y: Math.max(0, H - 47), w: 177, h: 47 } },
    { name: 'auto', reg: 58, rect: { x: Math.max(0, Math.round(W / 2) - 33), y: Math.max(0, H - 47), w: 177, h: 47 } },
    { name: 'voice', reg: 57, rect: { x: 0, y: 0, w: 86, h: 85 } },
    { name: 'skip', reg: 56, rect: { x: Math.max(0, W - 132), y: Math.max(0, H - 59), w: 132, h: 59 } },
  ];
}

function roP5MountRawImageSize(mount, imageId, imgIdx) {
  const entry = mount?.assets?.imageAt?.(imageId, imgIdx) ?? null;
  return entry ? { w: entry.w, h: entry.h } : null;
}

function makeRoP5ByteMeasure(ctx2d, font, customMeasure, onFail) {
  if (typeof customMeasure === 'function') return customMeasure;
  return (bytes, pos, len) => {
    if (!ctx2d || typeof ctx2d.measureText !== 'function') {
      onFail('dialogue layout needs a measure callback or a 2d context');
    }
    ctx2d.font = `${font.height}px ${font.family}`;
    return Math.floor(ctx2d.measureText(new TextDecoder().decode(bytes.subarray(pos, pos + len))).width);
  };
}

/** Resolve SET_21[id].u16@0 (`GetRealSprIdx @0x140ee8`, 166 rows). */
function roP5ResolveEffSetNo(tables, id) {
  const sh = tables?.sheets?.SET_21;
  if (!sh || !Number.isInteger(id) || id < 0 || id >= sh.count) return null;
  const setNo = new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength).getInt16(id * sh.stride, true);
  return setNo >= 0 ? setNo : null;
}

/** `GetRealPointValue @0x140eac`: scaled percent offset in viewport px. */
function roP5EffPoint(pxPct, pyPct, surface) {
  const w = surface?.width ?? 960;
  const h = surface?.height ?? 640;
  return {
    x: Math.trunc((s8(pxPct ?? 0) * w) / 100),
    y: Math.trunc((s8(pyPct ?? 0) * h) / 100),
  };
}

function roP5CreateEffState() {
  return { slots: [null, null, null] };
}

function roP5SetEffSlot(effState, e, tables, surface, mount) {
  const [id = -1, mot = 0, loopByte = 0, slot = 0, pxPct = 0, pyPct = 0, fade = 0] = e.args ?? [];
  if (!Number.isInteger(slot) || slot < 0 || slot > 2) return;
  const setNo = roP5ResolveEffSetNo(tables, id);
  if (setNo === null) {
    effState.slots[slot] = null;
    return;
  }
  const { x, y } = roP5EffPoint(pxPct, pyPct, surface);
  effState.slots[slot] = {
    slot, id, setNo, motNo: mot, loop: loopByte, x, y, fade,
    fadeDir: fade > 1 ? 'in' : null,
    alpha: fade > 1 ? 0 : 100,
    cutIdx: 0, tick: 0, done: false,
  };
  mount?.requestSet?.(setNo);
}

function roP5ChangeEffSlot(effState, e, mount) {
  const [id = -1, mot = 0, loopByte = 0, fade = 0] = e.args ?? [];
  const idx = effState.slots.findIndex((s) => s && s.id === id);
  if (idx < 0) return;
  const prev = effState.slots[idx];
  effState.slots[idx] = {
    ...prev,
    motNo: mot,
    loop: loopByte,
    fade,
    fadeDir: fade > 1 ? 'in' : null,
    alpha: fade > 1 ? 0 : 100,
    cutIdx: 0,
    tick: 0,
    done: false,
  };
  mount?.requestSet?.(prev.setNo);
}

function roP5DeleteEffSlots(effState, e) {
  const [id = -1, fade = 0] = e.args ?? [];
  const useFade = fade > 1;
  for (let i = 0; i < 3; i += 1) {
    const s = effState.slots[i];
    if (!s || (id >= 0 && s.id !== id)) continue;
    effState.slots[i] = useFade ? { ...s, fadeDir: 'out' } : null;
  }
}

function roP5StepOneEffSlot(s, mount) {
  if (!s) return null;
  let alpha = s.alpha;
  let fadeDir = s.fadeDir;
  if (fadeDir === 'in') {
    alpha = Math.min(100, alpha + 10);
    if (alpha >= 100) fadeDir = null;
  } else if (fadeDir === 'out') {
    alpha = Math.max(0, alpha - 10);
    if (alpha <= 0) return null;
  }
  const d = mount?.cutData?.(s.setNo, s.motNo) ?? null;
  let { cutIdx, tick, done } = s;
  if (d && Array.isArray(d.cuts) && d.cuts.length > 0) {
    const step = describeRoP5NextCut(d, { dataIdx: s.motNo, cutIdx, tick });
    cutIdx = step.state.cutIdx;
    tick = step.state.tick;
    if (step.wrapped && s.loop === 0) done = true;
  } else if (s.loop === 0) {
    done = true;
  }
  return { ...s, alpha, fadeDir, cutIdx, tick, done };
}

function roP5StepEffState(effState, mount) {
  for (let i = 0; i < 3; i += 1) {
    effState.slots[i] = roP5StepOneEffSlot(effState.slots[i], mount);
  }
}

function roP5EffDelayReady(effState, mount) {
  if (!mount) return true;
  return effState.slots.every((s) => !s || (s.loop !== 0 && s.fadeDir !== 'out') || (s.done && s.fadeDir !== 'out'));
}

function roP5ClearEffOnDelay(effState, mount) {
  for (let i = 0; i < 3; i += 1) {
    const s = effState.slots[i];
    if (!s) continue;
    if (!mount || s.loop === 0 || s.fadeDir === 'out') effState.slots[i] = null;
  }
}

function roP5EffViewSprites(effState) {
  const out = [];
  for (const s of effState.slots) {
    if (!s) continue;
    out.push(resolveRoP5EffSprite(s.setNo, s.motNo, { x: s.x, y: s.y, cutIdx: s.cutIdx, tick: s.tick }));
  }
  return out;
}

function roP5BeginMono(e, font, measure) {
  const text = typeof e.args?.[0] === 'string' ? e.args[0] : (e.text ?? '');
  const dur = Math.max(12, Number(e.args?.[1]) || 12);
  return {
    active: true,
    mode: e.mode ?? 0,
    text,
    args: e.args ?? [],
    alphaPct: 100,
    ticksLeft: dur,
    font: { ...font, measure },
  };
}

function roP5StepMono(mono) {
  if (!mono || !mono.active || mono.ticksLeft <= 1) return null;
  return { ...mono, ticksLeft: mono.ticksLeft - 1 };
}

function roP5BeginMapName(tables, mapNo) {
  const sh = tables?.sheets?.SET_07;
  if (!sh || !Number.isInteger(mapNo) || mapNo < 0 || mapNo >= sh.count) return null;
  const off = new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength).getUint32(mapNo * sh.stride, true);
  let name = '';
  try { name = getRoP5Text(tables, 'pool', off); } catch { name = ''; }
  if (!name) return null;
  return { active: true, name, state: 0, counter: 0, alpha: 0, tick: 0 };
}

function roP5StepMapName(mn) {
  if (!mn || !mn.active) return null;
  const tick = mn.tick + 1;
  if (tick > 42) return null;
  if (tick <= 10) return { ...mn, tick, state: 0, counter: tick, alpha: tick * 10 };
  if (tick <= 32) return { ...mn, tick, state: 1, counter: 10, alpha: 100 };
  const fadeOut = 42 - tick;
  return { ...mn, tick, state: 2, counter: fadeOut, alpha: fadeOut * 10 };
}

function roP5CreateScreenFx() {
  return {
    focusLine: null,
    flashback: null,
    oldFilm: null,
    frame: null,
    blur: null,
    negative: null,
    gray: null,
    fire: null,
    vignette: null,
  };
}

const ROP5_SCREENFX_SPECS = Object.freeze({
  EnableFocusLine: (a) => ['focusLine', a[0] === 1 ? { active: true, horizontal: false, size: a[1] ?? 0, lineType: a[2] ?? 0, cutIdx: 0, tick: 0 } : null],
  EnableFixedFocusLine: (a) => ['focusLine', a[0] === 1 ? { active: true, horizontal: false, size: a[1] ?? 0, lineType: a[2] ?? 0, cutIdx: 0, tick: 0 } : null],
  EnableFixedHorizontalFocusLine: (a) => ['focusLine', a[0] === 1 ? { active: true, horizontal: true, cutIdx: 0, tick: 0 } : null],
  EnableFlashback: (a) => ['flashback', a[0] === 1 ? { active: true, alpha: 100, param: a[1] ?? 0 } : null],
  EnableOldFilm: (a) => ['oldFilm', a[0] === 1 ? { active: true, cutIdx: 0, tick: 0 } : null],
  EnableFrame: (a) => ['frame', a[0] === 1 ? { active: true, alpha: 100 } : null],
  EnableBlur: (a) => ['blur', a[0] === 1 ? { active: true, alpha: 100 } : null],
  EnableNegative: (a) => ['negative', a[0] === 1 ? { active: true, alpha: 100 } : null],
  EnableGray: (a) => ['gray', a[0] === 1 ? { active: true, alpha: 100 } : null],
  SetFireEffectEnable: (_a, e) => ['fire', e.enabled === true ? { active: true, cutIdx: 0, tick: 0 } : null],
  SetVignettingEffectEnable: (_a, e) => ['vignette', e.enabled === true ? { active: true, cutIdx: 0, tick: 0 } : null],
});

function roP5ApplyScreenFxEvent(sfx, e) {
  const cur = sfx ?? roP5CreateScreenFx();
  const a = Array.isArray(e.args) ? e.args : [];
  if (e.k === 'focusline') {
    return { ...cur, focusLine: a[0] === 1 ? { active: true, horizontal: false, size: a[1] ?? 0, lineType: a[2] ?? 0, cutIdx: 0, tick: 0 } : null };
  }
  const fn = ROP5_SCREENFX_SPECS[e.name];
  if (!fn) return cur;
  const [key, val] = fn(a, e);
  return { ...cur, [key]: val };
}

function roP5StepScreenFx(sfx) {
  if (!sfx) return sfx;
  let next = sfx;
  for (const key of ['focusLine', 'oldFilm', 'fire', 'vignette']) {
    const entry = sfx[key];
    if (entry && entry.active) {
      if (next === sfx) next = { ...sfx };
      next[key] = { ...entry, tick: (entry.tick ?? 0) + 1 };
    }
  }
  return next;
}

function roP5SpeakerSide(speaker, slots) {
  if (!Number.isInteger(speaker) || speaker < 0 || !Array.isArray(slots)) return 'L';
  const idx = slots.findIndex((s) => s && s.char >= 0 && (s.char === speaker || s.char % 100 === speaker % 100));
  return idx >= 3 ? 'R' : 'L';
}

function roP5SyncTalkSlot(prev, s) {
  if (!s || s.char < 0 || s.char >= ROP5_CHARACTER_ROWS) return null;
  if (!prev || prev.char !== s.char || prev.enter !== s.enter) {
    const initA1 = s.enter === 1 ? 0 : (s.enter === 2 ? 2 : -1);
    return { char: s.char, enter: s.enter, a1: initA1, tick: 0 };
  }
  return prev;
}

function roP5StepTalkChars(prevAnims, slots) {
  return slots.map((s, i) => {
    const cur = roP5SyncTalkSlot(prevAnims[i], s);
    if (!cur) return null;
    const stepped = advanceRoP5Bounce({ a1: cur.a1, tick: cur.tick });
    return stepped.cleared ? null : { ...cur, a1: stepped.a1, tick: stepped.tick };
  });
}

function roP5ResolveTalkChars(tables, slots, anims) {
  const charSheet = tables?.sheets?.SET_06 ?? null;
  return slots.map((s, i) => {
    if (!s || s.char < 0 || !charSheet || s.char >= ROP5_CHARACTER_ROWS || s.char >= charSheet.count) return null;
    const anim = roP5SyncTalkSlot(anims[i], s);
    try {
      return resolveRoP5CharSprite(tables, {
        char: s.char,
        motion: s.action,
        motionFlag: 0,
        tick: anim ? anim.tick : 0,
        a1: anim ? anim.a1 : s.enter,
        shake: s.shake,
      });
    } catch {
      return null;
    }
  });
}

function roP5ChoiceRowVisible(choiceState, idx) {
  if (!choiceState || !Number.isInteger(idx) || idx < 0 || idx >= choiceState.answers.length) return false;
  const row = choiceState.answers[idx];
  return row.visible !== false && String(row.text ?? '').length > 0;
}

function roP5OpenCollectionFx(router, owner, eventLog) {
  const opened = router?.openCollectionFor?.(owner) ?? router?.open?.('collection');
  if (!opened?.opened) {
    return { opened: false, refusal: `rop5-play-mount:collection${opened?.refusal ? `:${opened.refusal}` : ''}` };
  }
  eventLog.push(`collection-open:${owner ?? 'unknown'}`);
  return { opened: true };
}

const ROP5_HUD_COLL_SHEETS = Object.freeze([
  [0, 'SET_17'], [1, 'SET_16'], [2, 'SET_19'], [3, 'SET_18'],
]);

function roP5UnreadCount(gameSwitch, tables) {
  if (!gameSwitch || !tables?.sheets) return 0;
  let total = 0;
  for (const [kind, name] of ROP5_HUD_COLL_SHEETS) {
    const sh = tables.sheets[name];
    if (!sh) continue;
    for (let i = 0; i < sh.count; i += 1) {
      if (gameSwitch.getSwitchCollData(kind, i) === 1) total += 1;
    }
  }
  return total;
}

const ROP5_HUD_ART_FIELDS = Object.freeze({
  menuBut: 'menuArt',
  itemBut: 'passArt',
  backBtn: 'backArt',
  talkBtn: 'talkArt',
  observeBtn: 'observeArt',
});

function roP5StepHudControl(hudState, touchPhase, rec, ctx) {
  const step = rop5HudTouchStep(hudState, touchPhase, rec.x, rec.y, ctx.surface, ctx.form);
  if (!step) return null;
  hudState.capturedControl = step.nextCaptured;
  const status = touchPhase === 'press' ? 'down' : touchPhase === 'moved' ? 'moved' : 'release';
  if (step.gated !== null) return null;
  const v = step.verdict;
  const artField = ROP5_HUD_ART_FIELDS[step.control];
  if (artField && v.art) hudState[artField] = v.art;
  if (v.type !== 3) {
    const verbMap = { menuBut: v.type === 1 ? 'menubut-press' : (v.type === 4 ? 'menubut-cancel' : 'menubut-rest') };
    return { status, seq: rec.seq, handled: true, panel: step.control, verb: verbMap[step.control] ?? `${step.control}-${status}`, type: v.type };
  }
  if (v.sound !== null && v.sound !== undefined) ctx.playSound(v.sound);
  return roP5DispatchHudRelease(step.control, v, hudState, status, rec.seq, ctx);
}

function roP5DispatchHudRelease(control, v, hudState, status, seq, ctx) {
  switch (control) {
    case 'menuBut': {
      hudState.closeMode = -1;
      const menu = ctx.openMenu('menubut');
      if (menu.status !== 'router-open') hudState.menuArt = 'rest';
      ctx.logEvent('hud:menubut:close');
      return { status, seq, handled: true, panel: 'menuBut', verb: 'menubut', type: 3, menu };
    }
    case 'itemBut': {
      const menu = ctx.openMenu('itembut');
      if (menu.status !== 'router-open') hudState.passArt = 'rest';
      ctx.logEvent('hud:itembut:open');
      return { status, seq, handled: true, panel: 'itemBut', verb: 'itembut', type: 3, menu };
    }
    case 'backBtn':
      ctx.runScript(v.mapBackScp);
      ctx.logEvent(`hud:backbtn:${v.mapBackScp}`);
      return { status, seq, handled: true, panel: 'backBtn', verb: 'backbtn', type: 3, script: v.mapBackScp };
    case 'talkBtn':
      ctx.runScript(v.talkEvent);
      ctx.logEvent(`hud:talkbtn:${v.talkEvent}`);
      return { status, seq, handled: true, panel: 'talkBtn', verb: 'talkbtn', type: 3, script: v.talkEvent };
    case 'passToggle':
      hudState.passOpen = Boolean(v.togglePass);
      ctx.logEvent(`hud:passtoggle:${hudState.passOpen ? 'open' : 'close'}`);
      return { status, seq, handled: true, panel: 'passToggle', verb: hudState.passOpen ? 'pass-open' : 'pass-close', type: 3 };
    case 'observeBtn':
      ctx.logNet(v.refusal);
      ctx.logEvent(v.refusal);
      return { status, seq, handled: true, panel: 'observeBtn', verb: 'observe-offline-net', refusal: v.refusal, type: 3 };
    default:
      return null;
  }
}

function roP5InitPlayHudState() {
  return {
    capturedControl: null,
    menuArt: 'rest',
    passArt: 'rest',
    backArt: 'rest',
    observeArt: 'rest',
    talkArt: 'rest',
    closeMode: -1,
    passOpen: false,
    observeActive: false,
  };
}

function roP5ResolvePopupPark(session, popupPark, extraPop, collStall, refuse) {
  if (popupPark) return;
  if (session.state().netFlag) return;
  if (extraPop.holdsCallback()) return;
  if (collStall) {
    refuse(`rop5-play-coll-gain-no-callback:${collStall.kind}:${collStall.idx} (SetSwitchCollData @0x11c52e returns before GameScript_ExtraPopCB — native parks forever)`);
    return;
  }
  refuse('rop5-play-wait-unported:popup(no-form)');
}

function roP5ResolveEffDelayPark(effState, mount, session) {
  if (!roP5EffDelayReady(effState, mount)) return;
  for (const slot of [0, 1, 2]) session.notifyEffCutEnd(slot);
  roP5ClearEffOnDelay(effState, mount);
}

function rectHit(rect, x, y) {
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

function roP5SyncChoicePress(choiceOpen, choiceState, x, y, downPoint = undefined) {
  if (!choiceOpen || !choiceState) return -1;
  const rows = getRoP5ChoiceRows(choiceState.mode);
  const idx = hitTestRoP5Choice(rows, x, y);
  if (downPoint === undefined) return idx;
  return downPoint && idx >= 0 && rectHit(rows[idx].touch, downPoint.x, downPoint.y) ? idx : -1;
}

function roP5HandleChoiceRelease(choiceState, x, y, wasDown, seq, deps) {
  const rows = getRoP5ChoiceRows(choiceState.mode);
  const idx = hitTestRoP5Choice(rows, x, y);
  if (idx < 0) return frozenPlay({ status: 'release', seq, handled: false, where: 'outside-choice' });
  if (!wasDown || !rectHit(rows[idx].touch, wasDown.x, wasDown.y)) {
    return frozenPlay({ status: 'release', seq, handled: false, where: 'choice-not-pressed-inside' });
  }
  const conf = confirmRoP5Choice(choiceState, idx, { rowVisible: roP5ChoiceRowVisible(choiceState, idx) });
  if (!conf.ok) {
    try { if (conf.sound !== undefined) deps.playUiSound(conf.sound); } catch { /* expected: headless/test host without audio element or unloaded SET_31 */ }
    return frozenPlay({ status: 'choice-denied', seq, index: idx, denied: conf.denied });
  }
  try {
    deps.answerChoice(idx);
  } catch (err) {
    return frozenPlay({ status: 'refused', seq, error: String(err?.message ?? err) });
  }
  try { deps.playUiSound(conf.sound); } catch { /* expected: headless/test host without audio element or unloaded SET_31 */ }
  return frozenPlay({ status: 'choice', seq, index: idx, branch: conf.branch });
}

function roP5HandleTalkPanelsRelease({ printForm, surface, x, y, wasDown, rec, talkPanel }) {
  if (!wasDown) return null;
  for (const panel of roP5TalkPanelsFor(printForm, surface)) {
    if (rectHit(panel.rect, x, y) && rectHit(panel.rect, wasDown.x, wasDown.y)) {
      return talkPanel(panel, rec);
    }
  }
  return null;
}

/** [p5-S12] cGameInGameEvent::SetAutoModeFrm @0x13ee50: [ev+0xc] = 30 (movs r3,#0x1e @0x13ee54). */
export const ROP5_PLAY_AUTO_FRAMES = 30;

/** Choice touch rects: the SHIPPED row panels (K-scene §7 / `ROP5_CHOICE_ROWS`).
 *  The runtime hit/paint path resolves them via `getRoP5ChoiceRows` /
 *  `placeRoP5ChoiceRows` (`fnUiAdjustAreaByAnchor` @0x199e24, anchor byte 0x74
 *  on SelectTwo 1_17.bin and SelectThree 1_18.bin). */
export const ROP5_PLAY_CHOICE_ROWS = ROP5_CHOICE_ROWS;

/** Host game-query values the native reads from LOCAL GameSwitch save bytes
 *  that a FRESH offline profile never has pending. [p5-DA] GameSwitch is the
 *  save/flag store (GetInstance @0x11becd, `InitSaveDGameData` @0x119d38,
 *  persisted with the Dg record), NOT a server feed — these are the values
 *  the fresh memsets leave in place (0 = no net op pending / no big-goal
 *  banner), labelled by their @0x119d38 init, not by any network state
 *  (L-screens U6 mislabel retracted). [p5-S07] Collection cells now live in
 *  `gameSwitch` (rebuilt at startup from the host profile's `collection_k`). */
export const ROP5_OFFLINE_NET_GUARD = 0; // [GameSwitch+0x27] title guest flag (CallBack_TitleGuestQuestQ @0x1781be writes 1); 0 on the offline login — gates SaveDataType/LoadDataType/GetFileName and op238
export const ROP5_OFFLINE_GOAL_IDX = 0; // no big-goal banner armed
export const ROP5_OFFLINE_GOAL_SHOWN = 0;

export const ROP5_COLL_SHEETS = Object.freeze([
  Object.freeze({ kind: 0, sheet: 'SET_17', stride: 16, chapter: 0x0c }),
  Object.freeze({ kind: 1, sheet: 'SET_16', stride: 28, chapter: 0x18 }),
  Object.freeze({ kind: 2, sheet: 'SET_19', stride: 20, chapter: 0x10 }),
  Object.freeze({ kind: 3, sheet: 'SET_18', stride: 20, chapter: 0x12 }),
]); // GetSwitchCollExcelDataCnt @0x11a8cc; cate @0x11c540-7a; chapter @0x11aafc-30

export function rop5CollSheets(tables) {
  // Resolved on FIRST USE, never at loop construction: tests/rop5-minigame-roll.test.js builds a loop
  // with `tables: { sheets: { SET_01: { count: 0 } } }` and must keep constructing.
  let rows = null;
  const load = () => {
    if (rows) return rows;
    rows = ROP5_COLL_SHEETS.map((d) => {
      const sh = tables?.sheets?.[d.sheet];
      if (!sh || sh.stride !== d.stride) throw new Error(`rop5 play: collection sheet ${d.sheet} missing or stride ${sh?.stride}`);
      return { sh, d, dv: new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength) };
    });
    return rows;
  };
  const at = (k, i) => {
    const r = load()[k];
    if (!r || i < 0 || i >= r.sh.count) throw new Error(`rop5 play: collection row ${k}/${i} outside ${r?.d.sheet}`);
    return r;
  };
  return Object.freeze({
    count: (k) => load()[k].sh.count,
    cate: (k, i) => { const r = at(k, i); return r.dv.getUint8(i * r.d.stride); },
    chapter: (k, i) => { const r = at(k, i); return r.dv.getInt8(i * r.d.stride + r.d.chapter); },
  });
}
/** [p5-S08] P5-C10: op83 chapter clear @0x11109a: the v5 offline server answers ClearChapter
 *  (req 0x1f @0x11113a) with RST 1, persists the host profile, and the loop resolves it same-frame. */

/**
 * [p5-Y] Port-only in-chapter position lane: format tag and the
 * `roomofprey5.*` key. The full P5-P play position (`roomofprey5.playpos/1`,
 * save.js) additionally carries the VM stack/globals/locals snapshot — the
 * session exposes no such accessor yet (handoff P5-W), so the loop records the
 * scene-head re-entry tuple {chapter, block, scvars}: the engine's own
 * continue re-enters the CURRENT scene (`LoadField` @0x14f111 reseeds from the
 * Dg record; it persists no PC — `SetNewGame` @0x14f0d9), and the scvars
 * fingerprint bounds faithful replay (a zero-var checkpoint replays exactly).
 */
export const ROP5_LOOP_POS_FORMAT = 'roomofprey5.looppos/1';
export const rop5LoopPosKey = () => `${ROP5_SAVE_NS}pos`;

/** [p5-S07] InsertItemImgSet @0x11c768: s16 [[xls+4] + id*20 + 0x10] (SET_03 ITEM). The native
 *  reads unbounded; the port refuses by name outside the sheet (shipped ids 1..115 < 181). */
export function rop5ItemImgSet(tables, id) {
  const s = tables?.sheets?.SET_03;
  if (!s || !Number.isInteger(id) || id < 0 || id >= s.count) {
    throw new Error(`rop5 play: item ${String(id)} outside SET_03 (InsertItemImgSet @0x11c768)`);
  }
  return new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength).getInt16(id * s.stride + 0x10, true);
}

/** [p5-S07] AddExtraProfileArtworkPop @0x10bb7c guards: card > 0, card < GetXlsCount(36),
 *  art = s16 SET_36[card]+0x10 (>= 0, < GetXlsCount(13)). null = the native returns with no popup
 *  and no callback. */
export function rop5ProfileArtIdx(tables, card) {
  const p = tables?.sheets?.SET_36;
  const a = tables?.sheets?.SET_13;
  if (!p || !a || !(card > 0) || card >= p.count) return null;
  const art = new DataView(p.rows.buffer, p.rows.byteOffset, p.rows.byteLength).getInt16(card * p.stride + 0x10, true);
  return art >= 0 && art < a.count ? art : null;
}

/**
 * [p5-Y] The route table, read from the shipped bytes (P5-Y node-map verdict,
 * Y-wiring.md §3). The route map's node source is PROVEN data:
 * `RouteMap::Init` CODE 0x15db98 counts set 32 (`GetXlsCount(xls,0x20)`
 * @0x15dbe0) and walks stride 0x30 rows (@0x15dbf0) — SUBCHAPTER, 30 rows
 * (L-screens §4a): kind 1 mains idx 0..15 = the 16 op83 clear nodes
 * (Q-progress §1b), kind 2 subs 16..19, kind 3 extras 20..24. The row's
 * s16@+0x18 is the value `cGameMainMenuIntro::OnSpriteEnd_CloseProc`
 * CODE 0x158928 feeds to `RunNewGame` (CODE 0x151899 `ldrsh [rec+0x18]`
 * @0x1589ae; RealRunNewGame @0x151815 stores it at [state+0x14] @0x151851 —
 * the ed.state_0x14 save lane). That is the WHOLE offline mapping: the value
 * is NOT a script block (14 of the 16 main rows hold 9,17,18,35,62,73,82,92,
 * 107,117,126,128,143,154 — absent from chunk 1's ids 1,2,10..14,20..27,200;
 * 13/23 exist only as field-item gag blocks, cmds [1,65,127,2]), and the
 * entered scene comes from `LoadState` 3×4 → `LoadField` @0x14f111 →
 * `SetLoadMapForWorldMap` @0x150e58 → `RunEventScript` @0x150ea4 firing
 * id+defOffset (@0x150f0e) — the fired id depends on the WORLD-MAP event
 * context (which map/scene the device loaded) that offline data does not
 * name. [p5-DA] That is NOT a GameSwitch read: the branch flags op216 tests
 * are local save state (see `createRoP5GameSwitch`); the settled boundary is
 * the node->scene EDGE, not the flags. VERDICT: a fully data-driven
 * node->first-scene map does NOT exist in
 * the shipped bytes; enterChapter validates the NODE against these rows
 * (rejecting an unknown node BY NAME) and still takes the caller-named,
 * corpus-proven scene BLOCK.
 */
export function rop5RouteNodes(tables) {
  const sheet = tables?.sheets?.SET_32;
  if (!sheet) fail('rop5-route-table-unavailable (SET_32 SUBCHAPTER missing from the parsed xlsx)');
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const rows = [];
  for (let r = 0; r < sheet.count; r += 1) {
    const o = r * sheet.stride;
    rows.push(Object.freeze({
      row: r,
      index: dv.getInt16(o + 0x00, true), // s16@+0 (vector position / clear key)
      kind: dv.getInt16(o + 0x02, true), // s16@+2 (1 main / 0 spacer / 2 sub / 3 extra)
      parent: dv.getInt16(o + 0x04, true), // s16@+4 (sub: MAIN-chain position)
      chapterArg: dv.getInt16(o + 0x18, true), // s16@+0x18: the START MAP — CloseProc ldrsh @0x1589ae -> RunNewGame(1,map,-1) -> [state+0x14] @0x151850 (not a block)
    }));
  }
  return Object.freeze(rows);
}

/** [p5-S12] CLEAR PROOF ONLY: the 16 op83 clear-tail heads (each block clears exactly its node). The route
 *  verifier (scripts/rop5-route-verify.mjs) and the headless ending walk cross through them with the named harness
 *  `enterChapter(node, head)`. The PLAYER never enters a head: a route tap is `crossChapter` (RunNewGame, the
 *  SET_32 +0x18 start map; see §1.4 of the S12 design). */
export const ROP5_ROUTE_HEADS = Object.freeze({
  0: 3015, 1: 8002, 2: 11114, 3: 16005, 4: 16301, 5: 30006, 6: 60350, 7: 72002,
  8: 79053, 9: 91002, 10: 105002, 11: 116002, 12: 125002, 13: 141002, 14: 153056, 15: 72007,
});
/**
 * [p5-AA] X-H2 (P5-X router mount): parse the REAL form blobs the router
 * screens need (`ROP5_ROUTER_SCREENS` — route 43, options 14, SystemMenu 13,
 * GameMenu 4, CommonPopup 8, CollectionMain 12) from the staged gameui
 * blobs. `roP5FormBlobIndex` is the engine's `CreateForm` mapping
 * (`sl = formId - 1` @0x15afcc); the blob path mirrors the title leg
 * (`blobs/gameui.png/1_<index>.bin`). A form whose bytes refuse to parse is
 * omitted (the router then refuses it BY NAME, never crashes).
 * @param {(rel: string) => Promise<Uint8Array|ArrayBuffer>} fetchBytes
 */
export async function rop5RouterForms(fetchBytes) {
  if (typeof fetchBytes !== 'function') fail('rop5RouterForms: fetchBytes required');
  const forms = {};
  // [P5-C31] form 37 (Jigsaw) and [p5-P4] form 1 (cFormInGame HUD) ride along:
  // the play loop reads their placed rects/sprites through `router.formOf(...)`.
  for (const extraId of [ROP5_HUD_FORM_ID, 37]) {
    try {
      const idx = roP5FormBlobIndex(extraId);
      const xbytes = await rop5TitleBytes(fetchBytes, `blobs/gameui.png/1_${idx}.bin`);
      const xform = parseRoP5Form(xbytes, { formIndex: idx });
      if (xform.formId === extraId) forms[extraId] = xform;
    } catch { /* omitted: host geometry falls back cleanly */ }
  }
  for (const screen of Object.keys(ROP5_ROUTER_SCREENS)) {
    const formId = ROP5_ROUTER_SCREENS[screen].formId;
    if (forms[formId]) continue;
    try {
      const bytes = await rop5TitleBytes(fetchBytes, `blobs/gameui.png/1_${roP5FormBlobIndex(formId)}.bin`);
      const form = parseRoP5Form(bytes, { formIndex: roP5FormBlobIndex(formId) });
      if (form.formId !== formId) {
        continue; // header id mismatch: omit (router refuses by name)
      }
      forms[formId] = form;
    } catch {
      // missing/unparsable form: the router's named refusal stands
    }
  }
  return forms;
}

/** Form-1 HUD (`cFormInGame`, `blobs/gameui.png/1_0.bin`) geometry loader for the play loop. */
export async function rop5HudFormGeometry(fetchBytes, surface = null) {
  if (typeof fetchBytes !== 'function') return null;
  try {
    const idx = roP5FormBlobIndex(ROP5_HUD_FORM_ID);
    const bytes = await rop5TitleBytes(fetchBytes, `blobs/gameui.png/1_${idx}.bin`);
    const form = parseRoP5Form(bytes, { formIndex: idx });
    if (form.formId !== ROP5_HUD_FORM_ID) return null;
    return Object.freeze({ form, surface: surface ? Object.freeze({ ...surface }) : null });
  } catch {
    return null;
  }
}

/**
 * [G-MG-7 audit] Form-42 dial geometry for the play loop's `dialCenter`
 * host leg, from the staged form-42 blob (`gameui.png/1_41.bin`):
 * the cusDialProc element is regOrder[1] ([this+0x88], the centre
 * OnProcess reads @0x162c32-58) and the cancel touch panel is
 * regOrder[41] ([this+0x128], shown by OnSpriteEnd @0x1625fc). The
 * dial element is centre-anchored in the authored data (x=-154 for
 * w=311, like the number containers at x=-168/-225/-272), so its
 * authored offset is taken from the 960x640 form centre; the cancel
 * panel is authored at (0,0). Returns null when the blob is missing
 * or unparsable (the loop then keeps its presentation fallback and
 * the cancel leg stays unpublished — never a throw).
 */
export async function rop5DialFormGeometry(fetchBytes, surface = null) {
  if (typeof fetchBytes !== 'function') return null;
  try {
    const bytes = await rop5TitleBytes(fetchBytes, `blobs/gameui.png/1_${roP5FormBlobIndex(42)}.bin`);
    const form = parseRoP5Form(bytes, { formIndex: roP5FormBlobIndex(42) });
    if (form.formId !== 42 || !form.regOrder[1] || !form.regOrder[41]) return null;
    const layout = roP5MinigameLayout(form, surface?.width ?? form.header.w, surface?.height ?? form.header.h);
    const dial = layout.reg[1];
    const cancel = layout.reg[41];
    if (!dial || !cancel) return null;
    return Object.freeze({
      cx: dial.x + (dial.w >> 1),
      cy: dial.y + (dial.h >> 1),
      radius: dial.w >> 1,
      cancelRect: Object.freeze({ ...cancel }),
      geometry: { form, layout, set: parseRoP5SpriteSet(await rop5TitleBytes(fetchBytes, 'blobs/sprite.png/1_459.bin'), 459) },
    });
  } catch {
    return null;
  }
}

/** Shipped op239 host: form 36 + SET_40 config + native sprite areas. */
export async function rop5LockPickFormGeometry(fetchBytes, tables, surface) {
  try {
    const bytes = await rop5TitleBytes(fetchBytes, 'blobs/gameui.png/1_35.bin');
    const form = parseRoP5Form(bytes, { formIndex: 35 });
    const cfg = tables.sheets.SET_40.rows;
    const setNo = new DataView(cfg.buffer, cfg.byteOffset, cfg.byteLength).getInt16(0x4d0, true);
    const set = parseRoP5SpriteSet(await rop5TitleBytes(fetchBytes, `blobs/sprite.png/1_${setNo}.bin`), setNo);
    return ({ row }) => {
      const sheet = tables.sheets.SET_27;
      const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
      const values = Array.from({ length: 20 }, (_, i) => view.getInt16(row * sheet.stride + i * 2, true));
      return roP5LockPickGeometry(form, set, tables, values, surface.width, surface.height);
    };
  } catch {
    return null;
  }
}

export async function rop5ScratchFormGeometry(fetchBytes, surface) {
  try {
    const form = parseRoP5Form(await rop5TitleBytes(fetchBytes, 'blobs/gameui.png/1_37.bin'), { formIndex: 37 });
    const layout = roP5MinigameLayout(form, surface.width, surface.height);
    return { origin: { x: layout.reg[1].x, y: layout.reg[1].y }, cancelRect: layout.reg[6], form, layout };
  } catch { return null; }
}

export async function rop5MinigameFormGeometry(fetchBytes, formId, surface) {
  try {
    const form = parseRoP5Form(await rop5TitleBytes(fetchBytes, `blobs/gameui.png/1_${formId - 1}.bin`), { formIndex: formId - 1 });
    return { form, layout: roP5MinigameLayout(form, surface.width, surface.height) };
  } catch { return null; }
}

/** Shipped op241 host: form 39 + SET_40 portrait cfg + SET_39 texts. */
export async function rop5MontageFormGeometry(fetchBytes, tables, surface) {
  const base = await rop5MinigameFormGeometry(fetchBytes, 39, surface);
  if (!base || base.form.regOrder.length !== 90) return null;
  try {
    const { form, layout } = base;
    const rows40 = tables.sheets.SET_40.rows; // singleton +0x94 lane
    const v40 = new DataView(rows40.buffer, rows40.byteOffset, rows40.byteLength);
    const portraitSet = v40.getUint16(0x4f8, true); // ctor @0x165b74
    const dataAt = (off, n) => Array.from({ length: n }, (_, i) => v40.getInt16(off + i * 4, true));
    const widgetSet = form.regOrder[1].tail.spriteSetId;
    const sets = {};
    for (const setNo of new Set([widgetSet, portraitSet, v40.getInt16(0x56c, true)])) {
      sets[setNo] = parseRoP5SpriteSet(await rop5TitleBytes(fetchBytes, `blobs/sprite.png/1_${setNo}.bin`), setNo);
    }
    const rows39 = tables.sheets.SET_39.rows; // singleton +0x90 lane
    const v39 = new DataView(rows39.buffer, rows39.byteOffset, rows39.byteLength);
    const text = (off) => getRoP5Text(tables, 'pool', v39.getUint32(off, true));
    // Unregistered sprite panels (frame data1 before the arrows;
    // looping data17/18 + frame data0 after the testimony dialog),
    // split by form-tree position against the registered regs.
    const backdrops = [];
    const overlays = [];
    let lastReg = -1;
    const regOf = new Map(form.regOrder.map((c, i) => [c, i]));
    const walk = (c) => {
      const reg = regOf.get(c);
      if (reg !== undefined) lastReg = Math.max(lastReg, reg);
      else if (c.kind === 3 && c.tail?.spriteSetId !== undefined) {
        const entry = Object.freeze({
          set: c.tail.spriteSetId, data: c.tail.spriteIndex, rect: layout.rects.get(c),
        });
        (lastReg < 1 ? backdrops : overlays).push(entry);
      }
      for (const ch of c.children) walk(ch);
    };
    for (const c of form.children) walk(c);
    return Object.freeze({
      form, layout, sets: Object.freeze(sets), portraitSet,
      portrait: Object.freeze({ // ctor CreateSprite lanes @0x165b64+
        face: Object.freeze(dataAt(0x4fe, 3)),
        hairBack: Object.freeze(dataAt(0x50a, 6)),
        hairFront: Object.freeze(dataAt(0x522, 6)),
        eye: Object.freeze(dataAt(0x53a, 5)),
        nose: Object.freeze(dataAt(0x54e, 4)),
        mouth: Object.freeze(dataAt(0x55e, 4)),
      }),
      change: Object.freeze({ // __ChangeMotagePart @0x1668e2
        set: v40.getInt16(0x56c, true), data: v40.getInt16(0x56e, true),
      }),
      texts: Object.freeze({
        parts: Object.freeze([0x144, 0x148, 0x14c, 0x150, 0x154].map(text)),
        cancel: text(0x158), ok: text(0x15c), testimony: text(0x160),
        acceptOk: text(0x164), acceptCancel: text(0x168), title: text(0x16c),
        body: Object.freeze([0x170, 0x174, 0x178, 0x17c, 0x180, 0x184, 0x188].map(text)),
        yes: text(0xb0), no: text(0xb4), check: text(0xb8),
      }),
      backdrops: Object.freeze(backdrops),
      overlays: Object.freeze(overlays),
    });
  } catch { return null; }
}

/**
 * Wait kinds the loop CAN drive to completion (M-play §4): `text`/`choice`
 * by tap, `printbox`/`effdelay` from mount/cut-end policy, `voice`/`network`
 * from the audio/net halves, `delay-*` by the session clock. Everything else
 * in the frozen J-vm table (`ROP5_VM_WAITS`) parks a named refusal — never a
 * silent fake-complete of a subsystem this port has not landed.
 */
export const ROP5_PLAY_RELEASED_WAITS = Object.freeze([
  'text', 'choice', 'printbox', 'effdelay', 'voice', 'network',
  'delay-frames', 'delay-ms',
  'field', 'camera', 'fadestate', 'bgeffect', 'bigoal', 'fight',
  'inq-damage', 'deadscreen', 'qte',
  // Round Q (P5-Q): the pure full-screen/banner fade motion the continuation
  // walks through (op79 map-name @0x147b18, op72-74 mono fade @0x13f198) —
  // same policy the loop already takes for `fadestate`/`bgeffect`: motion
  // advances, no player verb, no pixels claimed (Q-progress §2). Player-facing
  // forms stay refused BY NAME until their surface mounts.
  // [2차 2026-10-22] `popup` (op109-113/204, ProcShowPopup @0x13fcd6):
  // the native release IS the form leg — forms 28/29 AllTouch @0x1433d8/
  // @0x1440a2 -> ClosePopup @0x1440c8 -> OnSpriteEnd -> InitShowPopup
  // @0x13fce0 clears [ev+0xcf] @0x13fce2 — there is no form-less native
  // bypass to mirror. The loop therefore releases `popup` through the
  // mounted form only: router touch (vmVerbs `closePopup` drain) or the
  // public `dismissPopup()` verb, which runs that same ClosePopup ->
  // InitShowPopup order. Without a mounted form the named refusals at
  // the event / resolveParks stand (never a silent release).
  'popup',
  // [p5-AA] Z-H3: `obj` (op127-129) is now POLL-driven inside the session —
  // `procEvent` (@0x110344 -> @0x10d35a) is done on the null-controller /
  // AND-over-empty arm (@0x10d398; field.js `roP5ProcObjEventDone`), so the
  // loop waits the frames the poll needs and never fakes it.
  'mapname', 'mono', 'obj',
  // [p5-BA] seam-census wins: the net-CB / self-polling parks the host can
  // drive with a byte-cited verb (BA-seams.md §2). The game-over/time-up
  // POPUP FORMS and the retry-vs-quit routing are still the P5-BC handoff.
  'clue', 'switch', 'inquiry', 'retry', 'timeup', 'staff', 'focusline', 'effect',
  // [p5-CA] mount round: the flashlight (op247) releases through the field
  // model's own poll (idle at once on first activate); the cut-in / close-up
  // release on the model's self-end when the ART is in the paint cache, and
  // advance as a parked-frame with the pixels withheld-by-name when it is not
  // (the same motion-park policy BA took for focusline/effect — the art itself
  // is silent-skipped like the engine @0x192aac). The investigation screens
  // (inq-open/inq-ans) now mount through the P5-X router (BC H2) and release
  // on the player's tap drained from `router.vmVerbs()`.
  'flashlight', 'cutin', 'closeup', 'inq-open', 'inq-ans',
  // [p5-DA] op250/251 (subfield barrier): the engine's poll arm
  // @0x110480-8a calls `cSlmEngineController::ProcShowSubField` @0x10d73d,
  // whose DEFAULT arm (@0x10d8ce, mode byte +0x40 not in {1,2,3}) returns
  // 1 = DONE — a fresh slm controller (mode 0, no field mounted, K-scene
  // §8) PASSES the barrier on the first poll. Same policy as `mono`.
  'subfield',
  // [p5-DA] CC H-CC1..4: the last three form parks MOUNT and release by real
  // taps. `subs`: the state chain @0x180174 is decoded (CC §5.4 — SetQuestion
  // injects [form+0x13a] via GetSpSubsAns @0x18d82a @0x180560, the plain-ADC
  // == verdict @0x18035e-62, the 100/-10 countdown @0x1806fe); the mounted
  // form's clue tap runs the verdict and `roP5SubsTick` releases the state-10
  // wait while RETAINING form 0x22 (A-01: the next op160 re-arms it; EndSubs
  // closes it), the wrong leg gated on the POST-damage meter (A-02). [p5-S06]
  // P5-C26: the clue tap starts state 5 (10 f) -> 6 (10 f) -> 11, whose
  // CommonPopup type 1 YES/NO answers through the router (@0x12e452-58); YES
  // runs the 7/8 film (11 f), S9 AddSubsDamage(d) + the 8-poll shake gate, and
  // a meter-0 S13 fail loop waits for the AllTouch -> CloseSubs(op158 n). `insight`:
  // YES @0x17d900 word-compares both cursors
  // vs both answer columns -> SetInsightState(4) (wrong: SetSwitchEvent(625,1)),
  // then `rop5InsightTick` runs the S4..S7 sprite/candle chain and S7 fires
  // ExitInsight(d|e) @0x140e94. [p5-S06] P5-C27: op163 starts at S0 (title
  // AllTouch -> S1 intro sound 86 -> S2 select); S2's Plus 89 / Insight 90 are
  // LOCAL legs into S3, whose YES/NO confirm -> S4. `printpopup`: op71's modal
  // type-3 card closes on the release-inside AllTouch arm (@0x12e34a clears
  // [ev+0x48]) and queues `resolvePrintPopup`. Without a router each named
  // park STANDS (withholdOrRefuse) — never a silent pass.
  'subs', 'insight', 'printpopup',
  // (P5-C07) G-MG-1: `minigame-montage` (op241, form 39) mounts the
  // byte-settled controller (ui/rop5/mg-montage.js: selectors 3/6/5/4/4,
  // Yes memcmp vs 00 04 03 00 01 @0x27d9ad, 11/11/12 continuations at
  // block 131003) and releases on the player's verdict tap — never auto-won.
  'minigame-montage',
  // [G-MG-2] P5-C30: `minigame-lockpick` (op239, form 36) mounts the
  // byte-modelled controller (ui/rop5/mg-lockpick.js) from the SET_27 row
  // the op names; it releases only on the game's own outro (the fired
  // 38/39 relative script), never on a loop-invented verdict.
  'minigame-lockpick',
  // [P5-C31] `minigame-jigsow` (op240, form 37): mounted on the S01 event
  // (board = host/art seam), stepped per frame, released by the S01 verb;
  // without a board the park refuses by name.
  'minigame-jigsow',
  // [P5-C32] `minigame-scratch` (op242, form 38): the loop mounts the
  // SET_29 card (ui/rop5/mg-scratch.js), feeds it pointer records, and
  // releases on its own exit fire — never a fabricated completion.
  'minigame-scratch',
  // [p5-C33] `minigame-keypad` (op243): the form-40 controller mounts in
  // the loop (mg-keypad.js), real release-in key taps run the byte-compare
  // verdict (@0x1643b8), and the exit fade fires via the S01 verb.
  'minigame-keypad',
  // [P5-C34] `minigame-roll-number-lock` (op244): the loop mounts the
  // form-41 controller (mg-roll.js) on the S01 event and releases only
  // on its own closing draw (verdict @0x1678e8 / cancel @0x16785c).
  'minigame-roll-number-lock',
  // [G-MG-7] P5-C35: `minigame-dial-lock` (op245) mounts the form-42 controller
  // (ui/rop5/mg-dial.js) and releases on its own verdict/cancel fade-out
  // through resolveMinigameDialLock — never a free pass.
  'minigame-dial-lock',
  // [p5-S04] P5-C05 op161: the 8-frame ProcSubsDamage countdown is self-polling
  // (the loop waits it out, like `fight`); resolveSubsDamage releases a skip.
  'subs-damage',
]);
export const ROP5_PLAY_UNPORTED_WAITS = Object.freeze(
  Object.keys(ROP5_VM_WAITS).filter((w) => !ROP5_PLAY_RELEASED_WAITS.includes(w)),
);
export const ROP5_ROUTE_ENTER_GAME_VIA = 'cGameMainMenuForm::OnSpriteEnd_MainForm case 2 @0x1600aa: ChStopBgm @0x1600b2, Pop(1,-1)/Push(5,1,0) @0x1600c0/@0x1600ce, CloseUI @0x1600dc, GS+0 @0x1600ee, RunNewGame(0,-1,-1) @0x1600fc';

function playFail(what) {
  throw new Error(`rop5 play: ${what}`);
}

/**
 * [p5-S14] P5-C71: form 72 (gameui `1_71.bin`, cFormStaffroll) touch panels at the
 * live surface, as cflUiForm::Construct anchors them (SetSize -> OnResize(2) @0x19c784 ->
 * fnUiAdjustAreaByAnchor2 @0x19ca00; tests/rop5-play.test.js pins this to
 * roP5AnchoredLayout over the staged blob): reg 5 AllTouch (anchor 0: the authored
 * 0,0,960,640) and reg 6 TouchSkip (anchor 0x88: the bottom-right 116x48).
 */
export function rop5StaffFormRects(surfW, surfH) {
  return Object.freeze({
    allTouch: Object.freeze({ x: 0, y: 0, w: 960, h: 640 }),
    touchSkip: Object.freeze({ x: surfW - 116, y: surfH - 48, w: 116, h: 48 }),
  });
}

function frozenPlay(value) {
  if (value && typeof value === 'object' && Object.isFrozen(value)) return value;
  if (Array.isArray(value)) return Object.freeze(value.map(frozenPlay));
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) value[key] = frozenPlay(value[key]);
    return Object.freeze(value);
  }
  return value;
}

/** SET_40@0x3d0 (set 463) / SET_40@0x44e (action 57) for PlayDirection_ChapterClear (__ChangeState(4) @0x15ca7a). */
function rop5ChapterClearArtCfg(tables) {
  const rows = tables?.sheets?.SET_40?.rows;
  if (rows && rows.byteLength >= 0x450) {
    const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    const setNo = dv.getInt16(0x3d0, true);
    const dataIdx = dv.getInt16(0x44e, true);
    if (setNo > 0 && dataIdx >= 0) return { setNo, dataIdx };
  }
  return { setNo: 463, dataIdx: 57 };
}

function rop5ChapterClearFx(dir, surface) {
  if (!dir || !dir.active) return [];
  return [Object.freeze({
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'chapter-clear-direction',
    x: surface.width >> 1,
    y: surface.height >> 1,
    sprite: Object.freeze({ setNo: dir.setNo, dataIdx: dir.dataIdx, cutIdx: dir.cutIdx }),
  })];
}

function rop5StepChapterClear(dir, mount, eventLog) {
  if (!dir || !dir.active) return;
  const liveCuts = mount?.cutData(dir.setNo, dir.dataIdx)?.cuts?.length;
  if (Number.isInteger(liveCuts) && liveCuts > 0) dir.totalCuts = liveCuts;
  dir.frames += 1;
  dir.cutIdx += 1;
  if (dir.cutIdx >= dir.totalCuts) {
    dir.active = false;
    eventLog.push(`chapter-clear-direction:done:${dir.frames}`);
  }
}

/**
 * Build the play-loop controller over a booted `boot` (needs
 * `boot.script.streams`, kept by `rop5DecodeScript`) and the title host's
 * `audio` executor (P5-M methods `playAudioEvent/tickSound/snapshot/
 * setOption/playBgmFromSaved` — the one shared sound engine).
 *
 * @param {object} opts `boot`, `tables`, `audio`, `surface`
 *   ({width,height} live px), optional `measure` ((bytes,pos,len)->px; the
 *   default floors ctx2d.measureText like `GetCharWidth` adv>>6), `storage`
 *   (localStorage-like), `now` (ms clock), `rng` (session dice),
 *   `onState` (publish hook), `router` ([p5-AA] X-H2/X-H4: the P5-X
 *   `createRoP5FormRouter` instance — the CommonPopup form that releases the
 *   VM `popup` park by real tap, and the GameMenu the corner panels open),
 *   `art` ([p5-AA] Z-H1/Z-H2: {loadSetBytes(set)->Promise<bytes>,
 *   loadImage(set,img)->Promise<{w,h,rgba}>, createDrawable?}) — sprite sets
 *   and images load asynchronously into the paint cache; a missing art byte
 *   silently skips like the engine (`cGameSprite::Draw` @0x192aac), never
 *   throws out of the frame.
 */
function rop5ReadGoalRow(tables, idx, policy) {
  const sheet = tables?.sheets?.SET_08;
  const enforceBounds = applyRoP5Patch(policy, 'ROP5-B22', 'vm.getGoalRowBounds', { idx });
  if (!sheet || !Number.isInteger(idx) || idx < 0) {
    return { withinRange: false, active: 1, startShown: -1 };
  }
  if (idx >= sheet.count) {
    if (!enforceBounds && idx === sheet.count) return { withinRange: true, active: 0, startShown: -1 };
    return { withinRange: false, active: 1, startShown: -1 };
  }
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const rowOff = idx * sheet.stride;
  return {
    withinRange: true,
    active: dv.getInt16(rowOff + 4, true),
    startShown: dv.getInt16(rowOff + 10, true),
  };
}

function rop5ObjEventPatch(e, visible) {
  if (e.name !== 'SetChangeObjMot' || e.op === 128) return { visible };
  const motion = e.op === 129 ? e.args?.[2] : e.args?.[1];
  const fade = e.op === 129 ? e.args?.[3] : e.args?.[2];
  return {
    visible,
    ...(motion !== undefined ? { motion } : {}),
    ...(fade !== undefined ? { fade } : {}),
  };
}

function rop5StepDialPointer(machine, pointer) {
  if (pointer.cancel) return cancelRoP5DialLock(machine).state;
  if (pointer.up && machine.dragging) return releaseRoP5DialLock(machine).state;
  if (pointer.down) return pressRoP5DialLock(machine, pointer.down[0], pointer.down[1]).state;
  if (pointer.move) return moveRoP5DialLock(machine, pointer.move[0], pointer.move[1]).state;
  return machine;
}

function rop5EmitScratchFxSounds(fx, audio, eventLog, verbTag) {
  for (const f of fx) {
    if (f.type !== 'sound') continue;
    eventLog.push(`scratch:sound${f.id}`);
    try { audio.playUiSound?.(f.id); } catch { /* expected: sound is best-effort */ }
  }
  if (verbTag && fx.length > 0) eventLog.push(verbTag);
}

function rop5DrainScratchPointerQueue(scratchGame, recs, audio, eventLog) {
  for (let i = 0; i < recs.length; i += 1) {
    const rec = recs[i];
    handleRoP5ScratchPointer(scratchGame, rec);
    if (i < recs.length - 1 && rec.phase === 'move') {
      rop5EmitScratchFxSounds(sampleRoP5ScratchHeld(scratchGame), audio, eventLog, null);
    }
  }
}

export function createRoP5PlayLoop(opts = {}) {
  const playPatchPolicy = arguments[0]?.patchPolicy ?? null;
  const {
    boot, tables, audio, surface,
    measure = null,
    storage = null,
    now = () => Date.now(),
    rng = null,
    onState = () => {},
    router = null,
    art = null,
    // [G-MG-2] P5-C30: host-published LockPick art geometry (sprite frame
    // boxes + element homes the native reads through the [0x88]/[0xf4]
    // element vtables — see mg-lockpick.js). Absent, the controller
    // mounts with named refusals and no verdict can be guessed; the
    // SET_27 row itself always comes from the parsed tables.
    lockpickGeometry = null,
    // [P5-C32] host art for the form-38 scratch card: the fore image sizes
    // (native reads w/h from the image data @0x167ffe) and the cancel
    // button rect (form element geometry). Either may be a function of
    // the `scratch-start` event. Absent sizes, the card mounts but can
    // never reveal (the surface names `rop5-scratch-art-unsettled`) —
    // never an invented size.
    scratchForeSizes = null,
    scratchCancelRect = null,
    // [P5-C32] live Proc-panel origin for the scratch card (the authored
    // form record is centre-relative; the host that knows the runtime
    // layout supplies it). Default (0,0) — never an invented centre.
    scratchOrigin = null,
    scratchGeometry = null,
    rollGeometry = null,
    keypadGeometry = null,
    montageGeometry = null,
    // [G-MG-7] the dial's centre/radius are form-42 element data (the
    // cusDialProc rect); a host with the form art mounted publishes
    // {cx, cy, radius} (optionally cancelRect {x,y,w,h}) here. Absent,
    // the loop publishes the surface centre as presentation geometry —
    // the verdict (sector -> number -> memcmp) never depends on it.
    dialCenter = null,
    // [p5-GA] FB H2: the staged map-edge table (`createRoP5MapEdgeTable`,
    // render/rop5/field.js) — the node->scene edge LoadField @0x14f144 reads as
    // `[mapRec+0x58]` (u32@0x1c of the staged slm field record). A host that has
    // staged the slm records passes it so `enterChapter` arms the band the live
    // crossing arms; absent, enterChapter keeps the caller-named-head contract
    // (no invented offset).
    mapEdge = null,
    // [p5-HA] GB: an optional host field-record loader. `loadField(map)->bytes|
    // Promise<bytes>` supplies the staged `slm.png/1_<slot>.bin` the map number
    // names (the slm index is identity 0..197). When ABSENT (the offline census +
    // route verifier + any dialogue-only host) NO field is mounted: the scene
    // view stays `slm:false`/`field:null` byte-for-byte as before. When present,
    // a real room paints and the camera/shake/field/obj events drive the P5-GB
    // reducers. Never invented here — the bytes come from the host.
    loadField = null,
    // [P5-C31] the form-37 Jigsaw board rect (the native memcpy source is the
    // mounted sprite's +0x1c rect @0x163bbc — an ART value, never an op
    // operand): a host with the puzzle art mounted publishes it here (a rect
    // or `(event) => rect`); absent, the art mount's image size answers, and
    // absent both the park refuses by name (never an invented board).
    jigsowBoard = null,
    hudForm = null,
    onSaveFailure = null,
  } = opts;
  if (!boot?.script?.streams) playFail('boot.script.streams required (rop5DecodeScript keeps the decompressed streams for the VM)');
  if (!(boot.script.streams instanceof Map) || !boot.script.streams.get(1)) playFail('script chunk 1 (range table + boot blocks) missing from the stream map');
  if (!tables?.sheets?.SET_01) playFail('parsed xlsx tables required (SOUND rows bound every played id)');
  // [p5-S10 mfix] A-02: the router resolves the form-59 confirm strings (SET_39 rows 109/44/45) from these tables.
  if (router && typeof router.bindTables === 'function') router.bindTables(tables);
  if (!audio || typeof audio.playAudioEvent !== 'function' || typeof audio.tickSound !== 'function'
    || typeof audio.snapshot !== 'function') {
    playFail('the title-host audio executor (P5-M methods) is required — script actions execute through it, never silently');
  }
  if (!surface || !Number.isInteger(surface.width) || !Number.isInteger(surface.height)
    || surface.width <= 0 || surface.height <= 0) {
    playFail('live surface {width,height} required (never a baked size — flSetup CODE 0x1bb898)');
  }
  const ctx2d = typeof boot.ctx2dOf === 'function' ? boot.ctx2dOf() : null;
  // Mount the LIVE surface so `getRoP5ChoiceRows` answers in native anchored space
  // (`fnUiAdjustAreaByAnchor` @0x199e24, anchor byte 0x74 on SelectTwo 1_17.bin /
  // SelectThree 1_18.bin via `placeRoP5ChoiceRows`).
  setRoP5ChoiceSurface(surface.width, surface.height);
  const slotFonts = rop5PlaySlotFonts(surface);
  const measureBytes = makeRoP5ByteMeasure(ctx2d, slotFonts.slot0, measure, playFail);
  const staffMeasure = makeRoP5ByteMeasure(ctx2d, slotFonts.slot1, measure, playFail);
  const staffRowHeight = (bytes, wrapW) => lineHeightRoP5(
    slotFonts.slot1.height,
    slotFonts.slot1.lineHeight,
    layoutRoP5Dialogue(bytes, { maxWidth: wrapW, measure: staffMeasure }).lines.length,
  );

  // ---- engine-mirrored play state ----
  let session = null;
  let phase = 'menu'; // menu | scene | done | refused
  // [p5-S11] the top of the cEnvironmentWorld stack: 'title' (cGameMainMenuState with the intro, the port's boot mount),
  // 'ingame' (cGameInGameState, Push(5)), 'mainmenu' (cGameMainMenuState with the route map, Push(3)).
  let world = 'title';
  const worldLog = []; // {world, via} per explicit world switch (enterInGame / enterMainMenu)
  let refusal = null;
  let pump = 'idle';
  let lastBlock = null;
  let finishedBlock = null;
  let loadingGuard = 0; // [guard+0x27] model: op119 wraps the save in loading-view show/hide (J-vm §5)
  // [p5-EA] defOffset/defLocked are NOT mirrored here anymore — the session
  // (cGameInGameState+0x20/+0x24, `defOffsetState()`) is the single source the
  // RunEventScript fire path reads, so a resumed / band-seeded offset is seen.
  let print = null; // mounted line: {bytes, text, speaker, voice, layout, box, maxLines, anchor, align, tw}
  let printWindow = 0; // [ev+0x3f] analog (op69 show)
  let selectDraft = null; // op102/103/104 accumulation
  let choiceState = null; // mounted `createRoP5Choice` state (dialogue.js)
  let choiceOpen = false; let choicePressedIdx = -1; let rollCancelDown = false; let requestedFieldMap = null; let enterIntroPending = null;
  let effState = roP5CreateEffState();
  let monoState = null;
  let mapNameState = null;
  let bgEffect = createRoP5BgEffectState();
  let screenFx = roP5CreateScreenFx();
  let talkCharAnims = [null, null, null, null, null];
  // [p5-AA] X-H4: the VM `popup` park while the router form is up
  // ({kind, op, id}); the answer/dismiss release mirrors @0x13fce2.
  let popupPark = null;
  let collStall = null;
  // [p5-DA] CC H-CC2: op71's modal type-3 card is armed ([ev+0x48]=1
  // @0x13f10e) while its form stands; the release-inside AllTouch arm
  // @0x12e34a clears the byte (verb `resolvePrintPopup`, vm.js:107).
  let printPark = false;
  // [p5-DA] plan B: op158's intro payload (idx/text/n + the SET_25/24
  // columns), mounted at op160 (see the `subs-question` arm).
  let subsIntro = null;
  let routerLogAt = 0;
  // [p5-CA] BB-cutin H-A: the mounted cut-in / close-up models (render/rop5/
  // cutin.js). Null when nothing is on screen; the scene plan consumes them as
  // `view.cutin`/`view.closeup` and the loop steps them after paint (draw-then-
  // tick). The close-up ART stays up until a hide op201 even after the THREAD
  // releases (roP5CloseupDone is the thread release, ProcCloseup @0x141e19).
  let cutin = null;
  let closeup = null;
  let closeupPark = false; // true while the op201 close-up THREAD is parked
  // [p5-S14] P5-C70 F-05: the four fight gauge sprites [ev+0x148+4i] (SetFightSpr @0x140964,
  // {setNo, anim} | null); freed by ExitFight -> InitFight -> FreeFightSpr @0x140a3c.
  let fightSpr = [null, null, null, null];
  // [p5-S14] P5-C70 F-02/F-03/F-04: the op186 dead screen (render/rop5/minigame.js model of
  // [ev+0x215..0x232] + the slot sprites [ev+0x224+4i]); it outlives the park (state 3 holds).
  let deadScreen = null;
  // [p5-S14] P5-C71: the op196 staff roll (render/rop5/staff.js) and form 72's captured panel.
  let staff = null;
  let staffCapture = null; // 'all' (AllTouch, reg 5) | 'skip' (TouchSkip, reg 6) | null
  // [p5-S14] the event Render stage ops of the last drawn frame (dead / fight / staff).
  let lastRenderPaint = { dead: [], fight: [], staff: null };
  // [p5-S13] P5-C48/C49/C50: the native QTE singleton (render/rop5/qte-engine.js).
  // It outlives the script session like `Singleton<GameQuickTimeEvent>` (ctor
  // @0x11db18): the VM activates it inside the op case (gs.qteActivate), the
  // op140-146 waiter poll IS its Update (gs.procQte, @0x11035e), and the
  // in-game Draw stage (@0x15168a) paints and ticks it once per frame.
  const qteEngine = createRoP5QteEngine({ art: roP5QteArtTables(tables), patchPolicy: playPatchPolicy });
  // cflInputSingleTouchParser (vtable @0x2af638): every touch record lands here
  // in arrival order; frame() unlocks it after the Draw stage (@0x1b8830).
  const touchParser = createRoP5TouchParser({ patchPolicy: playPatchPolicy });
  let lastQteOps = []; // the 'qte' stage ops of the last Draw
  // [P5-C31] the mounted form-37 Jigsaw controller (ui/rop5/mg-jigsow.js);
  // exists only while the `minigame-jigsow` park holds and releases through
  // `session.resolveMinigameJigsow(fired)` on its SetDead frame.
  let jigsow = null; let jigsowPending = null; let jigsowGeom = null;
  let jigsowTouch = { down: null, up: false, point: null, held: false };
  let minigameMounted = null; let minigamePress = null; let minigameRefusal = null;
  let montage = null;
  let lockpickGame = null; let lockpickTouch = null;
  let scratchGame = null; let scratchPointer = []; let scratchRefusal = null;
  let keypadMachine = null; let keypadQueue = [];
  let rollCtl = null; let rollDrag = null;
  let dialMachine = null; let dialSoundsPlayed = 0; let dialCancelRect = null;
  let dialPointer = { down: null, move: null, up: false, cancel: false };
  // [p5-FA] the route-tap crossing outcome for the frame (surfaced to the host):
  // `cross:<node>` when a real tap entered a chapter, `pending:<via>` when the
  // tap reached the crossing but the node capture is the P5-FC handoff.
  let routeEvent = null;
  // [p5-CA] F-BD5: kinds the loop publishes but has NO mounted surface for (the
  // slm camera / bg layer / goal banner are not drawn in a dialogue scene).
  // Named, never silently discarded — see applyEvent.
  let withheld = [];
  // [p5-HE] HB-H1: the render lane owns the art cache (`render/rop5/mount.js`),
  // so the boot MOUNTS it instead of running its own private set/image maps.
  // `art` is the host's transport adapter ({loadSetBytes, loadImage?,
  // createDrawable?}) — app.js's `rop5Art` or the census's staged reader (which
  // is itself a mount, per HB-H2); `createRoP5ArtMount` carries those three
  // transports and answers the whole contract boot used to hand-roll:
  //   mount.parsed(set)        undefined|parsed (boot's old artSets.get tri-state)
  //   mount.cutData(set, i)    the anim walker's sprite record (old artCutData)
  //   mount.assets.imageAt      raw IMAGE set (the bug: this was () => null)
  //   mount.assets.spriteSet/Image/Size  (old artRequestSet/artDrawable/artSize)
  // A missing/failed/pending byte renders EMPTY / null — the same silent skip
  // @0x192aac — and a SYNC transport resolves IN the call (the census). It never
  // throws out of the frame loop.
  const mount = art && typeof art.loadSetBytes === 'function' ? createRoP5ArtMount(art) : null;
  rop5WarmPlayMount(mount);
  const ART_NONE = { spriteDatas: [], frames: [], header: {} }; // silent skip (no-art painter)
  let downPoint = null;
  let chapter = null; // REQUIRED for checkpoints (the device sets it at chapter boot, RealRunNewGame arg @0x151851)
  let introChapter = ROP5_BOOT_INTRO_CHAPTER;
  // [p5-HA] GB: the live field view (createRoP5FieldView) + its async request
  // state, mounted ONLY when a `loadField` host adapter is supplied. `null` =
  // no room (dialogue scene / offline census) -> the view keeps slm:false.
  let fieldView = null;
  let fieldMap = null; // [p5-S12] the map number of fieldView ([field+0x54], CreateField strh @0x10ccf6)
  let lastFieldTouch = null; // [p5-S12] SetTouchEventMouseMot(state, mot, x, y) @0x194cc8 — published once
  const autoObjState = {};
  let fieldCursor = createRoP5CursorState();
  const fieldTouchLog = boundedLogArray(); // [p5-S12] status().fieldTouches
  let autoMode = false; // [p5-S12] [ev+0xa] (SetAutoMode @0x13ee5c)
  let autoFrm = 0; // [p5-S12] [ev+0xc] (SetAutoModeFrm @0x13ee50 / isAutoModeEndFrm @0x13edc0)
  let autoSprMotion = 3; // [p5-S12 mfix A-03] [ev+0x10] sprite motion (SetAutoModeSpr @0x13ed68; 3 = no sprite)
  const backlogRequests = boundedLogArray(); // [p5-S12] ShowForm<cGameInBackLogMenu>(9) requests for G-BL (P5-C58)
  let backlog = null; // [G-BL] P5-C58 the live form-9 model: ShowForm<cGameInBackLogMenu>(9) @0x145d68 .. SetDead(1) @0x13d206
  let backlogMeasure = { session: null, cache: null }; // [G-BL] per-session measured records ([rec+8]/[rec+9] @0x13d7b8-c4)
  const fieldSets = new BoundedAssetCache({ maxBytes: 16 * 1024 * 1024 }); // mapNo -> parsed bytes (undefined = pending)
  const fieldLog = boundedLogArray();
  const clearLog = boundedLogArray(); // [p5-S08] one record per clear leg -> status().clears (§2.4h; never netLog/eventLog: §3.4)
  // settled @0x119d38/@0x11a038/@0x11a054). Host state with the engine's
  // singleton lifetime: it OUTLIVES the script session (`newSession` re-creates
  // the interpreter, never the flags), is written by op205, read by op216/220/
  // 221, and rides the save through the native D-payload `m2` lane
  // (GS+0x32, 1251 B memcpy @0x18a1fa) + the port position lane.
  const gameSwitch = createRoP5GameSwitch({ collSheets: rop5CollSheets(tables), isSmallUi: () => isRoP5SmallUi(surface.width, surface.height), patchPolicy: playPatchPolicy });
  // [p5-S07] P5-C23: gClItem @0x2b6a88 (GetInstance @0x11c9c8 -> InitValue). A play loop is a
  // started game: InitEandDGameData @0x18ab1e has already run InitInventorySlot.
  const item = createRoP5Item({ imgSetOf: (id) => rop5ItemImgSet(tables, id), patchPolicy: playPatchPolicy });
  item.initValue();
  item.initInventorySlot();
  const eventLog = boundedLogArray();
  const audioLog = boundedLogArray();
  const saveLog = boundedLogArray();
  const netLog = boundedLogArray();
  // [p5-S08] Live mirrors of K save-lane bytes with no reachable native writer (k0/k3);
  // k2 (ProfileNewRead, cGameProfileMenu dtor @0x16d85e) and k10 (SwitchSelectBef,
  // RunSelectEvent @0x14054a) now live directly on `gameSwitch`.
  const freshKPass = () => ({ k0: 0, k3: [0, 0] }); // InitSaveKGameData @0x119e5c
  let kPass = freshKPass();
  // [p5-S09] P5-C09: carried EandD pass-through image for tables without a live port writer (S09 §1.1, §1.5),
  // plus the pending VM lane snapshot (applied on the next session creation when restoreSave runs before startBlock).
  let dPass = createRoP5EandDPass();
  let pendingVmLanes = null;
  let mapLoad = null; // [p5-S09] SetGameState(3|4) -> LoadState -> LoadField, awaiting Run's RunMapFirstExec
  const loadLog = boundedLogArray(); // [p5-S09] status().loads — never netLog/eventLog on a success path (census, §3.3)
  let chapterClearDirection = null; // PlayDirection_ChapterClear @0x15ff20 -> @0x15cd0a -> __ChangeState(4) @0x15ca7a
  let dcompareCmp = new Array(26).fill(0); // GS+4 SaveDfg bits: only the dead SaveSfBFile path @0x18ad00 writes them
  let mainMenuClearEffect = 0; // GS+3 (SetMainMenuClearEffect @0x119f90, GetMainMenuClearEffect @0x119fb0)
  let agreementsVersion = 0; // GS+0x2c1c4 (InitUserAgreementsVer @0x119f55; provision popup = S25)
  let endingReplay = false; // [cGameInGameState+0x2f]: only RunEnding @0x1517f0 sets it (EXTRA ending replay, S24)
  const guestFlag = () => ROP5_OFFLINE_NET_GUARD; // [GameSwitch+0x27]: the title guest flag, 0 on the v5 offline login
  let clearReturnBoast = false; // GameSwitch+0x2c1c8 (op83 @0x11118e; cGameMainMenuState::Initialize @0x1603b0)
  let boastPending = false; // [2차] BoastingMenu form 67 up (CreateForm @0x1236b8); route opens on dismissBoast
  let lastSaveFailure = null; // P5-C11: the last failed write (status) ...
  let pendingSaveFailure = null; // ... and its one-shot frame publish (the player notice A02 renders)
  let unconsumedSaveFailure = null; // P5-C11: held for the player notice until consumed by the host UI
  const invalidatedPosChapters = new Set(); // P5-C10: chapters whose Dg was deleted in this loop (even if pos tombstone failed)
  let sfaCache = null; // {raw, bytes}: the exact SfA envelope string this loop last read or wrote
  // [p5-S07] P5-C52: the v5 offline server state (bridge MODERNCITY_OFFLINE_STATE_V1) + the guest
  // ServerData mirror seeded from it (the login reply equivalent).
  const hostProfile = loadRoP5HostProfile(storage);
  if (hostProfile.refusal) netLog.push(`host-profile:${hostProfile.refusal}`);
  const serverData = createRoP5ServerData(hostProfile, { patchPolicy: playPatchPolicy });
  function noteSaveFailure(f) {
    lastSaveFailure = Object.freeze({ ...f, at: now() });
    pendingSaveFailure = lastSaveFailure;
    unconsumedSaveFailure = lastSaveFailure;
    if (typeof onSaveFailure === 'function') onSaveFailure(lastSaveFailure);
  }
  function takeSaveFailure() { const f = pendingSaveFailure; pendingSaveFailure = null; return f; }
  function consumeSaveFailure() { const f = unconsumedSaveFailure; unconsumedSaveFailure = null; return f; }
  const persistHost = (via = 'host') => {
    if (!storage || typeof storage.setItem !== 'function') return null;
    const r = rop5StorageSet(storage, ROP5_HOST_PROFILE_KEY, JSON.stringify(hostProfile.toJSON()));
    if (!r.ok) {
      netLog.push(`host-profile-write-refused:${r.reason.slice(0, 60)}`);
      noteSaveFailure({ via, saveType: null, keys: [r.key], reason: r.reason });
    }
    return r;
  };
  const uploadExtras = (via) => { // GetExtra 0x42 (bridge @0x20ca80)
    const pairs = serverData.drainExtraDataList();
    if (pairs.length) { hostProfile.mergeExtras(pairs); persistHost(); netLog.push(`offline-upload:extra:${pairs.length}:${via}`); }
  };
  const uploadCollection = (via) => { // GetCollection 0x40 (bridge @0x20c7a8)
    const pairs = serverData.drainCollDataList();
    if (pairs.length) { hostProfile.mergeCollection(pairs); persistHost(); netLog.push(`offline-upload:coll:${pairs.length}:${via}`); }
  };
  const extraPop = createRoP5ExtraPop({
    netGuard: () => loadingGuard, // [GS+0x27]
    patchPolicy: playPatchPolicy,
    onNet: (req, front) => {
      if (req === 0x42) {
        if (hostProfile.addExtra(front.kind, front.idx)) persistHost();
        netLog.push(`extrapop-net:0x42:${front.kind}:${front.idx}`);
      } else {
        uploadCollection('extrapop');
      }
    },
    onExtraSet: (kind, idx) => { // SetSwitchExtra(2, idx, 1, b1=0, b2=0) @0x11bffc
      if (gameSwitch.getSwitchExtra(kind, idx) > 0) return; // dup -> early return (cb 0)
      gameSwitch.setSwitchExtra(kind, idx, 1);
      if (loadingGuard === 0) serverData.addExtraDataList(kind, idx); // AddExtraDataList @0x11c0e8 (guard @0x121158)
      // CheckGettableExtraTaskForExtra @0x11c2d4 cascade: S24 hand-off
    },
  });
  // [p5-S07] GameScript_ExtraPopCB @0x10fc34 (strb 1,[eng+0x36d]) is the one callback every S07 popup
  // source installs: op258 type 3 (@0x10fd7e) and the 100% collection leg (@0x11c654). The slot is single
  // (last wins), so they all pass this same function. `presentHold` marks the only network wait the popup
  // owns: op258's, whose 0x4c reply arm (@0x10fd5e) hands [0x36d] to the popup instead of re-arming it.
  let presentHold = false;
  const extraPopCB = () => { presentHold = false; session.resolveNet(); };
  // [p5-S07] CollectionList + ExtraList replies (OnHttpSuccess @0x187bfe / @0x187cc8 ->
  // SetCollSwitchServerToClient @0x11c684 / SetExtraSwitchServerToClient @0x11c454 per pair).
  // Idempotent; S08 re-runs it after restoring the K newread bits (k6).
  const hydrateCollection = () => {
    for (let k = 0; k < 4; k += 1) for (const idx of hostProfile.data.collection[k]) gameSwitch.setCollSwitchServerToClient(k, idx, 1);
    for (let k = 0; k < 4; k += 1) for (const idx of hostProfile.data.extra[k]) gameSwitch.setExtraSwitchServerToClient(k, idx, 1);
  };
  // [p5-S08] cGameManager::LoadSaveFileForGameEnter @0x109fd4 (Title_NetCB @0x178d2c): LoadDataType(2) options, (5)
  // DCompare, (3) K -- BEFORE the main-menu CollectionList/ExtraList replies, so the K newread bits (k6, k1) are live
  // when hydrateCollection computes newRead ? 1 : 2 (@0x11c684 / @0x11c454).
  const bootLoadNote = loadSaveFileForGameEnter();
  if (bootLoadNote) netLog.push(`boot-load:${bootLoadNote}`);
  hydrateCollection();
  let frames = 0;
  let lastVerdict = null;
  // [p5-S04] P5-C05: the last DrawClue record (session.drawClue() in the Draw
  // stage). Published as `view.clue`/`published.clue`; null when the stage was
  // skipped so the painter drops the strip.
  let lastCluePaint = null;
  // [p5-S03-mfix] NotifySuspend/Resume act at their own clocks, even when
  // the browser produces no hidden frames. _cusAfterDraw resumes once per
  // constructed InGame form ([form+0x240] @0x14aca8), never every frame.
  let timerSuspended = false;
  let timerFormDrawn = -1;
  let timerMenuReturnMode = null;
  // [p5-S10] P5-C14: the in-game menu chain (LoadState 5/7/8 + the option/confirm forms they open). The chain starts from an
  // empty router stack (a corner panel opens only then) and the native hops keep one of these mounted until the last close.
  const ROP5_INGAME_MENU_SCREENS = new Set(['gameMenu', 'menu', 'options', 'collection', 'confirm']);
  const inGameMenuUp = () => (router?.stackOf?.() ?? []).some((f) => ROP5_INGAME_MENU_SCREENS.has(f.screen));
  const suspendTimers = () => {
    if (timerSuspended) return;
    session?.pauseAllTimers(true, now());
    timerSuspended = true;
  };
  const resumeTimers = () => {
    if (!timerSuspended) return;
    session?.resumeAllTimers(now());
    timerSuspended = false;
  };
  boot.bindGameLifecycle?.({ suspend: suspendTimers, resume: resumeTimers });
  boot.bindIntroHost?.({ startUp: () => introStartUp(), closeProc: (rec) => introCloseProc(rec) });

  // Host game-query seam (Q-progress §3). Only three reads are held as REAL
  // state the loop genuinely owns; the rest are either a documented offline
  // invariant for a fresh profile, a state the port deliberately does not
  // persist (published as an event instead), or left to the session's named
  // `unknown-game-query:<name>` throw (bytes the scripts never carry —
  // L-screens U6). Nothing here is a guessed player-facing value.
  // [p5-DA] The four GameSwitch arms are NO LONGER in the "unanswerable"
  // class: the flag store is local save state (GameSwitch singleton,
  // InitSaveDGameData @0x119d38, persisted by the m2 memcpy @0x18a1fa) and
  // the loop owns a faithful model. [p5-S07] P5-C23: the Item singleton
  // `gClItem` @0x2b6a88 (GOT slot 0x2b491c) backs `isHaveItemIdx`,
  // `insertItem`, `removeItemIdx`, `useSpecificItem`, `checkCursor`,
  // `getSelectPrecheck`, `isItemCursorState` and `getItemCursor` (fresh
  // precheck `{a:0xffff, b:-1}` from InitValue @0x11c9ae).
  const gameState = {
    // [p5-S13] the QTE singleton hooks (render/rop5/qte-engine.js):
    procQte: () => qteProc(), // ProcQTE @0x140010 -> Update @0x11dedc: 1 done / 0 busy (the poll result)
    qteActivate: (op, args) => roP5QteActivate(qteEngine, op, args, { w: surface.width, h: surface.height }),
    qteActive: () => qteEngine.state !== -1, // [qte+0x10] != -1 (IsTimerOnState @0x150068)
    exitQte: () => roP5QteExit(qteEngine), // ExitQTE from DrawTimer @0x1515be / ProcTimer2 @0x15107e
    // --- real reads ---
    getLoadingGuard: () => loadingGuard, // [guard+0x27] model (op119/121 wrap)
    getGoalRow: (idx) => rop5ReadGoalRow(tables, idx, playPatchPolicy),
    getSwitchClearChapter: (ch) => serverData.getSwitchClearChapter(ch), // op217 @0x112e80 -> ServerData @0x11ff18
    // [p5-DA] GameSwitch::GetMainCharacter @0x11a800 = `ldrsb r0,[this,#0x26]`
    // (paired SetMainCharacter s8 @0x11a7fa, written by op203 @0x112c1c).
    // InitSaveDGameData seeds +0x26 = 0xff (@0x119d68 `strb r3,[r0,#0x26]`
    // with r3 = 0xffff) -> FRESH s8 is -1; op203 (26 closure instances) moves
    // it like the device. Never a stub 0.
    getMainCharacter: () => gameSwitch.getMainCharacter(),
    setMainCharacter: (v) => gameSwitch.setMainCharacter(v),
    // ---- [p5-DA] the GameSwitch flag store (byte model above): op205 writes
    // through setSwitchEvent, op216/220/221 read through getSwitchEvent ----
    getSwitchEvent: (id) => gameSwitch.getSwitchEvent(id), // @0x11a054 -> @0x119bd8
    setSwitchEvent: (id, val) => gameSwitch.setSwitchEvent(id, val), // @0x11a038 -> @0x119c04
    // [p5-HA] GD-H3 (the fifth GameSwitch-vs-ServerData stop): op223/226 read
    // `GameSwitch::GetSwitchExtra` @0x11ae6d (verified: kind 0..3, idx 0..199,
    // else -1 @0x11ae8c), op117/118/209/210 write `SetSwitchExtra` @0x11bffc —
    // a LOCAL table (@+0x259cc, 4 x 0x3fc, ending exactly where the collection
    // bits begin @+0x269bc, same 0x2c1d0 GameSwitch alloc @0x11becd). The read
    // previously hit the throwing default and named block 159005's walk
    // `unknown-game-query:getSwitchExtra`; the store answers it offline.
    getSwitchExtra: (kind, idx) => gameSwitch.getSwitchExtra(kind, idx),
    setSwitchExtra: (kind, idx, value) => {
      const prev = gameSwitch.getSwitchExtra(kind, idx);
      const ok = gameSwitch.setSwitchExtra(kind, idx, value);
      if (ok && prev === 0 && value > 0 && loadingGuard === 0) {
        serverData.addExtraDataList(kind, idx);
        if (hostProfile.addExtra(kind, idx)) persistHost('switch-extra');
        if (kind > 0) {
          extraPop.add(kind, idx, extraPopCB);
          try { audio.playUiSound?.(110); } catch { /* expected: headless/test host without audio element or SET_31 for PlayUISoundFx(110) @0x11c120 */ }
        }
      }
      return ok;
    },
    // [p5-EA] op132's map-back write (@0x11a43c Set4ByteSwitch @0x119cd4). The
    // table (GS+0x24a68, 500 x i32, -1 init) is written but not read by any
    // offline opcode — the readers are the field back-nav lane. Wired so the
    // scripted write actually lands instead of being dropped.
    setSwitchMapBackScpIdx: (idx, value) => gameSwitch.setSwitchMapBackScpIdx(idx, value),
    getSwitchMapBackScpIdx: (idx) => gameSwitch.getSwitchMapBackScpIdx(idx),
    isHaveItemIdx: (id) => item.isHaveItemIdx(id), // op222 @0x112f16
    insertItem: (id) => item.insertItem(id), // op113 @0x111824 / op114 @0x111848
    removeItemIdx: (id) => item.removeItemIdx(id), // op115 @0x111862
    useSpecificItem: (v) => item.useSpecificItem(v), // op246 @0x113724
    checkCursor: (id) => item.checkCursor(id), // op219/220 -> @0x110868
    getSelectPrecheck: () => item.selectPrecheck(), // op221 @0x113150-64 (fresh {0xffff,-1})
    isItemCursorState: () => item.isItemCursorState(), // op224 gate @0x1131ee
    getItemCursor: () => item.cursorItem(), // op224 compare @0x11323e
    // --- documented offline invariants (fresh profile; NOT reversed rows) ---
    getSwitchNetGuard: () => ROP5_OFFLINE_NET_GUARD, // [GS+0x27] net-op-pending
    getSwitchCollData: (kind, idx) => gameSwitch.getSwitchCollData(kind, idx), // op212-215/218 @0x112ede/@0x112ef4
    setSwitchCollData: (kind, idx, val, flag) => {
      const r = gameSwitch.setSwitchCollData(kind, idx, val, flag);
      if (r.journal && loadingGuard === 0) serverData.addCollDataList(r.journal[0], r.journal[1]); // guard [GS+0x27] @0x120fe8
      return r;
    },
    setSwitchCollLock: (kind, val) => gameSwitch.setSwitchCollLock(kind, val), // op108 @0x111670
    getSwitchGoalIdx: () => ROP5_OFFLINE_GOAL_IDX, // no big-goal banner armed
    getSwitchGoalShown: () => ROP5_OFFLINE_GOAL_SHOWN,
    // --- writes the port does not persist (visible effect = an event) ---
    setSwitchGoalState: (_idx, _mode) => {}, // GameSwitch goal state (@0x11a560)
    startBigGoalIdx: (_idx) => {}, // banner -> published as 'bigoal'
    setSwitchGoalShown: (_idx) => {},
    // --- scene read (op135/137 flag=1): SET_20 TALK_MOTION lookup (`GetTalkCharBefMotData @0x18d4ac`) ---
    getTalkCharBefMotData: (ch, mot) => (tables?.sheets?.SET_20 ? getRoP5TalkMot(tables, ch, mot) : mot),
    // [p5-S03] P5-C20: SetTimerMotion @0x150090 (SET_40 s16@+0x94 set /
    // s8@+0x96 action, shipped 11/0) — the same table read the digit
    // planner uses, answered from the live sheet.
    getTimerMotionArt: () => {
      const art = roP5TimerArt(tables);
      return { set: art.motionSet, action: art.motionAction };
    },
    // [p5-S04] P5-C05: StartClue @0x17facc-e0 reads SET_25 [xls+0x50]+row*24
    // and returns sxtb(ldrh +2) — the clue row's slot count (op155's `a` row).
    // A host table read; out-of-range rows are a script error, never a silent 0.
    getClueSlotCount: (row) => {
      const sh = tables?.sheets?.SET_25;
      if (!sh || !Number.isInteger(row) || row < 0 || row >= sh.count) {
        throw new Error(`rop5 play: clue row ${row} outside SET_25`);
      }
      return new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength).getInt8(row * sh.stride + 2);
    },
    getClueIconSet: (row) => {
      const sh = tables?.sheets?.SET_25;
      if (!sh || !Number.isInteger(row) || row < 0 || row >= sh.count) return -1;
      return new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength).getInt16(row * sh.stride, true);
    }, // StartClue @0x17fad6 ldrh + sxth @0x17fade
    // --- [p5-AA] host state the interpreter reads (additive; the VM calls
    //     these only through their byte-cited cases):
    // Inquiry form (index 0x1f) mount state (BC H1): op153 SetInquiryDamage
    // arms [ev+0x162] ONLY when the Inquiry form exists (@0x14946a `cbz` past
    // @0x149478, form check @0x13e5ac); CloseInquiry (op154) parks only with
    // it open (@0x1494b6). [p5-CA] the router mounts a real inquiry screen
    // (BC H2), so this now reports the mounted frame — with no router or no
    // frame the loop keeps the engine's `cbz` arm (passes sync), unchanged.
    isInquiryFormOpen: () => Boolean(router?.vmViewOf?.('inquiry')),
    // [p5-S01-mfix] the shipped host never mounts a type-1 form, so the
    // RunEventScript deferral stash is unreachable in play (native only
    // stashes when FindFormWithType(1) is non-null @0x150eb8) — and no
    // close-callback refire leg is needed: native consumes the stash on a
    // later same-id fire, which the port models exactly. The stash model
    // exists for byte-exactness + tests.
    isFormType1Open: () => false, // same form-registry read, other caller
    // Fight damage byte gs[+0x2c1b0] (`AddFightValue` @0x1409e4 / op225's
    // read @0x11328c). [p5-S13] S09 U2: the byte lives in the GameSwitch
    // singleton, not the script session: InitSaveDGameData @0x119d56 writes 10,
    // LoadEandDGameData @0x18a830 restores it, StartFight @0x140a2e /
    // AddFightValue @0x1409ee/@0x1409fe write it. The session owns it while a fight record
    // exists; otherwise the loop's carried image `dPass.fightByte` answers (10
    // fresh and after InitEandD, the Dg byte after a load, mirrored from the
    // fight events in applyEvent).
    readMgrByte: (off) => (off === 0x2c1b0
      ? ((session?.vmRunnerState().fight?.damage ?? dPass.fightByte ?? 10) & 0xff)
      : 0),
    // [p5-S09-mfix] A-01: op120/op122/op123 execute inline at the opcode boundary
    // (@0x1119e0/@0x111aa2/@0x111af2). Drain any prior events in the block first so
    // earlier side effects (e.g. block 1603's op97 sound before op122) land in order.
    saveDataType: (saveType, arg, via) => {
      if (session) { for (const prev of session.takeEvents()) applyEvent(prev); }
      return doSave({ via, saveType, arg });
    },
    loadDataType: (loadType, arg, via) => {
      if (session) { for (const prev of session.takeEvents()) applyEvent(prev); }
      return loadDataType(loadType, arg, { via });
    },
    setTutorialSwitch: (idx, val) => gameSwitch.setTutorialSwitch(idx, val), // op252 @0x113892 -> @0x11a6e4
  };

  function refuse(what) {
    refusal = refusal ?? what;
    phase = 'refused';
  }

  function newSession() {
    session = createRoP5Session({ chunks: boot.script.streams, gameState, rng, patchPolicy: playPatchPolicy });
    timerFormDrawn = -1;
    timerMenuReturnMode = null;
    extraPop.reset();
    presentHold = false;
  }

  function applyPendingVmLanes() {
    if (!pendingVmLanes || !session) return;
    const p = pendingVmLanes;
    pendingVmLanes = null;
    if (p.kind === 'full') session.loadEandDLanes(p.lanes);
    else { session.loadScvars(p.scvars); session.setDefScriptOffset(p.def, true); } // legacy Dg (§2.4f)
  }

  function resetSceneState() {
    print = null;
    printWindow = 0;
    selectDraft = null;
    choiceState = null;
    choiceOpen = false;
    choicePressedIdx = -1;
    rollCancelDown = false;
    effState = roP5CreateEffState();
    monoState = null;
    mapNameState = null;
    bgEffect = createRoP5BgEffectState();
    screenFx = roP5CreateScreenFx();
    talkCharAnims = [null, null, null, null, null];
    popupPark = null; // [p5-AA] X-H4: a new fire never inherits an open form
    collStall = null;
    printPark = false; // [p5-DA] CC H-CC2: same rule for the op71 card
    subsIntro = null; // [p5-DA] plan B: a new fire never inherits the intro
    cutin = null; // [p5-CA] BB H-A: a new fire never inherits a mounted cut-in
    closeup = null;
    closeupPark = false;
    fightSpr = [null, null, null, null]; // [p5-S14] P5-C70: ... nor fight sprites
    deadScreen = null; // [p5-S14] P5-C70: ... nor a dead screen
    staff = null; // [p5-S14] P5-C71: ... nor a staff roll
    staffCapture = null;
    lastRenderPaint = { dead: [], fight: [], staff: null };
    roP5QteExit(qteEngine); // [p5-S13] a new fire never inherits a live QTE (ExitQTE: [0x1a] kept)
    jigsow = null; // [P5-C31] a new fire never inherits a mounted Jigsaw
    jigsowPending = null;
    jigsowTouch = { down: null, up: false, point: null, held: false };
    jigsowGeom = null;
    minigameMounted = null; // [p5-S01] P5-C06: same rule for a minigame mount
    minigamePress = null;
    minigameRefusal = null;
    montage = null; // (P5-C07) a new fire never inherits a montage form
    lockpickGame = null; // [G-MG-2] a new fire never inherits a LockPick game
    lockpickTouch = null;
    dialMachine = null;
    dialPointer = { down: null, move: null, up: false, cancel: false };
    dialSoundsPlayed = 0;
    dialCancelRect = null;
    scratchGame = null; // [P5-C32] a new fire never inherits a scratch card
    scratchPointer = [];
    scratchRefusal = null;
    keypadMachine = null; // [p5-C33] a new fire never inherits a keypad
    keypadQueue = [];
    rollCtl = null; // [P5-C34] a new fire never inherits the roll lock
    rollDrag = null;
    backlog = null; // [G-BL] a new fire/world never inherits form 9 (the event UI is torn down with the scene)
    withheld = []; // [p5-CA] F-BD5: fresh surface-gap note list per fire
    // [p5-HA] GB: a new fire never inherits a mounted field (dialogue scenes
    // start with no room; the field is re-requested on the map/field load).
    fieldView = null;
    fieldMap = null;
    requestedFieldMap = null;
    lastFieldTouch = null;
    fieldCursor = createRoP5CursorState();
    lastBlock = null;
    finishedBlock = null;
    pump = 'idle';
    refusal = null;
  }

  function enterFire() {
    if (!session) newSession();
    if (phase === 'menu' || phase === 'refused') {
      // A refused session is broken mid-park (the port halted where the
      // engine would have run unknown code): restart it fresh rather than
      // stacking a fire on a stuck pump.
      if (phase === 'refused') newSession();
      resetSceneState();
    }
    applyPendingVmLanes();
  }

  /** [p5-S11] cEnvironmentWorld::Pop(1,-1) + Push(5,1,0) -> a fresh cGameInGameState (CreateInstance @0x14f0a4) and
   *  cflUi::CloseUI (vtbl+0x14 @0x199b4e): intro CloseProc @0x158970-0x158994 / @0x1589c6-0x1589ec, route case 2
   *  @0x1600b6-0x1600dc. Scene mounts and the script session start fresh; GameSwitch/Item/K/host profile are globals. */
  function enterInGame(via) {
    if (router?.closeUI) router.closeUI(via);
    resetSceneState();
    newSession();
    mapLoad = null;
    pendingVmLanes = null;
    world = 'ingame';
    phase = 'done'; // on top, nothing fired yet; the app keeps pumping the loop (scene/done/refused)
    worldLog.push({ world, via });
  }

  /** [p5-S11] cEnvironmentWorld::Push(3,1,0) -> cGameMainMenuState::Initialize @0x160398 (+ MainMenuForm::OnConstruct's BGM leg). */
  function enterMainMenu({ via, openRoute = true, focus = -1 } = {}) {
    resetSceneState();
    newSession();
    mapLoad = null;
    pendingVmLanes = null;
    world = 'mainmenu';
    phase = 'done'; // the loop owns the frame: the route rows take the touches
    worldLog.push({ world, via, focus });
    // Initialize: s_isReplayEnding (0x2b6c14, set only by the S24 ending replay) -> ExtraMenu_Ending @0x1603e4: never set offline.
    if (clearReturnBoast) { // [GS+0x2c1c8] @0x1603b0 -> BoastingMenu::CreateForm @0x1603c4, then strb 0 @0x1603ce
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
      eventLog.push('boast-createform:67 (@0x1236b8)');
      netLog.push('boast-net:0x26:offline-empty');
      clearReturnBoast = false; // strb 0 @0x1603ce
      boastPending = true;
    }
    // MainMenuForm::OnConstruct @0x15e3f6-0x15e418: no BGM -> ChStopAll + ChSetVolBgm(100,0) + ChPlayBgm(1,0,-1)
    const ch0 = typeof audio.snapshot === 'function' ? audio.snapshot().ch?.[0] : null;
    if (!(ch0 && ch0.playing && ch0.index !== -1) && typeof audio.playAudioEvent === 'function') {
      try {
        audio.stopAllForChapter?.();
        audio.playAudioEvent({ k: 'vol', bus: 0, ch: 0, vol: 100 }, { patchPolicy: playPatchPolicy });
        audio.playAudioEvent({ k: 'play', bus: 0, ch: 0, id: ROP5_TITLE_BGM_ID, loop: ROP5_LOOP_INFINITE }, { patchPolicy: playPatchPolicy });
      } catch { /* reducer refusal: the world switch stands */ }
    }
    if (openRoute && !boastPending && router?.open) router.open('route'); // MainMenuForm::CreateForm(-1|row); boast leg returns first (@0x1603c4)
  }

  /** [2차 2026-10-22] BoastingMenu cancel: `_pnlTouch_CancelBtn__OnKeypress`
   * -> `__CloseForm` @0x122a24 (visibility outro + FriendScore Hide
   * @0x18c2f8 + BG alpha restore @0x157378); the form dies on its sprite
   * end and the main-menu route takes the touches again. No boast form
   * up -> named refusal. */
  function dismissBoast() {
    if (!boastPending) return frozenPlay({ dismissed: false, reason: 'rop5-play-boast-not-open' });
    boastPending = false;
    eventLog.push('boast-closeform (@0x122a24)');
    if (world === 'mainmenu' && router?.open) router.open('route');
    return frozenPlay({ dismissed: true, via: 0x122a24 });
  }

  /** [p5-S11] P5-C13: cGameInGameState::Finalize @0x150310 — slm ResetObserveMode_AllField @0x15031e (no port model),
   *  ChStopAll @0x15032a, FreeState @0x150334, DTor @0x15033a — then the main menu. The router already ran CloseUI and
   *  mounted the route (it owns the forms). */
  function leaveInGame(via) {
    if (typeof audio.stopAllForChapter === 'function') { try { audio.stopAllForChapter(); } catch { /* best effort */ } }
    enterMainMenu({ via, openRoute: false });
  }

  /** OnSpriteEnd_MainForm @0x15fe70 ([GS+0x2c1ac]>15 @0x15fea6-ac is 0 offline): GetMainMenuClearEffect @0x15ff14
   *  -> PlayDirection_ChapterClear @0x15ff20 (@0x15cd0a -> __ChangeState(4) @0x15ca7a, SET_40 463/57) + @0x15ff28. */
  function routeAppearEnd() {
    if (mainMenuClearEffect !== 1) return null;
    const { setNo, dataIdx } = rop5ChapterClearArtCfg(tables);
    mount?.requestSet(setNo);
    const cuts = mount?.cutData(setNo, dataIdx)?.cuts?.length ?? 15;
    chapterClearDirection = { active: true, setNo, dataIdx, cutIdx: 0, totalCuts: Math.max(1, cuts), frames: 0 };
    eventLog.push(`chapter-clear-direction:start:${setNo}/${dataIdx}`);
    return setMainMenuClearEffect(false, 'cGameMainMenuForm::OnSpriteEnd_MainForm @0x15ff28');
  }

  /**
   * `cGameManager::FireScript(int)` CODE 0x10a295 mirror: ensure the script
   * engine exists (`InitScriptEngine` 0x10c7e9 loads file 0 = chunk 1 — the
   * session store does the same eagerly, J-vm §2) and fire one block. This
   * is also the RunEventScript tail (choice branches, @0x150f14).
   */
  function startBlock(id, { entered = false } = {}) {
    if (!Number.isInteger(id)) playFail(`script id ${String(id)} is not an integer (FireScript 0x10a295 takes the block id directly)`);
    if (!entered) enterFire();
    session.fireBlock(id);
    lastBlock = id;
    phase = 'scene';
    world = 'ingame';
    return frozenPlay({ status: 'fired', block: id, firedVia: 0x10a295 });
  }

  /** [p5-S12] P5-C15: RealRunNewGame(true, row.s16@0x18, -1) @0x151814 for SET_32 row `ch`. `entered`: the caller already
   *  ran the world switch (route crossing). Returns {status: fired|pending|idle|refused, block, entry, map, chapter, …}. */
  function realRunNewGame({ chapter: ch, via = ROP5_PLAY_NEWGAME_VIA, entered = false } = {}) {
    const row = rop5RouteNodes(tables).find((r) => r.index === ch && r.kind !== 0);
    if (!row) {
      return frozenPlay({ status: 'refused', block: null, entry: null, chapter: ch, reason: `rop5-play-newgame-row-unknown (SET_32 SUBCHAPTER has no row with index ${ch}; CloseProc reads row.s16@0x18 @0x1589ae)` });
    }
    // __Proc_NewGame @0x15a108 (req 0x1e) -> NetCB_CheckNextForm -> __CloseForm(1) -> OnSpriteEnd_CloseProc mode 1 @0x158962
    netLog.push(`offline-reply:0x1e:${ROP5_PLAY_NEWGAME_REPLY.callback}`);
    if (!entered) enterInGame(via); // ChStopBgm @0x15896a, Pop(1,-1) @0x158978, Push(5,1,0) @0x158986, CloseUI @0x158994 (CTor: fresh session)
    chapter = ch; // strh row.s16@0 -> [GS] @0x1589a4
    if (typeof audio.stopAllForChapter === 'function') { try { audio.stopAllForChapter(); } catch { /* best effort */ } } // ChStopAll @0x151828
    session.realRunNewGameState(row.chapterArg, -1); // [0x14]=row+0x18 @0x151850, [0x20]=-1 @0x151864
    loadDataType(0, 0, { via }); // @0x151870: InitEandD (SetNewGame) + SaveSfAFile(2) + SaveSfDgFile(GS+0) — Dg carries [0x14], [0x20]=-1
    // LoadDataType(6) @0x15187a: User passthrough (S08 §1.3d)
    loadStateMap(3, { via, firstPlay: true }); // SetGameState(3,1) @0x151888 -> LoadField @0x14f110
    const r = runMapFirstExec();
    const base = { map: row.chapterArg, chapter: ch, reply: ROP5_PLAY_NEWGAME_REPLY, via };
    if (r?.pending) return frozenPlay({ ...base, status: 'pending', block: null, entry: null, via: 'map-load-pending' });
    if (r?.fired) return frozenPlay({ ...base, status: 'fired', block: r.block, entry: r.block, firedVia: 0x150f14, via: r.via });
    const last = loadLog.at(-1);
    return frozenPlay({ ...base, status: 'idle', block: null, entry: null, via: r?.via ?? 'band-unstaged', reason: last?.reason ?? null });
  }

  /** [p5-S12] the title New Game (intro RBB2 -> req 0x1e reply). No argument = the row the title was started for
   *  (`introChapter`: introStartUp/introRowChapter, else ROP5_BOOT_INTRO_CHAPTER). */
  function newGame({ chapter: ch } = {}) {
    if (phase === 'scene') return frozenPlay({ status: 'running', block: lastBlock });
    if (ch !== undefined && !(Number.isInteger(ch) && ch >= 0 && ch <= 999)) playFail(`chapter ${String(ch)} outside the s16 save range 0..999`);
    const out = realRunNewGame({ chapter: ch === undefined ? introChapter : ch, via: ROP5_PLAY_NEWGAME_VIA });
    onState({ phase, ...out });
    return out;
  }

  // ---- dialogue mounting (K-scene §3) ----
  function printFormOf() {
    const t = session?.vmPrintState?.().type ?? 0;
    try {
      return boxKindForPrintType(t);
    } catch {
      return 'S';
    }
  }

  function mountLine(e) {
    setAutoMode(autoMode, false); // SetAutoMode([0xa],0) @0x14751e (ShowPrintWindow)
    const bytes = new TextEncoder().encode(e.text);
    const uiSize = rop5IsSmallUi(surface) ? 'small' : 'big';
    const box = printTextBox(printFormOf(), uiSize);
    const alignMode = normalizeRoP5PrintAlign(session?.vmPrintState?.().align ?? 0);
    const anchor = printAnchorFor(alignMode, box.w, box.h) ?? { x: 0, y: 0, align: 0x09 };
    const maxLines = Math.min(
      ROP5_TYPE_MAX_LINES,
      Math.max(1, Math.round(box.h / slotFonts.slot0.height)), // SetTyping(W, round(H/fontH), text, 10) @0x181c08
    );
    const layout = layoutRoP5Dialogue(bytes, { maxWidth: box.w, maxLines, measure: measureBytes });
    print = {
      bytes,
      text: e.text,
      speaker: e.speaker,
      voice: e.voice,
      layout,
      box,
      maxLines,
      align: alignMode,
      anchor,
      tw: createRoP5Typewriter({
        widths: layout.lines.map((ln) => ln.width),
        xs: layout.lines.map((ln) => alignRoP5X(anchor.align, anchor.x, ln.width)),
        max: maxLines,
      }),
    };
  }

  function printableText() {
    if (!print) return null;
    return print.layout.lines
      .map((ln) => new TextDecoder().decode(stripRoP5Line(print.bytes, ln.start, ln.end)))
      .join('\n');
  }

  function nameEntries() {
    if (!print || print.speaker === -1 || !printWindow || printFormOf() !== 'S') return [];
    // K-scene §4: CHARACTER row slot1 pool offset (`DrawNameTag` @0x142678);
    // `resolveRoP5Speaker` fail-closes on the engine's own holes (53..99).
    const res = resolveRoP5Speaker(print.speaker, { mainChar: gameState.getMainCharacter() });
    let name;
    if (res.kind === 'character') {
      const sheet = tables.sheets.SET_06; // CHARACTER (scene tests read slot1 @row*52+4)
      if (!sheet) playFail('CHARACTER sheet (SET_06) missing');
      const off = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength)
        .getUint32(res.nameRef.row * sheet.stride + 1 * 4, true);
      name = getRoP5Text(tables, 'pool', off);
    } else {
      // FIXED name: set39 [set39]+0xc0 (K-scene §4) — no speaker use.
      const sheet = tables.sheets.SET_39;
      if (!sheet) playFail('set39 missing (fixed speaker name)');
      const off = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength)
        .getUint32(0xc0, true);
      name = getRoP5Text(tables, 'pool', off);
    }
    return [{
      bytes: new TextEncoder().encode(name),
      form: 'S',
      side: roP5SpeakerSide(print.speaker, session ? session.vmCharSlots() : []),
      palette: ROP5_NAME_COLORS[res.palette],
      font: { ...slotFonts.slot0, measure: measureBytes },
    }];
  }

  function choiceRowColorsOf(idx) {
    const kind = choiceState?.kind;
    return choiceRowColors({
      rowVisible: roP5ChoiceRowVisible(choiceState, idx),
      pressed: idx === choicePressedIdx,
      firstAns: Number.isInteger(kind) && Number.isInteger(idx) && gameSwitch.getSwitchSelectBef(kind, idx) === 1,
    });
  }

  /**
   * [p5-S14] P5-C70/C71: the event Render stages this port draws on its own models
   * (cGameInGameEvent::Render @0x1498d8). Each paints from the CURRENT state, then
   * advances it once, as the engine draws and then NextCuts / scrolls inside the same
   * call. Returns the frame's stage ops ({dead, fight}) and the staff roll as drawn.
   */
  function renderStageDraw() {
    const out = { dead: [], fight: [], staff: null };
    const W = surface.width;
    const H = surface.height;
    // DrawDeadScreen @0x1421e4 (Render @0x1498f0): the slot sprites + the state-0 ramp, then the slot
    // NextCuts / state switch / tick; entering state 3 or -1 cleared [ev+0x215] (@0x1421b8-d6).
    if (deadScreen && deadScreen.drawFlag) {
      const d = drawRoP5DeadScreen(deadScreen, { viewW: W, viewH: H, tables });
      deadScreen = d.dead;
      out.dead = d.ops;
      if (d.released) session.resolveDeadScreen(); // the op186 poll @0x1103d0 answers done next tick
    }
    // DrawFight @0x140ae8 (Render @0x149902): the fight gate [ev+0x13d] (the inquiry/subs legs are
    // S18's), GetStepValue() >= 0 (@0x140b06-0c): four sprites + the countdown flash, one NextCut each.
    const fight = session.vmRunnerState().fight;
    if (fight?.gate !== true) {
      fightSpr = [null, null, null, null]; // ExitFight (op149 / ProcFightDamage @0x140ad8) -> FreeFightSpr @0x140a3c
    } else if (roP5FightStep(fight.damage) >= 0) {
      out.fight = planRoP5Fight(fightSpr, fight.countdown, W, H);
      fightSpr = stepRoP5FightSprites(fightSpr, (setNo, motion) => (mount ? mount.cutData(setNo, motion) : null));
    }
    // DrawStaff @0x149878 (Render @0x14991a): the backdrop + every row at its y (the plan reads out.staff),
    // then the scroll / spawn / head expiry; an emptied list is InitStaff (@0x1497c6 clears [ev+0x1f8]).
    if (staff && staff.active) {
      out.staff = staff;
      staff = stepRoP5Staff(staff);
      if (!staff.active) {
        session.resolveStaff(); // ProcStaff @0x14163c answers done on the next poll
        staff = null;
        staffCapture = null; // ManageShowForm(0, 0x48) @0x149814: form 72 is gone
      }
    }
    return out;
  }

  function sceneView(timerPaint = null, qteOps = lastQteOps, cluePaint = lastCluePaint, renderPaint = lastRenderPaint) {
    // [p5-AA] Z-H3: the runner state the session publishes per frame
    // (fight {damage,countdown,gate,failScript} @0x1409d8/0x140a90, dead
    // {state,artAddend} @0x142308, qte {name,args} Z §3, inqDamage
    // {armed,a,b} @0x14944c).
    const runner = session ? session.vmRunnerState() : { fight: null, dead: null, qte: null, roll: null, inqDamage: null };
    // `vmRunnerState()` is frozen: every merge below builds a NEW record.
    let liveRunner = runner;
    if (rollCtl && runner) {
      // [P5-C34] publish the live lock (digits/modes/fore) for the painter.
      liveRunner = { ...liveRunner, roll: { ...(runner.roll ?? {}), ...roP5RollSurface(rollCtl) } };
    }
    // [p5-S13] HL-13: the live QTE singleton's surface replaces the record
    // (never an assignment into the frozen snapshot). Pure: the engine is read only.
    const qteSurface = roP5QteLiveSurface(qteEngine);
    if (qteSurface && runner) {
      liveRunner = { ...liveRunner, qte: { ...(runner.qte ?? {}), ...qteSurface } };
    }
    // [p5-C33] same projection for the keypad: the compositor/tests read
    // the entered digits, key rects and fade from `runner.keypad`.
    if (keypadMachine && liveRunner) {
      liveRunner = {
        ...liveRunner,
        keypad: {
          ...(liveRunner.keypad ?? {}),
          ...roP5KeypadSurface(keypadMachine, { width: surface.width, height: surface.height }),
        },
      };
    }
    // [G-MG-7] publish the live dial surface the same way (the painter
    // reads phase/number/fade from it; the machine is never mutated).
    if (dialMachine && liveRunner) {
      liveRunner = { ...liveRunner, dial: { ...(liveRunner.dial ?? {}), ...roP5DialSurface(dialMachine) } };
    }
    // [P5-C32] project the live scratch controller through its surface,
    // the same merge shape as the QTE machine above.
    if (scratchGame && runner) {
      liveRunner = {
        ...liveRunner,
        scratch: { ...(runner.scratch ?? {}), ...roP5ScratchSurface(scratchGame) },
      };
    } else if (scratchRefusal && runner) {
      liveRunner = {
        ...liveRunner,
        scratch: { ...(runner.scratch ?? {}), refusal: scratchRefusal },
      };
    }
    const talkOverlay = rop5BuildPlayTalkOverlay({
      print,
      printWindow,
      printForm: printFormOf(),
      rawNames: nameEntries(),
      choiceState,
      choiceOpen,
      choiceRows: choiceState ? getRoP5ChoiceRows(choiceState.mode) : null,
      choiceColorsOf: choiceRowColorsOf,
      smallUi: rop5IsSmallUi(surface),
      surface,
      tables,
      playFont: slotFonts.slot0,
      printStyle: ROP5_PLAY_PRINT_STYLE,
      measureBytes,
    });
    const slots = session ? session.vmCharSlots() : [];
    const chars = roP5ResolveTalkChars(tables, slots, talkCharAnims);
    // [p5-CA] F-BD4: the two fade layers from the session's ProcFadeState ramp
    // (view.fade0 = ops 165/166/167, view.fade1 = ops 168/169 — scene.js draws
    // each on its own DrawFadeState pass @0x1498de / @0x149926).
    const fades = session ? session.vmFadeState() : { layer0: null, layer1: null };
    // [p5-S03] P5-C20: the DrawTimer stage's inputs — the session's live
    // countdown (vmTimerState) + the SET_40 art slots, planned by
    // planRoP5TimerFx on the 'timer' stage (@0x1516c2, both call sites).
    const timerMode = session?.vmInGameState().mode;
    const timerState = session && timerMode !== 3 && timerMode !== 4 ? session.vmTimerState() : null;
    const fieldBridge = fieldView
      ? roP5FieldSceneView(fieldView, {
        clues: [],
        cursor: fieldCursor,
        phase: frames,
        objShow: (uid) => objShowBit(fieldMap, uid),
        tables,
      })
      : { slm: false, field: null, fx: [] };
    // [p5-HE] HB-H3: the clue STRIP is DATA, so it paints as its own stage.
    // GameEvSpClue draws at @0x15166e (SCREEN space, outside the camera) after
    // the field pass: the FillFullAlphaRect dim @0x17fc90 then one native-size
    // icon per slot (@0x17fce6, image `2i+1`, align 0x12 @0x17fcfa) at the
    // [clue+0x2f] ramp alpha @0x17fcbc. The op155 `a` operand (AddClue @0x17fac0
    // -> SET_25 row @0x17fad2) names the icon set + slot count; a -1 row resolves
    // to null (silent, @0x17fa32) so no clue op is emitted before an op155.
    // [p5-S04] P5-C05: DrawClue @0x17fbf4 publishes a full strip record (dim,
    // base icons, revealed scale pass); `roP5ClueDrawFx` turns it into stage ops.
    const clueFx = roP5ClueDrawFx(tables, cluePaint, {
      logW: surface.width, logH: surface.height,
    });
    // [p5-C33 fix] form-40 paint (uiOverlay stage): plate + digit sprites
    // + verdict/press overlays + fades from the controller surface. The
    // cut resolver walks NextCut @0x192977 over the parsed sets (missing
    // art = cut 0, and paint skips the op silently @0x192aac).
    const keypadCutIdxOf = (setNo, dataIdx, elapsed) => {
      const d = mount?.cutData(setNo, dataIdx);
      if (!d || !d.cuts?.length) return 0;
      let anim = freshRoP5Anim(dataIdx);
      for (let i = 0; i < elapsed; i++) anim = describeRoP5NextCut(d, anim).state;
      return anim.cutIdx;
    };
    const keypadFx = keypadMachine
      ? roP5KeypadFx(
        roP5KeypadSurface(keypadMachine, { width: surface.width, height: surface.height }),
        { tables, cutIdxOf: keypadCutIdxOf, width: surface.width, height: surface.height },
      )
      : [];
    return {
      viewW: surface.width,
      viewH: surface.height,
      state1: world !== 'mainmenu' && (phase === 'scene' || phase === 'done'), // the in-game state is on top (env stack)
      slm: fieldBridge.slm, // [p5-HA] GB: a mounted room renders (was hardcoded false)
      // [p5-AA] Z-H3: the fight gate mirrors u8[ev+0x13d] (`StartFight`
      // @0x140a14 sets, `ExitFight` @0x140a8c clears; Draw @0x140ae8 gates
      // on it) — the art sets (300/289 via roP5FightArt) are host tables.
      fight: runner.fight?.gate === true,
      clear: { color: ROP5_PLAY_CLEAR_COLOR },
      field: fieldBridge.field, // [p5-HA] GB: the mounted room's elements (null without a field)
      chars, // [p5-CA] F-BD3: 5 slots, each null | resolveRoP5CharSprite spec
      // [p5-CA] F-BD4: the live fade ramp (ProcFadeState @0x13fec4). Each layer
      // {active, alpha 0..1, r, g, b} or null; scene.js draws layer 0 on the
      // pre-event pass and layer 1 on the post-event pass.
      fade0: fades.layer0,
      fade1: fades.layer1,
      timer: timerState ? { main: timerPaint ?? timerState.main, art: roP5TimerArt(tables), tick: frames } : null,
      // [p5-CA] BB H-A: the mounted cut-in / close-up models (frame() steps
      // them after paint); null when nothing is on screen.
      cutin: cutin && !cutin.torn && cutin.active ? cutin : null,
      closeup: closeup && !closeup.torn && closeup.active ? closeup : null,
      staff: renderPaint.staff, // [p5-S14] P5-C71: DrawStaff @0x149878 (stage 'staff' @0x14991a), the roll as drawn
      // [p5-CA] op247 flashlight: the field.js model the session publishes;
      // planRoP5FlashLight silent-returns null until an instance exists.
      flashlight: runner.flashlight?.instance ? runner.flashlight : null,
      // [p5-AA] Z-H2: the effect sprites are PUBLISHED now — every op190
      // operand set is a direct literal (census: 928 uses, 119 sets, zero
      // var-instances, Z §4), `UNKNOWN_EFFSPRITE_SET` retired; art bytes
      // resolve through the paint cache (missing = silent skip @0x192aac).
      // [p5-HA] GB: the mounted field's clue/cursor stage ops ride the SAME fx
      // array (empty without a field), so the composer draws them on their own
      // stages (@0x15166e / @0x1516a4) without displacing the effect sprites.
      // [p5-HE] HB-H3: the op155 SET_25 strip (@0x15166e, screen space) rides
      // too — a -1/none row resolves to no ops, so a dialogue scene is unchanged.
      fx: [
        // [p5-S14] P5-C70: the event Render's DrawDeadScreen (stage 'dead' @0x1498f0) and DrawFight
        // (stage 'fight' @0x149902) ops of this frame (renderStageDraw).
        ...renderPaint.dead,
        ...renderPaint.fight,
        ...roP5EffViewSprites(effState),
        ...clueFx,
        ...fieldBridge.fx,
        // (P5-C07) the mounted montage form paints over the scene
        // (uiOverlay fx; shipped hosts mount the native form-39 art
        // via montageGeometry, see mg-montage.js roP5MontagePaintOps).
        ...(montage ? roP5MontagePaintOps(montage, surface.width, surface.height) : []),
        ...(lockpickGame ? roP5LockPickPlan(lockpickGame, surface.width, surface.height) : []),
        // [P5-C32] the mounted scratch card paints on its own stage
        // (_pnlProc__OnDraw @0x168670): fore alpha grids + the [0xcc]
        // fade, planned from the live controller surface.
        ...(scratchGame
          ? roP5ScratchPlan(roP5ScratchSurface(scratchGame), surface.width, surface.height)
            .ops.map((op) => ({ stage: 'scratch', ...op }))
          : []),
        ...keypadFx,
        // [p5-S13] P5-C50: GameQuickTimeEvent::Draw @0x11def8 on the 'qte' stage
        // (@0x151686): the 0x3c% dim, the centre alert sprite, then every
        // element's state sprite / Timer gauge clips / timer sprite / slide text.
        ...qteOps,
        // [P5-C34 audit fix] the mounted roll lock paints on the qte stage:
        // BG dim + live wheel sprites (set 458 motion/cut) + Fore fade,
        // in scene.js op shapes (roP5RollPlan). Without this the player
        // dragged on a blank surface.
        ...(rollCtl
          ? roP5RollPlan(roP5RollSurface(rollCtl), surface.width, surface.height)
            .ops.map((op) => ({ stage: 'qte', ...op }))
          : []),
        // [G-MG-7 audit] the mounted form-42 dial paints at the form-stack
        // stage (uiOverlay @0x114dd8) from its live surface.
        ...(dialMachine ? roP5DialPlan(roP5DialSurface(dialMachine), surface.width, surface.height).ops : []),
        ...autoMarkFx(), // [p5-S12 mfix A-03] DrawAutoModeSpr @0x13edd8 on the autoMark stage @0x1516aa
        ...hudFx(),
        ...rop5ChapterClearFx(chapterClearDirection, surface),
      ],
      chapterClearExternal: true,
      mono: monoState,
      mapName: mapNameState,
      bgeffect: bgEffect,
      tables,
      screenfx: screenFx,
      print: talkOverlay.print,
      names: talkOverlay.names,
      talkChrome: talkOverlay.talkChrome,
      choice: talkOverlay.choice,
      // [p5-S02] P5-C42: the mounted time-up card PAINTS (notice @0x1768fc +
      // button strings @0x1768e8/@0x1768d6) at the router's hit rects, so a
      // parked player sees the YES/NO decision instead of blind-tapping.
      timeup: (() => {
        const v = router?.vmViewOf?.('timeup');
        if (!v || v.closed) return null;
        const plan = roP5TimeUpPlan(v, router.rowsOf('timeup') ?? []);
        if (!plan.shown) return null;
        return { ...plan, font: { ...slotFonts.slot0, measure: measureBytes } };
      })(),
      marker: talkOverlay.marker,
      autoMode, // [p5-S12 mfix A-03] [ev+0xa] for the scene consumer (DrawAutoModeSpr gate @0x13ede2)
      // [p5-AA] Z-H3 published runner snapshot (tests/headless read this
      // through status(); the scene plan consumes the fields above).
      // [p5-GA] FC H-FC2: the QTE record is merged with the projected
      // verdict-machine surface (see `liveRunner` above).
      runner: liveRunner,
      // [p5-S04] P5-C05: the DrawClue record this frame (null = no strip).
      clue: cluePaint,
    };
  }

  // ---- [p5-HE] paint art cache: `render/rop5/mount.js` (HB-H1) --------------
  // The set/image tri-state cache, the part prefetch and the cutData lookup
  // boot used to hand-roll now live in `mount` (created above): the boot reads
  // `mount.parsed/cutData/assets` and never a private map. `ART_NONE` stays as
  // the no-art painter fallback (an `art`-less host has no cache to consult).

  // ---- [p5-HA] GB field-view mount ----------------------------------------
  // The room the detective looks around in. Built ONLY when the host supplied a
  // `loadField(map)` adapter; the census passes none so this whole section stays
  // dormant and the scene view keeps `slm:false`/`field:null`. The bytes come from
  // the staged slm record `slm.png/1_<slot>.bin` the map number names (the slm
  // index is identity 0..197, FB §5); parse + build run async exactly like the
  // sprite art cache, and a refused/missing record is a silent no-field (never a
  // throw out of the frame loop — the reachable invariant).
  function mountFieldBytes(mapNo, bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    fieldSets.set(mapNo, u8);
    if (requestedFieldMap !== null && requestedFieldMap !== mapNo) return;
    fieldMap = mapNo;
    fieldView = rop5ApplyAutoObjSetting(
      createRoP5FieldView(u8, { viewW: surface.width, viewH: surface.height }),
      autoObjState,
      mapNo,
      { objShow: (uid) => objShowBit(mapNo, uid), tables },
    );
  }

  function failFieldLoad(mapNo, err) {
    fieldSets.set(mapNo, null); // named record, no field from here on
    fieldLog.push(`map${mapNo}:${String(err?.message ?? err).slice(0, 96)}`);
  }

  function requestField(mapNo) {
    if (!loadField || typeof loadField !== 'function') return;
    if (!Number.isInteger(mapNo) || mapNo < 0) return;
    requestedFieldMap = mapNo;
    if (fieldSets.has(mapNo)) {
      const cached = fieldSets.get(mapNo);
      if (cached) {
        fieldMap = mapNo;
        fieldView = rop5ApplyAutoObjSetting(
          createRoP5FieldView(cached, { viewW: surface.width, viewH: surface.height }),
          autoObjState,
          mapNo,
          { objShow: (uid) => objShowBit(mapNo, uid), tables },
        );
      } else if (cached === null) { fieldMap = null; fieldView = null; }
      return;
    }
    fieldSets.set(mapNo, undefined);
    let raw;
    try {
      raw = loadField(mapNo);
    } catch (err) {
      failFieldLoad(mapNo, err);
      return;
    }
    if (raw && typeof raw.then === 'function') {
      Promise.resolve(raw).then(
        (bytes) => mountFieldBytes(mapNo, bytes),
        (err) => failFieldLoad(mapNo, err),
      );
      return;
    }
    try {
      mountFieldBytes(mapNo, raw);
    } catch (err) {
      failFieldLoad(mapNo, err);
    }
  }

  // [G-MG-2] SET_27 row read (SetLockPickParam @0x165292: the xls lane
  // at [xls+0x60], 40-byte rows of 20 s16). Returns null when the sheet
  // or the row is absent — the caller keeps the named park, never a
  // guessed cylinder set.
  function lockpickRowOf(rowIndex) {
    const sheet = tables?.sheets?.SET_27;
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
  function mountJigsow() {
    if (jigsow || !jigsowPending) return;
    let geom = null;
    const pub = typeof jigsowBoard === 'function' ? jigsowBoard(jigsowPending) : jigsowBoard;
    if (pub && ['x', 'y', 'w', 'h'].every((k) => Number.isInteger(pub[k]))) {
      geom = { board: { ...pub }, tray: { ...pub }, cancel: null };
    } else {
      const form = router?.formOf?.(37);
      if (form) {
        try { geom = roP5JigsowFormGeometry(form, surface.width, surface.height); } catch { geom = null; }
      }
    }
    if (!geom) { refuse('rop5-play-jigsow-form37-unavailable'); return; }
    try {
      jigsow = createRoP5Jigsow({
        tables, row: jigsowPending.row, success: jigsowPending.success,
        cancel: jigsowPending.cancel, board: geom.board, tray: geom.tray,
        // the process Rand stream (cflRandom::Rand @0x1c1b30) rides the
        // session dice stream the host injected (VM RandN's own source);
        // the native per-Run Srand reseed is an unmodelled seam (mg-jigsow).
        rand: rng ?? (() => Math.floor(Math.random() * 0x100000000)),
      });
      jigsowGeom = geom;
      jigsow.geometry = geom;
      eventLog.push(`jigsow:open:row${jigsowPending.row}:img${jigsow.image}`);
      jigsowPending = null;
    } catch (err) {
      jigsowPending = null;
      refuse(`rop5-play-jigsow:${String(err?.message ?? err)}`);
    }
  }

  // ---- events (the only script->host channel, J-vm §6) ----
  // [p5-S04] P5-C05 / [p5-S05] A-03: SET_23 column strings for an insight row.
  // GetSpInsightStr @0x18d727 stores the row in [form+0x38e]/[0x390] @0x17cde4;
  // GetExcelDataCnt @0x17ca50 mounts exactly the columns whose signed marker
  // (GetSpInsightRightIdx @0x18d6ae, sxtb @0x18d722) is >= 0. [p5-S06] P5-C27:
  // the shipped counts are 3/4/5 with the marks a contiguous prefix (never 6;
  // col 5 is always -1), so the displayed index == the native column index and
  // the cursor compare (@0x17d900) stays valid.
  const insightCols = (row) => {
    const out = [];
    for (let c = 0; c < 6; c += 1) {
      if (getRoP5InsightRightIdx(tables, row, c) < 0) break; // sxtb marker -1 ends the row
      const s = getRoP5InsightStr(tables, row, c);
      if (typeof s === 'string') out.push(s);
    }
    return out;
  };
  function applySelectAnswerEvent(e) {
    // RunSelectEvent @0x140520 -> SetSwitchSelectCur @0x14054a (GS+0x257ce m4 & GS+0x2588a k10)
    // -> RunEventScript CODE 0x150ea4: branch ([0x114+sel*4] or default [0xfc]) + defOffset
    // (@0x150f0e `ldr r3,[r4,#0x20]; adds r5,r5,r3`) fired through FireScript (@0x150f14 -> 0x10a295).
    // [p5-S01] P5-C18: RunSelectEvent passes b3=0 (@0x14056a-70) — ALWAYS add [0x20]; the +0x24 write
    // lock is never consulted on this path.
    if (choiceState && Number.isInteger(choiceState.kind) && Number.isInteger(e.index) && e.index >= 0) {
      gameSwitch.setSwitchSelectCur(choiceState.kind, e.index, 1, choiceState.mode === 1 ? 3 : 2);
    }
    const branch = Number.isInteger(e.value) && e.value + 1 !== 0
      ? e.value
      : (choiceState?.defaultBranch ?? -1);
    choiceOpen = false;
    choiceState = null;
    selectDraft = null;
    if (Number.isInteger(branch) && branch + 1 !== 0) session.runEventScript(branch, false);
  }
  function applyEvent(e) {
    eventLog.push(`${e.op}:${e.k}`);
    switch (e.k) {
      case 'print':
        mountLine(e);
        break;
      case 'print-window':
        setAutoMode(autoMode, false); // SetAutoMode([0xa],0) @0x14751e
        printWindow = e.show !== 0 ? 1 : 0;
        if (!printWindow) print = null; // hide path clears [0x2c] (ShowPrintWindow @0x1472cc)
        break;
      case 'select-start':
        // op102 (K-scene §5): hides the print box (@0x14753e), arms the draft.
        selectDraft = {
          kind: e.a, mode: e.b, timerSec: e.c, default: e.d, a5: e.e,
          q: null, answers: [],
        };
        choiceOpen = false;
        choiceState = null;
        choicePressedIdx = -1;
        printWindow = 0;
        print = null;
        break;
      case 'select-q':
        if (selectDraft) selectDraft.q = e.text;
        break;
      case 'select-a':
        if (selectDraft) selectDraft.answers.push({ text: e.text, branch: e.value });
        break;
      case 'select-show':
        // Validate through the dialogue model (`createRoP5Choice`: mode 0/1
        // + exact 2/3 answers — K-scene §5 census rules); a mismatch throws
        // named and the frame refuses — never a plausible row count.
        choiceState = createRoP5Choice({
          kind: selectDraft?.kind,
          mode: selectDraft?.mode,
          timerSec: selectDraft?.timerSec,
          defaultBranch: selectDraft?.default,
          a5: selectDraft?.a5,
          question: selectDraft?.q,
          answers: (selectDraft?.answers ?? []).map((a) => ({ text: a.text, branch: a.branch })),
        });
        choiceOpen = true;
        break;
      case 'select-answer':
        applySelectAnswerEvent(e);
        break;
      case 'select-timeout': {
        // [p5-S02] P5-C01: the SAME RunSelectEvent @0x140520 with sel = -1
        // (ETimerDraw @0x14027c -> SetCloseMot @0x14495c -> SetSelectDead(-1)
        // -> RunSelectEvent): default branch [0xfc] fired with b3=0 (ADD
        // [0x20], @0x14056a-70). -1 skips the fire (RunEventScript @0x150ef6)
        // and only the release stands. The VM verb already released the
        // op105 wait; this leg only fires, guarded like the QTE/game-over
        // fire legs so an unloadable band target becomes the caller's named
        // `rop5-play-event:` refusal, never a throw out of frame().
        const branch = Number.isInteger(e.branch) ? e.branch : -1;
        choiceOpen = false;
        choiceState = null;
        choicePressedIdx = -1;
        selectDraft = null;
        if (branch + 1 !== 0) session.runEventScript(branch, false);
        break;
      }
      case 'sound':
        if (e.audio) {
          audio.playAudioEvent(e.audio, { patchPolicy: playPatchPolicy });
          audioLog.push(`${e.audio.k}:${e.audio.bus}:${e.audio.ch ?? ''}:${e.audio.id ?? ''}`);
        } else {
          audioLog.push(`skip:${e.op}`); // engine-skipped (op65 voice -1 / suppressed @0x110d32)
        }
        break;
      case 'effsprite':
        if (e.op === 189) roP5SetEffSlot(effState, e, tables, surface, mount);
        else if (e.op === 190) roP5ChangeEffSlot(effState, e, mount);
        break;
      case 'effsprite-del':
        roP5DeleteEffSlots(effState, e);
        break;
      case 'loading-view':
        loadingGuard = e.show ? 1 : 0;
        break;
      case 'def-offset':
        // [p5-EA] the session already owns cGameInGameState+0x20/+0x24 and the
        // fire path reads `defOffsetState()`; this event is now record-only.
        break;
      case 'save-data':
        if (!e.applied) doSave({ via: `op${e.op}`, saveType: e.saveType ?? e.mode, arg: e.arg ?? 0 });
        break;
      case 'load-data':
        // [p5-S09] P5-C36: op120 LoadDataType(1,0) @0x1119e0 / op123 LoadDataType(4, s8@8) @0x111af2. The
        // SetLoadNextMap(-1) tail is the VM's [ev+0xe9]; the idle drain enters state 4 (§2.4g).
        if (!e.applied) loadDataType(e.loadType, e.arg ?? 0, { via: `op${e.op}` });
        break;
      case 'network':
        answerNetwork(e);
        break;
      case 'chapter-clear':
        applyChapterClear(e);
        break;
      case 'goal-net': {
        // op238 @0x113452 mode 2 (Q-progress §3): the case clears `[eng+0x36d]`
        // (@0x1134fe) then the StartNetwork leg (@0x183dac) re-arms it. Offline
        // the host owns that leg, so THIS loop restores the flag the same way
        // the chapter-clear release does (resolveNet = [0x36d]=1): the op238
        // poll (@0x11043c `!bigoal && netFlag`, tbh 01c6) then clears on the
        // next tick. Without this the `bigoal` park never lifts — the exact
        // stall the first boot-loop 3012/3015 walks hit (P5-Y).
        netLog.push('goal-net:offline');
        session.resolveNet();
        break;
      }
      case 'load-next-map':
        // [p5-S12] SetLoadNextMap @0x13f4c4 only arms [ev+0xe9] and [state+0x14]; LoadField runs at LoadState(4)
        // (@0x150d44) once cGameInGameEvent::Proc sees the idle engine (@0x149736-44) — the idle drain's loadStateMap(4)
        // requests the field. A mid-script request swapped the room before the scene ended.
        break;
      case 'popup': {
        // [p5-C12] SetShowPopup(kind, id) @0x1461dc:
        // - kind 0 (op113): form 28 (`popupItem`) via SetItemIdx(id) @0x145ed4 -> SetLive;
        // - kinds 1..4 (op109..112): form 29 (`popupInfo`) via SetInfoIdx(kind, id) @0x143ce8 -> SetLive;
        // - PlayUISoundFx(0) @0x1462b4 after SetLive @0x14629a and [ev+0xcf]=1 @0x1462a6.
        if (e.shown) {
          setAutoMode(autoMode, false); // SetAutoMode([0xa],0) @0x1462a8 (SetShowPopup)
          const screen = roP5AcquisitionScreenOf(e.kind);
          const content = e.kind === 0
            ? rop5ItemPopupContent(tables, e.popupId)
            : rop5InfoPopupContent(tables, e.kind - 1, e.popupId);
          const opened = screen ? router?.vmOpen?.(screen, { ...content }) : null;
          if (opened?.opened) {
            popupPark = { kind: e.kind, op: e.op, id: e.popupId, screen };
            eventLog.push(`popup-open:${e.kind}:id${e.popupId}${content.refusals.length ? `:${content.refusals[0]}` : ''}`);
            try { audio.playUiSound(0); } catch { /* PlayUISoundFx(0) @0x1462b4 best-effort */ }
          } else {
            refuse(`rop5-play-wait-unported:popup(op${e.op}:id${e.popupId})${opened?.refusal ? `:${opened.refusal}` : ''}`);
          }
        }
        break;
      }
      case 'extra-popup': // SetSwitchExtra(1, kind+33, 1, b1=1, b2=0, this, GameScript_ExtraPopCB) @0x11c654 -> AddExtraPopup
        try { audio.playUiSound(e.sound); } catch { /* PlayUISoundFx @0x11c120 best-effort */ }
        if (!extraPop.add(e.kind, e.idx, extraPopCB)) refuse(`rop5-play-extrapop-unqueued:${e.kind}:${e.idx}`); // 2c.3
        eventLog.push(`extra-popup:${e.kind}:${e.idx}`);
        break;
      case 'coll-gain-stalled':
        collStall = { kind: e.collKind, idx: e.idx };
        break;
      case 'popup-char': {
        if (!e.shown) break;
        const c = rop5InfoPopupContent(tables, 4, e.id); // page 4 = kind 5 (SetInfoIdx [0xd4]=kind-1 @0x143cfc)
        const opened = router?.vmOpen?.('popupChar', { ...c });
        if (opened?.opened) {
          popupPark = { kind: 5, op: e.op, id: e.id, screen: 'popupChar' };
          eventLog.push(`popup-char-open:id${e.id}${c.refusals.length ? `:${c.refusals[0]}` : ''}`);
          try { audio.playUiSound(0); } catch { /* PlayUISoundFx(0) @0x1462b4 best-effort */ }
        } else {
          refuse(`rop5-play-wait-unported:popup-char(op204:id${e.id})${opened?.refusal ? `:${opened.refusal}` : ''}`);
        }
        break;
      }
      // ---- [p5-CA] F-BD4: the fade now REACHES THE SCREEN. The ramp state
      // lives in the session (`vmFadeState`, ProcFadeState @0x13fec4);
      // sceneView publishes it as view.fade0/fade1 and resolveParks lets the
      // poll hold the park. The event itself carries no extra host action. ----
      case 'fadestate':
        break; // published -> consumed live via session.vmFadeState() in sceneView
      // ---- [p5-CA] F-BD5: the camera/bg/goal family. Each publishes its
      // operand and the loop resolves the corresponding MOTION park (op90/91
      // @0x10d454, op170..185 @0x10d62e, op237 goal banner), but the SURFACE
      // that would show it is the field/slm layer, which a dialogue scene never
      // mounts (view.slm is false, K-scene §8). The engine writes these to the
      // live camera/bg singleton (op93's shake leg is host-gated on the slm
      // camera @0x1113a2, a no-op when slm is null). The loop therefore records
      // the withheld paint BY NAME (never a silent discard, never a block-
      // stopping refusal — these parks have no player verb to wait on). ----
      case 'field-shake': // op93 SetShake leg @0x10cf10 (needs the live camera)
        // [p5-HA] GB: when a field view is mounted, the shake arms the live
        // camera (`roP5FieldSetShake`, on/amp are EXPLICIT in the event — never
        // invented), so it leaves the withheld set and reaches the screen. With
        // no field (dialogue / offline census) it stays a named withhold — the
        // engine's own leg is host-gated on the slm camera @0x1113a2 (a no-op
        // when slm is null), so recording it BY NAME matches the engine.
        if (fieldView) { fieldView = roP5FieldSetShake(fieldView, e.on, e.amp); break; }
        withheld.push({ k: 'field-shake', on: e.on, amp: e.amp, name: 'rop5-play-surface-unmounted:camera' });
        break;
      case 'camera': // op90/91 ProcCameraFocus @0x10d454 (needs the slm camera)
        // [p5-HA] GB: a mounted field can pan; but the focus TARGET (which
        // field point tx,ty) is an operand role the VM does not resolve here
        // (op90/91 emit only raw `args`), so panning is NOT invented — a live
        // field still records the intent, and the census (no field) withholds.
        withheld.push({ k: 'camera', op: e.op, name: 'rop5-play-surface-unmounted:camera' });
        break;
      case 'bgeffect': // op170/174/175/183-185 ProcBGEffect @0x10d62e
        bgEffect = applyRoP5BgEffectEvent(bgEffect, e);
        break;
      case 'goal': // op237 ShowAllLastSmallGoal @0x11a4d8 (goal-banner singleton)
        withheld.push({ k: 'goal', op: e.op, name: 'rop5-play-surface-unmounted:goal-banner' });
        break;
      // ---- [p5-CA] BB H-A: mount the cut-in (op197..200) / close-up (op201).
      // The models are render/rop5/cutin.js reducers; sceneView publishes them
      // and frame() steps them after paint. `cutData` (the sprite data records)
      // resolve through the paint cache; unloaded art keeps the model silent-
      // skipping like the engine (@0x192aac) and the park then advances as a
      // parked-frame with the pixels withheld (resolveParks 'cutin'/'closeup'). ----
      case 'cutin': { // op197..200 SetCutIn @0x1417c5: {style, char, side}
        const rec = roP5SetCutIn(tables, {
          busy: !!(cutin && !cutin.torn),
          style: e.style,
          char: e.char,
          side: e.side,
        });
        // [p5-S14] P5-C70 F-06: the attack's second sprite draws read the anim one NextCut ahead.
        if (rec && !rec.slotTaken) {
          cutin = createRoP5CutIn(rec, {
            cutData1: mount ? mount.cutData(rec.spriteSet, rec.img1) : null,
            cutData2: mount ? mount.cutData(rec.spriteSet, rec.img2) : null,
          });
        }
        else if (rec?.slotTaken) cutin = { torn: true }; // busy-slot jam: done at once
        break;
      }
      case 'closeup': // op201 SetCloseup @0x141dd5: {show, id}
        closeup = roP5SetCloseup(tables, { show: e.show, id: e.id, model: closeup });
        closeupPark = closeup?.active === true && !closeup?.torn;
        break;
      case 'flashlight': // op247 — model + park fully in the session (vmRunnerState)
        break;

      case 'qte': {
        // [p5-S13] the activation already ran INSIDE the op case (gs.qteActivate
        // -> render/rop5/qte-engine.js); this is the receipt. Every RunQTE_* /
        // AddQTE_MiniTab starter first runs SetDeadAllEventUiForm(-1) @0x1492f0
        // (bl @0x1494e0/@0x149528/@0x149574/@0x1495c4/@0x14960c/@0x149654/@0x1496a0): the router-mounted event-UI screens in the
        // dead list go — inquiry 31 + insight 22, the same two the minigame
        // leg closes (subs 34 is not in the list).
        if (router?.vmClose) {
          router.vmClose('inquiry');
          router.vmClose('insight');
        }
        break;
      }
      // ---- [p5-S01] P5-C06: mount a minigame launch (op239-245 -> forms
      // 36-42). The case head ran SetDeadAllEventUiForm(-1) @0x1492f0, so the
      // router-mounted event-UI screens in the dead list go first (inquiry 31
      // + insight 22 are the two this loop mounts; closeForm on an absent
      // screen is a safe no-op. subs 34 is NOT in the dead list and stays).
      // Then the registry mounts the game's controller from the decoded
      // params — null until its G-MG batch lands, in which case the named
      // refusal stands (the park stops at
      // `rop5-play-wait-unported:minigame-<game>:...` in resolveParks, never a
      // silent pass). ----
      case 'minigame': {
        if (router?.vmClose) {
          router.vmClose('inquiry');
          router.vmClose('insight');
        }
        const entry = rop5MinigameForOp(e.op);
        minigameMounted = entry ? mountRoP5MinigameController(entry.game, e.params) : null;
        if (!entry) {
          minigameRefusal = `rop5-minigame-op-unmapped:${e.op}`;
        } else if (!minigameMounted) {
          minigameRefusal = 'rop5-minigame-controller-unbuilt';
        } else {
          minigameRefusal = null;
        }
        // (P5-C07) op241: the form-39 drive is loop-local (mg-montage.js);
        // SetMontageParam ([0x274]=match, [0x278]=mismatch, [0x27c]=cancel)
        // reads the S01 shared-case params {p0,p1,p2}.
        if (entry?.game === 'montage') {
          montage = createRoP5Montage({
            match: e.params.p0, mismatch: e.params.p1, cancel: e.params.p2, geometry: montageGeometry,
          });
          minigameMounted = null;
          minigameRefusal = null;
        }
        // [G-MG-2] op239: mount form 36 from the SET_27 row the S01
        // shared-case params {p0=row,p1=success,p2=fail} name
        // (SetLockPickParam @0x16524c). An out-of-range row is the dead
        // game (park releases, fires nothing); a missing sheet keeps the
        // named refusal in resolveParks.
        if (entry?.game === 'lockpick') {
          const sheet = tables?.sheets?.SET_27;
          if (!sheet) {
            lockpickGame = null;
            minigameRefusal = 'rop5-lockpick-row-unavailable';
            eventLog.push(`lockpick:row-unavailable:${e.params.p0}`);
          } else {
            lockpickGame = createRoP5LockPick(
              { rowIndex: e.params.p0, successScript: e.params.p1, failScript: e.params.p2 },
              {
                row: lockpickRowOf(e.params.p0), // null only when out of range
                rowCount: sheet.count,
                geometry: typeof lockpickGeometry === 'function'
                  ? lockpickGeometry({ ...e, row: e.params.p0, success: e.params.p1, fail: e.params.p2 })
                  : (lockpickGeometry ?? {}),
              },
            );
            minigameMounted = null;
            if (lockpickGame.done) { // dead-form leg: fires nothing
              session.resolveMinigameLockpick(null);
              eventLog.push('lockpick:dead-row');
              lockpickGame = null;
              minigameRefusal = null;
            } else {
              minigameRefusal = null;
            }
          }
        }
        // [P5-C31] op240: mount form 37 from the S01 params
        // {p0=row,p1=success,p2=cancel}. Geometry is FORM data (element
        // +0x1c rects), resolved by mountJigsow; until it exists the park
        // HOLDS (cut-in parsed-gate precedent) — never an invented board.
        if (entry?.game === 'jigsow') {
          jigsowPending = { row: e.params.p0, success: e.params.p1, cancel: e.params.p2 };
          minigameMounted = null;
          minigameRefusal = null;
          mountJigsow();
          if (jigsow) minigameRefusal = null;
        }
        // [P5-C32] op242: mount form 38 from the S01 params
        // {p0=row,p1=success,p2=cancel} (SetScratchParam @0x167ef0). The
        // SET_29 row builds the card; an unbuildable row is the named
        // refusal. Fore sizes are host art, absent = unrevealing card.
        if (entry?.game === 'scratch') {
          try {
            const row = roP5ScratchRowFromTables(tables, e.params.p0);
            const ev = { ...e, row: e.params.p0, success: e.params.p1, cancel: e.params.p2 };
            // Fore sizes: host opt first; otherwise the art mount's image
            // sizes for cuts 2.. (native reads w/h @0x167ffe). Unloaded
            // sets resolve null and are late-applied in frame().
            const mountSizes = () => {
              const out = [];
              for (let i = 0; i < row.foreCount; i += 1) {
                out.push(roP5MountRawImageSize(mount, row.imageId, i + 2));
              }
              return out.some((s) => s) ? out : null;
            };
            const sizes = typeof scratchForeSizes === 'function'
              ? scratchForeSizes(ev) : scratchForeSizes ?? mountSizes();
            scratchGame = createRoP5Scratch({
              row, success: e.params.p1, cancel: e.params.p2,
              foreSizes: sizes ?? undefined, origin: scratchOrigin ?? scratchGeometry?.origin ?? undefined,
              geometry: scratchGeometry,
            });
            scratchPointer = [];
            scratchRefusal = null;
            minigameMounted = null;
            minigameRefusal = null;
            eventLog.push(`scratch:row${e.params.p0}:img${row.imageId}`);
          } catch (err) {
            scratchGame = null;
            scratchRefusal = `rop5-scratch-row-unbuildable:${String(err?.message ?? err)}`;
          }
        }
        // [p5-C33] op243: mount form 40 from the S01 params
        // {text=code,p1=ok,p2=fail} (SetKeypadParam @0x16476c). It
        // releases on its OWN exit edge through the S01 verb below.
        if (entry?.game === 'keypad') {
          keypadMachine = createRoP5Keypad({
            code: e.params.text, okScript: e.params.p1, failScript: e.params.p2,
          });
          keypadMachine.geometry = keypadGeometry;
          keypadQueue = [];
          minigameMounted = null;
          minigameRefusal = null;
        }
        // [P5-C34] op244: mount form 41 from the S01 params
        // {p0=target,p1=success,p2=cancel} (SetRollNumberLockParam
        // @0x1678b0). Stepped below; terminal fires [0xd8] via the verb.
        if (entry?.game === 'roll_number_lock') {
          rollCtl = createRoP5RollNumberLock({
            target: e.params.p0, success: e.params.p1, cancel: e.params.p2,
            patchPolicy: playPatchPolicy,
          });
          rollCtl.geometry = rollGeometry;
          rollDrag = null;
          minigameMounted = null;
          minigameRefusal = null;
          eventLog.push(`roll-open:target${e.params.p0}`);
        }
        // [G-MG-7] op245: mount form 42 from the S01 params
        // {dial,b,p5,p6} (SetDialLockParam @0x1628c0). Geometry is
        // host-published (dialCenter), surface centre for presentation.
        if (entry?.game === 'dial_lock') {
          const ev = {
            ...e, enabled: e.params.dial === 1, targets: e.params.b,
            success: e.params.p5, cancel: e.params.p6,
          };
          const host = typeof dialCenter === 'function' ? dialCenter(ev) : null;
          dialMachine = createRoP5DialLock(
            {
              enabled: ev.enabled,
              targets: Array.isArray(e.params.b) ? e.params.b : [],
              successScript: e.params.p5,
              cancelScript: e.params.p6,
            },
            {
              cx: host && Number.isFinite(host.cx) ? host.cx : surface.width / 2,
              cy: host && Number.isFinite(host.cy) ? host.cy : surface.height / 2,
              radius: host && Number.isFinite(host.radius) && host.radius > 0
                ? host.radius
                : Math.min(surface.width, surface.height) / 3,
              geometry: host?.geometry ?? null,
              patchPolicy: playPatchPolicy,
            },
          );
          dialPointer = { down: null, move: null, up: false, cancel: false };
          dialSoundsPlayed = 0;
          dialCancelRect = host && host.cancelRect ? host.cancelRect : null;
          minigameMounted = null;
          minigameRefusal = null;
        }
        eventLog.push(`minigame:${entry ? entry.game : e.op}`);
        break;
      }
      // ---- [p5-GA] FC H-FC1: mount the GAME-OVER popup (op255 → form 59,
      // `ShowPopup_CostToken` @0x176c28, `__StartUp` type 5 @0x176c54). The
      // park byte [ev+0x23c] @0x1423c6 stays 0 (the loop never writes it); the
      // player's release-inside NO @0x1762fa queues `answerGameOverRetryGiveUp`,
      // drained below into `session.answerGameOverRetry(false)`
      // (`RunGameOverRetryScp` @0x142454: strb #1,[ev+0x23c] @0x142468 + the
      // give-up fire @0x14247e). With the surface mounted the `retry` park
      // WITHHOLDS instead of freezing the pump — the same inq-open/subs shape.
      // Offline the 0x33/0x1d retries never land, so a YES / un-mounted walk
      // still stops at the named seam (never an auto-give-up). ----
      // ---- [p5-S02] P5-C42: mount the TIME-UP card (op256 -> form 59
      // OnlyText, SetPopupTimeUp @0x142554). The park byte [ev+0x248] stays
      // 0 (the loop never writes it); the player's YES/NO queues
      // `answerPopupTimeUpYes/No`, drained below into
      // `session.answerPopupTimeUp(yes)` (PopupTime_PopupCB @0x13e50c: fire
      // the picked id ABSOLUTE, then [ev+0x248]=1). Both answers are local;
      // without the surface the named park stands — never an auto-answer. ----
      case 'popup-timeup': { // op256 SetPopupTimeUp @0x142554: {a:yes, b:no}
        const opened = router?.vmOpen?.('timeup', {
          yesScript: e.a, noScript: e.b, tables,
        });
        if (!opened?.opened) {
          withholdOrRefuse('timeup', `rop5-play-wait-unported:timeup(player-answer-pending)${opened?.refusal ? `:${opened.refusal}` : ''}`);
        }
        break;
      }
      case 'gameover-retry': { // op255 SetGameOverRetryPop @0x1423bc: {a:retry, b:giveup}
        const opened = router?.vmOpen?.('gameover', {
          retryScript: e.a, giveUpScript: e.b, tables,
        });
        if (!opened?.opened) {
          withholdOrRefuse('gameover', `rop5-play-wait-unported:retry(player-answer-pending)${opened?.refusal ? `:${opened.refusal}` : ''}`);
        }
        break;
      }
      // ---- [p5-CA] BC H2: mount the investigation screens through the router.
      // The park lifts when the player's tap queues the matching verb, drained
      // per frame from `router.vmVerbs()`; without a router the named park
      // stands (resolveParks refuses the kind, mirroring the popup X-H4 arm). ----
      case 'inq-open': { // op150 StartInquiry @0x14908c: {text,a,b,c,d}
        const model = {
          question: typeof e.text === 'string' ? e.text : null,
          timeMs: (e.b | 0) * 1000, // secs operand @0x1490d4
          // [p5-S06] P5-C28: StartInquiry stores [ev+0x15a]=c / [ev+0x15c]=d
          // (@0x149108/@0x149110) — the L-empty / timeout fail scripts.
          failScripts: { c: e.c, d: e.d },
        };
        const existing = router?.vmViewOf?.('inquiry');
        if (existing) {
          // StartInquiry reuses form 0x1f @0x1490ac-c0 -> SetInquiryState(0);
          // the gauges [0x27e]/[0x280] live on the reused form.
          router.vmSetView('inquiry', createRoP5Inquiry({ ...model, gauges: existing.gauges }));
        } else {
          const opened = router?.vmOpen?.('inquiry', model);
          if (!opened?.opened) {
            withholdOrRefuse('inq-open', `rop5-play-wait-unported:inq-open${opened?.refusal ? `:${opened.refusal}` : ''}`);
          }
        }
        break;
      }
      case 'inq-ans': { // op152 SetInquiryAns @0x17f548: inject the 7 answers
        const view = router?.vmViewOf?.('inquiry');
        // [p5-S05] P5-C02: SelectCurAns @0x17f0b6-c0 reads s16 SET_26[id*12];
        // resolve the static table per slot so the QuestBut verb can carry the
        // consequence result (ExitInquiryAns @0x140c80).
        const answers = e.answers ?? [];
        const results = answers.map((id) => {
          if (id === -1) return null;
          const rec = roP5InquiryAnsRecord(tables, id);
          return Number.isInteger(rec.result) ? rec.result : null;
        });
        if (!view || !router.vmSetView('inquiry', roP5InquirySetAnswers(view, answers, results))) {
          session.resolveInquiryOpen();
          session.resolveInquiryAns(); // no frame mounted: don't strand the walk
        }
        break;
      }
      case 'inquiry-close': { // op154 CloseInquiry @0x149494 (the 'inquiry' park)
        // [p5-S06] P5-C28: CloseInquiry enters state 3 (the [0x98] closing
        // motion); its end runs InitInquiry + RunEventScript([0x266]) + SetDead
        // through roP5InquiryTick -> session.inquiryClosed (frame teardown).
        const view = router?.vmViewOf?.('inquiry');
        if (view) router.vmSetView('inquiry', roP5InquiryClose(view));
        break;
      }
      case 'inq-damage': { // op153 SetInquiryDamage @0x14944c: gauge + flash
        const view = router?.vmViewOf?.('inquiry');
        if (e.armed && view) {
          const r = roP5InquiryDamage(view, e.a, e.b); // TakeDamage @0x17f0d4
          router.vmSetView('inquiry', r.view);
          // [p5-S06] P5-C28: a heal at full gauge / zero delta never reaches
          // CheckAndSetGaugeMot's release and re-arms [0x162] @0x149474 — a
          // native hang, unshipped; refuse by name instead of stranding.
          if (r.stuck) refuse(`rop5-play-inquiry-damage-unanimated:side${e.a}:delta${e.b} (TakeDamage @0x17f0d4 never reaches CheckAndSetGaugeMot's release; [ev+0x162] re-armed @0x149474 — a native hang, unshipped)`);
        }
        break;
      }
      case 'inq-gauge': { // [p5-S04] P5-C22 op151 SetInquiryGauge @0x140c3c:
        // SetGaugeMot(0,1,v) op==1 = the cell-preview arm (the gauge is not
        // stored). applied iff the inquiry form (0x1f) exists @0x140c50.
        const view = router?.vmViewOf?.('inquiry');
        if (e.applied && view) router.vmSetView('inquiry', roP5InquiryGaugePreview(view, e.v));
        break;
      }
      case 'clue': case 'clue-get': { // [p5-S04] P5-C05 op155/156 UI sound
        // (op155 0x4d @0x17faec; op156 0x4e @0x17fb6e; a duplicate GetClue
        // carries soundId null and is silent @0x17fb46). 'clue-end' is recorded
        // only (no sound @0x17fb08).
        if (Number.isInteger(e.soundId)) {
          try { audio.playUiSound(e.soundId); } catch { /* UI-table channel unproven (G §1.4), like SelectAns */ }
        }
        break;
      }
      case 'subs-damage': { // [p5-S04] op161 AddSubsDamage @0x140e0c
        const view = router?.vmViewOf?.('subs');
        if (view) {
          // [p5-S04] SetFightSpr(1) @0x140964 / GetStepValue @0x1408f0 danger
          // sprites are the fight-art host lane — surface withheld by name.
          router.vmSetView('subs', Object.freeze({ ...roP5SubsDamage(view, e.delta), meter: e.meter }));
        }
        withheld.push({ k: 'subs-damage', name: 'rop5-play-surface-unmounted:fight-spr (SetFightSpr(1) @0x140964 / GetStepValue @0x1408f0)' });
        break;
      }
      case 'subs-end': { // [p5-S04] op162 EndSubs @0x149b5c
        // SetDeadAllEventUiForm(0x22) @0x149b64 closes the inquiry/insight
        // forms; a b==0 close also tears the subs form down (@0x149b82-8e).
        router?.vmClose?.('inquiry');
        router?.vmClose?.('insight');
        if (!e.success) {
          subsIntro = null;
          router?.vmClose?.('subs');
        } else {
          const view = router?.vmViewOf?.('subs');
          if (view) {
            router.vmSetView('subs', roP5SubsSetEndSucMot(view));
            // [p5-S04] the state-12 ChangeMotSpr(5,[0xf8]) motion is form art,
            // withheld by name. [p5-S06] P5-C26: the [0xf8] end loops (5,[0xf4])
            // (@0x180c0e) and the chain now WAITS for the player's AllTouch
            // (@0x180086 -> (5,[0xfc])); the [0xfc] end runs CloseSubs(-1)
            // (@0x180c2a), whose `close:true` resolveSubs tears the form down.
            withheld.push({ k: 'subs-end', name: 'rop5-play-surface-unmounted:subs-end-success-motion' });
          }
        }
        break;
      }
      case 'subs-start': { // op158 StartSubs @0x149b98: {idx,text,n} — the 5 clue rows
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
        const clueTexts = [0, 1, 2, 3, 4].map((col) => getRoP5SubsClue(tables, e.idx, col));
        const clueAns = [0, 1, 2, 3, 4].map((col) => getRoP5SubsAns(tables, e.idx, col));
        subsIntro = { idx: e.idx, text: e.text, n: e.n, clueTexts, clueAns };
        break;
      }
      case 'subs-question': { // op160 SetSubsQuestion @0x1493ac
        // [p5-S05] SetSubsQuestion acts only on an existing form 0x22
        // (CheckExistForm @0x1493c6, cbz @0x1493ca): with the form gone the op
        // passes without mounting. A-01: the form is now RETAINED across the
        // quiz (state 10), so this only trips when there is truly no form.
        if (!router?.vmViewOf?.('subs') && !session.subsState().open) {
          subsIntro = null;
          withheld.push({ k: 'subs-question', name: 'rop5-play-subs-question-no-form (SetSubsQuestion @0x1493ca: no form 0x22)' });
          break;
        }
        // [p5-DA] CC H-CC3 + plan B: mount the screen (stashed intro model)
        // and inject the two byte-lanes of SetQuestion @0x18045c: a = the
        // ANSWER COLUMN -> [form+0x13a] via GetSpSubsAns @0x18d82a (@0x180560)
        // and the reveal ceiling u16[SET_25 row*24 + 2] -> [form+0x130]
        // (@0x18048e). The clue tap then runs the plain-ADC == verdict
        // (@0x18035e-62) and `roP5SubsTick` counts the 100/-10 chain
        // (@0x1806fe) to the state-10 release (@0x1803e4-8).
        const hadIntro = subsIntro !== null;
        const intro = {
          ...(subsIntro ?? { idx: -1, text: null, n: 0, clueTexts: [], clueAns: [] }),
          // [p5-S04] carry the op158-armed [ev+0x182] meter into the view.
          meter: session.subsState().meter,
        };
        subsIntro = null;
        let v = router?.vmViewOf?.('subs');
        if (!v) {
          const opened = router?.vmOpen?.('subs', intro);
          if (opened?.opened === true) v = router.vmViewOf('subs');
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
          v = roP5SubsAnswer(v, getRoP5SubsAns(tables, v.idx, e.a));
          const rv = roP5SubsRevealCount(tables, v.idx);
          if (rv !== null) v = roP5SubsReveal(v, rv);
          router.vmSetView('subs', v);
        } else {
          withholdOrRefuse('subs', 'rop5-play-wait-unported:subs(no-form)');
        }
        break;
      }
      case 'subs-film-mot': // op159 ChangeFilmMot — film-strip art is the P5-BB lane (recorded)
        withheld.push({ k: 'subs-film-mot', mot: e.mot, name: 'rop5-play-surface-unmounted:subs-film' });
        break;
      case 'insight-start': { // op163 StartInsight @0x148e4c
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
        if (!router?.vmViewOf?.('insight')) {
          const opened = router?.vmOpen?.('insight', {
            stage: 'title', // [p5-S06] StartInsight -> SetInsightState(0) @0x148e4c
            text: typeof e.text === 'string' ? e.text : null,
            candles: e.candles, // c == -1 resolved to [ev+0x185] in the VM @0x148e82-8c
            left: insightCols(e.a),
            right: insightCols(e.b),
            scripts: [e.d, e.e], // [0x394]/[0x398] @0x17cde8/f6
            solution: [
              roP5InsightAnswerKey(tables, e.a).solution,
              roP5InsightAnswerKey(tables, e.b).solution,
            ],
          });
          if (!opened?.opened) withholdOrRefuse('insight', `rop5-play-wait-unported:insight${opened?.refusal ? `:${opened.refusal}` : ''}`);
        }
        break;
      }
      case 'insight-continue': { // [p5-S04] P5-C05 op164 ContinueInsight @0x148de0
        // SetInsight @0x148e2c reuses an open form 0x16 (or opens one at
        // @0x148e10) with the op's a/b columns and the current [ev+0x185]
        // candles; state 1 re-arms [ev+0x184] (the insight park).
        const model = {
          text: null,
          candles: e.candles, // s8 [ev+0x185] @0x148e1c
          left: insightCols(e.a),
          right: insightCols(e.b),
          scripts: [e.c, e.d], // op164 c/d are the success/failure scripts @0x148e1c-24
          solution: [
            roP5InsightAnswerKey(tables, e.a).solution,
            roP5InsightAnswerKey(tables, e.b).solution,
          ],
        };
        const cur = router?.vmViewOf?.('insight');
        let entered = false;
        if (cur && !cur.done) {
          router.vmSetView('insight', roP5InsightContinue(cur, model));
          entered = true;
        } else {
          const opened = router?.vmOpen?.('insight', {
            stage: 'intro', // [p5-S06] ContinueInsight -> SetInsightState(1) @0x148de0
            fresh: true,
            text: null,
            candles: e.candles,
            left: model.left,
            right: model.right,
            scripts: model.scripts,
            solution: model.solution,
          });
          if (!opened?.opened) withholdOrRefuse('insight', `rop5-play-wait-unported:insight${opened?.refusal ? `:${opened.refusal}` : ''}`);
          else entered = true;
        }
        // [p5-S06 mfix] A-04: ContinueInsight calls SetInsightState(1) on the
        // live or the fresh form (`movs r1,#1; bl` @0x148e32-34) and the S1 arm
        // ends in UI sound 86 with no early exit (`movs r1,#0x56` @0x17d234 ->
        // PlayUISoundFx @0x10f758) — every op164 plays it, as the op163 title
        // tap's S1 entry does.
        if (entered) {
          try { audio.playUiSound(ROP5_INSIGHT_NATIVE.sounds.intro); } catch { /* PlayUISoundFx best-effort */ }
        }
        break;
      }
      case 'fight-start': // [p5-S13] S09 U2: StartFight @0x140a2e writes GS+0x2c1b0 = 10
        dPass = { ...dPass, fightByte: 10 };
        // [p5-S14] P5-C70 F-05: the StartFight tail SetFightSpr(0) @0x140a32 meets the full gauge
        // (GetStepValue(10) = -1 @0x140956): no sprite is created or changed.
        fightSpr = setRoP5FightSpr(fightSpr, roP5FightStep(10), roP5FightArt(tables).small);
        break;
      case 'fight': // [p5-S13] S09 U2: AddFightValue @0x1409e4-fe (clamped 0..10) — the carried image
        dPass = { ...dPass, fightByte: e.damage & 0xff };
        // [p5-S14] P5-C70 F-05: AddFightValue's tail SetFightSpr(0) @0x140a0a: the four sprites take the
        // gauge step's motions on set u16[SET_40+0x28] (289). GetStepValue reads the byte only under the
        // fight gate [ev+0x13d] (@0x1408f2); the inquiry/subs legs are S18's (-1 here).
        fightSpr = setRoP5FightSpr(
          fightSpr,
          session?.vmRunnerState().fight?.gate === true ? roP5FightStep(e.damage) : -1,
          roP5FightArt(tables).small,
        );
        break;
      case 'fight-exit': // [p5-S14] op149 ExitFight @0x140a8c -> InitFight -> FreeFightSpr @0x140a3c
        fightSpr = [null, null, null, null];
        break;
      case 'staff-start': { // [p5-S14] P5-C71: op196 StartStaff @0x14992c
        // ManageShowForm<cFormStaffroll>(1, 0x48) @0x14996e opens form 72 and the tail
        // SetDeadAllEventUiForm(0x48) @0x14997a closes the other event UI forms: the router-mounted
        // inquiry (31) / insight (22) go, as on every SetDeadAllEventUiForm leg this loop mirrors.
        if (router?.vmClose) {
          router.vmClose('inquiry');
          router.vmClose('insight');
        }
        // The same tail closes the talk forms 7/6/2 (TalkN/TalkB/TalkS: ManageShowForm(ev, 0, id, 0)
        // @0x149300/@0x149310/@0x149320). That leg SetDeads the form (@0x147094-b0) and leaves [ev+0x3f]
        // alone, so the mounted line leaves the screen while printWindow stays (72007, the only op196,
        // prints no line after it).
        print = null;
        staffCapture = null;
        try {
          // [ev+0x1f8]=1, count = the SET_38 rows, speed 5, wrapW = W-60, row 0 at y = H (@0x149936-62)
          staff = startRoP5Staff(createRoP5Staff(tables, { viewW: surface.width, viewH: surface.height, rowHeight: staffRowHeight }));
        } catch (err) {
          staff = null;
          refuse(`rop5-play-staff:${String(err?.message ?? err).slice(0, 120)}`);
        }
        break;
      }
      case 'deadscreen': // [p5-S14] P5-C70: op186 SetDeadScreen(u16@8 == 1, s16 a1, s8 a2) @0x142308 on the live screen
        deadScreen = setRoP5DeadScreen(deadScreen ?? createRoP5DeadScreen(), { on: e.a === true, addend: e.b, align: e.c }, {
          tables, viewW: surface.width, viewH: surface.height,
        });
        break;
      case 'timer':
        // [p5-S03] P5-C20: ops 228-234 land in the session's timer lanes
        // (StartTimer @0x1501b4 & friends); the event is the host's receipt —
        // the live state publishes through session.vmTimerState() in sceneView.
        break;
      case 'timer-expire':
        // DrawTimer/ProcTimer2 call ExitQTE @0x1515be/@0x15107e; the direct
        // AddTimerTime/2 expiry tails do not. The session records that call.
        if (e.exitQte) roP5QteExit(qteEngine); // [p5-S13] idempotent: the VM already ran gs.exitQte in DrawTimer/ProcTimer2
        break;
      case 'timer-checkpoint':
        break; // [p5-S03] fired inside the session (DrawTimer @0x151578); receipt only
      default:
        applySceneMediaEvent(e);
        break;
    }
  }

  function applySceneMediaEvent(e) {
    if (e.k === 'mono') {
      monoState = roP5BeginMono(e, slotFonts.slot0, measureBytes);
    } else if (e.k === 'map-name') {
      mapNameState = roP5BeginMapName(tables, session?.mapState?.().cur ?? fieldMap);
    } else if (e.k === 'focusline' || e.k === 'fx') {
      screenFx = roP5ApplyScreenFxEvent(screenFx, e);
    } else if (e.k === 'obj' && fieldView && Number.isInteger(fieldMap) && Number.isInteger(e.args?.[0])) {
      rop5RecordAutoObjState(
        autoObjState,
        fieldMap,
        e.args[0],
        rop5ObjEventPatch(e, objShowBit(fieldMap, e.args[0]) === 1),
      );
      fieldView = rop5ApplyAutoObjSetting(fieldView, autoObjState, fieldMap, {
        objShow: (uid) => objShowBit(fieldMap, uid),
        tables,
      });
    }
  }

  // [p5-CA] A park a mounted screen owns: with a router the frame is up and
  // the tap will drain the verb (the park simply waits); without one the named
  // unported refusal stands (it must not strand the walk as a silent pass).
  function withholdOrRefuse(kind, refusalMsg) {
    if (router?.vmViewOf?.(kind)) return; // screen is mounted: the tap releases it
    refuse(refusalMsg);
  }

  /** [p5-S07] op258 req 0x4c: bridge Present @0x20c74c -> OnHttpSuccess @0x188266 ->
   *  GameScript_NetCB @0x10fd2e. Same-frame offline reply (the port's net policy). */
  function answerPresent(e) {
    const idx = Number.isInteger(e.itemIndex) ? e.itemIndex : (Array.isArray(e.args) ? e.args[0] | 0 : -1);
    const { response, changed } = hostProfile.present(idx);
    if (changed) persistHost(); // @0x20c8d0 persists before the reply
    netLog.push(`present:${idx}:RST${response.RST}`);
    if (response.RST === 1 && (response.QTY ?? 0) > 0) { // @0x1882ca ble skips GetItem
      serverData.createItem(1); // @0x1882dc
      serverData.getItem(0, response.ITEM_TYPE ?? 0, response.QTY, response.TOTAL_QTY ?? 0, response.PROFILE_CARD_IDX ?? 0); // @0x1882f4
    }
    if (response.RST === -2) { session.resolveNet(); return; } // beq.w @0x10fd4c -> @0x10fe98
    if (response.RST !== 1) { refuse(`rop5-play-present-no-release:${idx}:RST${response.RST} (GameScript_NetCB @0x10fd46 never re-arms [0x36d])`); return; }
    const it = serverData.item(0);
    if (!it || it.type !== 3) { session.resolveNet(); return; } // @0x10fd5e
    const card = s16(it.card); // ldrsh [r3,#8] @0x10fd64
    const art = rop5ProfileArtIdx(tables, card);
    if (art === null || !extraPop.add(2, art, extraPopCB)) { // AddExtraPopup(2, art, this, GameScript_ExtraPopCB)
      refuse(`rop5-play-present-artwork-unqueued:${card} (AddExtraProfileArtworkPop @0x10bb7c returns without a callback)`);
      return;
    }
    presentHold = true; // [0x36d] now waits for the popup's end, not for this reply
    netLog.push(`present-artwork:${card}->${art}`);
  }

  /** Net stub execution (PORT-PLAN §10 + G §3): locate the enumerated row
   *  by its head-pinned req id, answer from local data, release the wait
   *  (the reply sets `[eng+0x36d]` — `resolveNet`). Unknown req = named
   *  refusal; never a silent success. */
  function answerNetwork(e) {
    if (e.op === 208 || e.clearChapter === true) {
      applyChapterClear(e);
      session.resolveNet();
      return;
    }
    if (e.req === 0x4c) { answerPresent(e); return; }
    if (typeof e.req === 'number') {
      const explicit = typeof e.cb === 'string' && e.cb.length > 0 ? findRoP5Net(e.cb) : null;
      if (explicit && explicit.req === e.req) {
        answerRoP5Net(explicit.name);
        netLog.push(explicit.name);
        session.resolveNet();
        return;
      }
      const rows = ROP5_NETCBS.filter((r) => r.req === e.req);
      if (rows.length === 0) {
        refuse(`rop5-play-netcb-unknown-req:0x${e.req.toString(16)}`);
        return;
      }
      const row = rows.find((r) => r.name.startsWith('cGameScript::')) ?? rows[0];
      answerRoP5Net(row.name); // shape-validating answer (throws by name)
      netLog.push(row.name);
      session.resolveNet();
      return;
    }
    if (e.req === 'save119' || e.req === 'save121') {
      netLog.push(`offline-save:${e.req}`);
      uploadExtras(e.req);
      uploadCollection(e.req);
      session.resolveNet(); // the save leg completed through `doSave`
      return;
    }
    refuse(`rop5-play-netcb-unknown-req:${String(e.req)}`);
  }

  /** Park releases from REAL state (M-play §4). Unported kinds refuse. */
  function resolveParks(waits) {
    for (const w of waits) {
      if (w === 'text' || w === 'choice') continue; // tap-driven (§3)
      if (w === 'delay-frames' || w === 'delay-ms') continue; // clock inside the session
      // [p5-AA] Z-H3: `obj` is poll-driven inside the session — the engine's
      // `procEvent` (@0x110344 -> @0x10d35a, AND at @0x10d398) completes the
      // thread on its own; the loop just waits the frames.
      if (w === 'obj') continue;
      // [p5-AA] Z-H3: `fight` runs its byte-proven 8-frame countdown in the
      // poll (@0x140a90 via stepRoP5Fight) — including the fail-script leg
      // (@0x140abc, -1 sentinel @0x140ac0). The loop waits it out.
      if (w === 'fight') continue;
      // [p5-AA] X-H4: a shown popup is released by the player's answer
      // through the router form (the @0x13fce2 clear); while it is up the
      // park waits. Without a form (the router refused) the loop already
      // refused at the event — never a silent release here.
      if (w === 'popup') {
        roP5ResolvePopupPark(session, popupPark, extraPop, collStall, refuse);
        continue;
      }
      if (w === 'printbox') {
        session.resolvePrintBox(); // box mounted this frame; >=1 parked frame (UNKNOWN_PRINTBOX_OPEN)
        continue;
      }
      if (w === 'effdelay') {
        roP5ResolveEffDelayPark(effState, mount, session);
        continue;
      }
      if (w === 'voice') {
        const snap = audio.snapshot();
        const v0 = snap?.ch?.[4];
        if (!v0 || !v0.playing) session.resolveVoice(); // engine ChPlayVoice gate: nothing sounding -> done
        continue;
      }
      if (w === 'network') {
        if (presentHold) continue;
        session.resolveNet(); // offline answers land same-frame in `answerNetwork`
        continue;
      }
      if (w === 'field') {
        session.resolveField();
        continue;
      }
      if (w === 'camera') {
        session.resolveCamera();
        continue;
      }
      if (w === 'fadestate') {
        // [p5-CA] F-BD4: the fade is poll-driven inside the session
        // (ProcFadeState @0x13fec4 ramps `vmFadeState` to its limit). The loop
        // WAITS the ramp frames and publishes the live alpha (sceneView
        // fade0/fade1), never a same-frame release. Skip snaps it to the end.
        continue;
      }
      if (w === 'flashlight') {
        // [p5-CA] op247: the field.js model's own poll (@0x110478 -> @0x117355)
        // ends on the idle state; a re-activation transitions and releases when
        // the radius reaches idle. Poll-driven — the loop waits, no verb faked.
        continue;
      }
      if (w === 'cutin') {
        // [p5-CA] BB H-A: a cut-in is a full-screen image the PLAYER watches —
        // the loop never auto-answers it (BA §7). With the `art` adapter
        // mounted (the real app) the model self-ends on the sprite wrap
        // (@0x141d08 IsEnd -> InitCutIn), and frame() releases it. WITHOUT art
        // (the offline census) there is no completion signal, so the named park
        // stands — never a premature release that would run the thread past the
        // cut-in into unseen code. If the art set FAILED to load (null, a 404),
        // the sprite can never wrap, so the loop releases the parked frame with
        // the pixels withheld (silent-skip @0x192aac) rather than stalling.
        // [p5-HE] HB-H1: the park is driven by the mounted art cache, so the
        // gate is `mount` (an `art` adapter without a loadSetBytes transport
        // cannot resolve a set either — treated exactly like no art).
        if (!mount) { refuse('rop5-play-wait-unported:cutin'); continue; }
        if (cutin && !cutin.torn && mount.parsed(cutin.spriteSet) !== null) continue;
        session.resolveCutIn();
        cutin = null;
        continue;
      }
      if (w === 'closeup') {
        // [p5-CA] BB H-A: ProcCloseup @0x141e19 releases the THREAD once the
        // sprite action <= 0 (the loop-0 art stays up until a hide op201). Same
        // watched-image rule: with art, frame() steps + releases; a refused set
        // (404) releases the parked frame; offline the named park stands.
        if (!mount) { refuse('rop5-play-wait-unported:closeup'); continue; }
        if (closeup && !closeup.torn && closeupPark && mount.parsed(closeup.baseSet) !== null) continue;
        session.resolveCloseup();
        closeupPark = false;
        continue;
      }
      // [p5-CA] BC H2: the inquiry screen park is owned by the mounted router
      // frame; the player's banner tap (AllTouch -> resolveInquiryOpen) and the
      // QuestBut tap (SelectCurAns -> ExitInquiryAns @0x140c80, carrying the
      // SET_26 result [p5-S05]) queue the verb, drained per frame from
      // `router.vmVerbs()`. The loop waits for the tap.
      if (w === 'inq-open' || w === 'inq-ans') continue;
      // [p5-DA] CC H-CC3/4: the mounted subs/insight screens own their parks —
      // the clue tap runs the decoded verdict chain (resolveSubs queued by
      // roP5SubsTick's terminal fx) and the insight verdict machine ticks in
      // the frame section to the S7 ExitInsight(d|e) fire. The op158 leg is
      // the ENGINE'S PASS-THROUGH (state 0
      // -> ProcSubs returns done @0x1803d0/@0x10d8ce; the session poll clears
      // the thread op next tick), so an unmounted `subs` wait with busy=false
      // is NOT a park — it must not refuse. Only a BUSY chain (op160 armed
      // state 4 @0x1805ae) with no mounted form is the unported case.
      // [p5-S04] P5-C05 op161: the ProcSubsDamage countdown is poll-driven
      // inside the session (@0x140e5c, [0x183] -1/poll, done <= 0) — the loop
      // waits the 8 frames, never a same-frame fake.
      if (w === 'subs-damage') continue;
      if (w === 'subs') {
        if (router?.vmViewOf?.('subs')) continue;
        if (!session?.subsState?.().busy) continue;
        refuse('rop5-play-wait-unported:subs(no-form)');
        continue;
      }
      if (w === 'insight') {
        if (router?.vmViewOf?.('insight')) continue;
        refuse('rop5-play-wait-unported:insight(no-form)');
        continue;
      }
      if (w === 'printpopup') {
        // [p5-DA] CC H-CC2: op71 @0x13f0cc = ShowCommonPopup(3) @0x1518e8 +
        // SetCommonSubsStr -> [popup+0x144] (@0x12e3f8) + [ev+0x48]=1
        // (@0x13f10e); the release-inside AllTouch arm @0x12e34a clears
        // [ev+0x48] (types 1/2 NEVER respond, @0x12e326 `bls` gate) and
        // queues resolvePrintPopup. `view` is frame()'s local — the op71
        // string rides session.vmPrintState().popupText (vm.js @2637).
        if (!printPark) {
          const txt = session?.vmPrintState?.().popupText ?? null;
          const opened = router?.showScriptPopup?.(3, txt);
          if (opened?.opened) {
            printPark = true;
            eventLog.push('printpopup-open');
          } else {
            refuse(`rop5-play-wait-unported:printpopup${opened?.refusal ? `:${opened.refusal}` : ''}`);
          }
          continue;
        }
        continue; // a real form is up; the tap drains the verb
      }
      if (w === 'bgeffect') {
        session.resolveBGEffect();
        continue;
      }
      if (w === 'bigoal') {
        session.resolveBigGoal();
        continue;
      }
      if (w === 'inq-damage') {
        // [p5-S06] P5-C28: the op153 park releases when the gauge motion's
        // CheckAndSetGaugeMot reaches its release ([ev+0x162]=0 @0x17ef2a) —
        // driven by the mounted inquiry frame's tick, which queues the
        // `resolveInquiryDamage` verb. While the frame is up the park waits.
        if (router?.vmViewOf?.('inquiry')) continue;
        session.resolveInquiryDamage();
        continue;
      }
      if (w === 'deadscreen') {
        // [p5-S14] P5-C70 F-03: op186 parks on [ev+0x215]^1 (@0x1103d0 -> ProcDeadScreen @0x1420e0).
        // The byte clears only inside DrawDeadScreen (ChangeDeadScreenState's tail @0x1421b8-d6 on
        // entering state 3 or -1): frame()'s Render stage draws the screen and releases the park there.
        if (deadScreen && deadScreen.procFlag === 1) continue;
        refuse('rop5-play-deadscreen-unmounted (op186: no live dead screen holds [ev+0x215])');
        continue;
      }
      if (w === 'qte') {
        // [p5-S13] the op140-146 poll IS GameQuickTimeEvent::Update (gs.procQte):
        // the singleton releases the park on its own terminal (RunEventScript
        // win/lose, then ExitQTE) or answers 1 at once when idle. Every kind is
        // modelled, so the park simply holds — never a free win, never a refusal.
        continue;
      }
      // [p5-S01] P5-C06: the minigame parks. A mounted controller is stepped
      // by the frame's mounted section (it releases on its OWN terminal
      // through its `session.resolveMinigame*` verb, which fires the verdict
      // id band-relative). While mounted the park simply holds; with no
      // controller (its G-MG batch has not landed) the named refusal stands.
      // Loop-local drives: montage (P5-C07), lockpick [G-MG-2] (a
      // geometry-less lockpick mount refuses by name, audit A-02), jigsow
      // [P5-C31] (park HOLDS while form geometry arrives).
      if (w.startsWith('minigame-') && rop5MinigameForWaitKind(w)) {
        if (minigameMounted) continue;
        if (w === 'minigame-montage' && montage) continue;
        if (w === 'minigame-jigsow' && (jigsow || jigsowPending)) continue;
        if (w === 'minigame-keypad' && keypadMachine) continue;
        if (w === 'minigame-roll-number-lock' && rollCtl) continue;
        if (w === 'minigame-dial-lock' && dialMachine) continue;
        if (w === 'minigame-scratch' && scratchGame) continue;
        if (w === 'minigame-scratch' && scratchRefusal) {
          refuse(`rop5-play-wait-unported:${w}:${scratchRefusal}`);
          continue;
        }
        if (w === 'minigame-lockpick' && lockpickGame) {
          if (lockpickGame.refusals.length === 0) continue;
          refuse(`rop5-play-wait-unported:${w}:${lockpickGame.refusals[0]}`);
          continue;
        }
        refuse(`rop5-play-wait-unported:${w}:${minigameRefusal ?? 'rop5-minigame-mount-missing'}`);
        continue;
      }
      if (w === 'mapname') { // op79 ProcMapName @0x147b18: the map-name banner fade
        session.resolveMapName();
        continue;
      }
      if (w === 'mono') { // op72-74 ProcMonoFade @0x13f198: a full-screen fade motion
        session.resolveMonoFade();
        continue;
      }
      if (w === 'subfield') {
        // [p5-DA] op250/251: the engine resolves this barrier on the FIRST
        // poll while the slm subfield mode is 0 (@0x10d73d -> default arm
        // @0x10d8ce returns 1); a dialogue scene never mounts a field
        // (K-scene §8), so the same-frame release IS the engine behaviour.
        session.resolveSubField();
        continue;
      }
      // ---- [p5-BA] seams the seam census (`.analysis/rop5/audit/BA-seams.md`)
      // put at the top and that the HOST can drive with a byte-cited verb,
      // none of which needs a surface the port has not landed. ----
      if (w === 'clue') {
        // [p5-BA]/[p5-S04] GameEvSpClue parks op155 (state-1 ramp) and op156
        // (state-2 reveal) on @0x110392 -> @0x140dd4 -> ProcClue @0x17fb78. The
        // ramp/reveal advance inside the session poll + Draw stage (like
        // `obj`/`fight`), so the loop just waits — no invented verb. The pixels
        // are the DrawClue record `sceneView()` feeds to `roP5ClueDrawFx`.
        // ProcClue returns 0 forever outside states 1/2 (@0x17fbea): the only
        // way there is GetClue on an ACQUIRED slot (state 0, @0x17fb46-4c) — the
        // engine never releases it either, so refuse by name instead of hanging.
        const cs = session.vmClueState();
        if (cs.state !== 1 && cs.state !== 2) {
          refuse(`rop5-play-clue-park-dead:state${cs.state} (ProcClue @0x17fbea returns 0 outside states 1/2 — GetClue on an acquired slot @0x17fb44)`);
        }
        continue;
      }
      if (w === 'staff') {
        // [p5-S14] P5-C71: op196 StartStaff parks on [ev+0x1f8]^1 (@0x11041c -> ProcStaff @0x14163c).
        // The byte clears only in InitStaff @0x1497c6, reached from DeleteStaff @0x149854 when the
        // last row scrolls off the top: frame()'s Render stage draws/steps the roll and releases it.
        if (staff && staff.active) continue;
        refuse('rop5-play-staff-unmounted (op196 StartStaff @0x14992c: no SET_38 roll model)');
        continue;
      }
      if (w === 'focusline' || w === 'effect') {
        // [p5-BA] op171 (@0x11f2a4) and op177/178/179/181 (@0x11f218/25e/
        // 23c/280 — the mode-byte predicates): the engine's FX object ends
        // its animation in the DRAW step and the poll goes done; nothing
        // asks the PLAYER anything. The loop takes the fadestate/bgeffect
        // policy (motion advances, pixels withheld until the painter lane
        // mounts the FX sets): release via the published verbs.
        if (w === 'focusline') session.resolveFocusLine();
        else session.resolveEffect();
        continue;
      }
      if (w === 'switch') {
        // op117/118/210 SetSwitchExtra @0x11bffc arms [eng+0x36d] and the
        // poll @0x1104ca waits the netFlag — the SAME byte the `network` arm
        // above resolves offline (PORT-PLAN §10 chapter-open answers open).
        netLog.push('switch-extra:offline([0x36d])');
        session.resolveSwitch();
        continue;
      }
      if (w === 'inquiry') {
        // op154 CloseInquiry @0x149494 arms [ev+0x163] ONLY when the Inquiry
        // form exists (@0x14946a cbz; the loop's isInquiryFormOpen is false,
        // so it already passes sync). resolveInquiry clears the byte, matching
        // the sync the closed form gives; the OPEN/ANSWER forms (op150/152)
        // stay the P5-BC handoff (they need a real answer).
        // [p5-S06] P5-C28: while the mounted frame is up the park WAITS for the
        // [0x98] closing end, which fires `inquiryClosed` (InitInquiry +
        // RunEventScript([0x266]) + SetDead) and tears the frame down.
        if (router?.vmViewOf?.('inquiry')) continue;
        session.resolveInquiry();
        // [p5-EA DC §3] CloseInquiry tears the inquiry frame down by name so a
        // host that raised it can lower it (router.vmClose removes the frame +
        // anything layered above it — SetDead @0x1a0634 + OnSpriteEnd).
        if (router?.vmClose) router.vmClose('inquiry');
        else if (router?.stackOf?.().some((f2) => f2.screen === 'inquiry')) router.close();
        continue;
      }
      if (w === 'retry') {
        // [p5-EA] HONESTY — the census auto-win removed. op255
        // SetGameOverRetryPop @0x1423bc is the DEATH screen: [ev+0x23c]=0
        // armed + StartNetwork 0x33 (@0x142398, CB @0x142511); the poll
        // @0x1104ba reads [0x23c] raw and the PLAYER answers it — Retry
        // re-fires the checkpoint segment (a DIFFERENT block, so this block
        // must not `done` here) and Quit ends the chapter (op83 -> title).
        // The loop used to write the answer byte same-frame, handing 120
        // death branches a false `done`. It is released ONLY by a host answer.
        // [p5-GA] FC H-FC1: with the game-over popup MOUNTED (op255 opened the
        // form 59 surface) the park WITHOLDS like every other live screen — a
        // real NO releases it through the drained `answerGameOverRetryGiveUp`
        // verb and the walk continues; the pump stays on the scene instead of
        // freezing at `phase='refused'`. Without a mounted surface (the offline
        // census) the named seam still stands — never a free give-up.
        // [p5-HA] GD-H1: the NO tap's release-inside leg closes the game-over
        // frame in its OWN handleTouch (`dispatchVmRow` -> {type:'close'}), so
        // `vmViewOf('gameover')` is already false the same frame; but the
        // give-up verb it queued has to drain AND the released [ev+0x23c] has to
        // clear the thread poll before this `retry` wait is gone. If the answer
        // verb is still in the queue (drain at @3397 is before resolveParks at
        // @3459, but a router without vmVerbs()/a re-entrant pump can leave it
        // one pump behind), holding the park while the answer is in flight is
        // what stops the give-up firing and then freezing at `refused` (the
        // ~1/3 `rop5-mobile-gameover-touch` flake). Refuse ONLY when neither the
        // view nor a pending answer exists — never a free give-up.
        const goVerbs = router?.peekVmVerbs?.() ?? router?.vmVerbs?.() ?? [];
        const goPending = goVerbs.some((v) => v.verb === 'answerGameOverRetryGiveUp'
          || v.verb === 'answerGameOverRetryConfirm');
        if (router?.vmViewOf?.('gameover') || goPending) continue;
        refuse('rop5-play-wait-unported:retry(player-answer-pending)');
        continue;
      }
      if (w === 'timeup') {
        // [p5-S02] P5-C42: op256 SetPopupTimeUp @0x142554 arms [ev+0x248]=0
        // and shows the form-59 card; the poll @0x1104c2 -> ProcPopupTimeUp
        // @0x14259c reads the byte raw and ONLY the player's callback writes
        // it (PopupTime_PopupCB @0x13e530, after firing the picked branch).
        // With the card mounted the park WITHHOLDS like the retry park; a
        // queued answer in flight also holds it. Without a surface the
        // named seam stands — never an auto-answer, never a dropped branch.
        const tuVerbs = router?.peekVmVerbs?.() ?? router?.vmVerbs?.() ?? [];
        const tuPending = tuVerbs.some((v) => v.verb === 'answerPopupTimeUpYes'
          || v.verb === 'answerPopupTimeUpNo');
        if (router?.vmViewOf?.('timeup') || tuPending) continue;
        refuse('rop5-play-wait-unported:timeup(player-answer-pending)');
        continue;
      }
      refuse(`rop5-play-wait-unported:${w}`);
    }
  }

  function selectTimeoutTick() {
    if (!session || !choiceOpen || inGameMenuUp() || backlogExists()) return;
    if (session.choiceTimerExpired?.(now()) !== true) return;
    // [p5-S02] P5-C01: engine expiry is the answer path with sel = -1
    // (ETimerDraw @0x14027c -> SetCloseMot @0x14495c -> SetSelectDead(-1) ->
    // RunSelectEvent @0x140520: [ev+0x120]=0 @0x14052a releases the op105
    // wait, default [0xfc] fires ADD). The VM verb performs the release and
    // publishes `select-timeout`; applyEvent fires the default branch and
    // the pump keeps running — no refusal, no halt.
    try {
      session.timeoutChoice();
    } catch {
      return; // the choice was answered first; nothing expired
    }
    choiceOpen = false;
    choiceState = null;
    choicePressedIdx = -1;
    selectDraft = null;
  }

  // [p5-S13] ProcQTE @0x140010 -> GameQuickTimeEvent::Update @0x11dedc, called
  // by the VM waiter poll once per op140-146 thread slot: a mini-rush group with
  // N op145 polls it N times per frame (RunOneTickImpl walks every slot,
  // @0x11012a-@0x110504). The return IS the poll result (1 done / 0 busy). On a
  // terminal the guest runs RunEventScript(id, 0, 0, b3=0) (@0x11e584 /
  // @0x11e45e: ADD [state+0x20]) and then ExitQTE; the port clears the VM
  // mirror first (resolveQTE), then fires. An un-loadable target is the
  // census's `branch-def-gated` seam, never a loop crash.
  function qteProc() {
    const r = roP5QteUpdate(qteEngine, touchParser);
    for (const id of r.se) playQteTouchSe(id);
    if (r.terminal) {
      const fired = r.fire;
      session.resolveQTE(fired);
      if (fired !== null) {
        try {
          session.runEventScript(fired, false);
        } catch (err) {
          refuse(`rop5-play-event:${String(err?.message ?? err)}`);
        }
      }
      eventLog.push(`qte:${fired === null ? 'none' : fired}`);
    }
    return r.done;
  }

  // [p5-S13] __PlayTouchSE @0x11d390: ChStopFx(2), ChSetVolFx(100, 2, 0),
  // ChPlayFx(id, 2, 1) = the reducer's FX play on channel 2 (stop first,
  // volume 100, single loop). An id the reducer refuses changes no verdict.
  function playQteTouchSe(id) {
    try {
      audio.playAudioEvent({ k: 'play', bus: 1, ch: 2, id, vol: 100, loop: 1, frames: 0 }, { patchPolicy: playPatchPolicy });
      audioLog.push(`play:1:2:${id}`);
    } catch { /* the verdict stands */ }
  }

  // [p5-EA DC §3] tear down a mounted VM frame BY NAME (router.vmClose),
  // so a screen layered under another still leaves when its own park
  // resolves — close() was top-of-stack only, which let a stale frame
  // swallow later touches. Falls back to close() if vmClose is absent.
  function teardownRouterScreen(screen) {
    if (router.vmClose) { router.vmClose(screen); return; }
    if (router.stackOf().some((f) => f.screen === screen)) router.close();
  }

  function drainRouterTerminalVerb(v) {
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
      try { session.answerGameOverRetry(yes); } catch (err) { refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      eventLog.push(`gameover-retry:${yes ? 'retry' : 'giveup'}`);
      teardownRouterScreen('gameover');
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
      if (!session.waits().includes('timeup')) { teardownRouterScreen('timeup'); return true; }
      try { session.answerPopupTimeUp(yes); } catch (err) { refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      eventLog.push(`popup-timeup:${yes ? 'yes' : 'no'}`);
      teardownRouterScreen('timeup');
      return true;
    }
    // [p5-S05] A-01: a subs release (ProcSubs state 10 @0x1803e4-8) keeps
    // form 0x22 open — only EndSubs/state-12 (`close:true`) tears the
    // stacked SCREEN down. ExitInsight @0x140e8c always tears form 22 down.
    if (v.verb === 'resolveSubs') {
      try { session.resolveSubs?.(v.close === true); } catch (err) { refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      eventLog.push(`resolveSubs:${v.close === true ? 'close' : 'release'}`);
      if (v.close === true) teardownRouterScreen('subs');
      return true;
    }
    return false;
  }

  function drainRouterVmVerb(v) {
    // [p5-DA] CC H-CC1/H-CC2: the popup-char close (@0x1440b2 -> @0x13fce0)
    // and the printpopup AllTouch release (@0x12e34a) also clear their
    // park mirrors here, so a following real op109-113 popup never
    // inherits a stale `popupPark`/`printPark`.
    if (v.verb === 'closePopup' && popupPark) closeAcquisitionPopup();
    if (v.verb === 'resolvePrintPopup') {
      printPark = false;
      teardownRouterScreen('popup'); // [p5-EA] the common-popup card frame leaves
    }
    if (drainRouterTerminalVerb(v)) return;
    const verbArgs = Array.isArray(v.args) ? v.args : null;
    if (verbArgs) {
      // [p5-S05] P5-C02: arg-carrying verbs FIRE (ExitInquiryAns
      // @0x140c94 / the insight S4 form SetSwitchEvent). An unloadable
      // target is the named play-event seam, never a throw out of frame().
      try { session[v.verb]?.(...verbArgs); } catch (err) { refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      eventLog.push(`${v.verb}:${verbArgs.join(',')}`); // e.g. 'resolveInquiryAns:14'
    } else {
      session[v.verb]?.();
    }
    // [p5-DA] ExitInsight @0x140e8c tears form 22 down — the stacked SCREEN
    // must leave with its park, or it swallows every later touch.
    if (v.verb === 'resolveInsight') teardownRouterScreen('insight');
  }

  function drainRouterPrePump() {
    // ---- [p5-GA] FC H-FC1 ordering fix: drain the router's queued park verbs
    // (and the route `enter-game` cross) BEFORE the script pump, so a tap that
    // answers a park lands in the SAME frame it was made. The engine writes the
    // answer byte in the form's own leg — `GameOverRetry_PopupCB` @0x14248d ->
    // `RunGameOverRetryScp` @0x142454 `strb #1,[ev+0x23c]` fires on the close-
    // sprite end, before the next script poll reads it (@0x1104ba). The old
    // post-paint drain made frame N refuse the (now un-mounted) park even
    // though the same frame's NO tap had already answered it — the death blocks
    // "stalled at refusal" one frame too early. ----
    if (!router) return;
    // [p5-S11 mfix A-01] PopupCB_BackToMainMenu YES -> exit-4 arm @0x151efe (CloseUI @0x151f0a, Pop(1,-1) @0x151f16,
    // Push(3,1,0) @0x151f24), enter-intro, and route appear -> PlayDirection_ChapterClear (@0x15ff20) run even
    // before a script session is constructed (main-menu route screen).
    drainWorldTransition();
    if (!session) return;
    for (const v of router.vmVerbs()) drainRouterVmVerb(v);
    // [p5-S12] drain the route-map `enter-game` leg (router case 2,
    // __CloseForm selector 2 -> RunNewGame @0x1600fc). A tap crosses through
    // `crossChapter` (continue / new-game); `ROP5_ROUTE_HEADS` is clear proof only.
    // Without a node on the record the crossing stays named-unpinned.
    const enter = router.takeEnterGame?.();
    if (enter) {
      const node = Number.isInteger(enter.node) ? enter.node : null;
      if (node !== null) {
        const r = crossChapter(node, { via: ROP5_ROUTE_ENTER_GAME_VIA });
        eventLog.push(`enter-game:cross:${node}->${r.leg}`);
        routeEvent = `cross:${node}->${r.leg}`;
      } else {
        routeEvent = `pending:${String(enter.via ?? '').slice(0, 40)}`;
        withheld.push({
          k: 'enter-game',
          via: String(enter.via ?? '').slice(0, 60),
          name: 'rop5-play-enter-game-node-unpinned (route tap reached the crossing; the selected node id is the P5-FC route-selection handoff — never a guessed block)',
        });
      }
    }
    // [p5-S09] P5-C44: EventProc_LoadingBtn @0x149f98 YES -> LoadDataType(1,0) @0x149fae + SetGameState(4,1) @0x149fc2.
    const loadReq = router.takeLoadRequest?.();
    if (loadReq) {
      // SetGameState(4,1) -> LoadState(1) @0x150cbc -> cGameInGameEvent::Init @0x1464b4: same in-game state, fresh event layer.
      // [p5-S11] U1: 'done' (not 'menu') keeps the app's pump on the loop; 'menu' handed the frame back to the title.
      resetSceneState();
      newSession();
      phase = 'done';
      const ld = loadDataType(1, 0, { via: loadReq.via });
      const pos = positionOf();
      // a loaded Dg already restored scvars/def; pos-only storage carries them (resumePosition's shape guards, posLanesOf)
      const pl = ld.dg === 'loaded' ? null : posLanesOf(pos);
      loadStateMap(4, { via: loadReq.via, fallback: pos && pos.chapter === chapter && Number.isInteger(pos.block) && pos.block >= 1000
        ? { kind: 'pos', block: pos.block, def: pl?.def ?? null, scvars: pl?.scvars ?? null } : null });
    }
    // [p5-S11] P5-C13: the leave-game / route-opened drain ran above (drainWorldTransition), before the enter-game leg.
  }

  function settleIdleSceneState(st) {
    // `done` only when the ENGINE is drained: idle script, no fired
    // flag, nothing pending/stacked/queued and no park. A branch fired
    // during this frame's event drain (select-answer -> RunEventScript)
    // keeps the loop alive for the next tick, exactly like [gm+0x58].
    if (phase !== 'scene' || st.state === 2 || st.gmFired) return;
    if (st.pending !== 0 || st.queue.length !== 0 || st.stacked.length !== 0) return;
    if (session.waits().length !== 0) return;
    // [p5-S09] cGameInGameEvent::Proc @0x149736-44: an idle engine with [ev+0xe9] enters map-load state 4
    if (session.takeLoadNextMap?.()) loadStateMap(4, { via: 'cGameInGameEvent::Proc [ev+0xe9] @0x149736' });
    if (!mapLoad) phase = 'done';
  }

  function pumpScriptFrame() {
    if (mapLoad || !session || (phase !== 'scene' && phase !== 'done')) return;
    // The engine keeps pumping the env every frame after `done` too: a
    // late fire (a select-answer RunEventScript lands in this very class)
    // must run on the next frame, not a dead phase.
    selectTimeoutTick();
    let t;
    try {
      t = session.tick(now(), { drawTimer: false, drawClue: false }); // Run: manager, then ProcTimer2
    } catch (err) {
      refuse(`rop5-play-script:${String(err?.message ?? err)}`);
      return;
    }
    if (!t) return;
    pump = t.state;
    lastBlock = t.block ?? lastBlock;
    try {
      for (const e of session.takeEvents()) applyEvent(e);
    } catch (err) {
      refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    if (phase !== 'refused') resolveParks(t.waits);
    const st = session.state();
    finishedBlock = st.finishedBlock;
    // Event drains can fire (select-answer -> RunEventScript tail);
    // the published block tracks the session's live one.
    if (st.block !== null && st.block !== undefined) lastBlock = st.block;
    settleIdleSceneState(st);
  }

  function paintJigsowPieceOp(op, assets) {
    // the QTE record painter's shape (minigame.js paintQteSpriteRecord):
    // data record = piece id, cut 0, at the piece's board position.
    const parsed = assets.spriteSet(op.image);
    if (!parsed || parsed === ART_NONE) return 0;
    const data = parsed.spriteDatas?.[op.id] ?? parsed.datas?.[op.id];
    if (!data?.cuts?.[0]) return 0;
    const cutPlan = describeRoP5Cut(parsed, { x: op.x, y: op.y }, data.cuts[0], { set: op.image });
    if (!cutPlan || cutPlan.frameIdx < 0) return 0;
    const images = new Map();
    for (const part of parsed.frames[cutPlan.frameIdx]?.parts ?? []) {
      if (!images.has(part.image)) {
        images.set(part.image, assets.imageSize?.(op.image, part.image) ?? { w: 0, h: 0 });
      }
    }
    const framePlan = describeRoP5Frame(parsed, cutPlan.frameIdx, {
      mode: 'fx', set: op.image, fx: cutPlan.fx, flipXbit: cutPlan.flipXbit,
      images, pt: cutPlan.origin,
    });
    if (!framePlan) return 0;
    ctx2d.save();
    // base piece: opaque (the plan's alpha is 1); the glow pass
    // (blend 0x400 @0x163560) is the additive flash — 'lighter'.
    if (op.kind === 'jigsow-glow') {
      if ('globalCompositeOperation' in ctx2d) ctx2d.globalCompositeOperation = 'lighter';
      ctx2d.globalAlpha = op.alpha;
    }
    const count = paintRoP5Frame(ctx2d, framePlan, { image: (i) => assets.spriteImage?.(op.image, i) });
    ctx2d.restore();
    return count;
  }

  function paintJigsowOverlay(assets) {
    // [P5-C31] paint the mounted Jigsaw over the scene (placed pieces,
    // then unplaced in list order, then the fore-layer fade): piece art
    // is the SET_28 image cut by piece id (__DrawPuzzlePiece @0x16345c);
    // an unloaded set silent-skips like the engine (@0x192aac).
    if (!ctx2d || !jigsow || !session?.waits?.().includes('minigame-jigsow')) return 0;
    let added = 0;
    const jp = planRoP5Jigsow(jigsow);
    for (const op of jp.ops) {
      if (op.kind === 'jigsow-fade' || op.kind === 'jigsow-dim') {
        ctx2d.save();
        ctx2d.globalAlpha = op.alpha;
        ctx2d.fillStyle = op.kind === 'jigsow-dim' || op.color !== -1 ? '#000000' : '#ffffff';
        ctx2d.fillRect(0, 0, surface.width, surface.height);
        ctx2d.restore();
      } else if (op.kind === 'sprite') {
        paintRoP5Scene(ctx2d, { ops: [op], viewW: surface.width, viewH: surface.height }, assets);
      } else if (mount) {
        added += paintJigsowPieceOp(op, assets);
      }
    }
    return added;
  }

  function collectSceneDrawState(repaint) {
    if (repaint) {
      return {
        timerPaint: session ? session.vmTimerState().main : null,
        cluePaint: lastCluePaint,
        qteOps: lastQteOps,
        renderPaint: lastRenderPaint,
      };
    }
    let timerPaint = null;
    let cluePaint = null;
    let qteOps = [];
    let renderPaint = { dead: [], fight: [], staff: null };
    if (!mapLoad && session && (phase === 'scene' || phase === 'done')) {
      // [p5-S14] P5-C70/C71: cGameInGameEvent::Render @0x1498d8 (state Draw @0x151664, before
      // DrawClue): its dead / fight / staff stages paint AND advance once per drawn frame.
      if (world !== 'mainmenu') renderPaint = renderStageDraw();
      // [p5-S04] P5-C05: DrawClue @0x151682 precedes DrawTimer @0x1516c6.
      cluePaint = session.drawClue();
      // [p5-S13] P5-C50: GameQuickTimeEvent::Draw @0x15168a sits between
      // DrawClue and DrawTimer (whose expiry may ExitQTE @0x1515be). It emits
      // this frame's ops and applies the draw-side counters exactly once.
      qteOps = roP5QteDraw(qteEngine, {
        view: { w: surface.width, h: surface.height },
        cutData: (setNo, dataIdx) => (mount ? mount.cutData(setNo, dataIdx) : null),
      });
      timerPaint = session.drawTimers(); // paint is issued before expiry/checkpoint callbacks
      for (const e of session.takeEvents()) applyEvent(e);
      const state = session.state();
      if (state.block !== null) lastBlock = state.block;
      if (state.gmFired && phase === 'done') phase = 'scene';
    }
    if (session && choiceOpen && choiceState
      && !inGameMenuUp() && !backlogExists() && !popupPark && !printPark) {
      session.choiceTimerPause?.(false, now());
    }
    lastCluePaint = cluePaint; // null when the Draw stage is skipped
    lastQteOps = qteOps;
    lastRenderPaint = renderPaint;
    return { timerPaint, cluePaint, qteOps, renderPaint };
  }
  function sceneRenderAssets() {
    // [p5-HE] HB-H1: the painters resolve art through the mounted cache. When
    // an `art` adapter is mounted, `mount.assets` carries imageAt (the raw
    // IMAGE path DrawImg @0x18161d — the cut-in CHARACTER art, the close-up
    // SET_22 art, a field `image` element and the clue blits all resolve here;
    // the OLD line was `imageAt: () => null`, so they drew NOTHING yet still
    // counted as painted), plus spriteSet/spriteImage/imageSize (an unloaded or
    // refused set reads EMPTY → paintSpriteOp silent-skips @0x192aac, never a
    // throw). Without a mount there is no cache, so every lookup is the empty
    // stand-in (the byte-identical pre-HB dialogue behaviour).
    const assets = mount
      ? { measure: measureBytes, ...mount.assets }
      : {
        measure: measureBytes,
        imageAt: () => null,
        spriteSet: () => ART_NONE,
        spriteImage: () => null,
        imageSize: () => null,
      };
    assets.font = { ...slotFonts.slot1, measure: staffMeasure };
    return assets;
  }
  function paintSceneFrame({ repaint = false } = {}) {
    let painted = 0;
    let plan = null;
    let view = null;
    try {
      const { timerPaint, cluePaint, qteOps, renderPaint } = collectSceneDrawState(repaint);
      view = sceneView(timerPaint, qteOps, cluePaint, renderPaint);
      plan = planRoP5Scene(view);
      const assets = sceneRenderAssets();
      if (ctx2d) {
        rop5WithDesignTransform(ctx2d, surface.width, surface.height, () => {
          painted = paintRoP5Scene(ctx2d, plan, assets) + paintJigsowOverlay(assets);
          if ((router?.stackOf?.() ?? []).length > 0) painted += paintRoP5RouterStack(ctx2d, router, assets, { surface, tables });
          painted += backlogPaint(ctx2d, assets);
          painted += paintRoP5ChapterClearDirection(ctx2d, chapterClearDirection, assets, { surface });
          painted += paintRoP5ExtraPop(ctx2d, extraPop.drawn(), assets, { surface, tables });
        });
      } else {
        painted += paintJigsowOverlay(assets);
      }
    } catch (err) {
      refuse(`rop5-play-paint:${String(err?.message ?? err)}`);
    }
    return { painted, plan, view };
  }

  function stepCutInAndCloseup() {
    // ---- [p5-CA] draw-then-tick (K §3): advance the mounted cut-in / close-up
    // AFTER the paint, and release the park the frame the model self-ends
    // (ProcCutIn IsEnd @0x141d18; ProcCloseup action<=0 @0x141e19 — the close-up
    // ART stays up after the thread release, until a hide op201). Only when the
    // art cache is mounted (the real app); offline the park already
    // advanced as a parked frame in resolveParks, pixels withheld. ----
    if (mount && cutin && !cutin.torn) {
      cutin = stepRoP5CutIn(cutin, {
        skip: !!session.state().skip, // [p5-EA H-DB2] u8[ev+8] @0x1418dc -> InitCutIn
        // (the fast-forward release leg BB specified; without it the mounted
        // cut-in can only self-end on the art sprite wrap, so a real skip tap
        // never reached it).
        cutData1: mount.cutData(cutin.spriteSet, cutin.img1),
        cutData2: mount.cutData(cutin.spriteSet, cutin.img2),
      }).model;
      if (roP5CutInDone(cutin)) { session.resolveCutIn(); cutin = null; }
    }
    if (mount && closeup && !closeup.torn && closeupPark) {
      const s = stepRoP5Closeup(closeup, { cutData: mount.cutData(closeup.baseSet, closeup.action) });
      closeup = s.model;
      if (roP5CloseupDone(closeup)) { session.resolveCloseup(); closeupPark = false; }
    }
  }

  function stepGenericAndMontageMinigames() {
    // [p5-S01] P5-C06: step the mounted minigame controller once per parked
    // frame with the tap the player landed this frame (or none). On its
    // terminal the verdict runs `RunEventScript` @0x150ea4 with the result
    // id + defOffset (b3=0 at all seven fireSites) — the resolve verb owns
    // BOTH the release and the fire, so the loop just calls it. An
    // un-loadable target refuses as `rop5-play-event:` (the census
    // `branch-def-gated` seam), exactly like the QTE leg above.
    if (minigameMounted && session?.waits?.().some((x) => x.startsWith('minigame-'))) {
      const mgEntry = rop5MinigameForWaitKind(
        session.waits().find((x) => x.startsWith('minigame-')),
      );
      minigameMounted = stepRoP5MinigameController(minigameMounted, { press: minigamePress });
      minigamePress = null;
      if (minigameMounted.done && mgEntry && typeof session[mgEntry.verb] === 'function') {
        const resultId = minigameMounted.resultId;
        try {
          session[mgEntry.verb](resultId);
        } catch (err) {
          refuse(`rop5-play-event:${String(err?.message ?? err)}`);
        }
        eventLog.push(`minigame:${mgEntry.game}:${resultId === null ? 'none' : resultId}`);
        minigameMounted = null;
        minigameRefusal = null;
      }
    }
    // (P5-C07) tick the mounted montage form's ForeLayer fade once per
    // parked frame (_pnlForeLayer__OnDraw @0x16625c: opening -10/frame,
    // closing +10/frame). On the close terminal the S01 verb fires
    // RunEventScript([0x270]) @0x150ea4 band-relative (b3=0 @0x1662c4)
    // and releases the park (an un-loadable target refuses by name).
    if (montage && session?.waits?.().includes('minigame-montage')) {
      montage = roP5MontageTick(montage);
      if (montage.finished) {
        const fired = montage.fired;
        // RunEventScript @0x150f02-10 adds [state+0x20] gated only by
        // [0x4b] + the absolute-call arg (the [0x24] lock gates only the
        // offset WRITE): the S01 verb applies the band lock-on or off
        // (native: 11 + 131000 -> 131011 both ways).
        try {
          session.resolveMinigameMontage(fired);
        } catch (err) {
          refuse(`rop5-play-event:${String(err?.message ?? err)}`);
        }
        eventLog.push(`montage:${fired === null ? 'none' : fired}`);
        montage = null;
      }
    }
  }

  function stepLockpickMinigame() {
    // [G-MG-2] step the mounted form-36 LockPick game once per parked
    // frame with the touch sample the player fed it. On its outro the
    // S01 verb fires RunEventScript([0x110]) @0x150ea4 band-relative
    // (b3=0 @0x1654c0) and releases the park.
    if (!lockpickGame || !session?.waits?.().includes('minigame-lockpick')) return;
    lockpickGame = stepRoP5LockPick(lockpickGame, lockpickTouch ?? {});
    lockpickTouch = null;
    for (const id of lockpickGame.sounds.splice(0)) {
      try { audio.playUiSound?.(id); } catch { /* expected: state stands */ }
      eventLog.push(`lockpick-sound:${id}`);
    }
    if (!lockpickGame.done) return;
    const fired = lockpickGame.fired;
    try {
      session.resolveMinigameLockpick(fired);
    } catch (err) {
      refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    eventLog.push(`lockpick:${fired === null ? 'none' : fired}`);
    lockpickGame = null;
  }

  function stepJigsowMinigame() {
    // [P5-C31] step the mounted Jigsaw once per parked frame (the native
    // _pnlProc__OnDraw @0x163a41 cadence: draw, then the state driver).
    // On SetDead the S01 verb fires RunEventScript([0xf4]) @0x163b52
    // band-relative (b3=0); an un-loadable target refuses by name.
    // Queued PlayUISoundFx ids sound through the executor's UI channel.
    if (!session?.waits?.().includes('minigame-jigsow')) return;
    if (!jigsow && jigsowPending) mountJigsow();
    if (!jigsow) return;
    // __Update @0x16374c: press, else release, else CURRENT held point.
    if (jigsowTouch.down) pressRoP5Jigsow(jigsow, ...jigsowTouch.down);
    else if (jigsowTouch.up) releaseRoP5Jigsow(jigsow);
    else if (jigsowTouch.held && jigsowTouch.point) moveRoP5Jigsow(jigsow, ...jigsowTouch.point);
    jigsowTouch.down = null;
    jigsowTouch.up = false;
    stepRoP5Jigsow(jigsow);
    for (const id of takeRoP5JigsowSounds(jigsow)) {
      eventLog.push(`jigsow-sound:${id}`);
      try { audio.playUiSound?.(id); } catch { /* expected: the move stands */ }
    }
    if (!jigsow.finished) return;
    const fired = jigsow.fired;
    try {
      session.resolveMinigameJigsow(fired);
    } catch (err) {
      refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    eventLog.push(`jigsow:${fired === null ? 'none' : fired}`);
    jigsow = null;
    jigsowGeom = null;
  }

  function stepScratchMinigame() {
    // [P5-C32] step the mounted scratch controller once per parked
    // frame: drain the pointer records the player landed, advance the
    // state legs, and on the exit frame fire the result script the
    // form's own draw leg fires (`RunEventScript([0xc8])` @0x150ea4,
    // mirrored by the S01 verb with the defOffset add) and release the
    // park. No input + no reveal → the card honestly waits — never a
    // fabricated completion.
    if (!scratchGame || !session?.waits?.().includes('minigame-scratch')) return;
    // Late host art: fore sizes that were unloaded at install land
    // here (mount imageSize kicks the load; null until it lands).
    if (mount && roP5ScratchSurface(scratchGame).refusals.length > 0) {
      const late = [];
      for (let i = 0; i < scratchGame.fores.length; i += 1) {
        late.push(roP5MountRawImageSize(mount, scratchGame.imageId, i + 2));
      }
      if (late.some((s) => s)) setRoP5ScratchForeSizes(scratchGame, late);
    }
    if (mount) scratchGame.coverSizes = [0, 1].map((i) => roP5MountRawImageSize(mount, scratchGame.imageId, i));
    // Native samples the CURRENT held position once per frame; multi-event swipe bursts sample intermediate holds before up.
    rop5DrainScratchPointerQueue(scratchGame, scratchPointer, audio, eventLog);
    scratchPointer = [];
    for (const f of stepRoP5Scratch(scratchGame)) {
      if (f.type !== 'sound') continue;
      eventLog.push(`scratch:sound${f.id}`);
      try { audio.playUiSound?.(f.id); } catch { /* expected: sound is best-effort */ }
    }
    if (!scratchGame.finished) return;
    const fired = scratchGame.firedScript;
    try {
      session.resolveMinigameScratch(fired);
    } catch (err) {
      refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    eventLog.push(`scratch:${fired === null ? 'none' : fired}`);
    scratchGame = null;
    scratchPointer = [];
  }

  function stepKeypadMinigame() {
    // [p5-C33] Step the mounted keypad once per parked frame: the queued
    // release-in key first (native handlers run on the touch event),
    // then one draw tick (ForeLayer/BGLayer counters @0x16423c/0x1642d0).
    // Queued PlayUISoundFx ids (56/57/58/59) sound through the UI lane.
    // On the exit edge the draw fired RunEventScript([0x13c]) @0x1642a4
    // and closed the form — the S01 verb performs that fire
    // (defOffset add included) and releases the park.
    if (!keypadMachine || !session?.waits?.().includes('minigame-keypad')) return;
    // Every queued release-in lands, in arrival order (the engine runs
    // each OnKeypress on its touch event @0x1a067e).
    for (const queued of keypadQueue) pressRoP5Keypad(keypadMachine, queued, 3);
    keypadQueue = [];
    tickRoP5Keypad(keypadMachine);
    for (const id of takeRoP5KeypadSounds(keypadMachine)) {
      try {
        audio.playUiSound(id); // PlayUISoundFx @0x10f758
      } catch {
        /* expected: UI-table channel unproven (G §1.4): the verdict stands. */
      }
    }
    if (!keypadMachine.finished) return;
    const fired = keypadMachine.result;
    try {
      session.resolveMinigameKeypad(fired);
    } catch (err) {
      refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    eventLog.push(`keypad:${fired === null || fired < 0 ? 'none' : fired}`);
    keypadMachine = null;
  }

  function stepRollMinigame() {
    // [P5-C34] step the mounted RollNumberLock controller once per parked
    // frame. Sounds are the UI-table ids the native plays (60 settle /
    // 62 success / 63 cancel). On the closing draw's terminal the result
    // [0xd8] runs through RunEventScript @0x150ea4 (+defOffset @0x150f0e)
    // and the park releases through the S01 verb.
    if (!rollCtl || !session?.waits?.().includes('minigame-roll-number-lock')) return;
    for (const f of stepRoP5RollNumberLock(rollCtl)) {
      if (f.type !== 'sound') continue;
      try { audio.playUiSound(f.sound); } catch { /* expected: click may miss; state stands */ }
    }
    if (!rollCtl.closed) return;
    const fired = rollCtl.fired;
    try {
      session.resolveMinigameRollNumberLock(fired);
    } catch (err) {
      refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    eventLog.push(`roll:${fired === null ? 'none' : fired}`);
    rollCtl = null;
    rollDrag = null;
  }

  function stepDialMinigame() {
    // [G-MG-7] step the mounted dial controller once per parked frame:
    // drain the captured pointer legs (press -> rotate -> release-to-
    // enter / cancel), then the frame clock (fade-in, verdict pass,
    // fade-out). On finish the form fires RunEventScript([0x144])
    // @0x1624e8 — mirrored like the QTE leg above — and
    // `session.resolveMinigameDialLock` releases the park.
    if (!dialMachine || !session?.waits?.().includes('minigame-dial-lock')) return;
    dialMachine = rop5StepDialPointer(dialMachine, dialPointer);
    dialPointer = { down: null, move: null, up: false, cancel: false };
    dialMachine = stepRoP5DialLock(dialMachine);
    // Route newly accrued tick/hint/verdict sounds (PlayUISoundFx
    // 63-67 @0x10f758) to the audio lane as they land.
    while (dialSoundsPlayed < dialMachine.sounds.length) {
      const id = dialMachine.sounds[dialSoundsPlayed];
      dialSoundsPlayed += 1;
      try {
        audio.playUiSound(id);
      } catch {
        /* expected: UI-table channel unproven: the dial state stands (choice pattern). */
      }
    }
    if (!dialMachine.finished) return;
    const fired = dialMachine.fired;
    try {
      session.resolveMinigameDialLock(fired);
    } catch (err) {
      refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    eventLog.push(`dial:${fired === null ? 'none' : fired}`);
    dialMachine = null;
    dialCancelRect = null;
  }

  function applyInquiryFx(f) {
    // [p5-S06] P5-C28: drain a tick-carried vm-verb (resolveInquiryOpen /
    // resolveInquiryAns:<id> / resolveInquiryDamage / resolveSubs).
    if (f.type === 'sound') {
      try { audio.playUiSound?.(f.id); } catch { /* expected: UI table best-effort */ }
    } else if (f.type === 'popup') {
      // [p5-S06 mfix] A-02: owner-tagged — only this confirm leg's YES/NO
      // reaches GameEvSpInquiry::SelectPopYesNo (@0x12e46c-72).
      const o = router.showScriptPopup?.(f.popupType, f.text ?? null, 0, 'inquiry');
      if (o?.opened) eventLog.push(`inq-confirm-popup:${f.popupType}`);
      else refuse(`rop5-play-mount:inquiry-popup${o?.refusal ? `:${o.refusal}` : ''}`);
    } else if (f.type === 'vm-verb') {
      const args = Array.isArray(f.args) ? f.args : [];
      try { session[f.verb]?.(...args); } catch (err) { refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      eventLog.push(args.length ? `${f.verb}:${args.join(',')}` : `inq:${f.verb}`); // resolveInquiryOpen/Ans:<id>/Damage
    } else if (f.type === 'screen' && f.screen === 'collection') {
      const o = roP5OpenCollectionFx(router, f.owner ?? 'inquiry', eventLog);
      if (o.opened) session?.inquiryTimerPause?.(true, now());
      else refuse(o.refusal);
    } else if (f.type === 'inquiry-closed') {
      try { session.inquiryClosed?.(f.fire); } catch (err) { refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      eventLog.push(`inquiry-closed:${f.fire}`);
      teardownRouterScreen('inquiry'); // SetDead @0x17f83c
    }
  }

  function applySubsFx(f) {
    switch (f.type) {
      case 'run-event-script':
        try { session.runEventScript(f.id, false); } catch (err) { refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
        eventLog.push(`subs-fire:${f.id}`);
        return;
      case 'sound':
        try { audio.playUiSound?.(f.id); } catch { /* expected: UI table best-effort */ }
        return;
      case 'popup': {
        const o = router.showScriptPopup?.(f.popupType, f.text ?? null, 0, 'subs');
        if (o?.opened) eventLog.push(`subs-confirm-popup:${f.popupType}`);
        else refuse(`rop5-play-mount:subs-popup${o?.refusal ? `:${o.refusal}` : ''}`);
        return;
      }
      case 'subs-meter':
        session.setSubsMeter?.(f.meter);
        return;
      case 'screen':
        if (f.screen === 'collection') {
          const o = roP5OpenCollectionFx(router, f.owner ?? 'subs', eventLog);
          if (!o.opened) refuse(o.refusal);
        }
        return;
      case 'vm-verb':
        if (f.verb === 'resolveSubs') {
          session.resolveSubs?.(f.close === true);
          if (f.close === true) teardownRouterScreen('subs');
        } else {
          session[f.verb]?.();
        }
        return;
      default:
        return;
    }
  }

  function applyInsightFx(f) {
    if (f.type === 'sound') {
      try { audio.playUiSound?.(f.id); } catch { /* expected: PlayUISoundFx best-effort */ }
    } else if (f.type === 'candle-writeback') {
      session.setInsightCandles?.(f.candles); // strb [ev+0x185] @0x17d5b2
    } else if (f.type === 'set-dead') {
      teardownRouterScreen('insight'); // SetDead(1) @0x17d5b6
    } else if (f.type === 'screen' && f.screen === 'collection') {
      const o = roP5OpenCollectionFx(router, f.owner ?? 'insight', eventLog);
      if (!o.opened) refuse(o.refusal);
    } else if (f.type === 'vm-verb') { // ExitInsight @0x140e94
      const args = Array.isArray(f.args) ? f.args : [];
      try { session[f.verb]?.(...args); } catch (err) { refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      eventLog.push(`insight-exit:${args.length ? args[0] : 'none'}`);
    }
  }

  function stepRouterVmViews() {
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
    if (fieldView) fieldView = roP5FieldStepObjects(fieldView, { settled: [], tables });
    if (!router) return;
    const iv = router.vmViewOf?.('inquiry');
    if (iv) {
      // _cusCharDraw__OnDraw @0x17bfbc-ec runs before pnlTimerNum (reg 1
      // before reg 7): state-1 un-pause, then draw/expire.
      if (roP5InquiryTimerRuns(iv) && !inGameMenuUp()) session.inquiryTimerPause?.(false);
      const timerExpired = roP5InquiryTimerShown(iv) && session.inquiryTimerExpired?.() === true;
      const n = roP5InquiryTick(iv, { timerExpired });
      router.vmSetView('inquiry', n);
      for (const f of n.fx ?? []) applyInquiryFx(f);
    }
    const sv = router.vmViewOf?.('subs');
    if (sv) {
      // [p5-DA] CC H-CC3: `roP5SubsTick` returns the NEW VIEW carrying
      // `view.fx` (P5-CC contract, inquiry.js @613-637); the terminal
      // `{type:'vm-verb',verb:'resolveSubs'}` is drained here.
      const n = roP5SubsTick(sv);
      if (n !== sv) {
        router.vmSetView('subs', n);
        for (const f of n.fx ?? []) applySubsFx(f);
      }
    }
    // [p5-S05] P5-C04: advance the insight verdict machine (SetInsightState
    // @0x17cf90). Each tick is one sprite end: correct S4 -> sound 95 ->
    // the AllTouch tap @0x17c9ca -> S6 (11 frames) -> S7 ExitInsight(id)
    // @0x140e94; wrong -> candle-- and retry until empty. S7 writes the
    // candle lane ([ev+0x185] @0x17d5b2), SetDead(1) @0x17d5b6 tears the
    // form down, then ExitInsight fires the d/e script band-relative.
    const cv = router.vmViewOf?.('insight');
    if (cv && !cv.done) {
      const n = rop5InsightTick(cv);
      if (n !== cv) {
        router.vmSetView('insight', n);
        for (const f of n.fx) applyInsightFx(f);
      }
    }
  }

  function buildPublishedVisualState(view) {
    return {
      // [p5-CA] surfaces that now reach the screen (proven in the frame): the
      // live fade layers, the character count drawn, the mounted cut-in /
      // close-up, the flashlight instance, and the F-BD5 withheld-paint notes.
      fade0: view ? view.fade0 : null,
      fade1: view ? view.fade1 : null,
      charsOn: view ? view.chars.filter(Boolean).length : 0,
      cutin: view ? view.cutin : null,
      closeup: view ? view.closeup : null,
      fightSpr: fightSpr.map((s) => (s ? { setNo: s.setNo, dataIdx: s.anim.dataIdx, cutIdx: s.anim.cutIdx } : null)), // [p5-S14] P5-C70 F-05
      // [p5-S14] P5-C71: the staff roll after this frame's draw (null once InitStaff ran).
      staff: staff && staff.active
        ? {
          speed: staff.speed,
          next: staff.next,
          count: staff.count,
          rows: staff.rows.length,
          head: staff.rows[0] ? { row: staff.rows[0].row, y: staff.rows[0].y, h: staff.rows[0].h } : null,
        }
        : null,
      // [p5-S14] P5-C70: the live dead screen after this frame's draw (null once InitDeadScreen ran).
      deadScreen: deadScreen && deadScreen.drawFlag
        ? {
          state: deadScreen.state,
          procFlag: deadScreen.procFlag,
          tick: deadScreen.tick,
          align: { ...deadScreen.align },
          slots: deadScreen.slots.map((s) => (s ? { setNo: s.setNo, dataIdx: s.anim.dataIdx, cutIdx: s.anim.cutIdx } : null)),
        }
        : null,
      flashlight: view ? view.flashlight : null,
      chapterClearDirection: chapterClearDirection ? { ...chapterClearDirection } : null,
      screens: router ? router.stackOf().map((f) => f.screen) : [],
    };
  }

  function buildPublishedFrame(view, plan, painted, verdicts) {
    return {
      phase,
      pump,
      block: lastBlock,
      waits: session ? session.waits() : [],
      text: printableText(),
      lines: print ? print.layout.lines.length : 0,
      revealed: print ? print.layout.lines.map((_, i) => typewriterLineClip(print.tw, i)) : [],
      typingEnd: print ? isRoP5TypingEnd(print.tw) : null,
      choice: choiceState && choiceOpen
        ? {
          mode: choiceState.mode,
          q: choiceState.question,
          answers: choiceState.answers.map((a) => a.text),
          // [p5-AA] X-H1: the PLACED rows the hit-test used (live-surface
          // rects; the headless lane taps their centres for real).
          rows: getRoP5ChoiceRows(choiceState.mode),
        }
        : null,
      // [p5-AA] mount publishes: the VM `popup` park while its form is up,
      // the runner snapshot (Z-H3) and the effect sets on screen (Z-H2).
      popup: popupPark ? { ...popupPark } : null,
      extraPop: extraPop.snapshot(),
      extraPopDrawn: extraPop.drawn(),
      // (P5-C07) the live form-39 surface (selectors/verdict/fades) while
      // the montage park holds; the part sprite art stays withheld.
      montage: montage ? roP5MontageSurface(montage, surface.width, surface.height) : null,
      // [P5-C31] the mounted Jigsaw's public snapshot (state/fade/board +
      // piece positions) while the op240 park holds; the LIVE controller
      // itself is the loop's `jigsowOf()` host handle.
      jigsow: jigsow
        ? {
          state: jigsow.state, image: jigsow.image, fired: jigsow.fired,
          finished: jigsow.finished, board: { ...jigsow.board },
          pieceW: jigsow.pieceW, pieceH: jigsow.pieceH,
          order: [...jigsow.order],
          pieces: jigsow.pieces.map((p) => ({ id: p.id, x: p.x, y: p.y, state: p.state })),
        }
        : null,
      runner: view ? view.runner : null,
      // [G-MG-2] the live form-36 game (host paints from this).
      lockpick: lockpickGame ? Object.freeze({
        state: lockpickGame.state, alpha: lockpickGame.alpha,
        pickX: lockpickGame.pickX, pickY: lockpickGame.pickY,
        progress: lockpickGame.progress,
        cylinders: lockpickGame.cylinders.length,
        pins: lockpickGame.cylinders.map((c) => ({ index: c.index, cut: c.cut, subState: c.subState })),
        grabbed: lockpickGame.grabbed === true,
        resultScript: lockpickGame.resultScript ?? null,
        refusals: lockpickGame.refusals,
      }) : null,
      // [p5-S04] P5-C05: the DrawClue record this frame {row,state,dimAlpha,
      // icons,revealed} (null = no clue strip).
      clue: lastCluePaint,
      fieldTouch: lastFieldTouch,
      autoMode,
      backlog: backlogSummary(), // [G-BL] P5-C58 (null = form 9 absent)
      item: item.snapshot(),
      saveFailure: takeSaveFailure(),
      lastSaveFailure: unconsumedSaveFailure,
      ...buildPublishedVisualState(view),
      world,
      withheld: withheld.slice(),
      route: routeEvent, // [p5-FA] route-tap crossing: `cross:N->head` / `pending:via`
      effSets: effState.slots.filter(Boolean).map((s) => s.setNo),
      painted,
      ops: plan ? plan.ops.map((op) => op.kind) : [],
      verdicts,
      refusal,
      finishedBlock,
      frames,
    };
  }

  function stepMountedControllers() {
    try {
      stepCutInAndCloseup();
      stepGenericAndMontageMinigames();
      stepLockpickMinigame();
      stepJigsowMinigame();
      stepScratchMinigame();
      stepKeypadMinigame();
      stepRollMinigame();
      stepDialMinigame();
      stepRouterVmViews();
      roP5StepEffState(effState, mount);
      monoState = roP5StepMono(monoState);
      mapNameState = roP5StepMapName(mapNameState);
      bgEffect = stepRoP5BgEffect(bgEffect);
      screenFx = roP5StepScreenFx(screenFx);
      if (fieldView) fieldCursor = stepRoP5Cursor(fieldCursor, false);
      talkCharAnims = roP5StepTalkChars(talkCharAnims, session ? session.vmCharSlots() : []);
      rop5StepChapterClear(chapterClearDirection, mount, eventLog);
      const inGame = session?.vmInGameState();
      if (inGame?.mode === 0 && inGame.formSerial !== timerFormDrawn
        && (phase === 'scene' || phase === 'done')) {
        session.pauseAllTimers(false); // _cusAfterDraw @0x14aca4, after timer paint
        timerFormDrawn = inGame.formSerial; // [form+0x240]=0 @0x14aca8
      }
    } catch (err) {
      refuse(`rop5-play-mount:${String(err?.message ?? err)}`);
    }
  }

  let playSuspended = false;

  function suspend() {
    playSuspended = true;
    suspendTimers();
  }

  function resume() {
    playSuspended = false;
    resumeTimers();
  }

  function paintFrame() {
    if (boot.suspendedOf() || playSuspended) {
      return frozenPlay({ suspended: true, phase, frames });
    }
    const { painted, plan, view } = paintSceneFrame({ repaint: true });
    const published = buildPublishedFrame(view, plan, painted, []);
    lastVerdict = published;
    onState(published);
    return frozenPlay(published);
  }

  /**
   * One frame (K-scene §1 / M-play §7 order): drained input -> script pump
   * (`session.tick`, one env-Run per frame) -> event application -> park
   * releases -> reveal advance (the engine advances inside the draw,
   * DrawTypingString @0x182158) -> compose + paint -> sound tick
   * (`cSoundEngineController::Run` CODE 0x10e808).
   */
  function frame(inputRecords = []) {
    // [mfix] (muse A-01a) the suspend gate runs BEFORE the counter: native
    // prepareFrame (dex 0x405ec) returns while paused before paceFrame and
    // NativeBridge.frame run, so a held step advances nothing observable —
    // the counter included (it rides the held return as proof).
    if (boot.suspendedOf() || playSuspended) {
      suspendTimers(); // also supports test/legacy boots exposing only suspendedOf
      return frozenPlay({ suspended: true, phase, frames });
    }
    frames += 1;
    resumeTimers(); // legacy notification fallback, before any new script arm
    const verdicts = [];
    for (const rec of inputRecords) verdicts.push(handleTouch(rec));
    // [p5-S10] the forms' per-frame process / sprite-end legs (CommonPopup OnProcess @0x12e2d0; GameMenu close end @0x14a7e0).
    if (router?.tick) {
      let t = [];
      try { t = router.tick(); } catch (err) { refuse(`rop5-play-router-tick:${String(err?.message ?? err).slice(0, 120)}`); }
      if (t.length) routerDrainLog(); // surfaces save-failure -> noteSaveFailure (P5-C11)
    }
    if (session && timerMenuReturnMode !== null && !inGameMenuUp()) {
      session.setInGameState(timerMenuReturnMode);
      timerMenuReturnMode = null; // a return to field constructs the next one-shot form
      session.pauseAllTimers(false, now());
    }
    if (mapLoad) runMapFirstExec({ deferred: true }); // [p5-S09] the Run after LoadState(3|4)
    drainRouterPrePump();
    procAutoMode();
    pumpScriptFrame();
    if (print && printWindow) tickRoP5Typewriter(print.tw, { hold: backlogExists() }); // once per drawn frame; [G-BL] DrawPrintText @0x13eb3a-46: [EFont+0x37] = CheckExistForm(9) freezes the reveal
    backlogStep(); // [G-BL] form-9 OnDraw procs (sprite ends @0x13d220, thumb @0x13d3ec, text area @0x13df14), then cflInput::Unlock @0x1b9658
    const { painted, plan, view } = paintSceneFrame();
    stepMountedControllers();
    // [p5-S07] cGameManager::Run calls DrawExtraPopSpr @0x10b264 after the env draws, before the sound run.
    try { extraPop.step(); } catch (err) { refuse(`rop5-play-extrapop:${String(err?.message ?? err)}`); }
    try {
      audio.tickSound();
    } catch (err) {
      refuse(`rop5-play-sound:${String(err?.message ?? err)}`);
    }
    unlockRoP5Touch(touchParser); // [p5-S13] cflInputSingleTouchParser::Unlock @0x1b8830 after Update + Draw
    const published = buildPublishedFrame(view, plan, painted, verdicts);
    lastVerdict = published;
    lastFieldTouch = null;
    onState(published);
    return frozenPlay(published);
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
  function routerDrainLog() {
    if (!router?.logOf) return;
    const log = router.logOf();
    while (routerLogAt < log.length) {
      const entry = log[routerLogAt];
      routerLogAt += 1;
      if (entry.fx === 'refusal') {
        eventLog.push(`router-refusal:${String(entry.reason ?? '').slice(0, 120)}`);
      } else if (entry.fx === 'save-failure') {
        noteSaveFailure({
          via: entry.via ?? 'router-save',
          saveType: entry.saveType ?? 0,
          keys: Array.isArray(entry.keys) ? entry.keys : [],
          reason: entry.reason ?? 'rop5-router-save-failed',
        });
      }
    }
  }

  // [p5-S05] P5-C02: a mounted investigation screen is not modal over the
  // dialogue its own fire starts. The talk forms (ShowPrintWindow @0x1472cc ->
  // ManageShowForm<cEventTalkS/B/N>) own pnlTouchTalk -> KeyProcPrint @0x13ef80;
  // the inquiry AllTouch returns 0 outside state 0 (@0x17eac4 -> @0x17eaf6) and
  // cflUiElement::ProcTouchEvent bubbles an unhandled touch (@0x19b1a6-b4).
  // While the VM parks on a dialogue line or a choice, the loop's own legs own
  // the touch.
  const ROP5_VM_INVESTIGATION = new Set(['inquiry', 'subs', 'insight']);
  const vmScreenYieldsTouch = () => {
    const stack = router?.stackOf?.() ?? [];
    if (stack.length === 0 || !ROP5_VM_INVESTIGATION.has(stack[stack.length - 1].screen)) return false;
    const w = session?.waits?.() ?? [];
    return w.includes('text') || w.includes('choice');
  };

  /** [p5-S11 mfix A-01] the exit-4 world switch of PopupCB_BackToMainMenu YES: OnSpriteEnd_MainMenuBtn @0x151efe runs
   *  CloseUI @0x151f0a, Pop(1,-1) @0x151f16 (Finalize) and Push(3,1,0) @0x151f24 in ONE step, and only then does the new
   *  main-menu state build its route map. The router mounts the route as soon as YES lands, so the world half must
   *  complete in the same input step: otherwise a route tap queued behind YES in the same frame() input array is
   *  drained as an enter-game request of the OLD world and the late Finalize destroys the session it just entered. */
  function drainWorldTransition() {
    const leave = router?.takeLeaveGame?.();
    if (leave) leaveInGame(leave.via);
    const intro = router?.takeEnterIntro?.();
    if (intro) {
      resetSceneState();
      phase = 'menu';
      world = 'title';
      enterIntroPending = intro;
      worldLog.push(Object.freeze({ world: 'title', via: intro.via }));
      eventLog.push('route-enter-intro');
    }
    if (router?.takeRouteOpened?.()) routeAppearEnd();
  }

  function routerHandles(rec) {
    if (!router?.stackOf || router.stackOf().length === 0) return null;
    if (rec.phase === 'cancelled') {
      router.cancel?.();
      routerDrainLog();
      drainWorldTransition();
      return frozenPlay({
        status: 'cancelled',
        seq: rec.seq,
        handled: true,
        screen: router.top?.()?.screen ?? null,
        panel: null,
        stack: router.stackOf().map((f) => f.screen),
      });
    }
    if (rec.phase !== 'press' && rec.phase !== 'moved' && rec.phase !== 'release') return null;
    const out = rec.phase === 'press' ? router.press(rec.x, rec.y)
      : rec.phase === 'moved' ? router.move(rec.x, rec.y)
        : router.release(rec.x, rec.y);
    routerDrainLog();
    drainWorldTransition();
    return frozenPlay({
      status: 'router',
      seq: rec.seq,
      handled: out?.handled === true,
      screen: out?.frame ?? null,
      panel: out?.panel ?? null,
      stack: router.stackOf().map((f) => f.screen),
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
  function jigsowLive() { return !!(jigsow && session?.waits?.().includes('minigame-jigsow')); }
  // [p5-S12] P5-C17: GameSwitch::GetSwitchObjShow @0x11a0c8 = GetBitSwitch(GS+0x554, map*0x46+uid) (@0x11a080/@0x11a0bc/@0x119bd8)
  // over the carried m6 table (dPass.m6, fresh 0xff; its live writers are S15's).
  function objShowBit(map, uid) {
    if (!Number.isInteger(map) || map < 0 || !Number.isInteger(uid)) return 1;
    const idx = map * 0x46 + uid;
    const byte = dPass.m6[idx >> 3];
    return byte === undefined ? 0 : (byte >> (idx & 7)) & 1;
  }
  function fieldTouchLive() {
    return Boolean(world === 'ingame' && fieldView && session && !mapLoad && phase === 'done'
      && session.vmInGameState().mode === 0 && session.waits().length === 0 && !choiceOpen);
  }

  function fieldTouch(rec, x, y) {
    const hit = rop5FieldTouchTarget(fieldView, x, y, {
      phase: frames,
      objShow: (uid) => objShowBit(fieldMap, uid),
      spriteSet: (n) => mount?.parsed?.(n) ?? null,
      patchPolicy: playPatchPolicy,
    });
    // mot: 0 = hit (container returns 1), 1 = miss (0); 2 (door-open hit, GetSwitchObjDoorOpen @0x194388) is unmodelled.
    // PlusCntValueByGoal(2|1) @0x194c9a/@0x194cbc: gClUserData unmodelled (S25).
    lastFieldTouch = Object.freeze({ x, y, mot: hit ? 0 : 1 });
    fieldCursor = setRoP5Cursor(fieldCursor, hit ? 0 : 1, x, y, {
      itemImgNo: item.isItemCursorState() ? item.cursorItem() : -1,
    });
    fieldTouchLog.push({ x, y, map: fieldMap, uid: hit?.uid ?? null, event: hit?.event ?? null });
    if (!hit) return frozenPlay({ status: 'release', seq: rec.seq, handled: false, where: 'field-miss' });
    let fired = null;
    try {
      fired = session.runEventScript(hit.event, false); // RunEventScript(state, event, 0, 0, 0) @0x1943fe (b3=0: + [0x20])
    } catch (err) {
      refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    eventLog.push(`field-touch:uid${hit.uid}:ev${hit.event}`);
    if (fired === 'fired') { phase = 'scene'; world = 'ingame'; }
    return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'field-event', uid: hit.uid, event: hit.event, fired });
  }

  // [p5-S12 mfix A-03] The Auto-mark config lives in SET_40 row 0 (gClGameUtilXls+0x94 lane): sprite set
  // s16@+0x10 = 12 (SetAutoModeSpr create @0x13ed9e), motions s8@+0x12 = 0 / s8@+0x16 = 1 (on, print/panel
  // callers @0x13eea8/@0x13eea4), s8@+0x1a = 2 / s8@+0x1e = 3 (off @0x13eec6/@0x13eeca). Shipped values are
  // the defaults; the live sheet wins when present.
  function autoMarkCfg() {
    const rows = tables?.sheets?.SET_40?.rows;
    if (!rows || rows.byteLength < 0x20) return { set: 12, onPrint: 0, onPanel: 1, offPanel: 2, offPrint: 3 };
    const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    return {
      set: dv.getInt16(0x10, true), onPrint: dv.getInt8(0x12), onPanel: dv.getInt8(0x16),
      offPanel: dv.getInt8(0x1a), offPrint: dv.getInt8(0x1e),
    };
  }
  /** SetAutoModeSpr(a) @0x13ed68: a > 3 ignored; a == 3 destroys the sprite; else create/change motion a. */
  const setAutoModeSpr = (a) => { if (Number.isInteger(a) && a <= 3) autoSprMotion = a; };
  /** SetAutoMode(on, flag) @0x13ee5c: flag set + unchanged -> return (@0x13ee64-6a). On: [0xa]=1,
   *  SetAutoModeSpr(flag? [0x16] : [0x12]) @0x13eeae, SetAutoModeFrm(1) @0x13eeb6 ([0xc]=30, gated on
   *  [0xa] @0x13ee50). Off: [0xa]=0, SetAutoModeSpr(flag? [0x1a] : [0x1e]) @0x13eed0. */
  function setAutoMode(on, flag) {
    if (flag && autoMode === on) return;
    autoMode = on;
    const cfg = autoMarkCfg();
    if (on) {
      setAutoModeSpr(flag ? cfg.onPanel : cfg.onPrint);
      autoFrm = ROP5_PLAY_AUTO_FRAMES;
    } else {
      if (applyRoP5Patch(playPatchPolicy, 'ROP5-B10', 'boot.setAutoModeClear', {})) autoFrm = 0;
      setAutoModeSpr(flag ? cfg.offPanel : cfg.offPrint);
    }
  }
  /** DrawAutoModeSpr @0x13edd8 as a scene fx op: draws only while [0xa] and the sprite exists
   *  (@0x13ede2-0x13edea), on the autoMark stage (@0x1516aa). Motion 1 is the toggle transition;
   *  its end settles to cfg [0x12] (@0x13ee1a tail) — unclocked here, it settles after one publish. */
  const autoMarkFx = () => {
    if (!autoMode || autoSprMotion === 3) return [];
    const cfg = autoMarkCfg();
    const op = Object.freeze({
      kind: 'sprite', stage: 'autoMark', role: 'auto-mark', x: 0, y: 0,
      sprite: Object.freeze({ setNo: cfg.set, dataIdx: autoSprMotion, cutIdx: 0 }),
    });
    if (autoSprMotion === cfg.onPanel) autoSprMotion = cfg.onPrint;
    return [op];
  };
  /** [2차 2026-10-22] The play-loop popup verb: the acquisition card's
   * AllTouch leg (form 28 @0x1433d8 / form 29 @0x1440a2, TouchSkip
   * @0x14338c/@0x144070) as a host-callable dismissal. Runs the native
   * order — ClosePopup @0x1440c8 (form teardown) then the OnSpriteEnd
   * InitShowPopup @0x13fce0 clear ([ev+0xcf] @0x13fce2, `session.closePopup`).
   * The 109-112 poll also needs [eng+0x36d] (@0x110314), which
   * SetSwitchCollData's callback re-arms (resolveParks keeps that gate).
   * No mounted card -> named refusal, never a form-less bypass (the
   * engine has none: SetShowPopup @0x1461dc always mounts the form). */
  function dismissPopup() {
    if (!session || !popupPark || !session.waits().includes('popup')) {
      return frozenPlay({ dismissed: false, reason: 'rop5-play-popup-not-parked' });
    }
    const { kind, id } = popupPark;
    closeAcquisitionPopup(); // ClosePopup @0x1440c8
    session.closePopup(); // InitShowPopup @0x13fce0
    return frozenPlay({ dismissed: true, kind, id, via: 0x13fce0 });
  }

  /** ClosePopup @0x1440c8 (form 29 @0x14403c / form 28 @0x1439a2): tear the acquisition card down. */
  function closeAcquisitionPopup() {
    if (!popupPark) return false;
    const { kind, id, screen } = popupPark;
    popupPark = null;
    if (kind !== 5) eventLog.push(`popup-release:${kind}:id${id}`);
    const scr = screen ?? (kind === 5 ? 'popupChar' : roP5AcquisitionScreenOf(kind));
    if (router?.vmClose) router.vmClose(scr);
    else if (router?.stackOf?.().some((f) => f.screen === scr)) router.close();
    return true;
  }

  /** [p5-S12] cGameInGameEvent::KeyProcPrint @0x13ef80 (talk panel, skip panel @0x142a20, ProcAutoMode @0x144154). */
  function keyProcPrint() {
    if (session?.state().skip && typeof audio.playAudioEvent === 'function') { // StopVoice @0x13ef88 -> @0x13e98c
      try { audio.playAudioEvent({ k: 'advance' }); } catch { /* reducer refusal: the ack stands */ }
    }
    const waits = session ? session.waits() : [];
    if (!waits.includes('text')) return { handled: false, where: 'no-text-wait' }; // [0x30]==0 @0x13ef90
    if (autoMode) autoFrm = ROP5_PLAY_AUTO_FRAMES; // SetAutoModeFrm(1) @0x13efa8
    if (print && !isRoP5TypingEnd(print.tw)) {
      const last = Math.max(0, print.tw.widths.length - 1);
      print.tw.current = last;
      print.tw.revealed = print.tw.widths[last] ?? 0;
      print.tw.cursorX = (print.tw.xs[last] ?? 0) + (print.tw.widths[last] ?? 0);
      return { verb: 'reveal-skip' }; // SetInputTypingSkip @0x13efb4 (no ack)
    }
    session.advanceText(); // [0xec]=1 @0x13efbc
    return { verb: 'advanceText' };
  }

  /** [p5-S12] P5-C47: the TalkS corner panels (release-inside, CheckAreaTouchTypeState type 3 @0x1a067e). */
  function talkPanel(panel, rec) {
    if (panel.name === 'skip') { // _pnlTouchSkip__OnKeypress @0x1429f8 (type 3 @0x142a0e)
      const was = Boolean(session?.state().skip);
      session?.setSkip(true); // SetSkip(ev,1) @0x142a18 -> strb [ev+8] @0x13e9fc
      if (!was && typeof audio.playAudioEvent === 'function') { // ChStopVoice(0) @0x13ea0a (PlusCntValueByGoal(3) @0x13ea1c: S25)
        try { audio.playAudioEvent({ k: 'skipStart' }); } catch { /* reducer refusal: the skip stands */ }
      }
      const k = keyProcPrint(); // KeyProcPrint(ev,1) @0x142a20
      eventLog.push('panel:skip');
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, panel: 'skip', verb: 'skip', key: k.verb ?? k.where });
    }
    if (panel.name === 'auto') { // _pnlTouch_AutoBtn__OnKeypress @0x142990 (type 3 @0x1429b4): SetAutoMode(![0xa], 1) @0x1429c6
      setAutoMode(!autoMode, true);
      eventLog.push(`panel:auto:${autoMode ? 'on' : 'off'}`);
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, panel: 'auto', verb: autoMode ? 'auto-on' : 'auto-off' });
    }
    if (panel.name === 'backlog') { // _pnlTouch_BackLogBtn__OnKeypress @0x145e3c (type 3 @0x145e5c)
      // [G-BL] P5-C58: CheckExistForm(9) @0x145e72 — an existing form 9 skips BOTH ShowForm and SetAutoMode (cbnz @0x145e78).
      if (!backlogExists()) {
        backlogRequests.push(Object.freeze({ via: 'cEventTalkS::_pnlTouch_BackLogBtn__OnKeypress @0x145e3c', frame: frames }));
        backlogOpen('talkS'); // ShowForm<cGameInBackLogMenu>(9) @0x145e8a (OnConstruct @0x13d8cc runs inside)
        setAutoMode(false, true); // SetAutoMode(ev, 0, 1) @0x145e94
      }
      eventLog.push('panel:backlog');
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, panel: 'backlog', verb: 'backlog', backlog: backlogSummary() });
    }
    // voice: native-faithful no-op — cEventTalkS::_pnlTouchVoice__OnKeypress @0x13e15c is `movs r0,#0; bx lr`
    return frozenPlay({ status: 'release', seq: rec.seq, handled: false, panel: 'voice', where: 'voice-stub' });
  }

  /** [p5-S12] P5-C47 + the S10 hand-off: the GameMenu enters ONLY through its own control — natively cFormInGame::
   *  _pnlMenuBut__OnKeypress @0x14b778 (HUD form 1, S19 P5-C45): CloseThisForm(0) @0x14b7c6 (+ PlayUISoundFx(0x11)
   *  @0x14b7d4, [form+0x235]=1), then LoadState(5) @0x150d48 -> ShowForm<cGameInGameMenu> @0x150a2c. This is that
   *  LoadState(5) half, unchanged from S10: router.open + the CloseThisForm timer pause (@0x14b5a6) + timerMenuReturnMode
   *  + SetGameState(5). S19 binds the HUD control to it; hosts and tests call play.openGameMenu(). */
  function openInGameMenu(via = 'host') {
    if (world !== 'ingame' || !session) return { status: 'refused', reason: 'rop5-play-gamemenu-not-ingame' };
    if (mapLoad) return { status: 'refused', reason: 'map-load-pending' };
    if (!router?.open) return { status: 'refused', reason: 'rop5-play-gamemenu-no-router' };
    if ((router.stackOf?.() ?? []).length > 0) return { status: 'refused', reason: 'rop5-play-gamemenu-form-on-top (cFormInGame must be the top form @0x14ad62-66)' };
    const opened = router.open('gameMenu');
    if (!opened?.opened) return { status: 'refused', reason: `rop5-play-gamemenu-unported:${opened?.refusal ?? 'open-failed'}` };
    session.pauseAllTimers(true, now()); // CloseThisForm @0x14b5a6
    timerMenuReturnMode = session.vmInGameState().mode;
    session.setInGameState(5); // LoadState(5) -> GameMenu @0x150d48
    eventLog.push(`router-open:gameMenu:via:${via}`);
    return { status: 'router-open', screen: 'gameMenu', via };
  }

  // ---- [p5-S12 seam: hud] Full Form-1 (cFormInGame, 1_0.bin) HUD controls ----
  const hudState = roP5InitPlayHudState();
  let hudFormSerial = -1; // the constructed cFormInGame (MakeInGameForm @0x150814 on each return to state 0)
  function hudSync() {
    const serial = session ? session.vmInGameState().formSerial : -1;
    if (serial === hudFormSerial) return;
    hudFormSerial = serial;
    Object.assign(hudState, roP5InitPlayHudState());
  }
  function hudMenuButLive() {
    return Boolean(world === 'ingame' && session && !mapLoad && phase === 'done'
      && session.vmInGameState().mode === 0 && session.waits().length === 0 && !choiceOpen
      && (router?.stackOf?.() ?? []).length === 0);
  }
  function hudTutoAvailable() { return gameSwitch.availableTouchForTuto(-1); }
  function activeHudForm() { return hudForm?.form ?? hudForm ?? router?.formOf?.(ROP5_HUD_FORM_ID) ?? null; }
  function hudLiveProps() {
    const mapBackScp = fieldMap !== null ? gameSwitch.getSwitchMapBackScpIdx(fieldMap) : -1;
    const talkEvent = dPass.gs28;
    return {
      guestFlag: guestFlag(),
      tutoAvailable: hudTutoAvailable(),
      itemActive: item.snapshot().slots.some((s) => s !== -1),
      backVisible: fieldMap !== null && mapBackScp >= 0,
      mapBackScp,
      talkVisible: talkEvent >= 0,
      talkEvent,
      observeVisible: fieldView !== null,
    };
  }
  function hudControlTouch(rec, touchPhase) {
    hudSync();
    if (touchPhase !== 'press' && !hudState.capturedControl) return null;
    if (!hudMenuButLive()) { hudState.capturedControl = null; return null; }
    const res = roP5StepHudControl(Object.assign(hudState, hudLiveProps()), touchPhase, rec, {
      surface,
      form: activeHudForm(),
      playSound: (id) => {
        if (typeof audio.playUiSound !== 'function') return;
        try { audio.playUiSound(id); } catch { /* expected: headless/test host without audio element or unloaded SET_31 */ }
      },
      openMenu: (via) => openInGameMenu(via),
      runScript: (id) => {
        if (!Number.isInteger(id) || id < 0) return;
        try { session.runEventScript(id, false); } catch (err) { refuse(`rop5-play-event:${String(err?.message ?? err)}`); }
      },
      logEvent: (msg) => eventLog.push(msg),
      logNet: (msg) => netLog.push(msg),
    });
    return res ? frozenPlay(res) : null;
  }
  /** Real Form-1 (`cFormInGame`, `1_0.bin`) HUD painter ops on `uiOverlay` (@0x114dd8). */
  function hudFx() {
    hudSync();
    if (!hudMenuButLive()) return [];
    const st = hudLiveProps();
    return roP5HudFormOps({
      form: activeHudForm(),
      surface,
      guestFlag: st.guestFlag,
      menuArt: hudState.menuArt,
      passVisible: true,
      passArt: hudState.passArt,
      smallUi: rop5IsSmallUi(surface),
      itemActive: st.itemActive,
      unreadCount: roP5UnreadCount(gameSwitch, tables),
      backVisible: st.backVisible,
      backArt: hudState.backArt,
      observeVisible: st.observeVisible,
      observeActive: hudState.observeActive,
      observeArt: hudState.observeArt,
      talkVisible: st.talkVisible,
      talkArt: hudState.talkArt,
    });
  }
  // ---- [/p5-S12 seam: hud] ----

  // ---- [G-BL seam: backlog] form 9 cGameInBackLogMenu (P5-C58); model ui/rop5/backlog.js, paint render/rop5/backlog-paint.js ----
  /** CheckExistForm(9) @0x13eae8: FindFormWithType @0x13e5ac skips 0x1800000-flagged forms (SetDead -> ProcClose |= 0x1000000 @0x1a05ee). */
  function backlogExists() { return backlog !== null; }
  /** The model's audio fx through the loop's audio host (log shape of the `sound` event leg). */
  function backlogAudio(fx, why) {
    for (const f of fx ?? []) {
      if (f.type !== 'audio') continue;
      const e = f.event;
      if (typeof audio.playAudioEvent === 'function') {
        try { audio.playAudioEvent(e); } catch { /* reducer refusal: the UI verb stands */ }
      }
      audioLog.push(`${e.k}:${e.bus}:${e.ch ?? ''}:${e.id ?? ''}`);
      eventLog.push(`backlog:${why}:${e.k}${e.id !== undefined ? `:${e.id}` : ''}`);
    }
  }
  /** ShowForm<cGameInBackLogMenu>(9) @0x145d68: CreateForm @0x145ca0 -> Construct @0x19dd2c (SetSize(viewBox) @0x19de18,
   *  OnConstruct @0x13d8cc via vt+0x120 @0x19de36) -> SetFocusedForm @0x145d96. Records: the live store (addBackLogData @0x13cf50). */
  function backlogOpen(via) {
    if (backlog) return false;
    const records = session ? session.vmPrintState().backlog : [];
    if (backlogMeasure.session !== session) backlogMeasure = { session, cache: createRoP5BacklogCache() };
    const made = createRoP5Backlog({
      records,
      surface: { width: surface.width, height: surface.height },
      fontHeight: slotFonts.slot0.height, // SetCurFont(0) @0x13d9f0 + cflFont vt+0x30 @0x13da04
      measure: measureBytes,
      nameOf: (speaker) => roP5BacklogNameOf(tables, speaker),
      cache: backlogMeasure.cache,
      art: roP5BacklogArtCfg(tables),
      patchPolicy: playPatchPolicy,
    });
    backlog = made.state;
    if (choiceOpen) session?.choiceTimerPause?.(true, now());
    eventLog.push(`backlog:open:${via}`);
    backlogAudio(made.fx, 'open'); // OnConstruct tail ChStopVoice(0) @0x13da84
    return true;
  }
  /** Form 9 is the focused form while it exists: every touch is its own (UI panels per record + parser mask per frame). */
  function backlogTouch(rec) {
    if (!backlog) return null;
    const r = roP5BacklogTouch(backlog, rec, { now: now(), classifyFlick: classifyRoP5Flick });
    if (r.verb) eventLog.push(`backlog:${r.verb}`);
    backlogAudio(r.fx, r.verb ?? 'touch');
    if (r.close) {
      backlog = null; // SetDead(1) @0x13d206
      if (choiceOpen) session?.choiceTimerPause?.(false, now());
    }
    const status = rec.phase === 'press' ? 'down' : rec.phase === 'moved' ? 'moved' : rec.phase === 'release' ? 'release' : 'ignored';
    return frozenPlay({ status, seq: rec.seq, handled: true, where: 'backlog', panel: r.panel, verb: r.verb, type: r.type });
  }
  function backlogStep() {
    if (!backlog) return;
    try {
      const r = stepRoP5Backlog(backlog);
      backlogAudio(r.fx, 'voice');
    } catch (err) { // never a throw out of frame(): drop the form by name instead
      eventLog.push(`backlog:error:${String(err?.message ?? err).slice(0, 80)}`);
      backlog = null;
    }
  }
  function backlogPaint(ctx, assets) {
    if (!backlog) return 0;
    return paintRoP5Backlog(ctx, roP5BacklogView(backlog), assets, { font: slotFonts.slot0 });
  }
  function backlogSummary() { return backlog ? roP5BacklogSummary(backlog) : null; }
  // ---- [/G-BL seam: backlog] ----

  /** [p5-S12] cGameInGameEvent::ProcAutoMode @0x1440fc (Proc's first call @0x149708). */
  function procAutoMode() {
    if (!session || mapLoad || inGameMenuUp()) return;
    if (!session.waits().includes('text')) {
      // [p5-S12 mfix A-02] popup arm @0x144158 ([ev+0x30]==0 @0x144100-06): IsPopupOpenState @0x143dd0
      // ([ev+0xcf] @0x143df2 + form 29/28 live), isAutoModeEndFrm @0x144160, tail ClosePopup @0x14416c.
      // No [0xa] check here: the counter (armed only while Auto was on, SetAutoModeFrm @0x13ee50) gates it.
      // Kind 5 (popupChar) is not a SetShowPopup acquisition card and stays manual.
      if (!popupPark || popupPark.kind === 5) return;
      if (!autoMode && applyRoP5Patch(playPatchPolicy, 'ROP5-B10', 'boot.procAutoModePopup', {})) return;
      if (autoFrm <= 0) return; // isAutoModeEndFrm @0x13edc0: [0xc] <= 0 -> 0
      autoFrm -= 1;
      if (autoFrm !== 0) return;
      eventLog.push('auto:popup-close');
      session.closePopup(); // @0x13fce2 clears [ev+0xcf] alongside router dismissal
      closeAcquisitionPopup(); // ClosePopup @0x1440c8
      return;
    }
    if (!autoMode) return; // [ev+0xa] @0x144108-0c
    if (!(print && isRoP5TypingEnd(print.tw))) return; // IsPrintTextTypingEnd @0x144138
    const v0 = typeof audio.snapshot === 'function' ? audio.snapshot()?.ch?.[4] : null;
    if (v0 && v0.playing) return; // ProcEventVoiceSound @0x14412c (line voice still sounding)
    if (autoFrm <= 0) return; // isAutoModeEndFrm @0x13edc0: [0xc] <= 0 -> 0
    autoFrm -= 1;
    if (autoFrm !== 0) return;
    eventLog.push('auto:advance');
    keyProcPrint(); // KeyProcPrint(ev, 0) tail @0x144154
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
  function staffTouch(rec) {
    if (!staff || !staff.active) return null;
    const R = rop5StaffFormRects(surface.width, surface.height);
    if (rec.phase === 'press') {
      staffCapture = rectHit(R.touchSkip, rec.x, rec.y) ? 'skip' : rectHit(R.allTouch, rec.x, rec.y) ? 'all' : null;
    }
    const cap = staffCapture;
    if (rec.phase === 'release') staffCapture = null;
    const status = rec.phase === 'press' ? 'down' : rec.phase;
    if (cap === 'all') {
      const inside = rectHit(R.allTouch, rec.x, rec.y);
      const type = rec.phase === 'press' ? 1 : rec.phase === 'moved' ? (inside ? 1 : 2) : (inside ? 3 : 4);
      staff = pressRoP5Staff(staff, type === 1); // PressStaff((type == 1)) @0x14175c
      return frozenPlay({ status, seq: rec.seq, handled: true, verb: type === 1 ? 'staff-fast' : 'staff-normal', speed: staff.speed });
    }
    if (cap === 'skip') {
      if (rec.phase === 'release' && rectHit(R.touchSkip, rec.x, rec.y)) { // type 3 @0x145c4a
        const was = Boolean(session?.state().skip);
        session?.setSkip(true); // SetSkip(ev,1) @0x145c5c -> strb [ev+8] @0x13e9fc
        if (!was && typeof audio.playAudioEvent === 'function') { // ChStopVoice(0) @0x13ea0a
          try { audio.playAudioEvent({ k: 'skipStart' }); } catch { /* reducer refusal: the skip stands */ }
        }
        eventLog.push('staff:skip');
        return frozenPlay({ status, seq: rec.seq, handled: true, verb: 'staff-skip' });
      }
      return frozenPlay({ status, seq: rec.seq, handled: true, verb: 'staff-skip-button' }); // ChangeMotSpr legs @0x145c62-74 (hidden art)
    }
    return frozenPlay({ status, seq: rec.seq, handled: false, where: 'staff-form-outside' });
  }

  function handlePlayCancelledTouch(rec) {
    downPoint = null;
    choicePressedIdx = -1;
    rollDrag = null;
    if (rollCancelDown && rollCtl) roP5RollCancel(rollCtl, 2);
    rollCancelDown = false;
    lockpickTouch = null;
    if (dialMachine) dialMachine.cancelPressed = false;
    dialPointer = { down: null, move: null, up: false, cancel: false };
    if (montage) montage = roP5MontagePress(montage, null);
    if (jigsow) { jigsowTouch.held = false; jigsow.cancelPressed = false; }
    { const b = backlogTouch(rec); if (b) return b; }
    { const h = hudControlTouch(rec, 'cancelled'); if (h) return h; }
    const r = routerHandles(rec);
    return r ?? frozenPlay({ status: 'cancelled', seq: rec.seq, handled: true });
  }

  function handleScratchTouch(rec) {
    if (rec.phase === 'press') {
      downPoint = scratchGame.state === ROP5_SCRATCH_STATE.PLAY ? { x: rec.x, y: rec.y } : null;
      scratchPointer.push({ phase: 'down', x: rec.x, y: rec.y });
      return frozenPlay({ status: 'down', seq: rec.seq, handled: true, verb: 'scratch-down' });
    }
    if (rec.phase === 'moved') {
      scratchPointer.push({ phase: 'move', x: rec.x, y: rec.y });
      return frozenPlay({ status: 'moved', seq: rec.seq, handled: true, verb: 'scratch-move' });
    }
    const cancelRect = typeof scratchCancelRect === 'function'
      ? scratchCancelRect() : scratchCancelRect ?? scratchGeometry?.cancelRect ?? ROP5_SCRATCH_CANCEL_RECT;
    const captured = downPoint && cancelRect && rectHit(cancelRect, downPoint.x, downPoint.y);
    downPoint = null;
    if (captured && rectHit(cancelRect, rec.x, rec.y)) {
      const fx = cancelRoP5Scratch(scratchGame);
      if (fx.length > 0) {
        rop5EmitScratchFxSounds(fx, audio, eventLog, 'scratch:cancel');
        return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'scratch-cancel' });
      }
    }
    scratchPointer.push({ phase: 'up', x: rec.x, y: rec.y });
    return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'scratch-up' });
  }

  function handleRollTouch(rec) {
    const rows = roP5RollRows(roP5RollSurface(rollCtl), surface.width, surface.height);
    const wheelRow = rows.find((r) => r.kind === 'roll-wheel' && rectHit(r.rect, rec.x, rec.y));
    const cancelRow = rows.find((r) => r.kind === 'roll-cancel');
    if (rec.phase === 'press') {
      if (rollCtl.state !== 0) {
        rollDrag = null; downPoint = null; rollCancelDown = false;
        return frozenPlay({ status: 'down', seq: rec.seq, handled: true, verb: 'roll-hidden' });
      }
      downPoint = { x: rec.x, y: rec.y, seq: rec.seq };
      if (wheelRow) {
        roP5RollTouchDown(rollCtl, wheelRow.wheel);
        rollDrag = {
          wheel: wheelRow.wheel, lastY: rec.y,
          downX: rec.x, downY: rec.y, downT: Math.trunc(now()),
        };
        return frozenPlay({ status: 'down', seq: rec.seq, verb: 'roll-press', wheel: wheelRow.wheel });
      }
      if (cancelRow && rectHit(cancelRow.rect, rec.x, rec.y)) {
        rollCancelDown = true;
        roP5RollCancel(rollCtl, 1); // visual only (@0x16786e)
        return frozenPlay({ status: 'down', seq: rec.seq, verb: 'roll-cancel-press' });
      }
      return frozenPlay({ status: 'down', seq: rec.seq });
    }
    if (rec.phase === 'moved') {
      if (rollDrag) {
        const dy = rec.y - rollDrag.lastY;
        rollDrag.lastY = rec.y;
        roP5RollDrag(rollCtl, rollDrag.wheel, dy, { patchPolicy: playPatchPolicy });
        return frozenPlay({ status: 'moved', seq: rec.seq, verb: 'roll-drag', wheel: rollDrag.wheel });
      }
      if (rollCancelDown && cancelRow) {
        roP5RollCancel(rollCtl, rectHit(cancelRow.rect, rec.x, rec.y) ? 1 : 2);
      }
      return frozenPlay({ status: 'moved', seq: rec.seq });
    }
    const wasDown = downPoint;
    const wasCancelDown = rollCancelDown;
    downPoint = null;
    rollCancelDown = false;
    if (rollDrag) {
      const wheel = rollDrag.wheel;
      const flick = classifyRoP5Flick(
        rec.x - rollDrag.downX, rec.y - rollDrag.downY, now() - rollDrag.downT,
      );
      rollDrag = null;
      if (flick) {
        roP5RollFlick(rollCtl, wheel, { stepsByte: flick.pctY, dyTotal: flick.dyTotal });
        return frozenPlay({
          status: 'release', seq: rec.seq, handled: true, verb: 'roll-flick', wheel,
          stepsByte: flick.pctY,
        });
      }
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'roll-release', wheel });
    }
    if (wasCancelDown && cancelRow && rectHit(cancelRow.rect, rec.x, rec.y)
      && wasDown && rectHit(cancelRow.rect, wasDown.x, wasDown.y)) {
      const fx = roP5RollCancel(rollCtl, 3);
      for (const f of fx) {
        if (f.type === 'sound') {
          try { audio.playUiSound(f.sound); } catch { /* expected: UI click audio is best-effort */ }
        }
      }
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'roll-cancel' });
    }
    if (wasCancelDown) roP5RollCancel(rollCtl, 2);
    return frozenPlay({ status: 'release', seq: rec.seq, handled: false, where: 'roll-outside' });
  }

  function handleTouch(rec) {
    // [mfix] (muse A-01c) input applies only inside running frames: while
    // suspended there is no poll to apply through (no onDrawFrame runs,
    // prepareFrame dex 0x405ec; Java drops touches at onTouchEvent dex
    // 0x40b8c), so direct verbs are ignored, never latched.
    if (boot.suspendedOf()) {
      return frozenPlay({ status: 'ignored', reason: 'suspended', seq: rec?.seq ?? null });
    }
    if (!rec || rec.kind !== 'touch') {
      return frozenPlay({ status: 'ignored', reason: 'rop5-key-path-unknown', seq: rec?.seq ?? null });
    }
    // [p5-S13] cflInputSingleTouchParser sees EVERY touch (the input layer is
    // global, ProcIncomingTouchEvent @0x1b87ac): the QTE elements read it
    // directly, whatever form also handles the record.
    noteRoP5Touch(touchParser, rec, now(), classifyRoP5Flick);
    if (mapLoad) {
      return frozenPlay({ status: 'ignored', reason: 'map-load-pending', seq: rec?.seq ?? null });
    }
    if (rec.phase === 'cancelled') return handlePlayCancelledTouch(rec);
    // [p5-S11] cGameMainMenuState has no in-game panels: only the router's forms (route map, options, …) take the touch.
    if (world === 'mainmenu') {
      // [2차] BoastingMenu form 67 is up but unpainted in the router (its
      // friend data is the offline-empty req 0x26): its only native exit
      // is the CancelBtn release-in (_pnlTouch_CancelBtn__OnKeypress ->
      // __CloseForm @0x122a24). With no mounted geometry to hit-test, a
      // release touch IS that cancel — never strand the menu touch-dead.
      if (boastPending && rec.phase === 'release') {
        dismissBoast();
        return frozenPlay({ status: 'boast-dismissed', seq: rec.seq, handled: true, via: 0x122a24 });
      }
      if (router?.stackOf && router.stackOf().length > 0) return routerHandles(rec);
      return frozenPlay({ status: 'ignored', reason: 'rop5-play-main-menu-no-form', seq: rec.seq });
    }
    // [G-BL] P5-C58: form 9 is the focused form while it exists (ShowForm -> SetFocusedForm @0x145d96).
    { const b = backlogTouch(rec); if (b) return b; }
    // [p5-S14] P5-C71: form 72 (cFormStaffroll) owns the touch while the staff roll runs.
    { const s = staffTouch(rec); if (s) return s; }
    // [G-MG-2] while the form-36 LockPick park holds, the form owns the
    // touch: press grabs the pick, moved drags it, release lets go
    // (__Update @0x16504c). The sample is consumed by frame()'s mounted
    // step; no other lane sees the touch while the game is up.
    if (lockpickGame && session?.waits?.().includes('minigame-lockpick')) {
      if (rec.phase === 'press') lockpickTouch = { ...(lockpickTouch ?? {}), press: [rec.x, rec.y] };
      else if (rec.phase === 'moved') lockpickTouch = { ...(lockpickTouch ?? {}), pointer: [rec.x, rec.y] };
      else if (rec.phase === 'release') lockpickTouch = { ...(lockpickTouch ?? {}), pointer: [rec.x, rec.y], released: true };
      return frozenPlay({ status: 'lockpick', seq: rec.seq, handled: true, phase: rec.phase });
    }
    if (scratchGame && session?.waits?.().includes('minigame-scratch')) return handleScratchTouch(rec);
    if (rollCtl && session?.waits?.().includes('minigame-roll-number-lock')) return handleRollTouch(rec);
    if (rec.phase === 'moved') {
      // (P5-C07) montage drag legs: the captured control shows its
      // pressed element inside, idle outside (types 1/2 @0x1a067e).
      if (montage && session?.waits?.().includes('minigame-montage')) {
        const downCtl = downPoint
          ? roP5MontageControlAt(montage, downPoint.x, downPoint.y, surface.width, surface.height)
          : null;
        const at = downCtl
          ? roP5MontageControlAt(montage, rec.x, rec.y, surface.width, surface.height)
          : null;
        montage = roP5MontagePress(montage, at && at.id === downCtl.id ? at.id : null);
        return frozenPlay({ status: 'moved', seq: rec.seq, handled: true, verb: 'montage-move' });
      }
      if (keypadMachine && session?.waits?.().includes('minigame-keypad')) {
        const surf = roP5KeypadSurface(keypadMachine, surface);
        const heldKey = downPoint && hitTestRoP5Keypad(surf, downPoint.x, downPoint.y);
        if (heldKey !== null && heldKey !== undefined) {
          pressRoP5Keypad(keypadMachine, heldKey, hitTestRoP5Keypad(surf, rec.x, rec.y) === heldKey ? 1 : 2);
        }
        return frozenPlay({ status: 'moved', seq: rec.seq, handled: true, verb: 'keypad-move' });
      }
      if (jigsowLive()) {
      jigsowTouch.point = [rec.x, rec.y];
      if (jigsowGeom?.cancel && downPoint) jigsow.cancelPressed = rectHit(jigsowGeom.cancel, rec.x, rec.y)
        && rectHit(jigsowGeom.cancel, downPoint.x, downPoint.y);
        return frozenPlay({ status: 'moved', seq: rec.seq, verb: 'jigsow-move' });
      }
      // [G-MG-7] a held dial rotation owns the move while its park holds
      // (the cusDialProc drag @0x162bdc); the frame section applies it.
      if (dialMachine && session?.waits?.().includes('minigame-dial-lock')) {
        dialPointer.move = [rec.x, rec.y];
        return frozenPlay({ status: 'moved', seq: rec.seq, handled: true, verb: 'dial-move' });
      }
      choicePressedIdx = roP5SyncChoicePress(choiceOpen, choiceState, rec.x, rec.y, downPoint);
      { const h = hudControlTouch(rec, 'moved'); if (h) return h; }
      if (!vmScreenYieldsTouch()) {
        const r = routerHandles(rec);
        return r ?? frozenPlay({ status: 'moved', seq: rec.seq });
      }
      return frozenPlay({ status: 'moved', seq: rec.seq });
    }
    // (P5-C07) while the montage park holds the modal form owns presses
    // too: record the down point for the release-inside rule and never
    // let a stacked frame see the press.
    if (rec.phase === 'press' && montage && session?.waits?.().includes('minigame-montage')) {
      downPoint = { x: rec.x, y: rec.y, seq: rec.seq };
      const ctl = roP5MontageControlAt(montage, rec.x, rec.y, surface.width, surface.height);
      montage = roP5MontagePress(montage, ctl?.id ?? null); // type1 @0x1a067e
      return frozenPlay({ status: 'down', seq: rec.seq, where: 'montage' });
    }
    // [p5-AA] X-H2: a mounted router frame (popup / game menu) owns the
    // touch while it is up — press first (it records the down point).
    if (rec.phase === 'press' && router?.stackOf && router.stackOf().length > 0
      && !vmScreenYieldsTouch()) {
      downPoint = { x: rec.x, y: rec.y, seq: rec.seq };
      return routerHandles(rec);
    }
    if (rec.phase === 'press') {
      downPoint = { x: rec.x, y: rec.y, seq: rec.seq };
      choicePressedIdx = roP5SyncChoicePress(choiceOpen, choiceState, rec.x, rec.y);
      { const h = hudControlTouch(rec, 'press'); if (h) return h; }
      if (jigsowLive()) { // __Update press leg @0x163784 (first-hit grab)
        jigsowTouch.down = [rec.x, rec.y];
        jigsowTouch.point = [rec.x, rec.y];
        jigsowTouch.held = true;
        jigsow.cancelPressed = jigsow.state === 0 && jigsowGeom?.cancel && rectHit(jigsowGeom.cancel, rec.x, rec.y);
        return frozenPlay({ status: 'down', seq: rec.seq, verb: 'jigsow-press' });
      }
      // [p5-C33 fix] touch-type 1 shows the key's press overlay (Show(1)
      // @0x19c372 in the native handler's tbb arm 0).
      if (keypadMachine && session?.waits?.().includes('minigame-keypad')) {
        const surf = roP5KeypadSurface(keypadMachine, { width: surface.width, height: surface.height });
        const downKey = hitTestRoP5Keypad(surf, rec.x, rec.y);
        if (downKey !== null) pressRoP5Keypad(keypadMachine, downKey, 1);
      }
      // [G-MG-7] the dial press is captured for the frame section (the
      // down capture itself is the engine's, [cflUi+0x1c]).
      if (dialMachine && session?.waits?.().includes('minigame-dial-lock')) {
        dialPointer.down = [rec.x, rec.y];
        dialMachine.cancelPressed = dialMachine.state === 0 && dialCancelRect && rectHit(dialCancelRect, rec.x, rec.y);
        return frozenPlay({ status: 'down', seq: rec.seq, handled: true, verb: 'dial-press' });
      }
      return frozenPlay({ status: 'down', seq: rec.seq });
    }
    const x = rec.x;
    const y = rec.y;
    const wasDown = downPoint;
    downPoint = null;
    // (P5-C07) while the montage park holds, form 39 is MODAL and owns
    // the touch BEFORE any router frame (the install SetDeadAllEvent-
    // UiForm @0x1492f0 already tore the event forms down; a stale frame
    // must never steal the release). A release inside a live control
    // (pressed inside the SAME control, the ACT leg @0x1a067e) runs its
    // native handler; every other release is swallowed by the form.
    if (montage && session?.waits?.().includes('minigame-montage')) {
      const ctl = roP5MontageControlAt(montage, x, y, surface.width, surface.height);
      const downCtl = wasDown
        ? roP5MontageControlAt(montage, wasDown.x, wasDown.y, surface.width, surface.height)
        : null;
      if (!ctl || !downCtl || ctl.id !== downCtl.id) {
        montage = roP5MontagePress(montage, null); // type4: idle
        return frozenPlay({ status: 'release', seq: rec.seq, handled: true, where: 'montage' });
      }
      const acted = roP5MontageAction(montage, { ...ctl.action, patchPolicy: playPatchPolicy });
      montage = roP5MontagePress(acted.state, null); // type3: idle + act
      for (const id of acted.sounds) {
        try {
          audio.playUiSound?.(id); // PlayUISoundFx @0x10f758
        } catch {
          // UI-table channel unproven offline: the action stands.
        }
      }
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: `montage:${ctl.id}` });
    }
    if (router?.stackOf && router.stackOf().length > 0 && !vmScreenYieldsTouch()) {
      return routerHandles(rec);
    }
    if (jigsowLive() && jigsowGeom?.cancel
      && rectHit(jigsowGeom.cancel, x, y) && wasDown
      && rectHit(jigsowGeom.cancel, wasDown.x, wasDown.y)) {
      // CancelBtn ACT3 @0x163666 (release-inside, the ACT @0x1a067e rule):
      // arms the cancel id and starts the exit fade (controller gate:
      // INTRO/PLAYING only — ChangeState(1) disables the button).
      cancelRoP5Jigsow(jigsow);
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'jigsow-cancel' });
    }
    if (jigsowLive()) { // __Update release leg @0x163844 (snap-or-stay)
      jigsowTouch.up = true;
      jigsowTouch.held = false;
      jigsow.cancelPressed = false;
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'jigsow-release' });
    }
    // [G-MG-7] dial release: a release inside the host-published cancel
    // rect (pressed inside too) is the cancel button ACT3 @0x162540;
    // any other release ends the held rotation and commits the number
    // (__ProcChangeDialNumber(true) @0x162c16).
    if (dialMachine && session?.waits?.().includes('minigame-dial-lock')) {
      dialMachine.cancelPressed = false;
      if (dialCancelRect && rectHit(dialCancelRect, x, y)
        && wasDown && rectHit(dialCancelRect, wasDown.x, wasDown.y)) {
        dialPointer.cancel = true;
        return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'dial-cancel' });
      }
      dialPointer.up = true;
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'dial-release' });
    }
    if (choiceOpen && choiceState) {
      choicePressedIdx = -1;
      return roP5HandleChoiceRelease(choiceState, x, y, wasDown, rec.seq, {
        playUiSound: (sound) => audio.playUiSound(sound),
        answerChoice: (idx) => session.answerChoice(idx),
      });
    }
    // [p5-S13] while the QTE park holds, the release already reached the touch
    // parser (top of handleTouch); the elements read it on the next Update.
    // Nothing else (talk panels, field) acts on it.
    if (qteEngine.state !== -1 && session?.waits?.().includes('qte')) {
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'qte-press' });
    }
    // [p5-S01] P5-C06: while a minigame park holds with a mounted controller,
    // a real release feeds the controller's next step (the verdict fires from
    // the game's own draw/update legs, e.g. the _OnDraw fireSites — the step
    // happens in frame()'s mounted section with this frame's captured press).
    if (minigameMounted && session?.waits?.().some((x) => x.startsWith('minigame-'))) {
      minigamePress = [x, y];
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'minigame-press' });
    }
    // (P5-C07) montage releases are owned by the modal guard above
    // (before the router branch); nothing reaches here while it holds.
    // [p5-C33] While the keypad park holds, form 40's touch layer owns the
    // screen: a release-in on a key (press captured on the same panel —
    // CheckAreaTouchTypeState 3 @0x1a067e) queues the key for the frame
    // step; any other release is swallowed by the modal form.
    if (keypadMachine && session?.waits?.().includes('minigame-keypad')) {
      const surf = roP5KeypadSurface(keypadMachine, { width: surface.width, height: surface.height });
      const key = hitTestRoP5Keypad(surf, x, y);
      const downKey = wasDown ? hitTestRoP5Keypad(surf, wasDown.x, wasDown.y) : null;
      if (key !== null && key === downKey) {
        keypadQueue.push(key); // arrival order preserved (never overwritten)
        return frozenPlay({ status: 'release', seq: rec.seq, handled: true, verb: 'keypad-press', key });
      }
      if (downKey !== null) pressRoP5Keypad(keypadMachine, downKey, 4); // release-out hides the overlay
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, where: 'keypad-no-key' });
    }
    { const h = hudControlTouch(rec, 'release'); if (h) return h; }
    // [p5-S12] P5-C17: field mode takes the release (no talk form exists, so no talk panel or talk rect does).
    if (fieldTouchLive()) return fieldTouch(rec, x, y);
    { const tp = roP5HandleTalkPanelsRelease({ printForm: printFormOf(), surface, x, y, wasDown, rec, talkPanel }); if (tp) return tp; }
    if (!rectHit(ROP5_PLAY_TALK_RECT, x, y)) {
      return frozenPlay({ status: 'release', seq: rec.seq, handled: false, where: 'outside-talk' });
    }
    if (!wasDown || !rectHit(ROP5_PLAY_TALK_RECT, wasDown.x, wasDown.y)) {
      return frozenPlay({ status: 'release', seq: rec.seq, handled: false, where: 'talk-not-pressed-inside' });
    }
    const k = keyProcPrint();
    if (k.handled === false) return frozenPlay({ status: 'release', seq: rec.seq, handled: false, where: k.where });
    return frozenPlay({ status: 'release', seq: rec.seq, verb: k.verb });
  }

  // ---- checkpoint executor (M-play §6) ----
  function stampBytes(ms) {
    const out = new Uint8Array(8);
    let v = BigInt(Math.max(0, Math.floor(ms)));
    for (let i = 0; i < 8; i += 1) { out[i] = Number(v & 0xffn); v >>= 8n; }
    return out; // wall-clock ms LE — the native MakeDGameData clock unit is unproven (`UNKNOWN_B_STAMP`)
  }

  function readSfaCached() { // LoadFile @0x1898c2 for the SfA file; skips the 1.7 MB base64 decode while storage holds our last write
    let raw;
    try { raw = storage.getItem(rop5SaveKey('sfa')); } catch (err) {
      return { bytes: null, refusal: `rop5-save-sfa-unreadable (${String(err?.message ?? err).slice(0, 60)})` };
    }
    if (raw !== null && raw !== undefined && sfaCache && sfaCache.raw === raw) return { bytes: sfaCache.bytes, refusal: null };
    const p = parseRoP5SfAEnvelope(raw);
    sfaCache = p.bytes ? { raw, bytes: p.bytes } : null;
    return p;
  }

  /** LoadDCompareGameData @0x18ac5c (flag != 0: GS+0 s16, GS+4 26 B, SetMainMenuClearEffect(byte == 1); its type-5
   *  re-save would rewrite the bytes just read: skipped) / InitSaveCompareDGameData @0x119d18 (no slot). */
  function applyDCompare(dc) {
    if (!dc) { chapter = null; dcompareCmp = new Array(26).fill(0); mainMenuClearEffect = 0; return null; }
    chapter = dc.chapter >= 0 && dc.chapter <= 999 ? dc.chapter : null; // GS+0 -1 == the port's null
    dcompareCmp = [...dc.cmp];
    mainMenuClearEffect = dc.clearFx === 1 ? 1 : 0;
    return dc.chapter > 999 ? `rop5-play-save-dcompare-chapter-${dc.chapter}` : null;
  }

  /** LoadKGameData @0x189cec (11 spans, Unicorn-run order) / InitKGameData @0x189cdc -> InitSaveKGameData @0x119e5c. */
  function applyKLane(k) {
    if (!k) { kPass = freshKPass(); gameSwitch.initSaveKGameData(); return null; }
    const bad = gameSwitch.restoreExtraNewReadKSpan(k.k1)
      ?? gameSwitch.restoreProfileNewReadKSpan(k.k2)
      ?? gameSwitch.restoreCollKSpans(k)
      ?? gameSwitch.restoreSelectBefKSpan(k.k10);
    if (bad) { kPass = freshKPass(); gameSwitch.initSaveKGameData(); return `rop5-play-save-k-lane-malformed (${bad})`; }
    kPass = { k0: k.k0, k3: [...k.k3] };
    return null;
  }

  /** cGameProfileMenu::~cGameProfileMenu @0x16d7e8..@0x16d884: clear ProfileNewRead (k2) for viewed profiles
   *  (@0x16d85e) and persist K lane via SaveDataType(2, 0) (@0x16d880) when any profile was viewed. */
  function closeProfileMenu(viewedIndices = []) {
    const viewed = [];
    for (const raw of Array.isArray(viewedIndices) ? viewedIndices : []) {
      if (Number.isInteger(raw) && gameSwitch.setSwitchProfileNewRead(raw, 0)) {
        viewed.push(raw);
      }
    }
    const saveResult = viewed.length > 0
      ? doSave({ saveType: 2, via: 'cGameProfileMenu::~cGameProfileMenu @0x16d880' })
      : null;
    if (viewed.length > 0) eventLog.push(`profile-menu-dtor:${viewed.join(',')}`);
    return frozenPlay({ viewed, saved: Boolean(saveResult?.saved), saveResult });
  }

  /** LoadSfAFile(3, 0): LoadDataType(1)'s tail @0x18b4dc. No storage = LoadFile NULL -> flag 0 -> InitKGameData
   *  (the S07 Item-leg rule for a missing file). NEVER followed by hydrateCollection (no CollectionList reply here). */
  function loadKLane() {
    if (!storage) return applyKLane(null);
    const r = readSfaCached();
    return applyKLane(rop5SfASlot(r.bytes, 3)) ?? r.refusal;
  }

  function loadSaveFileForGameEnter() {
    if (!storage) return null; // construction: the live state is already the fresh image
    const r = readSfaCached();
    const notes = [];
    const opt = rop5SfASlot(r.bytes, 0); // LoadOptData @0x18affc (vib = byte == 1 -> GameSwitch+0x2c1c0)
    if (opt && typeof audio.setOption === 'function') {
      try {
        audio.setOption('bg', opt.bg);
        audio.setOption('eff', opt.eff);
        audio.setOption('voice', opt.voice);
        audio.setOption('vib', opt.vib === 1 ? 1 : 0);
      } catch (err) {
        notes.push(`opt:${String(err?.message ?? err).slice(0, 40)}`);
      }
    } // a flag-0 slot natively also re-saves InitOptData (@0x18b0b4); the bytes equal the fresh audio, so the write waits for a real type-1 save
    for (const n of [r.refusal, applyDCompare(rop5SfASlot(r.bytes, 2)), applyKLane(rop5SfASlot(r.bytes, 3))]) if (n) notes.push(n);
    return notes.length ? notes.join(';') : null;
  }

  /** [p5-S08] P5-C08: GameUtilSave::SaveDataType(type, arg) @0x18b308 (Unicorn-run, S08 §1.1). `saveType` absent =
   *  the checkpoint (shell/tests). Writes go in native order. SfA sub-slots are patched over the RESIDENT file
   *  (SaveSfAFile @0x18af34) in one envelope write. P5-C11: every write result is reported; pos is written only when
   *  every earlier write of the save succeeded. */
  function doSave(at = {}) {
    const saveType = at.saveType ?? 0;
    const arg = at.arg ?? 0;
    const rec = { ...at, saveType, arg };
    const row = Number.isInteger(saveType) ? ROP5_SAVE_TYPES[saveType] : undefined;
    if (!row) { // `cmp r1,#6; bhi` @0x18b328
      saveLog.push({ ...rec, refused: 'rop5-play-save-type-noop' });
      return frozenPlay({ saved: false, saveType, reason: `rop5-play-save-type-noop (SaveDataType @0x18b32a: type ${String(saveType)} writes nothing)` });
    }
    if (!storage) {
      saveLog.push({ ...rec, refused: 'rop5-play-storage-unavailable' });
      noteSaveFailure({ via: rec.via ?? null, saveType, keys: [], reason: 'rop5-play-storage-unavailable' });
      return frozenPlay({ saved: false, saveType, reason: 'rop5-play-storage-unavailable' });
    }
    if (!rop5WriteEnabled({ saveDisabled: guestFlag(), saveBlocked: endingReplay ? 1 : 0 }, saveType)) {
      const gate = guestFlag() !== 0
        ? 'guest ([GameSwitch+0x27] @0x18b316; GetFileName @0x189b22)'
        : 'ending-replay ([cGameInGameState+0x2f] @0x18b324; RunEnding @0x1517f0)';
      saveLog.push({ ...rec, gated: gate });
      return frozenPlay({ saved: false, gated: true, saveType, reason: `rop5-play-save-gated:${gate}` });
    }
    if (saveType === 3 && !(Number.isInteger(arg) && arg >= 0 && arg <= 9)) { // @0x18b37a bgt; negative s8 would alias SfA 0..4
      saveLog.push({ ...rec, refused: 'rop5-play-save-arg' });
      return frozenPlay({ saved: false, saveType, reason: `rop5-play-save-arg (SaveDataType(3) arg ${String(arg)} outside 0..9 @0x18b37a)` });
    }
    const t = now();
    const patches = {};
    const skipped = [];
    let dg = null;
    let ua = false;
    for (const w of row.writes) {
      if (w.file === 'sfa') {
        const sub = w.subFrom === undefined ? w.sub : w.subFrom + arg;
        if (sub === 0) patches[0] = optFields();
        else if (sub === 2) patches[2] = dCompareFields();
        else if (sub === 3) patches[3] = kGameFields();
        else if (sub === 4) patches[4] = { keep: true }; // gClUserData @0x2b6a80: no port model (S08 §1.3d)
        else patches[sub] = buildEandD().ed; // SaveEGameData @0x18aedc
      } else if (w.file === 'dg') {
        if (Number.isInteger(chapter) && chapter >= 0) dg = buildEandD();
        else skipped.push('dg (GameSwitch+0 = -1: GetSfDgFileName @0x189b70 returns NULL)');
      } else if (w.file === 'ua') ua = true;
    }
    const written = [];
    const failed = [];
    if (Object.keys(patches).length) {
      const resident = readSfaCached();
      const bytes = patchRoP5SfA(resident.bytes, patches);
      const r = writeRoP5SfA(storage, bytes, t);
      if (r.ok) { written.push(r.key); sfaCache = { raw: r.raw, bytes }; } else failed.push(r);
      if (resident.refusal) skipped.push(`sfa-resident (${resident.refusal}: patched over a fresh buffer)`);
    }
    let posSaved = null;
    if (dg) {
      // SaveSfDgFile is its own void SaveFile call: the Dg write never depends on the SfA result.
      const r = writeRoP5Dg(storage, chapter, stampBytes(t), dg.ed, t);
      if (r.ok) written.push(r.key); else failed.push(r);
      // [p5-Y] P5-C11 "saved:false + Continue 미발행": the port position lane (the port's Continue) is published only
      // when EVERY earlier write of this save landed (the SfA envelope -- DCompare GS+0 + K -- and the Dg). Otherwise
      // the previous pos stays, so pos never names a checkpoint whose DCompare/K/Dg did not all reach storage.
      if (failed.length === 0) {
        const pos = {
          format: ROP5_LOOP_POS_FORMAT, chapter, block: lastBlock ?? finishedBlock,
          scvars: [...dg.ed.scvars], sw: [...dg.ed.m2], item: item.saveItem(), def: dg.def, at: t,
        };
        const p = rop5StorageSet(storage, rop5LoopPosKey(), JSON.stringify(pos));
        posSaved = p.ok;
        if (p.ok) { written.push(p.key); invalidatedPosChapters.delete(chapter); } else failed.push(p);
      } else {
        posSaved = false; // withheld: `failed` names the write(s) that blocked it, never the pos key
      }
    }
    if (ua) {
      const r = writeRoP5Agree(storage, agreementsVersion, t);
      if (r.ok) written.push(r.key); else failed.push(r);
    }
    const fails = failed.map((f) => ({ key: f.key, reason: f.reason }));
    const saved = fails.length === 0;
    saveLog.push({ ...rec, chapter, keys: [...written], ...(fails.length ? { failed: fails } : {}), ...(skipped.length ? { skipped: [...skipped] } : {}) });
    if (!saved) noteSaveFailure({ via: rec.via ?? null, saveType, keys: fails.map((f) => f.key), reason: fails[0].reason });
    return frozenPlay({ saved, saveType, chapter, keys: [...written], failed: fails, skipped: [...skipped], ...(posSaved === null ? {} : { posSaved }) });
  }

  /** [p5-S09] P5-C09: SaveEandDGameData @0x189df4, every lane (S09 §1.1; Unicorn R1). */
  function buildEandD() {
    const snap = audio.snapshot();
    const vm = pendingVmLanes?.kind === 'full' ? pendingVmLanes.lanes : (session ? session.eandDLanes() : freshRoP5EandDLanes());
    const scvars = pendingVmLanes?.kind === 'legacy' ? pendingVmLanes.scvars : vm.scvars;
    const def = pendingVmLanes?.kind === 'legacy' ? { offset: pendingVmLanes.def, locked: true } : vm.def;
    const u16 = (v) => v & 0xffff;
    const rep = (c) => ({ frames: (c.repeat?.frames ?? 0) | 0, isLoop: (c.repeat?.isLoop ?? 0) & 0xff });
    const ed = createRoP5EmptyPayload('ed');
    ed.state_0x14 = vm.map.cur; ed.state_loadNextMap = vm.map.next; ed.state_defScriptOffset = def.offset;
    ed.state_0x1c = u16(vm.map.p1c); ed.state_0x1e = u16(vm.map.p1e);
    [ed.u16_016, ed.u16_018, ed.u16_020, ed.u16_022] = dPass.goal.map(u16);
    ed.mainChar = gameSwitch.getMainCharacter();
    ed.u16_026 = u16(dPass.gs28); ed.u16_028 = u16(dPass.gs2a);
    ed.bgm = [{ idx: snap.ch[0].index, vol: snap.ch[0].vol, loop: snap.ch[0].loop }];
    ed.fx = [1, 2, 3].map((i) => ({ idx: snap.ch[i].index, vol: snap.ch[i].vol, loop: snap.ch[i].loop }));
    ed.fxRepeat = [1, 2, 3].map((i) => rep(snap.ch[i]));
    [ed.u16_071, ed.u16_073, ed.u16_075] = dPass.initRgb.map(u16);
    ed.u8_077 = vm.candles & 0xff;
    ed.scvars = [...scvars];
    ed.u8_206 = vm.clue.active ? 1 : 0; ed.u8_207 = vm.clue.state & 0xff;
    ed.u8_208 = vm.clue.slots & 0xff; ed.u8_209 = vm.clue.acquired & 0xff;
    ed.u16_210 = u16(vm.clue.set); ed.u16_212 = u16(vm.clue.fireId); ed.u8_214_5 = vm.clue.revealed.map((b) => b & 0xff);
    ed.u8_219 = vm.timer.show ? 1 : 0; ed.timerLimit1 = rop5Int64LE(vm.timer.limit); ed.u32_228 = vm.timer.id >>> 0;
    ed.u64_232 = rop5Int64LE(vm.timer.cpMs); ed.u8_240 = vm.timer.cpAbs ? 1 : 0; ed.u32_241 = vm.timer.cpId >>> 0;
    ed.timerLimit2 = rop5Int64LE(vm.timer2.limit); ed.u32_253 = vm.timer2.id >>> 0;
    ed.gs_2c1b0 = (vm.fight ?? dPass.fightByte) & 0xff;
    ed.m1 = dPass.m1; ed.m2 = gameSwitch.serializeEvents(); ed.m3 = dPass.m3; ed.m4 = gameSwitch.selectCurDSpan();
    const a = s16(vm.print.align) & 0xffff;
    ed.ingameEvt = [vm.print.type & 0xff, a & 0xff, a >>> 8, vm.print.inputMode & 0xff, vm.print.autoTimer & 0xff, ...dPass.evFade];
    ed.m5 = dPass.m5; ed.m6 = dPass.m6; ed.m7 = dPass.m7; ed.m8 = dPass.m8; ed.m9 = dPass.m9;
    ed.m10 = gameSwitch.mapBackBytes();
    ed.m11 = dPass.m11; ed.m12 = dPass.m12; ed.m13 = dPass.m13; ed.m14 = dPass.m14; ed.m15 = dPass.m15;
    ed.item = item.saveItem(); // S07 hand-off
    ed.slmBg = dPass.slmBg; ed.screenFx = dPass.screenFx;
    return { ed, def };
  }
  const kGameFields = () => ({ ...kPass, k1: gameSwitch.extraNewReadKSpan(), k2: gameSwitch.profileNewReadKSpan(), ...gameSwitch.collKSpans(), k10: gameSwitch.selectBefKSpan() }); // SaveKGameData @0x189bd4
  const dCompareFields = () => ({ chapter: Number.isInteger(chapter) ? chapter : -1, cmp: [...dcompareCmp], clearFx: mainMenuClearEffect }); // @0x18ac0c
  const optFields = () => { const o = audio.snapshot().opt; return { vib: o.vib, bg: o.bg, eff: o.eff, voice: o.voice }; }; // SaveOptData @0x18aef0

  /** [p5-Y] Read the raw port-only position lane record (null when absent/corrupt/tombstoned). */
  function readRawPos() {
    if (!storage) return null;
    let raw = null;
    try {
      raw = storage.getItem(rop5LoopPosKey());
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
    if (!pos || pos.format !== ROP5_LOOP_POS_FORMAT) return null;
    return pos;
  }

  /** [p5-S08] P5-C10: ExistNonClearDGSaveFile @0x189bb0 checks ExistFile(GetSfDgFileName(GS+0)).
   *  The port's `roomofprey5.pos` is the companion of `roomofprey5.dg.<chapter>`: when the chapter Dg is
   *  tombstoned (`roomofprey5.deleted/1`), corrupt, or absent after saves have populated storage (`sfa` or
   *  the offline host profile exists), the checkpoint cannot be resumed. */
  function hasCompanionDg(ch) {
    if (!storage || typeof storage.getItem !== 'function') return false;
    let raw = null;
    try {
      raw = storage.getItem(rop5SaveKey('dg', ch));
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
      if (storage.getItem(rop5SaveKey('sfa')) !== null || storage.getItem(ROP5_HOST_PROFILE_KEY) !== null) {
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
  function dgFileExists(ch) {
    if (!Number.isInteger(ch) || ch < 0 || ch > 999 || !storage || typeof storage.getItem !== 'function' || guestFlag() !== 0) return false;
    if (invalidatedPosChapters.has(ch)) return false;
    let raw = null;
    try { raw = storage.getItem(rop5SaveKey('dg', ch)); } catch { return false; }
    if (raw === null || raw === undefined) return false;
    try { if (JSON.parse(raw)?.format === ROP5_SAVE_TOMBSTONE_FORMAT) return false; } catch { /* not JSON: still a file */ }
    return true;
  }

  /** [p5-Y / p5-S08] Read the port-only position lane back (null when absent/blocked, when the chapter's Dg
   *  was deleted in this session, or when its companion Dg save is deleted/missing). */
  function positionOf() {
    const pos = readRawPos();
    if (!pos) return null;
    if (Number.isInteger(pos.chapter) && pos.chapter >= 0) {
      if (invalidatedPosChapters.has(pos.chapter)) return null;
      if (!hasCompanionDg(pos.chapter)) return null;
    }
    return frozenPlay(pos);
  }

  /** GameSwitch::SetMainMenuClearEffect @0x119f90 (Unicorn-run): unchanged -> nothing; changed -> GS+3 + SaveDataType(5, 0). */
  function setMainMenuClearEffect(on, via = 'host') {
    const v = on ? 1 : 0;
    if (mainMenuClearEffect === v) return null;
    mainMenuClearEffect = v;
    return doSave({ via, saveType: 5, arg: 0 });
  }

  /** GameUtilSave::DeleteCurChapteDGFile @0x189b80 (Unicorn-run): Dg(GS+0), nothing for GS+0 = -1. The port pos lane is
   *  the Dg's companion and goes with it only when it names this chapter. */
  function deleteCurChapterDg(via) {
    if (!Number.isInteger(chapter) || chapter < 0) return { skipped: 'GameSwitch+0 = -1 (GetSfDgFileName @0x189b70 returns NULL)' };
    if (!storage) return { skipped: 'storage-unavailable' };
    if (guestFlag() !== 0) return { skipped: 'guest ([GameSwitch+0x27]: GetFileName @0x189b22 returns NULL)' };
    const t = now();
    invalidatedPosChapters.add(chapter);
    const dg = rop5StorageDelete(storage, rop5SaveKey('dg', chapter), t);
    const pos = readRawPos();
    const p = pos && pos.chapter === chapter ? rop5StorageDelete(storage, rop5LoopPosKey(), t) : null;
    const bad = [dg, p].filter((r) => r && !r.ok);
    if (bad.length) noteSaveFailure({ via, saveType: null, keys: bad.map((r) => r.key), reason: bad[0].reason });
    return { dg, pos: p }; // recorded by applyChapterClear in clearLog, never in eventLog (§3.4)
  }

  /** [p5-S08] P5-C10: the clear leg op83 @0x11109a runs (S21 reuses it for op208 @0x112d34 with op 208). S08 §1.6:
   *  the guest clear bit + sd+0x938 take the OPERAND (op208: sxth GS+0); the 0x1f ClearChapter request and the Dg
   *  delete take GameSwitch+0. Offline the bridge answers in-frame: mutate + persist (@0x20dbbc-@0x20b3e0), RST 1 ->
   *  the reply bit (@0x186c7e); the GameScript_NetCB [0x36d] release (@0x10fd28) stays with resolveParks('network'). */
  function applyChapterClear(e) {
    const op = e.op === 208 ? 208 : 83;
    const gs0 = Number.isInteger(chapter) ? chapter : -1;
    const clearIdx = op === 83 ? (Number.isInteger(e.chapter) ? e.chapter | 0 : gs0) : s16(gs0);
    serverData.setSwitchClearChapter(clearIdx, 1); // @0x11114e / @0x112d66
    serverData.noteLastClear(clearIdx); // @0x11115a-62 / @0x112d6e-76
    const bridge = hostProfile.clearChapter(gs0); // fn=ClearChapter&chapter=GS+0 (req 0x1f @0x11113a / @0x112dd2)
    const host = bridge.changed ? persistHost(`op${op}-clear`) : null; // null storage -> null as well
    if (bridge.response.RST === 1) serverData.setSwitchClearChapter(gs0, 1); // OnHttpSuccess 0x1f @0x186c7e
    setMainMenuClearEffect(true, `op${op}-clear`); // @0x11116e / @0x112dda (type 5 only when GS+3 changes)
    doSave({ via: `op${op}-clear`, saveType: 2, arg: 0 }); // @0x11117c / @0x112de8
    const del = deleteCurChapterDg(`op${op}-clear`); // @0x111182 / tail @0x112df4
    if (op === 83) clearReturnBoast = true; // [GS+0x2c1c8] = 1 @0x11118e
    clearLog.push({
      op, gs0, clearIdx,
      rst: bridge.response.RST,
      hostWrite: host === null ? null : host.ok, // null = bridge unchanged (or no storage): nothing persisted
      dg: del.skipped ? { skipped: del.skipped } : { key: del.dg.key, via: del.dg.via, ok: del.dg.ok },
      pos: del.pos ? { via: del.pos.via, ok: del.pos.ok } : null,
    });
    // The ONLY net entry of the clear, unchanged from the base: the census (last 4 per block), the route verifier's
    // endingSignal and the headless netTail all read it.
    netLog.push(`chapter-clear:${clearIdx}`);
  }

  /** [p5-S09] Reverse SET_25 lookup for a saved clue's (set, slots) pair (DrawClue @0x17fbf4 needs the
   *  s16@0 set and s8@2 slots of the row, roP5ClueIconArt). -1 when none. */
  function clueRowOf(set, slots) {
    const sh = tables?.sheets?.SET_25;
    if (!sh || set < 0) return -1;
    const dv = new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength);
    for (let r = 0; r < sh.count; r += 1) {
      if (dv.getInt16(r * sh.stride, true) === set && dv.getInt8(r * sh.stride + 2) === s8(slots)) return r;
    }
    return -1;
  }
  function liveSession() { return Boolean(session) && phase !== 'refused'; } // a declaration: hoisted
  function stashOrApplyVm(p) { // VM lanes go into the live session, else wait for the next fire (enterFire)
    if (liveSession()) {
      pendingVmLanes = null;
      if (p.kind === 'full') session.loadEandDLanes(p.lanes);
      else { session.loadScvars(p.scvars); session.setDefScriptOffset(p.def, true); }
    } else {
      pendingVmLanes = p;
    }
  }

  /** [p5-S09] InitEandDGameData @0x18aa58 (Unicorn R3). Never touches K, collection, host profile or EXTRA. */
  function initEandD() {
    if (liveSession()) session.initEandDLanes(); // SetNewGame, InitTimer/2, [ev+0x185]=0
    pendingVmLanes = null; // a session created later starts from the same image
    gameSwitch.initSaveDGameData(); // @0x18aa8c
    dPass = { ...createRoP5EandDPass(), evFade: dPass.evFade }; // carried D lanes; cGameInGameEvent fades untouched
    if (typeof audio.initSavedValues === 'function') { try { audio.initSavedValues(); } catch { /* reducer refusal: named in loads */ } }
    item.initInventorySlot(); // @0x18ab1e
  }

  /** [p5-S09] LoadEandDGameData(buf, off, 1) @0x18a400 (Dg @0x18b1b4 and E slots @0x18aeea both pass 1). */
  function loadEandD(ed) {
    const notes = [];
    const legacy = isLegacyRoP5EandD(ed);
    if (legacy) {
      // pre-S09 port Dg (S09 §2.1b): only m2/scvars/def/bgm/fx/item were written live; every other lane
      // takes InitEandDGameData's image instead of the zero bytes.
      initEandD();
      stashOrApplyVm({ kind: 'legacy', scvars: [...ed.scvars], def: ed.state_defScriptOffset });
    } else {
      const s = (v) => (v << 16) >> 16;
      stashOrApplyVm({ kind: 'full', lanes: {
        map: { cur: ed.state_0x14, next: ed.state_loadNextMap, p1c: s(ed.state_0x1c), p1e: s(ed.state_0x1e) },
        def: { offset: ed.state_defScriptOffset, locked: ed.state_defScriptOffset !== -1 },
        print: { type: ed.ingameEvt[0], align: s(ed.ingameEvt[1] | (ed.ingameEvt[2] << 8)), inputMode: ed.ingameEvt[3], autoTimer: ed.ingameEvt[4] },
        candles: ed.u8_077,
        scvars: [...ed.scvars],
        clue: {
          active: ed.u8_206 !== 0, state: ed.u8_207, slots: s8(ed.u8_208), acquired: s8(ed.u8_209),
          set: s(ed.u16_210), row: clueRowOf(s(ed.u16_210), ed.u8_208), fireId: s(ed.u16_212), revealed: [...ed.u8_214_5],
        },
        timer: { limit: rop5Int64FromLE(ed.timerLimit1), show: ed.u8_219 === 1, id: ed.u32_228 | 0, cpMs: rop5Int64FromLE(ed.u64_232), cpAbs: ed.u8_240 === 1, cpId: ed.u32_241 | 0 },
        timer2: { limit: rop5Int64FromLE(ed.timerLimit2), id: ed.u32_253 | 0 },
        fight: ed.gs_2c1b0,
      } });
      gameSwitch.setMainCharacter(ed.mainChar & 0xff); // SetMainCharacter(sxtb) @0x18a4fe
      const mb = gameSwitch.restoreMapBackBytes(ed.m10); // @0x18a92e
      if (mb) notes.push(mb);
      const m4 = gameSwitch.restoreSelectCurDSpan(ed.m4); // GS+0x257ce SwitchSelectCur
      if (m4) notes.push(m4);
      dPass = {
        goal: [ed.u16_016, ed.u16_018, ed.u16_020, ed.u16_022].map(s), gs28: s(ed.u16_026), gs2a: s(ed.u16_028),
        initRgb: [ed.u16_071, ed.u16_073, ed.u16_075].map(s), fightByte: ed.gs_2c1b0,
        m1: Uint8Array.from(ed.m1), m3: Uint8Array.from(ed.m3), m4: Uint8Array.from(ed.m4), m5: Uint8Array.from(ed.m5),
        m6: Uint8Array.from(ed.m6), m7: Uint8Array.from(ed.m7), m8: Uint8Array.from(ed.m8), m9: Uint8Array.from(ed.m9),
        m11: Uint8Array.from(ed.m11), m12: Uint8Array.from(ed.m12), m13: Uint8Array.from(ed.m13),
        m14: Uint8Array.from(ed.m14), m15: Uint8Array.from(ed.m15),
        slmBg: Uint8Array.from(ed.slmBg), screenFx: Uint8Array.from(ed.screenFx), evFade: Uint8Array.from(ed.ingameEvt.slice(5)),
      };
    }
    const sw = gameSwitch.restoreEvents(ed.m2); // m2 @0x18a84a
    if (sw) notes.push(sw);
    if (typeof audio.loadSavedValues === 'function') {
      try {
        audio.loadSavedValues({ bgm: ed.bgm, fx: ed.fx, fxRepeat: ed.fxRepeat });
      } catch (err) { notes.push(`sound:${String(err?.message ?? err).slice(0, 60)}`); }
    }
    const itemNote = loadChapterItemLane(ed.item); // S07: the one Item path (LoadItem @0x18a9d4)
    return { legacy, itemNote, notes };
  }

  /** [p5-S09] GameUtilSave::LoadDataType(type, arg) @0x18b408 — types 0, 1, 3, 4. */
  function loadDataType(type, arg = 0, ctx = {}) {
    const rec = { via: ctx.via ?? 'host', type, arg };
    if (guestFlag() !== 0) { // tbh arm @0x18b42c: initialise only
      if (type === 0 || type === 1) { item.initValue(); applyKLane(null); initEandD(); }
      else if (type === 3) applyKLane(null);
      else if (type === 4) initEandD();
      rec.guest = true;
    } else if (type === 0) { // @0x18b492-0x18b4be
      item.initValue(); // InitNonSaveGameData @0x18b492 -> Item::InitValue @0x119f0c
      rec.k = loadKLane(); // LoadSfAFile(3) @0x18b49c (K loads, never inits: S07 hand-off)
      initEandD(); // InitDGameData @0x18b4a2
      rec.writes = writeLoadType0(); // SaveSfAFile(2,-1) @0x18b4ae + SaveSfDgFile(GS+0) @0x18b4be
    } else if (type === 1) { // @0x18b4c2-0x18b4de
      item.initValue();
      let ch = Number.isInteger(ctx.chapter) ? ctx.chapter : chapter;
      if (!(Number.isInteger(ch) && ch >= 0) && storage) { // LoadSfDgFile(-1): LoadSfAFile(2) first @0x18b17c
        applyDCompare(rop5SfASlot(readSfaCached().bytes, 2));
        ch = chapter;
      }
      if (!(Number.isInteger(ch) && ch >= 0 && ch <= 999)) rec.dg = 'no-name'; // GetSfDgFileName NULL @0x18b198
      else {
        const r = storage ? readRoP5Dg(storage, ch) : { rec: null, refusal: null };
        rec.chapter = ch;
        if (r.rec) { const l = loadEandD(r.rec.ed); rec.dg = 'loaded'; rec.legacy = l.legacy; rec.itemNote = l.itemNote; if (l.notes.length) rec.notes = l.notes; }
        else { initEandD(); rec.dg = 'init'; rec.dgRefusal = r.refusal; } // LoadFile NULL / size 0 -> InitDGameData @0x18b1ba
      }
      rec.k = loadKLane(); // LoadSfAFile(3) @0x18b4dc — never hydrateCollection (S08)
    } else if (type === 3) {
      rec.k = loadKLane();
    } else if (type === 4) { // @0x18b4e2-0x18b4ea
      if (!Number.isInteger(arg) || arg < 0 || arg > 9) rec.refused = `rop5-play-load-arg (LoadDataType(4) arg ${String(arg)}: bgt @0x18b4ea; a negative s8 aliases SfA 0..4)`;
      else {
        const r = storage ? readSfaCached() : { bytes: null, refusal: null };
        const slot = rop5SfASlot(r.bytes, 5 + arg); // flag 0 / no file -> LoadEGameData's cbnz @0x18aee6
        if (slot) { const l = loadEandD(slot); rec.slot = 'loaded'; rec.legacy = l.legacy; rec.itemNote = l.itemNote; if (l.notes.length) rec.notes = l.notes; }
        else { rec.slot = 'uninit'; if (r.refusal) rec.sfaRefusal = r.refusal; }
        item.initValue(); // Item::InitValue @0x18b108, every E sub
      }
    } else {
      rec.refused = `rop5-play-load-type-unported:${String(type)}`;
    }
    loadLog.push(rec);
    return frozenPlay(rec);
  }

  /** LoadDataType(0)'s two writes, gated only by [GS+0x27] (S08 §1.4): SaveSfAFile(2,-1) @0x18b4ae + SaveSfDgFile(GS+0) @0x18b4be. */
  function writeLoadType0() {
    if (!storage) return { skipped: 'storage-unavailable' };
    const t = now();
    const written = [];
    const failed = [];
    const resident = readSfaCached();
    const bytes = patchRoP5SfA(resident.bytes, { 2: dCompareFields() });
    const r = writeRoP5SfA(storage, bytes, t);
    if (r.ok) { written.push(r.key); sfaCache = { raw: r.raw, bytes }; } else failed.push(r);
    if (Number.isInteger(chapter) && chapter >= 0) {
      const d = writeRoP5Dg(storage, chapter, stampBytes(t), buildEandD().ed, t);
      if (d.ok) written.push(d.key); else failed.push(d);
      const pos = readRawPos(); // the port Continue record named the replaced checkpoint: drop it
      if (pos && pos.chapter === chapter) {
        const p = rop5StorageDelete(storage, rop5LoopPosKey(), t);
        if (p.ok) written.push(p.key); else { failed.push(p); invalidatedPosChapters.add(chapter); }
      }
    }
    const fails = failed.map((f) => ({ key: f.key, reason: f.reason }));
    saveLog.push({ via: 'LoadDataType(0)', saveType: null, chapter, keys: [...written], ...(fails.length ? { failed: fails } : {}) });
    if (fails.length) noteSaveFailure({ via: 'LoadDataType(0)', saveType: null, keys: fails.map((f) => f.key), reason: fails[0].reason });
    return { keys: [...written], failed: fails };
  }

  /** [mapRec+0x58] of a map (Construct @0x196962-64): {record, band} | {pending:true} | {unknown:true}. */
  function mapBandOf(map) {
    const bytes = fieldSets.get(map);
    if (bytes === null) return { record: false }; // ShowField NULL
    if (mapEdge) return map < mapEdge.size ? { record: true, band: mapEdge.bandOfSlot(map) } : { record: false };
    if (bytes instanceof Uint8Array) return { record: true, band: parseRoP5SlmRecord(bytes).defOffset }; // null = 0xffffffff
    return loadField ? { pending: true } : { unknown: true };
  }

  /** [p5-S09] SetGameState(mode, 1) @0x150df4 -> LoadState(3|4) @0x150d20-44 -> LoadField @0x14f110.
   *  `fallback`: {kind:'pos', block, def, scvars} | {kind:'caller', block} | null (port-only checkpoint re-entry, §2.4g). */
  function loadStateMap(mode, ctx = {}) {
    const lanes = pendingVmLanes?.kind === 'full' ? pendingVmLanes.lanes.map : (session ? session.mapState() : freshRoP5EandDLanes().map);
    const map = lanes.next !== -1 ? lanes.next : lanes.cur; // @0x14f114-0x14f128
    const valid = Number.isInteger(map) && map >= 0 && (!mapEdge || map < mapEdge.size);
    if (!valid && !ctx.fallback) { // no field record: RunMapFirstExec's cbz @0x151728 fires nothing (resolved now)
      loadLog.push({ via: ctx.via ?? 'host', mapLoad: mode, map, fired: false, reason: 'no-field' });
      mapLoad = null;
      return null;
    }
    // [p5-S12] P5-C15: a host with no map data (neither mapEdge nor loadField) cannot run LoadField @0x14f110 —
    // [mapRec+0x58] is unknown. An UNLOCKED offset needs that band (SetDefScriptOffset([rec+0x58],0) @0x14f146/@0x151734),
    // so without a fallback the re-entry resolves now as the no-record arm (RunMapFirstExec cbz @0x151728 ->
    // SetGameState(0,1) @0x15174e-5a). A LOCKED offset skips the arm (@0x151732) and still fires below.
    const lockedNow = pendingVmLanes?.kind === 'full' ? pendingVmLanes.lanes.def.offset !== -1 : Boolean(session?.defOffsetState().locked);
    if (valid && !ctx.fallback && !lockedNow && mapBandOf(map).unknown) {
      loadLog.push({ via: ctx.via ?? 'host', mapLoad: mode, map, fired: false, reason: 'rop5-play-map-band-unstaged (no mapEdge/loadField host: [mapRec+0x58] unknown, RunMapFirstExec @0x151720 cannot arm)' });
      mapLoad = null;
      if (liveSession()) session.setInGameState(0);
      return null;
    }
    // mode 4: PausePlayTime(1) @0x150d2c — gClUserData unmodelled (S08 U2); ShowLoadingView(0) @0x150d38: host view
    mapLoad = { mode, map, valid, via: ctx.via ?? 'host', firstPlay: Boolean(ctx.firstPlay), fallback: ctx.fallback ?? null };
    if (liveSession()) session.setInGameState(mode);
    if (valid) requestField(map);
    return mapLoad;
  }

  /** [p5-S09] cGameInGameState::Run in state 3/4 @0x151770-0x15178e: CheckAndPlayForFirstPlay when
   *  [state+0x34] (RealRunNewGame's CTor @0x14f618), then RunMapFirstExec @0x151720. */
  function runMapFirstExec({ deferred = false } = {}) { // deferred: the frame hook, after the sync caller returned
    const ml = mapLoad;
    if (!ml) return null;
    // [p5-S09-mfix] A-03: ShowField runs synchronously inside LoadField (@0x14f110-0x14f146)
    // before RunMapFirstExec (@0x151720). Track field-construction completion separately from
    // band availability and offset locking so the first script never fires before fieldView mounts.
    const fieldPending = ml.valid && typeof loadField === 'function' && fieldSets.get(ml.map) === undefined;
    const band = ml.valid ? mapBandOf(ml.map) : { record: false };
    // a stashed restore locks the fresh session's offset unless it is -1 (SetDefScriptOffset @0x14f100-02)
    const lockedNow = pendingVmLanes?.kind === 'full' ? pendingVmLanes.lanes.def.offset !== -1 : Boolean(session?.defOffsetState().locked);
    if (fieldPending || (band.pending && !lockedNow)) return { pending: true };
    mapLoad = null;
    if (ml.firstPlay && typeof audio.resumeSavedSound === 'function') { try { audio.resumeSavedSound(); } catch { /* best effort */ } }
    const rec = { via: ml.via, mapLoad: ml.mode, map: ml.map };
    const noField = !ml.valid || band.record === false;
    if (!noField) {
      enterFire(); // menu/refused resets + the pending VM lanes, before the view request
      if (ml.valid) requestField(ml.map);
      const d0 = session.defOffsetState();
      const arm = !d0.locked && Number.isInteger(band.band); // SetDefScriptOffset([rec+0x58], 0) @0x151734 (-1 = null: no arm)
      const target = arm ? band.band : d0.offset;
// [p5-S12] S09 hand-off 5 closed by construction: a known band always arms >= 2000 when unlocked; only a LOCKED restored
// offset < 1000 (pre-S12 port saves from the old block-1 boot walk) still takes the fallback — the legacy-save guard.
      if (target >= 1000 || !ml.fallback) { // a fallback never mutates the offset or its lock
        if (arm) session.setDefScriptOffset(band.band, false);
        session.loadDefOffset(session.defOffsetState().offset, false); // [state+0x24] = 0 @0x15173c
        // RunEventScript(0, b1=1, b2=0, b3=0) @0x151746 (Run passes b=0 @0x15178c): FireScript(0+[0x20]) @0x150f14,
        // then the b1 cover SetFadeState(0,2,InitRGB,0) @0x150f22-44 and [state+0x25]++ @0x150f56-66 (S09 hand-off 4).
        session.runEventScript(0, false, { b1: true, b2: false, rgb: dPass.initRgb });
        lastBlock = target;
        phase = 'scene';
        world = 'ingame';
        loadLog.push({ ...rec, fired: true, block: target, firedVia: 'map-first-exec' });
        return { fired: true, block: target, via: 'map-first-exec' };
      }
    }
    if (ml.fallback?.kind === 'pos') { // port-only (p5-Y): the checkpoint's own scene head
      const f = startBlock(ml.fallback.block, { entered: !noField }); // enterFire ran above when the field was valid
      // pos-only storage: scvars @0x10c4f8 then the saved lock state, exactly as the pre-S09 resume applied them after the queued fire
      if (f.status === 'fired' && ml.fallback.scvars) session.loadScvars(ml.fallback.scvars);
      if (f.status === 'fired' && ml.fallback.def) session.loadDefOffset(ml.fallback.def.offset, ml.fallback.def.locked);
      if (ml.valid) requestField(ml.map);
      loadLog.push({ ...rec, fired: f.status === 'fired', block: ml.fallback.block, firedVia: 'pos-fallback' });
      return { fired: f.status === 'fired', block: ml.fallback.block, via: 'pos-fallback' };
    }
    if (ml.fallback?.kind === 'caller') { // the crossing fires its caller-named head next (enterChapter)
      if (noField) enterFire(); // apply the restored VM lanes now (once per fire, §2.4d)
      session.loadDefOffset(session.defOffsetState().offset, false); // RunMapFirstExec's [0x24]=0 @0x15173c precedes every crossing fire
      if (deferred) { // enterChapter already returned 'pending': fire its caller-named head here
        const f = startBlock(ml.fallback.block, { entered: true });
        if (mapEdge && f?.status === 'fired') {
          session.loadDefOffset(mapEdge.bandOfBlock(ml.fallback.block), false);
        }
        loadLog.push({ ...rec, fired: f.status === 'fired', block: ml.fallback.block, firedVia: 'caller' });
        return { fired: f.status === 'fired', block: ml.fallback.block, via: 'caller' };
      }
      loadLog.push({ ...rec, fired: false, firedVia: 'caller' });
      return { fired: false, via: 'caller' };
    }
    if (liveSession()) session.setInGameState(0); // SetGameState(0,1) @0x15174e-5a
    loadLog.push({ ...rec, fired: false, reason: 'no-field' });
    return { fired: false, via: 'no-field' };
  }

  /** [p5-Y] In-chapter resume: the checkpoint's scene-head re-entry. The
   *  engine never stores a PC (`SetNewGame` @0x14f0d9); its continue path
   *  loads the Dg record (`LoadField` @0x14f111) and re-enters the CURRENT
   *  scene head. [p5-AA] W handoff — the var leg is now engine-parity, not a
   *  refusal: the device restores the 32 script vars through
   *  `cflScript::LoadScpVariable` CODE @0x10c4f8 before the scene runs (32
   *  value words into the stride-8 global bank at [sc+0x110], sign word the
   *  arithmetic extension — exactly what `SaveScpVariable` @0x10c535
   *  persisted into `ed.scvars`). The session mirrors the loader with
   *  `loadScvars`; a VAR-TAINTED checkpoint now replays on the same var
   *  state it was written with. Malformed lanes still refuse BY NAME, never
   *  a silent skip of the restore. */
  function posLanesOf(pos) {
    if (!pos) return null;
    const vars = pos.scvars;
    if (!Array.isArray(vars) || vars.length !== ROP5_VM_GLOBAL_SLOTS || vars.some((v) => !Number.isInteger(v))) return null;
    if (pos.def !== undefined && pos.def !== null
      && (!Number.isInteger(pos.def.offset) || typeof pos.def.locked !== 'boolean')) return null;
    return { scvars: vars, def: pos.def ?? null };
  }

  function resumePosition() {
    const pos = positionOf();
    if (!pos) {
      return frozenPlay({ resumed: false, reason: 'rop5-play-position-absent' });
    }
    if (!Number.isInteger(pos.block) || pos.block < 1000) {
      return frozenPlay({ resumed: false, reason: `rop5-play-chapter-entry-unproven (pos block ${String(pos.block)})` });
    }
    const vars = pos.scvars;
    if (!Array.isArray(vars) || vars.length !== ROP5_VM_GLOBAL_SLOTS || vars.some((v) => !Number.isInteger(v))) {
      return frozenPlay({ resumed: false, reason: 'rop5-play-position-malformed (scvars lane is not 32 integer value words)' });
    }
    if (pos.def !== undefined && pos.def !== null
      && (!Number.isInteger(pos.def.offset) || typeof pos.def.locked !== 'boolean')) {
      return frozenPlay({ resumed: false, reason: 'rop5-play-position-malformed (def lane is not {offset:s32, locked:bool})' });
    }
    const pl = posLanesOf(pos);
    if (Number.isInteger(pos.chapter)) chapter = pos.chapter;
    // RealRunNewGame(false,-1,-1) @0x151814 (Continue: MainMenuIntro mode 2 @0x1589ba; route @0x1600fc)
    if (typeof audio.stopAllForChapter === 'function') { try { audio.stopAllForChapter(); } catch { /* best effort */ } } // @0x151828
    const hasDg = Boolean(storage) && Number.isInteger(chapter) && chapter >= 0 && Boolean(readRoP5Dg(storage, chapter).rec);
    if (hasDg) {
      loadDataType(1, 0, { via: 'resumePosition', chapter }); // @0x151870
    } else {
      // pos-only storage (p5-Y records with no Dg): the existing port lanes, unchanged — pos.sw restoreEvents,
      // pos.item loadItem + initValue (with their malformed refusals), then scvars/def after the fire.
      if (pos.sw !== undefined && pos.sw !== null) {
        const bad = gameSwitch.restoreEvents(pos.sw);
        if (bad) return frozenPlay({ resumed: false, reason: `rop5-play-position-malformed (${bad})` });
      }
      if (Array.isArray(pos.item)) {
        const bad = item.loadItem(pos.item);
        if (bad) return frozenPlay({ resumed: false, reason: `rop5-play-position-malformed (${bad})` });
        item.initValue();
      }
    }
    // LoadDataType(6) @0x15187a: User passthrough. SetGameState(3,1) @0x151888:
    // pos-only storage carries its scvars/def into the fallback (applied after the fire, also when deferred); a Dg already loaded both
    loadStateMap(3, { via: 'resumePosition', firstPlay: true,
      fallback: { kind: 'pos', block: pos.block, def: hasDg ? null : (pl?.def ?? null), scvars: hasDg ? null : (pl?.scvars ?? null) } });
    const r = runMapFirstExec() ?? { fired: false, block: pos.block, via: 'pos-fallback' };
    if (r.pending) { // unlocked offset + the host field record still loading: the next frame fires (§3.5)
      return frozenPlay({ status: 'pending', resumed: true, chapter, block: null, varsRestored: true, via: 'map-load-pending' });
    }
    return frozenPlay({ status: r.fired ? 'fired' : 'idle', resumed: r.fired, chapter, block: r.block, varsRestored: r.fired, via: r.via });
  }

  /** [p5-S11] P5-C39: the player Continue = intro CloseProc mode 2 @0x1589ba -> RealRunNewGame(false) @0x151814:
   *  ChStopBgm @0x1589c2 + ChStopAll @0x151828, Pop(1)/Push(5) + CloseUI, strh row.s16@0 -> [GS] @0x1589fc,
   *  LoadDataType(1,0) @0x151870, LoadDataType(6) @0x15187a (User passthrough), SetGameState(3,1) @0x151888 (CTor
   *  [state+0x34]=1 @0x151842 = first play). Gated like b22d: ExistNonClearDGSaveFile @0x189bb0. */
  function continueChapter({ chapter: ch, via = 'continueChapter', entered = false } = {}) {
    const target = ch === undefined ? chapter : ch;
    const no = (reason) => frozenPlay({ status: 'refused', resumed: false, reason });
    if (!(Number.isInteger(target) && target >= 0 && target <= 999)) return no('rop5-play-continue-no-chapter (GetSfDgFileName NULL for GS+0 < 0 @0x189b70)');
    if (!entered && world === 'ingame' && phase === 'scene') return frozenPlay({ status: 'running', resumed: false, block: lastBlock });
    if (!dgFileExists(target)) return no(`rop5-play-continue-unavailable (ExistNonClearDGSaveFile(${target}) @0x189bb0 = 0)`);
    const probe = readRoP5Dg(storage, target);
    if (!probe.rec) return no(`rop5-play-continue-dg-unreadable (${probe.refusal}; natively LoadSfDgFile -> InitDGameData @0x18b1ba, whose map the port cannot name)`);
    const ed = probe.rec.ed;
    const map = isLegacyRoP5EandD(ed) ? -1 : (ed.state_loadNextMap !== -1 ? ed.state_loadNextMap : ed.state_0x14);
    const mapOk = Number.isInteger(map) && map >= 0 && (!mapEdge || map < mapEdge.size);
    const pos = positionOf();
    const fb = pos && pos.chapter === target && Number.isInteger(pos.block) && pos.block >= 1000
      ? { kind: 'pos', block: pos.block, def: null, scvars: null } : null; // S09 §2.4g port fallback (a loaded Dg carries scvars/def)
    if (!mapOk && !fb) return no(`rop5-play-continue-no-entry (Dg(${target}) names no field (map ${map}) and no port pos lane names this chapter)`);
    chapter = target;
    if (!entered) enterInGame(via);
    if (typeof audio.stopAllForChapter === 'function') { try { audio.stopAllForChapter(); } catch { /* best effort */ } }
    loadDataType(1, 0, { via, chapter: target });
    loadStateMap(3, { via, firstPlay: true, fallback: fb });
    const r = runMapFirstExec() ?? { fired: false, via: 'no-field' };
    if (r.pending) return frozenPlay({ status: 'pending', resumed: true, chapter, block: null, via: 'map-load-pending' });
    return frozenPlay({ status: r.fired ? 'fired' : 'idle', resumed: r.fired === true, chapter, block: r.block ?? null, via: r.via });
  }

  /** [p5-S11 mfix A-03] the SET_32 row the title is created for. Natively MainMenuIntro::CreateForm(row) @0x15b0d2 is
   *  reached from the selected route row, and StartUp @0x159574 probes THAT row's chapter ([this+0x224] -> ldrsh [row]
   *  @0x1595a8); CloseProc mode 2 then installs the same row chapter in GS+0 (strh @0x1589fc). The boot title has no
   *  tile, so its row is the restored/current GS+0 chapter (never the constant intro chapter 0, which hid a later
   *  chapter's Dg and sent RBB1 down the fresh-start branch that rewrites it). GS+0 null (no save) or without a
   *  SUBCHAPTER row (kind 0 / -1 cannot reach CreateForm) keeps the boot row. */
  function introRowChapter() {
    if (!Number.isInteger(chapter)) return ROP5_BOOT_INTRO_CHAPTER;
    return rop5RouteNodes(tables).some((r) => r.index === chapter && r.kind !== 0) ? chapter : ROP5_BOOT_INTRO_CHAPTER;
  }

  /** [p5-S11] the probe StartUp @0x159574 reads (b22d = ExistNonClearDGSaveFile(row.s16@0) @0x1595ae). */
  function introStartUp(ch = introRowChapter()) {
    introChapter = ch;
    return frozenPlay({ chapter: ch, existDg: dgFileExists(ch), via: 'GameUtilSave::ExistNonClearDGSaveFile @0x189bb0 (StartUp bl @0x1595ae)' });
  }

  /** [p5-S11] cGameMainMenuIntro::OnSpriteEnd_CloseProc @0x158928, the world half. Returns {ok, arg, …}. */
  function introCloseProc(rec = {}) {
    const ch = Number.isInteger(rec.chapter) ? rec.chapter : introChapter;
    if (rec.arg === 0) {
      enterMainMenu({ via: ROP5_INTRO_CLOSEPROC_VIA[0], focus: ch });
      return frozenPlay({ ok: true, arg: 0, world });
    }
    if (rec.arg === 1) {
      const r = newGame({ chapter: ch });
      return frozenPlay({ ok: r.status === 'fired' || r.status === 'pending', arg: 1, result: r });
    }
    if (rec.arg === 2) {
      const r = continueChapter({ chapter: ch, via: ROP5_INTRO_CLOSEPROC_VIA[2] });
      return frozenPlay({ ok: r.status !== 'refused', arg: 2, result: r });
    }
    return frozenPlay({ ok: true, arg: rec.arg ?? null, note: 'CloseProc: [0x22f] outside 0..2 -> SetDead only (@0x158946)' });
  }

  /** [p5-S07] LoadDataType(1, 0)'s Item leg (§1.1a, Unicorn-run): InitNonSaveGameData @0x18b4c2 ->
   *  Item::InitValue @0x119f0c, then LoadSfDgFile: a readable Dg -> LoadEandDGameData @0x18b1b4 ->
   *  Item::LoadItem @0x18a9d4; no Dg -> InitDGameData @0x18b1ba -> InitEandDGameData ->
   *  InitInventorySlot @0x18ab1e. `lane` = the Dg record's `ed.item`, undefined when there is no
   *  record. InitValue and LoadItem write disjoint bytes. Returns null or a named refusal, never throws. */
  function loadChapterItemLane(lane) {
    item.initValue();
    if (!Array.isArray(lane)) { item.initInventorySlot(); return null; }
    // 15 [0,0] pairs = a pre-S07 record (doSave never wrote the lane). SaveItem cannot produce it: no
    // SET_03 row has image set 0 (SET_03 +0x10 is 15 or 981..1108). Never fifteen item-0s, and never
    // the store of whatever chapter ran before.
    if (lane.every((p) => p[0] === 0 && p[1] === 0)) {
      item.initInventorySlot();
      return 'rop5-play-save-item-lane-legacy-zero';
    }
    const bad = item.loadItem(lane);
    if (bad) { item.initInventorySlot(); return `rop5-play-save-item-lane-malformed (${bad})`; }
    return null;
  }

  /** Reload side: read the lanes back, re-seed the option volumes
   *  (`LoadDataType` type-2 analog), arm the SAVED BGM index+loop through
   *  the `CheckAndPlayForFirstPlay` @0x10f363 resume model, and prove the
   *  `scvars` round-trip. [p5-AA] W handoff: the inject verb is LANDED —
   *  `resumePosition` feeds the read-back lane through `session.loadScvars`
   *  (the `LoadScpVariable` @0x10c4f8 mirror) before the scene runs. */
  function restoreSave(chapters = chapter === null ? [] : [chapter]) {
    if (!storage) playFail('rop5-play-storage-unavailable');
    const { state, missing } = readRoP5Save(storage, chapters);
    const opt = state.sfa?.[0];
    if (opt) {
      audio.setOption('bg', opt.bg);
      audio.setOption('eff', opt.eff);
      audio.setOption('voice', opt.voice);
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
    const pos = positionOf();
    let lanes = Object.keys(state.dg ?? {});
    if (pos && state.dg?.[String(pos.chapter)]) {
      lanes = [String(pos.chapter), ...lanes.filter((c) => c !== String(pos.chapter))];
    }
    if (lanes.length > 0) {
      const ch = lanes[0];
      const rec = state.dg[ch];
      if (rec?.ed?.scvars) scvars = rec.ed.scvars;
      if (rec?.ed) {
        item.initValue(); // InitNonSaveGameData's Item leg (LoadDataType(1) @0x18b4c2)
        const l = loadEandD(rec.ed);
        itemRefusal = l.itemNote;
        legacy = l.legacy;
        if (l.notes.length) swRefusal = `rop5-play-save-${l.notes.join(';').slice(0, 80)}`;
        // CheckAndPlayForFirstPlay @0x10f362 over the loaded slots (the p5-M boot resume; A02 moves it)
        if (typeof audio.resumeSavedSound === 'function') {
          const res = audio.resumeSavedSound();
          if (res.bgm) bgmResume = { chapter: ch, ...res.bgm };
        } else {
          const first = rec.ed.bgm?.[0];
          if (first && first.idx >= 0 && audio.playBgmFromSaved) bgmResume = { chapter: ch, ...audio.playBgmFromSaved(first.idx, first.loop) };
        }
      }
    }
    const kRefusal = loadKLane(); // LoadDataType(1) tail LoadSfAFile(3) @0x18b4dc
    return frozenPlay({
      state, missing, opt: opt ?? null, bgmResume, scvars, position: pos,
      switches: gameSwitch.snapshot(), swRefusal, itemRefusal, kRefusal, legacy, item: item.snapshot(),
    });
  }

  /** [p5-S12] P5-C15/C16: the PLAYER route crossing. Native: OnSpriteEnd_MainForm case 2 @0x1600aa (ChStopBgm @0x1600b2,
   *  Pop/Push(5) @0x1600c0/@0x1600ce, CloseUI @0x1600dc, strh node->[GS] @0x1600ee, RunNewGame(0,-1,-1) @0x1600fc)
   *  continues the node's Dg. A node with no Dg is natively reached through route -> intro (__CloseForm(0) @0x15bf9e ->
   *  MainMenuIntro::CreateForm(row) @0x160082, S22) -> New Game (CloseProc mode 1): this port collapse enters its
   *  SET_32 +0x18 start map. Never a clear-tail head. */
  function crossChapter(node, { via = ROP5_ROUTE_ENTER_GAME_VIA } = {}) {
    if (!Number.isInteger(node) || node < 0 || node > 999) playFail(`route node ${String(node)} outside the s16 save range 0..999`);
    const route = rop5RouteNodes(tables);
    if (!route.some((r) => r.index === node && r.kind !== 0)) {
      refuse(`rop5-play-route-node-unknown (SET_32 SUBCHAPTER has no node ${node})`);
      return frozenPlay({ status: 'refused', leg: 'refused', node, reason: refusal });
    }
    enterInGame(via);
    if (dgFileExists(node)) { // RealRunNewGame(false) -> LoadDataType(1,0) loads Dg(GS+0)
      const r = continueChapter({ chapter: node, via, entered: true });
      if (r.status === 'refused') refuse(r.reason);
      return frozenPlay({ ...r, leg: r.status === 'refused' ? 'continue-refused' : 'continue', node });
    }
    const r = realRunNewGame({ chapter: node, via, entered: true });
    if (r.status === 'refused') refuse(r.reason);
    return frozenPlay({ ...r, leg: 'new-game', node });
  }

  /** [p5-S12] PORT HARNESS: cross into `node` through a caller-named corpus head (ROP5_ROUTE_HEADS — clear proof
   *  for the route verifier and the headless ending walk). The native player crossing is `crossChapter`.
   * Enter the next chapter offline (Q-progress §1c). The native reaches a new
   * episode through the route map: `RunNewGame` @0x151899 sets a map/scene
   * from the world-map event (`SetLoadMapForWorldMap @0x150e58 -> RunEventScript
   * @0x150f0e`), so the specific block id the map-event fires is not derivable
   * offline — the NODE->scene EDGE is server-fed (that part is settled). [p5-DA
   * correction] The episode controllers are NOT halted on `op216 getSwitchEvent`
   * as an earlier record claimed: `GetSwitchEvent` is a LOCAL GameSwitch save
   * read (the scripts arm the flags via op205 and read them back), so once the
   * flag store is modelled the controllers branch on real offline state. The
   * port still enters an episode at a caller-supplied, corpus-proven first
   * scene block id because the MAP EVENT that names it is not derivable, not
   * because the branch is a server read (§2 scenes: 17002/16002/3012/3015 run
   * clean and mount real text; 3000 now reaches done on the modelled store).
   * `node` is the route-node index this scene belongs to (its op83 clears that
   * node, §1b); it becomes the save `chapter`. There is NO internal
   * `node -> block` magic map (that was a guess): the caller names the proven
   * block, we refuse by name.
   */
  function enterChapter(node, entryBlock) {
    if (entryBlock === undefined) return crossChapter(node); // [p5-S12] no caller-named head: the native crossing
    if (!Number.isInteger(node) || node < 0 || node > 999) {
      playFail(`route node ${String(node)} outside the s16 save range 0..999`);
    }
    // [p5-Y] The node must be a real SUBCHAPTER row (SET_32 `index`,
    // rop5RouteNodes): the route table is proven data, the node->scene EDGE
    // is not, so the block stays caller-named. An unknown node refuses BY
    // NAME (never a throw out of the caller, never a guess).
    const route = rop5RouteNodes(tables);
    if (!route.some((r) => r.index === node && r.kind !== 0)) {
      refuse(`rop5-play-route-node-unknown (SET_32 SUBCHAPTER has no node ${node}; rows ${route.filter((r) => r.kind !== 0 && r.index >= 0).map((r) => r.index).join(',')})`);
      return frozenPlay({ status: 'refused', reason: refusal });
    }
    if (!Number.isInteger(entryBlock) || entryBlock < 1000) {
      refuse('rop5-play-chapter-entry-unproven (the offline port enters a caller-named, corpus-proven scene block; the node->scene EDGE is the world-map event that is not derivable offline, Q-progress §1c — the route flags themselves are local GameSwitch state, [p5-FA] drained by the route tap via ROP5_ROUTE_HEADS)');
      return frozenPlay({ status: 'refused', reason: refusal });
    }
    // [p5-GA] FB H2: the map edge is DATA the crossing consults BEFORE the
    // episode runs. LoadField @0x14f144-46 reads the staged field record's
    // `[mapRec+0x58]` (u32@0x1c of `blobs/slm.png/1_<slot>.bin`, Construct
    // @0x196962-64) and arms it into cGameInGameState+0x20 through the
    // @0x14f0fa one-shot setter. Without a STAGED record for the head's band
    // (e.g. 58xxx: 108 shipped blocks, no record names 58000 — the map was
    // cut) the crossing refuses BY NAME and never arms a guessed offset.
    if (mapEdge) {
      const band = mapEdge.bandOfBlock(entryBlock);
      if (band === null) {
        refuse(`rop5-play-chapter-entry-band-unstaged (no staged slm field record carries the band of block ${entryBlock}; LoadField @0x14f145 has nothing to arm — never a guessed defOffset)`);
        return frozenPlay({ status: 'refused', reason: refusal });
      }
    }
    if (world === 'mainmenu') enterInGame(ROP5_ROUTE_ENTER_GAME_VIA);
    // [p5-S09] U4: RunNewGame(false,-1,-1) @0x1600fc after strh [GS] @0x1600ee -> RealRunNewGame -> LoadDataType(1,0):
    // the whole D payload (LoadEandDGameData) or InitEandDGameData, the Item lane through loadChapterItemLane, then K.
    if (typeof audio.stopAllForChapter === 'function') { try { audio.stopAllForChapter(); } catch { /* best effort */ } } // ChStopAll @0x151828
    const ld = loadDataType(1, 0, { via: 'enterChapter', chapter: node });
    if (ld.dgRefusal) eventLog.push(`enter-item:dg.${node}:unreadable:${ld.dgRefusal}`);
    else if (ld.itemNote) eventLog.push(`enter-item:dg.${node}:${ld.itemNote}`);
    if (ld.k) eventLog.push(`enter-k:${ld.k}`);
    chapter = node;
    let r = null;
    if (ld.dg === 'loaded') { // SetGameState(3,1) @0x151888 -> the checkpoint's own map band (S07 risk 9)
      loadStateMap(3, { via: 'enterChapter', firstPlay: true, fallback: { kind: 'caller', block: entryBlock } });
      r = runMapFirstExec();
      if (r?.fired) return frozenPlay({ status: 'fired', block: r.block, firedVia: 0x150f14, resumed: true });
      if (r?.pending) return frozenPlay({ status: 'pending', block: null, resumed: true });
    }
    mapLoad = null;
    // the caller-named head (S12 replaces it with the entry map's RunMapFirstExec); a `caller` fallback already entered
    const fired = startBlock(entryBlock, { entered: r?.via === 'caller' });
    // FireScript only QUEUES; the arm lands before the first tick — the same
    // load-then-run order `resumePosition` uses for the save lane (@0x10c4f8
    // precedents above). The lock byte is FALSE: the crossing is a fresh
    // map-load leg (@0x14f0d8 SetNewGame reopens +0x24 before LoadField).
    if (mapEdge && fired?.status === 'fired') {
      session.loadDefOffset(mapEdge.bandOfBlock(entryBlock), false);
    }
    return fired;
  }

  // [p5-FA] Task 4: the game-over decision the player can act on. When the
  // game-over popup (P5-FC's surface) answers, the host calls this to release
  // the op255 retry park (RunGameOverRetryScp @0x142454): NO -> the GIVE-UP
  // script (the chapter-clear death path); YES -> the RETRY checkpoint (a
  // different block). Refused while no retry park is held (the park's own
  // network gate stays named — offline the 0x33/0x1d replies never land).
  function answerGameOverRetry(yes = false) {
    if (!session || !session.waits().includes('retry')) {
      return frozenPlay({ answered: false, reason: 'rop5-play-retry-not-parked' });
    }
    // [p5-GA] same RunEventScript-fire guard as the verb drain: the release
    // lands, an unloadable target is a NAMED refusal (`rop5-play-event:`, the
    // playthrough-context class) — never a throw out of the caller.
    let fireError = null;
    try { session.answerGameOverRetry(yes); } catch (err) { fireError = String(err?.message ?? err); refuse(`rop5-play-event:${fireError}`); }
    eventLog.push(`gameover-retry:${yes ? 'retry' : 'giveup'}`);
    return frozenPlay({ answered: true, yes, chapter, refusal, refused: fireError !== null });
  }

  // [p5-S02] P5-C42: the time-up decision the player can act on. When the
  // form-59 card answers, the host calls this to release the op256 park
  // (PopupTime_PopupCB @0x13e50c): YES -> [ev+0x240], NO -> [ev+0x244],
  // fired ABSOLUTE, then [ev+0x248]=1.
  function answerPopupTimeUp(yes = false) {
    if (!session || !session.waits().includes('timeup')) {
      return frozenPlay({ answered: false, reason: 'rop5-play-timeup-not-parked' });
    }
    let fireError = null;
    try { session.answerPopupTimeUp(yes); } catch (err) { fireError = String(err?.message ?? err); refuse(`rop5-play-event:${fireError}`); }
    eventLog.push(`popup-timeup:${yes ? 'yes' : 'no'}`);
    // Single completion path with the queued-tap leg: the answered card
    // leaves the input stack (native __CloseForm @0x175f90), so no later
    // tap can re-fire the stale branch through the mounted frame.
    if (router?.vmClose) router.vmClose('timeup');
    else if (router?.stackOf?.().some((f2) => f2.screen === 'timeup')) router.close();
    return frozenPlay({ answered: true, yes, chapter, refusal, refused: fireError !== null });
  }

  function status() {
    hudSync();
    return frozenPlay({
      hud: { live: hudMenuButLive(), art: hudState.menuArt, closeMode: hudState.closeMode, tuto: gameSwitch.tutorialState() },
      chapterClearDirection: chapterClearDirection ? { ...chapterClearDirection } : null,
      phase,
      world,
      worldLog: worldLog.map((w) => ({ ...w })),
      pump,
      entry: ROP5_PLAY_ENTRY_BLOCK,
      block: lastBlock,
      finishedBlock,
      waits: session ? session.waits() : [],
      text: printableText(),
      typingEnd: print ? isRoP5TypingEnd(print.tw) : null,
      choice: choiceState
        ? { open: choiceOpen, mode: choiceState.mode, q: choiceState.question, answers: choiceState.answers.map((a) => a.text) }
        : null,
      chapter,
      introChapter,
      clearedChapters: serverData.clearedChapters(),
      highestCleared: serverData.lastClear(),
      mainMenuClearEffect,
      clearReturnBoast,
      boastPending, // [2차] form-67 mount record (CreateForm @0x1236b8, req 0x26 offline-empty)
      lastSaveFailure,
      saveGates: { guest: guestFlag(), endingReplay },
      clears: [...clearLog],
      fieldTouches: [...fieldTouchLog],
      autoMode,
      backlogRequests: backlogRequests.length,
      backlog: backlogSummary(), // [G-BL] P5-C58
      loads: [...loadLog],
      mapLoad: mapLoad ? { mode: mapLoad.mode, map: mapLoad.map, via: mapLoad.via } : null,
      vmLanesPending: pendingVmLanes !== null,
      // [p5-DA] live flag-store view (count + set ids of GameSwitch+0x32).
      switches: gameSwitch.snapshot(),
      coll: gameSwitch.collState(),
      item: item.snapshot(),
      host: hostProfile.toJSON(),
      serverData: serverData.snapshot(),
      extraPop: extraPop.snapshot(),
      refusal,
      frames,
      events: [...eventLog],
      audio: [...audioLog],
      saves: [...saveLog],
      net: [...netLog],
      lastVerdict,
    });
  }

  return {
    format: 'roomofprey5-play-v1',
    newGame,
    startBlock,
    enterChapter,
    continueChapter,
    crossChapter: (node) => crossChapter(node),
    continueAvailableOf: (ch = chapter) => dgFileExists(ch),
    introChapterOf: () => introChapter,
    introStartUp,
    introCloseProc,
    answerGameOverRetry, // [p5-FA] game-over give-up/retry decision leg
    dismissPopup, // [2차] acquisition-card AllTouch leg (ClosePopup -> InitShowPopup @0x13fce0)
    dismissBoast, // [2차] BoastingMenu cancel leg (__CloseForm @0x122a24 -> route)
    answerPopupTimeUp, // [p5-S02] P5-C42 time-up YES/NO decision leg
    openGameMenu: ({ via = 'host' } = {}) => frozenPlay(openInGameMenu(via)),
    takeBacklogRequest: () => backlogRequests.shift() ?? null,
    backlogView: () => (backlog ? roP5BacklogView(backlog) : null), // [G-BL] P5-C58 paint view (tests/hosts)
    autoModeOf: () => autoMode,
    positionOf, // [p5-Y] the port's in-chapter checkpoint (roomofprey5.pos)
    resumePosition,
    get clearedChapters() { return serverData.clearedChapters(); },
    clearedChaptersOf: () => serverData.clearedChapters(),
    gameSwitchState: () => gameSwitch.snapshot(), // [p5-DA]
    gameSwitchBytes: () => gameSwitch.serializeEvents(), // [p5-DA] the m2 lane shape
    mapBackOf: (idx) => gameSwitch.getSwitchMapBackScpIdx(idx), // [p5-EA] op132's write
    collectionOf: (kind, idx) => gameSwitch.getSwitchCollData(kind, idx), // [p5-S07] P5-C40
    extraOf: (kind, idx) => gameSwitch.getSwitchExtra(kind, idx), // [p5-S07-mfix] A-02
    tutorialStateOf: () => gameSwitch.tutorialState(), // GS+0x2c1b1 (op252 @0x11a6e4 / @0x11a750)
    setTutorialSwitch: (idx, val) => gameSwitch.setTutorialSwitch(idx, val),
    selectBefOf: (kind, sel) => gameSwitch.getSwitchSelectBef(kind, sel), // GS+0x2588a K k10
    profileNewReadOf: (idx) => gameSwitch.getSwitchProfileNewRead(idx), // GS+0x259af K k2
    closeProfileMenu, // cGameProfileMenu::~cGameProfileMenu @0x16d7e8..@0x16d884
    frame,
    paintFrame,
    suspend,
    resume,
    handleTouch,
    touchCancel: () => handleTouch(Object.freeze({ kind: 'touch', phase: 'cancelled', seq: 0 })),
    takeEnterIntro: () => { const v = enterIntroPending; enterIntroPending = null; return v; },
    // [P5-C31] the live form-37 controller + its CancelBtn verb (ACT3
    // @0x163666): the app shell's back/cancel control calls it; tests and
    // solvers read piece geometry through jigsowOf().
    jigsowOf: () => jigsow,
    cancelJigsow: () => {
      if (!jigsow) return false;
      cancelRoP5Jigsow(jigsow);
      return true;
    },
    doSave,
    loadDataType: (type, arg) => loadDataType(type, arg, { via: 'host' }),
    noteSaveFailure,
    consumeSaveFailure,
    restoreSave,
    setSaveGates({ endingReplay: er } = {}) {
      if (typeof er === 'boolean') endingReplay = er;
      return { endingReplay };
    },
    setMainMenuClearEffect: (on) => setMainMenuClearEffect(on === true, 'host'),
    sceneView,
    status,
    sessionOf: () => session,
    setChapter(ch) {
      if (!Number.isInteger(ch) || ch < 0 || ch > 999) playFail(`chapter ${String(ch)} outside the s16 save range 0..999`);
      chapter = ch;
      return chapter;
    },
    phaseOf: () => phase,
    worldOf: () => world,
    refusalOf: () => refusal,
    dispose() {
      try { mount?.dispose?.(); } catch { /* art mount dispose */ }
      fieldSets.clear();
      fieldView = null;
      backlog = null;
      backlogMeasure = { session: null, cache: null };
    },
  };
}
