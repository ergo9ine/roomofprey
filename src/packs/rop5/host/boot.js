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

import { parseRoP5Tables, getRoP5TalkMot, getRoP5Text } from '../core/tables.js';
import { parseRoP5Script, parseRoP5ScriptFile } from '../core/script.js';
import { PackError } from '../../../platform/primitives/errors.js';
import { decompressLzmaAlone } from '../../../platform/primitives/lzma.js';
// P5-I title hosts (frozen round-2 modules, consumed by import only).
import { ROP5_LOOP_INFINITE, ROP5_LOOP_SINGLE, ROP5_OPT_VOL_DEFAULTS, audioHandle, createRoP5Audio, rop5MixVol, rop5UiSoundFromTable } from '../core/audio.js';
import { parseRoP5Form, ROP5_ID_HIDDEN } from '../ui/forms.js';
import { ROP5_HUD_FORM_ID, rop5HudTouchStep } from '../ui/hud.js';
import { rop5InvenFormGeometry as loadRoP5InvenFormGeometry } from '../ui/inven.js';
import { roP5BacklogView } from '../ui/backlog.js'; // [G-BL] P5-C58 form 9
 // [G-BL] P5-C58
import { roP5MinigameLayout } from '../core/minigames/form.js';
import { wiringForForm } from '../ui/wiring.js';

import { formRectAfterShow, roP5AnchoredLayout } from '../core/coords.js';
import { ROP5_DESIGN_SURFACE, rop5TitleVersionText, rop5WithDesignTransform } from '../render/surface.js';
import { rop5IntroActiveRegs, rop5IntroRowMeta, rop5LoadTitleSpriteAssets } from '../ui/intro-meta.js';
import { drawCflUiForm } from '../ui/cfl-ui/index.js';
import { createCflUiIntroForm, createCflUiTitleForm } from '../ui/cfl-ui/forms/index.js';
import { paintRoP5ChapterClearDirection, paintRoP5ExtraPop, paintRoP5RouterStack, rop5WarmPlayMount } from '../render/form-paint.js';
import { parseRoP5SpriteSet } from '../render/sprite.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';
// P5-M play-loop consumers (frozen sibling modules, import-only).
import { ROP5_VM_BOOT_BLOCK, ROP5_VM_WAITS, createRoP5GameSwitch, createRoP5Item } from '../core/vm.js';
import { ROP5_CHARACTER_ROWS, ROP5_CHOICE_ROWS, confirmRoP5Choice, createRoP5TalkPressTracker, createRoP5Typewriter, hitTestRoP5Choice, getRoP5ChoiceRows, isRoP5SmallUi, isRoP5TypingEnd, layoutRoP5Dialogue, normalizeRoP5PrintForm, printTextBox, setRoP5ChoiceSurface, stripRoP5Line, tickRoP5Typewriter, typewriterLineClip } from '../ui/dialogue.js';
import { advanceRoP5Bounce, paintRoP5Scene, planRoP5Scene, resolveRoP5EffSprite, resolveRoP5CharSprite } from '../render/scene.js';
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

// [p5-CA] BC-inquiry H1/H2: the investigation screens mount through the P5-X
// form router (inquiry.js screens) and drain their park verbs per frame; the
// clue/answer strings resolve through tables.js. Import-only — the screens and
// the router are the UI lane's.

// [p5-S10] P5-C12: acquisition popup content lanes (form 28 SET_03, form 29 SET_17/20/19/18/06).
// [p5-AA] X-H2: the play loop consumes the P5-X form router (injected by the
// host) and its screen/form table; the router module is P5-X's, import-only.
import { ROP5_ROUTER_SCREENS, roP5FormBlobIndex } from '../ui/router.js';
 // [p5-S02] P5-C42 card paint plan
// P5-Y (V-assets §6 handoff): the title image sets load through the runtime
// asset loader (hot JSON byte-identical, every other set from the shipped ftt
// containers). The loader is P5-V's module — called here, never changed.
import { createRop5AssetLoader } from '../resources/assets.js';

import { formatRop5CssFont } from '../render/typography.js';
import { ROP5_TEXT_OUTLINE_WIDTH, rop5TextOutlinePad } from '../render/text.js';
// [p5-S14] P5-C71: the op196 staff roll (DrawStaff @0x149878) the Render stage draws and steps.
import { rop5StaffSkipRect } from '../render/staff.js';
// [p5-HA] GB field-view play-loop mount (render/rop5/field.js, P5-GB's surface):
// the loop keeps a `fieldView` built on the field-load event (only when a host
// supplies a `loadField` adapter — the offline census passes none, so its scenes
// stay `slm:false`/`field:null`, byte-identical), folds the field/obj/camera
// events into the reducers, advances the objects once per frame, and merges the
// bridge's `{slm,field,fx}` fragment into the scene view. Import-only — the field
// surface is P5-GB's, and `roP5FieldPollDone` returns the same done flag the obj
// park already uses, so wiring it never changes the census.
import { createRoP5BgEffectState, createRoP5CursorState, roP5FieldObjectIndex, roP5WorldMapRows, roP5TimerArt, rop5FieldObjEventPending } from '../render/field.js';
import { createRop5CameraSpotlight } from '../core/field-state.js';
// [p5-S13] P5-C48/C49/C50: the native QTE singleton + elements + touch parser
// (render/rop5/qte-engine.js). Every kind (rush, release, timing, slide,
// mini-rush, tab) is WON or LOST by the player's own touches through the
// guest's own rules; the terminal RunEventScript id releases the park.
import { createRoP5QteEngine, createRoP5TouchParser, roP5QteActivate, roP5QteExit, roP5QteArtTables } from '../core/minigames/qte-engine.js';
// [p5-S01] P5-C06: the loop mounts minigame launches (op239-245) through the
// per-game dispatch registry + its controller wiring (G-MG registers the
// input/state machines; S01 leaves every slot empty, so every mount refuses
// by name). createRoP5Minigame stays the verdict-MODEL check (roll only).

// [p5-S13] the scene view carries the live engine surface as `runner.qte`
// (kind/phase/feedback/target/gaugeFrac/timeLeftFrac — the fields app.js and
// the headless walkers read). Import-only — the surface is the UI lane's.

// (P5-C07) G-MG-1: the form-39 Montage controller (op241). Like the QTE
// verdict machine it is NOT a router screen — the loop mounts it on the
// S01 VM `minigame` event, drains real release-inside taps itself, ticks
// the native fades per frame, and releases the park through
// `session.resolveMinigameMontage(fired)` (verdict vector @0x27d9ad).

// [G-MG-2] P5-C30: the form-36 LockPick controller (op239). The loop
// mounts it on the S01 VM `minigame` event, steps it once per parked
// frame with the player's touch sample, and releases through
// `session.resolveMinigameLockpick(fired)`.
import { roP5LockPickGeometry } from '../core/minigames/lockpick.js';
// [P5-C31] the form-37 Jigsaw controller (ui/rop5/mg-jigsow.js): the loop
// mounts it on the S01 VM minigame event, steps it per frame, routes the
// touch phases into it, and answers via `session.resolveMinigameJigsow`.
import { cancelRoP5Jigsow } from '../core/minigames/jigsaw.js';
// [P5-C32] the form-38 scratch controller (op242): the loop mounts it on
// the S01 VM minigame event, feeds it pointer records, steps it per
// parked frame, and releases via `session.resolveMinigameScratch`.
import { handleRoP5ScratchPointer, sampleRoP5ScratchHeld } from '../core/minigames/scratch.js';
// [p5-C33] op243 keypad: the form-40 controller (ui/rop5/mg-keypad.js,
// cMiniGame_Keypad @0x1648d4). The loop mounts it on the S01 minigame event,
// event, steps it per parked frame (its draws drive the timers), feeds
// feeds release-inside key taps, and releases via resolveMinigameKeypad
// on the controller's own exit edge (ForeLayer @0x16428e).

// [P5-C34] op244 RollNumberLock: the form-41 controller (ui/rop5/mg-roll.js)
// behind the decimal helper. The loop mounts it on the VM `roll` event,
// steps it per frame, feeds it wheel drags + the cancel release, and on its
// terminal fires the [0xd8] result through RunEventScript exactly like the
// QTE leg, releasing via `session.resolveMinigameRollNumberLock(fired)`.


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
import { pressRoP5DialLock, moveRoP5DialLock, releaseRoP5DialLock, cancelRoP5DialLock } from '../core/minigames/dial.js';
import { ROP5_HOST_WRITE_POINTS, ROP5_SAVE_NS, createRoP5EandDPass } from '../core/save.js';
import { createRoP5ServerData, loadRoP5HostProfile } from '../core/net.js';
import { createRoP5ExtraPop } from '../ui/extra-unlock-popup.js';
import { applyRoP5Patch } from '../core/patches/policy.js';
import { rop5BindTitleMethods } from './boot-title.js';
import { rop5BindPlayCore } from './boot-play-core.js';
import { rop5BindPlayView } from './boot-play-view.js';
import { rop5BindPlayEvents } from './boot-play-events.js';
import { rop5BindPlayParks } from './boot-play-parks.js';
import { rop5BindPlayInput } from './boot-play-input.js';
import { rop5BindPlayMap, rop5PlayEnterChapter } from './boot-play-map.js';
import { roP5CloseupDone, roP5CutInDone, stepRoP5Closeup, stepRoP5CutIn } from '../render/cutin.js';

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
 * Native title form ids (`cGameTitleState::Initialize` @0x178918/@0x178926):
 * 53 = `cFormTitle_B` (the 960x640 surface this port runs), 54 =
 * `cFormTitle_S` (the small-surface sibling). Boot lands on 53 and a tap /
 * Enter / Space advances into Intro 44 (P5-G02 official restoration).
 */
export const ROP5_TITLE_FORM_ID = 53;
export const ROP5_TITLE_FORM_S_ID = 54;
/** Title gameui set index: `sl = formId-1` (`CreateForm` @0x15afcc). */
export const ROP5_TITLE_FORM_INDEX = 52;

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
 * @param {{
 *   fetchJson: (path: string) => Promise<any>,
 *   fetchBytes: (path: string) => Promise<Uint8Array>,
 *   canvas?: any,
 *   surface?: { width: number, height: number } | null,
 *   hosts?: Record<string, any>,
 *   setStatus?: (message: string) => void,
 * }} [args]
 * @returns {Promise<any>}
 */
export function rop5BootEnqueue(rt, evt) {
    rt.inputSeq += 1;
    const record = Object.freeze({ seq: rt.inputSeq, ...evt });
    rt.inputQueue.push(record);
    return record;
  }

/** Dispatch one queued event to the form host (P5-F owns the logic). */
function rop5BootDispatch(rt, record) {
    const formHost = requireRoP5Seam(rt.hosts, 'formHost');
    return formHost.handleInput(record);
  }

function rop5BootTouchPress(rt, x, y) {
    return rt.enqueue({
      kind: 'touch', phase: 'press',
      x: checkU16(x, 'touch x'), y: checkU16(y, 'touch y'),
      native: ROP5_BOOT_CHAIN.touchPress, type: ROP5_BOOT_CHAIN.touchEventType,
    });
  }

function rop5BootTouchMoved(rt, x, y) {
    return rt.enqueue({
      kind: 'touch', phase: 'moved',
      x: checkU16(x, 'touch x'), y: checkU16(y, 'touch y'),
      native: ROP5_BOOT_CHAIN.touchMoved, type: ROP5_BOOT_CHAIN.touchEventType,
    });
  }

function rop5BootTouchRelease(rt, x, y) {
    return rt.enqueue({
      kind: 'touch', phase: 'release',
      x: checkU16(x, 'touch x'), y: checkU16(y, 'touch y'),
      native: ROP5_BOOT_CHAIN.touchRelease, type: ROP5_BOOT_CHAIN.touchEventType,
    });
  }

function rop5BootKeyPress(rt, code) {
    if (!Number.isInteger(code)) fail(`key code ${String(code)} is not an integer`);
    return rt.enqueue({
      kind: 'key', phase: 'press', code,
      native: ROP5_BOOT_CHAIN.keyPress, type: ROP5_BOOT_CHAIN.keyPressType,
      wire: code + ROP5_BOOT_CHAIN.keyCodeOffset,
    });
  }

function rop5BootKeyRelease(rt, code) {
    if (!Number.isInteger(code)) fail(`key code ${String(code)} is not an integer`);
    return rt.enqueue({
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
function rop5BootTick(rt) {
    if (rt.suspended) return Object.freeze({ suspended: true });
    const formHost = requireRoP5Seam(rt.hosts, 'formHost');
    const verdicts = [];
    while (rt.inputQueue.length > 0) {
      verdicts.push(formHost.handleInput(rt.inputQueue.shift()));
    }
    // [p5-S11] P5-C53: the forms' sprite-end leg after input (cGameManager::Run @0x10b4a0): the intro's CloseProc
    let closeProc = null;
    let titleAdvance = null;
    if (typeof formHost.process === 'function') {
      const p = formHost.process();
      // [P5-G02] the pre-title (Form 53/54) advance leg: a tap / Enter /
      // Space reports `{to, dest, guest}` here, in the same sprite-end slot
      // the intro's own close leg uses. The HOST owns the destination
      // (guest -> EP.1 straight in, route -> Form 43 RouteMap); boot never
      // forces the Intro itself. `enterIntro()` stays directly callable.
      if (p?.advanceTitle) {
        titleAdvance = Object.freeze({ ...p.advanceTitle });
        rt.routeAdvancePending = titleAdvance;
      }
      if (p?.closeProc) {
        const routed = typeof rt.introHooks?.closeProc === 'function' ? rt.introHooks.closeProc(p.closeProc) : null;
        closeProc = Object.freeze({ ...p.closeProc, routed });
        if (routed && routed.ok === false) rt.enterIntro(); // a refused destination never strands the player on a dead title
      }
    }
    return Object.freeze({
      suspended: false,
      dispatched: verdicts.length,
      verdicts: Object.freeze(verdicts),
      scriptTick: 'no-runner',
      formId: rt.formId,
      ...(closeProc ? { closeProc } : {}),
      ...(titleAdvance ? { titleAdvance } : {}),
    });
  }

/** Current frame draw list (form host shape; painters consume it). */
function rop5BootDrawList(rt) {
    if (rt.suspended) return Object.freeze({ suspended: true });
    return requireRoP5Seam(rt.hosts, 'formHost').drawList();
  }

/**
   * Paint one frame: draw list (form host, P5-F) through the painters
   * (P5-E) onto the mounted canvas. Without a 2d context (structure-only
   * probe) the list is returned unpainted; without the seams the named
   * refusal throws — never a guessed frame.
   */
function rop5BootPaintFrame(rt, opts = {}) {
    if (rt.suspended) return Object.freeze({ suspended: true });
    const list = requireRoP5Seam(rt.hosts, 'formHost').drawList();
    const painters = requireRoP5Seam(rt.hosts, 'painters');
    if (!rt.ctx2d) return Object.freeze({ painted: false, calls: list });
    // Live frame paint never emits the synthetic opaque clear: native
    // `cflUiForm::Draw` (Form 53/44) clears nothing, and the title
    // painters' default RCT clear is for standalone painter calls only.
    // A caller may still opt back in with `{ clear: true }`. Tagged
    // `assets` (when the host composition carries one) ride through so
    // sprite parts resolve as tagged `sprite` ops, not plain images.
    painters.paint(rt.ctx2d, list, { ...rt.resolved }, {
      ...opts,
      clear: opts?.clear === true,
      assets: opts?.assets ?? rt.hosts?.assets ?? undefined,
    });
    return Object.freeze({ painted: true, calls: list });
  }

/**
   * Mount the native pre-title form (P5-G02 official restoration) through
   * the form host: Form 53 `cFormTitle_B` on the big surface, Form 54
   * `cFormTitle_S` on the small UI (`IsUseSmallUi` @0x18135a — the same
   * branch `cGameTitleState::Initialize` @0x178918/@0x178926 takes). A host
   * without the title mount (stub seams in tests) falls back to the
   * Intro so boot never strands on a dead surface.
   */
function rop5TitleUsesSmallForm(surface) {
  const w = Number.isFinite(surface?.width) ? surface.width : 960;
  const h = Number.isFinite(surface?.height) ? surface.height : 640;
  return w < 896 && h <= 560;
}

function rop5BootEnterTitle(rt) {
    const formHost = requireRoP5Seam(rt.hosts, 'formHost');
    const ids = rop5TitleUsesSmallForm(rt.resolved)
      ? [ROP5_TITLE_FORM_S_ID, ROP5_TITLE_FORM_ID] : [ROP5_TITLE_FORM_ID, ROP5_TITLE_FORM_S_ID];
    for (const id of ids) {
      rt.formId = id;
      try { return formHost.enterForm(id); } catch { /* expected: : sibling mount may refuse; fall back to intro */ }
    }
    return rt.enterIntro();
  }

/** Mount the title form (Intro id 44) through the form host. */
function rop5BootEnterIntro(rt) {
    const formHost = requireRoP5Seam(rt.hosts, 'formHost');
    rt.formId = ROP5_INTRO_FORM_ID;
    const entered = formHost.enterForm(rt.formId);
    // [p5-S11] P5-C53: NetCB_InitIntro's tail -> cGameMainMenuIntro::StartUp @0x159574 over the bound play loop's probe
    if (typeof formHost.startUp === 'function' && typeof rt.introHooks?.startUp === 'function') formHost.startUp(rt.introHooks.startUp());
    return entered;
  }

/**
   * Play the title BGM by SOUND sheet row id. The id is a required explicit
   * argument: its value is UNPROVEN (no default, no guess), and it is
   * range-checked against the loaded SOUND sheet before the audio host
   * (P5-G) is even asked.
   */
function rop5BootStartTitleBgm(rt, id = null) {
    if (!Number.isInteger(id)) {
      fail('rop5-title-bgm-id-unknown (the title BGM sheet-1 id is unproven; '
        + 'pass an explicit SOUND row id — never a guessed number)');
    }
    if (id < 0 || id >= ROP5_SOUND_ROWS) {
      fail(`title BGM id ${id} outside SOUND rows 0..${ROP5_SOUND_ROWS - 1}`);
    }
    return requireRoP5Seam(rt.hosts, 'audio').playBgmBySheetId(id);
  }

function rop5BootSuspend(rt) {
    rt.suspended = true;
    rt.gameLifecycle?.suspend(); // cGameInGameState::NotifySuspend @0x1505d4
    // Lifecycle forwards are OBSERVED, never silent: the return names which
    // hosts were actually notified (HandleAppSuspend CODE 0x101038 order:
    // manager-notify, input, graphics).
    const formNotified = typeof rt.hosts?.formHost?.suspend === 'function'
      ? (rt.hosts.formHost.suspend(), true) : false;
    const audioNotified = typeof rt.hosts?.audio?.suspend === 'function'
      ? (rt.hosts.audio.suspend(), true) : false;
    return Object.freeze({ suspended: true, formNotified, audioNotified });
  }

function rop5BootResume(rt) {
    rt.suspended = false;
    rt.gameLifecycle?.resume(); // NotifyResume @0x1511b8, before the next script Run
    const formNotified = typeof rt.hosts?.formHost?.resume === 'function'
      ? (rt.hosts.formHost.resume(), true) : false;
    const audioNotified = typeof rt.hosts?.audio?.resume === 'function'
      ? (rt.hosts.audio.resume(), true) : false;
    return Object.freeze({ suspended: false, formNotified, audioNotified });
  }

function rop5BootStatus(rt) {
    return Object.freeze({
      format: ROP5_BOOT_FORMAT,
      phase: 'title',
      formId: rt.formId,
      suspended: rt.suspended,
      queued: rt.inputQueue.length,
      surface: Object.freeze({ ...rt.resolved }),
      census: Object.freeze({
        packEntries: rt.manifest.packEntries,
        imageSets: rt.manifest.counts.imageSets,
        stagedImages: rt.manifest.counts.stagedImages,
        mp3: rt.manifest.counts.nonPng.mp3,
      }),
      tables: Object.freeze({ sets: rt.tables.setCount, soundRows: ROP5_SOUND_ROWS }),
      script: Object.freeze({
        chunks: rt.script.decoded.file.count,
        blocks: rt.script.blocks,
        commands: rt.script.commands,
      }),
      ctx2d: Boolean(rt.ctx2d),
    });
  }

async function rop5InitBootA(rt) {
if (typeof rt.fetchJson !== 'function') fail('fetchJson required');
if (typeof rt.fetchBytes !== 'function') fail('fetchBytes required');
// Load order mirrors InitOnStartUp CODE 0x109f2c (xlsx -> sound index ->
  // UI): fetch all 4 independent boot artifacts concurrently (BR-07) and
  // validate/unwrap in exact native order so error precedence is preserved.
([rt.manifestRes, rt.imageIndexRes, rt.xlsxRes, rt.scriptRes] = await Promise.allSettled([
    Promise.resolve().then(() => rt.fetchJson('manifest.json')),
    Promise.resolve().then(() => rt.fetchJson('image-index.json')),
    Promise.resolve().then(() => rt.fetchBytes('blobs/xlsx.png/container.bin')),
    Promise.resolve().then(() => rt.fetchBytes('blobs/script000.png/container.bin')),
  ]));
if (rt.manifestRes.status === 'rejected') throw rt.manifestRes.reason;
rt.manifest = checkManifest(rt.manifestRes.value);
if (rt.imageIndexRes.status === 'rejected') throw rt.imageIndexRes.reason;
rt.imageIndex = checkImageIndex(rt.imageIndexRes.value, rt.manifest);
rt.setStatus('회색도시 표를 읽는 중…');
if (rt.xlsxRes.status === 'rejected') throw rt.xlsxRes.reason;
rt.xlsxBytes = asU8(rt.xlsxRes.value, 'xlsx');
rt.tables = checkTables(parseRoP5Tables(rt.xlsxBytes), rt.xlsxBytes.length);
rt.scriptBytes = undefined;
if (rt.scriptRes.status === 'rejected') {
    const err = rt.scriptRes.reason;
    throw new Error(
      'rop5-script-bytes-unstaged (expected the staged script000 container at '
      + "'blobs/script000.png/container.bin' (H-boot-1); the pack holds 702,642 B "
      + `under 'script000.png': ${err?.message ?? err})`,
      { cause: err },
    );
  }
rt.scriptBytes = asU8(rt.scriptRes.value, 'script000');
({decoded: rt.scriptDecoded, streams: rt.scriptStreams} = rop5DecodeScript(
    rt.scriptBytes,
    { decompress: lzmaDecompressChecked },
  ));
rt.script = checkScript(rt.scriptDecoded, rt.scriptBytes.length);
rt.setStatus('회색도시 대본을 읽는 중…');
rt.resolved = rop5SurfaceSize({ surface: rt.surface, canvas: rt.canvas });
if (rt.canvas) {
    rt.canvas.width = rt.resolved.width;
    rt.canvas.height = rt.resolved.height;
  }
rt.ctx2d = null;
if (rt.canvas) {
    try {
      rt.ctx2d = typeof rt.canvas.getContext === 'function' ? rt.canvas.getContext('2d') : null;
    } catch { rt.ctx2d = null; }
  }
// cGfMain this+4 (suspend flag; Run's this+8 gate short-circuits the frame
  // while set — tick()/paintFrame() return { suspended: true } untouched).
rt.suspended = false;
rt.gameLifecycle = null; // current in-game state receives NotifySuspend/Resume synchronously
// current in-game state receives NotifySuspend/Resume synchronously
rt.introHooks = null;
rt.routeAdvancePending = null;
rt.formId = null;
rt.inputQueue = [];
rt.inputSeq = 0;
}

function rop5BindBootMethods(rt) {
  rt.enqueue = rop5BootEnqueue.bind(null, rt);
  rt.dispatch = rop5BootDispatch.bind(null, rt);
  rt.touchPress = rop5BootTouchPress.bind(null, rt);
  rt.touchMoved = rop5BootTouchMoved.bind(null, rt);
  rt.touchRelease = rop5BootTouchRelease.bind(null, rt);
  rt.keyPress = rop5BootKeyPress.bind(null, rt);
  rt.keyRelease = rop5BootKeyRelease.bind(null, rt);
  rt.tick = rop5BootTick.bind(null, rt);
  rt.drawList = rop5BootDrawList.bind(null, rt);
  rt.paintFrame = rop5BootPaintFrame.bind(null, rt);
  rt.enterTitle = rop5BootEnterTitle.bind(null, rt);
  rt.enterIntro = rop5BootEnterIntro.bind(null, rt);
  rt.startTitleBgm = rop5BootStartTitleBgm.bind(null, rt);
  rt.suspend = rop5BootSuspend.bind(null, rt);
  rt.resume = rop5BootResume.bind(null, rt);
  rt.status = rop5BootStatus.bind(null, rt);
}

function rop5BootBuildApi(rt) {
  return {
    format: ROP5_BOOT_FORMAT, manifest: rt.manifest, imageIndex: rt.imageIndex, tables: rt.tables,
    script: { ...rt.script, streams: rt.scriptStreams },
    surface: { ...rt.resolved }, canvas: rt.canvas,
    ctx2dOf: () => rt.ctx2d, // surface-mount 2d ctx (null without a canvas)
    inputQueue: rt.inputQueue, formIdOf: () => rt.formId, suspendedOf: () => rt.suspended,
    bindGameLifecycle: (host) => { rt.gameLifecycle = host; },
    bindIntroHost: (hooks) => { rt.introHooks = hooks; },
    tick: rt.tick, drawList: rt.drawList, paintFrame: rt.paintFrame, dispatch: rt.dispatch,
    touchPress: rt.touchPress, touchMoved: rt.touchMoved, touchRelease: rt.touchRelease,
    touchCancel: () => rt.enqueue({ kind: 'touch', phase: 'cancelled' }),
    keyPress: rt.keyPress, keyRelease: rt.keyRelease, enterIntro: rt.enterIntro, enterTitle: rt.enterTitle, startTitleBgm: rt.startTitleBgm,
    routeAdvanceOf: () => rt.routeAdvancePending,
    takeRouteAdvance: () => { const v = rt.routeAdvancePending; rt.routeAdvancePending = null; return v; },
    suspend: rt.suspend, resume: rt.resume, status: rt.status,
  };
}

/**
 * @param {{
 *   fetchJson: (path: string) => Promise<any>,
 *   fetchBytes: (path: string) => Promise<Uint8Array>,
 *   canvas?: any,
 *   surface?: any,
 *   hosts?: any,
 *   setStatus?: (msg: string) => void,
 * }} [args]
 * @returns {Promise<any>}
 */
export async function createRoP5Boot({
  fetchJson,
  fetchBytes,
  canvas = null,
  surface = null,
  hosts = {},
  setStatus = () => {},
} = {}) {
  const rt = {};
  Object.assign(rt, { fetchJson, fetchBytes, canvas, surface, hosts, setStatus });
  rop5BindBootMethods(rt);
  await rop5InitBootA(rt);
  return rop5BootBuildApi(rt);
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
/** [p5-S11] the [0xd4] close sprite length (OnSpriteEnd_CloseProc @0x158928).
 *  Approved plan keeps this 0 (never frame-count the 464:2 close sprite
 *  in the host): the Form 44 CancelBtn release invokes
 *  `rop5TitleBeginClose(rt, 0)` on the release tick (__CloseForm
 *  @0x15908c, before PlayUISoundFx(99) at the close commit), and
 *  CloseProc opens Form 43 cleanly on the next process tick. */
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

/**
 * Offline replay rows for the chapter Intro (`__Proc_Replay` @0x15a9c4
 * reads `s16[[+0x224]+0xa]` / `s16[[+0x228]+0xa]`; those row pointers are
 * server-fed by `NetCB_InitIntro`). The staged equivalent is the chapter's
 * SET_32 SUBCHAPTER row: `rop5IntroRowMeta` resolves the row and its
 * `s16@+0xa` film id becomes both replay legs (no second row is supplied
 * offline, so both pointers resolve to the chapter row). Returns null when
 * the tables carry no such row — never an invented chapter.
 */
export function rop5ReplayStateForChapter(tables, chapterIdx = 0) {
  const meta = rop5IntroRowMeta(tables, chapterIdx);
  if (!meta) return null;
  const sheet = tables?.sheets?.SET_32;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const filmId = dv.getInt16(meta.row * sheet.stride + 0x0a, true);
  if (!Number.isInteger(filmId)) return null;
  return Object.freeze({ chA: filmId, chB: filmId, filmId, chapter: meta.index, row: meta.row });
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

/** Intro visibility (extracted): milestone-hidden + StartUp active subset. */
function rop5IntroIdWordOf(control, vis) {
  const base = control.idWord >>> 0;
  const reg = vis.registryIndex.get(control);
  let w = base;
  if (reg !== undefined) {
    if (vis.hiddenSet.has(control) || !vis.activeRegs.has(reg)) w = (base | ROP5_ID_HIDDEN) >>> 0;
    else w = (base & ~ROP5_ID_HIDDEN) >>> 0;
  }
  if (!vis.visOverride.has(control)) return w;
  return vis.visOverride.get(control) ? (w & ~ROP5_ID_HIDDEN) >>> 0 : (w | ROP5_ID_HIDDEN) >>> 0;
}

/**
 * [P5-G02] pre-title visibility from authored idWords: press (bit25) and
 * disabled (bit24) state variants stay hidden; the rest variant shows.
 */
function rop5TitleIdWordOf(control, visOverride) {
  const base = control.idWord >>> 0;
  const w = (base & 0x03000000) !== 0 ? (base | ROP5_ID_HIDDEN) >>> 0 : (base & ~ROP5_ID_HIDDEN) >>> 0;
  if (!visOverride.has(control)) return w;
  return visOverride.get(control) ? (w & ~ROP5_ID_HIDDEN) >>> 0 : (w | ROP5_ID_HIDDEN) >>> 0;
}

/**
 * [P5-G02] load the pre-title mounts (53 B + 54 S) into the shared sprite
 * asset maps: same generic sprite-ctrl loading as the intro, no panel sets.
 * A missing blob leaves that sibling unmounted (boot falls back cleanly).
 */
async function rop5LoadPreTitleMounts(fetchBytes, assets, failTitle, surface, spriteSets, images) {
  const mounts = {};
  for (const titleId of [ROP5_TITLE_FORM_ID, ROP5_TITLE_FORM_S_ID]) {
    try {
      const titleIndex = titleId - 1;
      const titleBytes = await rop5TitleBytes(fetchBytes, `blobs/gameui.png/1_${titleIndex}.bin`);
      const titleForm = parseRoP5Form(titleBytes, { formIndex: titleIndex });
      if (titleForm.formId !== titleId) continue;
      const tw = wiringForForm(titleForm);
      const loaded = await rop5LoadTitleSpriteAssets({
        form: titleForm, introMeta: null,
        readBytes: (rel) => rop5TitleBytes(fetchBytes, rel), assets, fail: failTitle,
      });
      for (const [key, value] of loaded.spriteSets) if (!spriteSets.has(key)) spriteSets.set(key, value);
      for (const [key, value] of loaded.images) if (!images.has(key)) images.set(key, value);
      mounts[titleId] = {
        form: titleForm, wiring: tw.wiring, registryIndex: tw.registryIndex,
        spriteCtrls: loaded.spriteCtrls,
        layout: roP5AnchoredLayout(titleForm, surface.width, surface.height),
      };
    } catch { /* expected: title sibling blob missing; leave that sibling unmounted */ }
  }
  return mounts;
}

export function rop5TitleBuildIntroVis(rt) {
  return { registryIndex: rt.introWiring.registryIndex, hiddenSet: rt.hiddenSet, visOverride: rt.visOverride, get activeRegs() { return rt.activeRegs; } };
}

function rop5TitleBuildFormHost(rt) {
  return {
    enterForm: rt.enterForm,
    startUp: rt.startUp,
    process: rt.process,
    handleInput: rt.handleInput,
    drawList: rt.drawList,
    menuOf: () => freezeTitle({ ...rt.menu }),
    introStateOf: () => freezeTitle({
      formId: rt.activeFormId,
      entered: Boolean(rt.entered),
      dead: Boolean(rt.dead),
      closing: Boolean(rt.closing),
      introMeta: rt.introMeta ?? null,
      menu: rt.menu ? { ...rt.menu } : null,
      completionRate: rt.completionRate ?? 0,
      rbbPressed: rt.rbbPressed ?? 0,
      cancelPressed: Boolean(rt.form?.regOrder?.[17] && rt.visOverride?.get(rt.form.regOrder[17]) === true),
    }),
    closeStateOf: () => freezeTitle({
      phase: rt.dead ? 'dead' : rt.closing ? 'closing' : 'open',
      arg: rt.closing?.arg ?? null,
      hidden: [...rt.visOverride].filter(([, v]) => !v).map(([c]) => rt.form.regOrder.indexOf(c)).sort((a, b) => a - b),
      shown: [...rt.visOverride].filter(([, v]) => v).map(([c]) => rt.form.regOrder.indexOf(c)).sort((a, b) => a - b),
      records: rt.closing?.records ?? [],
    }),
    suspend: () => freezeTitle({ formSuspended: true }),
    resume: () => freezeTitle({ formSuspended: false }),
  };
}

function rop5TitleCflAssets(rt, overrideAssets) {
  if (overrideAssets && typeof overrideAssets.spriteSet === 'function' && typeof overrideAssets.spriteImage === 'function') {
    return overrideAssets;
  }
  return {
    spriteSet: (setNo) => rt.spriteSets.get(setNo) ?? null,
    spriteImage: (setNo, imageIdx) => {
      const parsed = rt.spriteSets.get(setNo);
      if (!parsed) return null;
      const key = rop5ImageKey(parsed.header.imageSetNo, imageIdx);
      const drawable = rt.drawables.get(key) ?? null;
      if (!drawable) return null;
      const img = rt.images.get(key);
      if (img && drawable.width === undefined && drawable.w === undefined) {
        return { drawable, w: img.w, h: img.h };
      }
      return drawable;
    },
    imageAt: (imgSetNo, imgIdx) => {
      const key = rop5ImageKey(imgSetNo, imgIdx);
      const drawable = rt.drawables.get(key) ?? null;
      if (!drawable) return null;
      const img = rt.images.get(key);
      return {
        drawable,
        w: img?.w ?? drawable.w ?? drawable.width ?? 0,
        h: img?.h ?? drawable.h ?? drawable.height ?? 0,
      };
    },
  };
}

function rop5TitleBuildCflAdapter(rt, formId, designSize) {
  if (formId === ROP5_INTRO_FORM_ID) {
    const cancelPressed = Boolean(rt.form?.regOrder?.[17] && rt.visOverride?.get(rt.form.regOrder[17]) === true);
    return createCflUiIntroForm(rt.introForm, {
      surface: designSize,
      introMeta: rt.introMeta ?? null,
      menu: rt.menu ?? null,
      completionPct: rt.completionRate ?? 0,
      rbbPressed: rt.rbbPressed ?? 0,
      cancelPressed,
      ...(rt.closing ? { phase: 'disappear' } : {}),
    });
  }
  const parsed = rt.titleMounts?.[formId]?.form ?? rt.form;
  return createCflUiTitleForm(parsed, {
    surface: designSize,
    versionText: rop5TitleVersionText(rt.tables),
  });
}

function rop5TitleBuildPainters(rt) {
  return {
    paint(ctx2d, list, surf, opts = {}) {
      void surf;
      if (!ctx2d || typeof ctx2d.drawImage !== 'function') {
        throw new Error('rop5 paint: ctx2d with drawImage required (structure probes must not call paint)');
      }
      if (!list || (list.formId !== ROP5_INTRO_FORM_ID && list.formId !== ROP5_TITLE_FORM_ID && list.formId !== ROP5_TITLE_FORM_S_ID)) {
        throw new Error(`rop5 paint: drawList for form ${String(list?.formId)} (want 44, 53 or 54)`);
      }
      if (list.closed || list.dead) return freezeTitle({ painted: 0, closed: true });
      if (!rt.createDrawable) {
        throw new Error('rop5 paint: title hosts built without createDrawable (drawList only)');
      }
      const designW = list.designSize?.width ?? ROP5_DESIGN_SURFACE.width;
      const designH = list.designSize?.height ?? ROP5_DESIGN_SURFACE.height;
      const assets = rop5TitleCflAssets(rt, opts?.assets ?? list?.assets ?? null);
      const adapter = rop5TitleBuildCflAdapter(rt, list.formId, { width: designW, height: designH });
      let painted = 0;
      rop5WithDesignTransform(ctx2d, designW, designH, () => {
        if (opts?.clear !== false && typeof ctx2d.fillRect === 'function') {
          ctx2d.fillStyle = '#000000';
          ctx2d.fillRect(0, 0, designW, designH);
        }
        drawCflUiForm(ctx2d, adapter.form, assets, { traceSink: () => { painted += 1; } });
      });
      return freezeTitle({ painted, closed: false });
    },
  };
}

function rop5TitleBuildAudioPartA(rt) {
  return {
playBgmBySheetId(id) {
      if (!Number.isInteger(id) || id < 0 || id >= rt.soundCount) {
        throw new Error(`rop5 title: BGM id ${String(id)} outside SOUND rows 0..${rt.soundCount - 1}`);
      }
      const file = rt.audioFile(id);
      rt.dispatchAudio({ k: 'play', bus: 0, ch: 0, id, loop: ROP5_LOOP_INFINITE, vol: 100 }, true);
      if (!rt.elements.has('bgm')) {
        if (!rt.createAudioElement) throw new Error('rop5 audio: createAudioElement required to sound');
        const el = rt.createAudioElement({ key: 'bgm', domId: 'rop5-bgm' });
        el.muted = rt.mutedState;
        rt.elements.set('bgm', el);
        el.loop = true;
        const bgOpt = Number.isInteger(rt.reducer?.opt?.bg) ? rt.reducer.opt.bg : ROP5_OPT_VOL_DEFAULTS.bg;
        el.volume = Math.max(0, Math.min(1, rop5MixVol(100, bgOpt) / 100));
        el.src = `${ROP5_DATA_BASE}audio/${file}`;
        rt.bgm = { id, file, state: 'deferred', ducked: false };
      }
      return freezeTitle({ id, file, state: rt.bgm.state });
    },
/** PlayUISoundFx: resolve the UI index through the native SET_31 lane. */
playUiSound(id) {
      const event = rop5UiSoundFromTable(rt.tables, id);
      rt.dispatchAudio(event, true);
      return freezeTitle({ id, file: rt.audioFile(event.id) });
    },
/** PlayUISoundFxForOption @0x10f7ac: FX channel 2 single-shot mixed with option line vol (0=bg, 1=eff, 2=voice). */
playUiSoundForOption(line, id) {
      const raw = rop5UiSoundFromTable(rt.tables, id);
      rt.dispatchAudio({ k: 'uiSound', id: raw.id, ch: 2, vol: raw.vol, loop: 1 }, true);
      const optVal = line === 0 ? rt.reducer.opt.bg : line === 2 ? rt.reducer.opt.voice : rt.reducer.opt.eff;
      rt.applyElementVolume(rt.fxEls.get(2)?.el, raw.vol, optVal);
      return freezeTitle({ id, line, file: rt.audioFile(raw.id) });
    },
setMuted(muted) {
      rt.mutedState = Boolean(muted);
      for (const el of rt.elements.values()) {
        try { el.muted = rt.mutedState; } catch { /* expected: : stub audio element without writable muted property */ }
      }
      return rt.mutedState;
    },
isMuted: () => rt.mutedState,
/** The app calls this from its first input handler (autoplay lock). */
firstGesture() {
      rt.dispatchAudio({ k: 'firstPlay' }, true);
      if (rt.bgm.id !== null && (rt.bgm.state === 'deferred' || rt.bgm.state.startsWith('refused'))) {
        rt.dispatchAudio({ k: 'play', bus: 0, ch: 0, id: rt.bgm.id, loop: ROP5_LOOP_INFINITE }, true);
      }
      return freezeTitle({ ...rt.bgm });
    },
bgmState: () => freezeTitle({ ...rt.bgm }),
sfxLast: () => freezeTitle(rt.sfxLog.length > 0 ? { ...rt.sfxLog[rt.sfxLog.length - 1] } : null),
lastAction: () => freezeTitle(rt.lastAudio ? { ...rt.lastAudio } : null),
  };
}

function rop5NativeAudioArgList(event, fields) {
  if (Array.isArray(event?.args)) return event.args;
  return fields.map((field) => event?.[field]);
}

function rop5AudioCopyPlayMarks(out, event) {
  if (event.line) out.line = true;
  if (event.patchPolicy) out.patchPolicy = event.patchPolicy;
  return out;
}

function rop5EvtPlaySoundToPlay(event) {
  const [bus, ch, id, vol, loopArg, framesRaw, period] = rop5NativeAudioArgList(
    event, ['bus', 'ch', 'id', 'vol', 'loopArg', 'frames', 'period'],
  );
  const out = { k: 'play', bus, ch, id };
  if (Number.isFinite(vol)) out.vol = vol;
  if (bus === 1) {
    const isLoop = loopArg === -1 ? 1 : 0;
    const continuous = isLoop === 1 && !(Number.isFinite(period) && period > 0);
    out.loop = continuous ? ROP5_LOOP_INFINITE : ROP5_LOOP_SINGLE;
    out.isLoop = isLoop;
    out.repeatFrames = continuous ? 0 : (Number.isFinite(period) ? period : 0);
  } else if (Number.isFinite(loopArg)) {
    out.loop = loopArg;
  }
  if (Number.isFinite(framesRaw)) out.frames = Math.max(1, Math.trunc(framesRaw));
  return rop5AudioCopyPlayMarks(out, event);
}

function rop5ChPlayToPlay(event) {
  const out = { k: 'play', bus: event.k === 'chPlayBgm' ? 0 : 2, ch: event.ch ?? 0, id: event.id };
  if (Number.isFinite(event.loop)) out.loop = event.loop;
  if (Number.isFinite(event.vol)) out.vol = event.vol;
  return rop5AudioCopyPlayMarks(out, event);
}

/**
 * Translate a native sound-leaf-shaped event into the reducer event the
 * audio core consumes, by the leaf ABIs (verified against the guest
 * bodies; no timeline constants are baked in):
 * - `EvtPlaySound(bus, ch, id, vol, loopArg, frames, period)`
 *   @0x10f63e (r1/r2/r3 + stack): bus 0/1/2 stop-first then plays that
 *   bus; frames clamps to >=1 for the pre-play EvtChangeVol; the FX
 *   loop derivation is the @0x10f6e8 rule audio.js already mirrors for
 *   op97 (isLoop iff loopArg==-1; continuous iff isLoop and period<=0).
 *   Voice play ducks the BGM inside the reducer (`SetBgmVolDown`
 *   @0x10f542 lowers volume; it never stops the BGM channel).
 * - `ChPlayBgm(id, ch, loop)` @0x10f2be / `ChPlayVoice(id, ch, loop)`
 *   @0x10f5a2 / `ChStopBgm(ch)` @0x10eabc: direct channel plays/stop.
 * - `PlayVib(mode, p0, p1)` @0x10e79c: mode is the recorded start flag
 *   (a1), p0/p1 are the pulse parameters the vib lane executes.
 * Reducer-shaped events return null (passed through untouched).
 */
export function rop5AudioEventFromNative(event) {
  if (!event || typeof event.k !== 'string') return null;
  if (event.k === 'evtPlaySound') return rop5EvtPlaySoundToPlay(event);
  if (event.k === 'chPlayBgm' || event.k === 'chPlayVoice') return rop5ChPlayToPlay(event);
  if (event.k === 'chStopBgm') return { k: 'stop', bus: 0, ch: event.ch ?? 0 };
  if (event.k === 'playVib') {
    const [mode, p0, p1] = rop5NativeAudioArgList(event, ['mode', 'p0', 'p1']);
    return { k: 'vib', mode, p0, p1 };
  }
  return null;
}

function rop5TitleBuildAudioPartB(rt) {
  return {
// ---- P5-M play-loop entry points (script sound events + frame tick) ----
    /** One reducer event from a `sound` script event (`rop5SoundEventFrom
     *  Opcode` shape); actions execute with the shell mix model. */
playAudioEvent(event, audioOpts = null) {
      const normalized = rop5AudioEventFromNative(event) ?? event;
      const r = rt.dispatchAudio(normalized, true, audioOpts?.patchPolicy ?? null);
      return freezeTitle({ actions: r.actions.length });
    },
/** `cSoundEngineController::Run` CODE 0x10e808 once per frame. */
tickSound() {
      const r = rt.dispatchAudio({ k: 'tick' }, true);
      return freezeTitle({ actions: r.actions.length });
    },
reportEnded(bus, ch) {
      const r = rt.dispatchAudio({ k: 'ended', bus, ch }, true);
      return freezeTitle({ actions: r.actions.length });
    },
/** Saved-BGM resume (`CheckAndPlayForFirstPlay` CODE 0x10f363: the
     *  persisted index+loop sounds on the first gesture after a load). */
playBgmFromSaved(id, loop, vol) {
      if (id === null || id === undefined || id < 0) {
        return freezeTitle({ id: null, state: 'silent' });
      }
      if (!Number.isInteger(id) || id >= rt.soundCount) {
        throw new Error(`rop5 audio: saved BGM id ${String(id)} outside SOUND rows 0..${rt.soundCount - 1}`);
      }
      const r = rt.dispatchAudio({
        k: 'play', bus: 0, ch: 0, id, loop: Number.isInteger(loop) ? loop : ROP5_LOOP_INFINITE,
        ...(Number.isInteger(vol) ? { vol } : {}),
      }, true);
      if (r.actions.length === 0 && r.state.deferredBgm?.id === id) {
        rt.bgm = { id, file: rt.audioFile(id), state: 'deferred', ducked: rt.bgm.ducked };
      }
      return freezeTitle({ id, state: rt.bgm.state, actions: r.actions.length });
    },
/** [p5-S09] LoadEandDGameData's sound legs (value slots only). */
loadSavedValues(lanes) {
      const r = audioHandle(rt.reducer, { k: 'loadValues', ...lanes });
      rt.reducer = r.state;
      return freezeTitle({ loaded: true });
    },
/** [p5-S09] InitEandDGameData @0x18aab6-0x18aada. */
initSavedValues() {
      const r = audioHandle(rt.reducer, { k: 'initValues' });
      rt.reducer = r.state;
      return freezeTitle({ init: true });
    },
/** [p5-S09] RealRunNewGame's ChStopAll @0x151828 (reducer 'chapterStart' = 'stopAll'). */
stopAllForChapter() {
      const r = rt.dispatchAudio({ k: 'chapterStart' }, true);
      return freezeTitle({ actions: r.actions.length });
    },
  };
}

function rop5TitleBuildAudioPartC(rt) {
  return {
/** [p5-S09] CheckAndPlayForFirstPlay @0x10f362 over the CURRENT value slots. */
resumeSavedSound() {
      const out = { bgm: null, fx: [] };
      const b = rt.reducer.ch[0];
      if (b.index !== -1 && b.vol > 0) out.bgm = rt.audio.playBgmFromSaved(b.index, b.loop, b.vol); // @0x10f368-0x10f388
      for (let c = 0; c < 3; c += 1) {
        const s = rt.reducer.ch[1 + c];
        if (s.index !== -1 && s.vol > 0 && s.loop === ROP5_LOOP_INFINITE && s.repeat.isLoop !== 0) { // @0x10f392-0x10f3b2
          rop5ResumeSavedFxChannel((ev) => rt.dispatchAudio(ev, true), c, s, rt.titlePatchPolicy);
          out.fx.push({ ch: c, id: s.index });
        }
      }
      return freezeTitle(out);
    },
setOption(which, value) {
      if (which === 'vib') {
        const r = audioHandle(rt.reducer, { k: 'optVib', value });
        rt.reducer = r.state;
        return freezeTitle({ which, value: r.state.opt.vib });
      }
      const r = rt.dispatchAudio({ k: 'optVol', which, value }, true);
      return freezeTitle({ which, value: r.state.opt[which] });
    },
/** Reducer snapshot for the checkpoint executor (`ed.bgm` / `ed.fx` / `ed.fxRepeat` lanes). */
snapshot: () => freezeTitle({
      opt: { ...rt.reducer.opt },
      ducked: rt.reducer.ducked,
      firstPlayDone: rt.reducer.firstPlayDone,
      ch: rt.reducer.ch.map((c) => ({
        index: c.index,
        vol: c.vol,
        loop: c.loop,
        playing: c.playing,
        repeat: { frames: c.repeat.frames, isLoop: c.repeat.isLoop },
      })),
    }),
suspend() {
      for (const el of rt.elements.values()) {
        try {
          if (typeof el.pause === 'function') el.pause();
        } catch { /* expected: best-effort boundary failure is ignored here */ }
      }
      return freezeTitle({ audioSuspended: true });
    },
resume() {
      if (rt.bgm.state === 'playing') rt.tryPlayEl(rt.elements.get('bgm'));
      for (const [ch, fxEntry] of rt.fxEls) {
        const slot = rt.reducer.ch[1 + ch];
        if (slot?.playing && slot.loop === ROP5_LOOP_INFINITE) rt.tryPlayEl(fxEntry.el);
      }
      for (const [ch, vEl] of rt.voiceEls) {
        if (rt.reducer.ch[4 + ch]?.playing) rt.tryPlayEl(vEl);
      }
      return freezeTitle({ audioSuspended: false });
    },
  };
}

function rop5TitleBuildAudio(rt) {
  return { ...rop5TitleBuildAudioPartA(rt), ...rop5TitleBuildAudioPartB(rt), ...rop5TitleBuildAudioPartC(rt) };
}

async function rop5InitTitleA(rt) {
if (typeof rt.fetchJson !== 'function') fail('title hosts: fetchJson required');
if (typeof rt.fetchBytes !== 'function') fail('title hosts: fetchBytes required');
if (!rt.tables || !rt.tables.sheets || !rt.tables.sheets.SET_01) {
    fail('title hosts: parsed xlsx tables required');
  }
if (!rt.surface || !Number.isInteger(rt.surface.width) || !Number.isInteger(rt.surface.height)
    || rt.surface.width <= 0 || rt.surface.height <= 0) {
    fail('title hosts: live surface {width,height} required (never a baked size)');
  }
rt.menuBase = { ...rt.menuState };
rt.menu = rop5CheckMenu(rt.menuBase);
// gameui info + the Intro blob only (P5-L loads the other 75 for later
  // screens); the info count still pins the full 76-form census.
([rt.infoRes, rt.introRes] = await Promise.allSettled([
    rop5TitleBytes(rt.fetchBytes, 'blobs/gameui.png/0.bin'),
    rop5TitleBytes(rt.fetchBytes, `blobs/gameui.png/1_${ROP5_INTRO_FORM_INDEX}.bin`),
  ]));
if (rt.infoRes.status === 'rejected') throw rt.infoRes.reason;
rt.info = rt.infoRes.value;
if (rt.info.length < 12) fail(`title hosts: gameui info ${rt.info.length} < 12`);
rt.infoCount = new DataView(rt.info.buffer, rt.info.byteOffset, rt.info.byteLength).getUint32(0, true);
if (rt.infoCount !== 76) fail(`title hosts: gameui info count ${rt.infoCount} (want 76)`);
if (rt.introRes.status === 'rejected') throw rt.introRes.reason;
rt.introBytes = rt.introRes.value;
rt.introForm = parseRoP5Form(rt.introBytes, { formIndex: ROP5_INTRO_FORM_INDEX });
if (rt.introForm.formId !== ROP5_INTRO_FORM_ID) fail(`title hosts: form id ${rt.introForm.formId} (want 44)`);
// [P5-G02] the active mount pointers switch between the pre-title (53) and
  // intro (44) records in enterForm; every closure below reads the current
  // bindings, so both surfaces share one session/draw pipeline.
rt.form = rt.introForm;
rt.introWiring = wiringForForm(rt.introForm);
rt.wiring = rt.introWiring.wiring;
rt.registryIndex = rt.introWiring.registryIndex;
rt.hiddenSet = rt.buildHiddenSet();
rt.introMeta = rop5IntroRowMeta(rt.tables, ROP5_BOOT_INTRO_CHAPTER);
rt.activeRegs = rop5IntroActiveRegs(rt.menu, rt.introMeta);
rt.visOverride = new Map();
rt.introVis = rop5TitleBuildIntroVis(rt);
rt.idWordOf = rt.introIdWordOf;
rt.assets = createRop5AssetLoader({ fetchBytes: rt.fetchBytes, fetchJson: rt.fetchJson, manifest: rt.manifest });
rt.introAssets = await rop5LoadTitleSpriteAssets({
    form: rt.introForm,
    introMeta: rt.introMeta,
    readBytes: (rel) => rop5TitleBytes(rt.fetchBytes, rel),
    assets: rt.assets,
    fail,
  });
({spriteSets: rt.spriteSets, images: rt.images, imagePaths: rt.imagePaths} = rt.introAssets);
rt.introSpriteCtrls = rt.introAssets.spriteCtrls;
rt.spriteCtrls = rt.introSpriteCtrls;
rt.titleMounts = await rop5LoadPreTitleMounts(rt.fetchBytes, rt.assets, fail, rt.surface, rt.spriteSets, rt.images);
// Runtime mount: form rect after ShowForm (j=1 @0x15b096) + anchored control
  // layout (`fnUiAdjustAreaByAnchor` @0x199e24 via `roP5AnchoredLayout`), the ui
  // session, the 5 Intro keypress handlers, and one anim state per sprite control.
rt.rect = formRectAfterShow(rt.surface.width, rt.surface.height, { position: true });
rt.origin = { x: rt.rect.x, y: rt.rect.y };
rt.introLayout = roP5AnchoredLayout(rt.introForm, rt.surface.width, rt.surface.height);
rt.layout = rt.introLayout;
rt.handlers = rt.buildTitleHandlers();
rt.session = null;
rt.entered = false;
rt.closing = null;
rt.dead = false;
rt.introRow = null;
rt.rbbPressed = 0;
rt.anims = new Map();
rt.activeFormId = ROP5_INTRO_FORM_ID;
rt.titleAdvancePending = false;
rt.formHost = rop5TitleBuildFormHost(rt);
// Drawables are created once (async factory, sync paint). Node structure
  // probes omit `createDrawable` and read draw lists only.
rt.drawables = new Map();
}

async function rop5InitTitleB(rt) {
if (rt.createDrawable) {
    const imageEntries = [...rt.images.entries()];
    const builtDrawables = await Promise.all(
      imageEntries.map(([key, image]) => rt.createDrawable({ key, w: image.w, h: image.h, rgba: image.rgba })),
    );
    for (let i = 0; i < imageEntries.length; i += 1) {
      rt.drawables.set(imageEntries[i][0], builtDrawables[i]);
    }
  }
rt.painters = rop5TitleBuildPainters(rt);
// Audio: the reducer (`audio.js`) says WHAT to play; this executor sounds
  // it on injected elements. BGM defers to the first gesture exactly like
  // the engine autoplay lock (`CheckAndPlayForFirstPlay` @0x10f363): the
  // element is created eagerly (src observable) but `play()` runs only
  // after `firstGesture()` flushes the reducer's deferred BGM.
rt.soundCount = rt.tables.sheets.SET_01.count;
rt.reducer = createRoP5Audio({ soundCount: rt.soundCount });
rt.elements = new Map();
rt.fxEls = new Map();
rt.voiceEls = new Map();
rt.bgm = { id: null, file: null, state: 'idle', ducked: false };
rt.sfxLog = boundedLogArray();
rt.sfxSeq = 0;
rt.lastAudio = null;
rt.mutedState = false;
rt.audio = rop5TitleBuildAudio(rt);
}

function rop5BindTitleBootHelpers(rt) {
  rt.ROP5_INTRO_MILESTONE_HIDDEN_REGS = ROP5_INTRO_MILESTONE_HIDDEN_REGS;
  rt.fail = fail;
  rt.rop5IntroIdWordOf = rop5IntroIdWordOf;
  rt.rop5TitleIdWordOf = rop5TitleIdWordOf;
  rt.rop5CancelResult = rop5CancelResult;
  rt.rop5RbbResult = rop5RbbResult;
  rt.rop5VoiceResult = rop5VoiceResult;
  rt.ROP5_TITLE_FORM_ID = ROP5_TITLE_FORM_ID;
  rt.ROP5_TITLE_FORM_S_ID = ROP5_TITLE_FORM_S_ID;
  rt.ROP5_INTRO_FORM_ID = ROP5_INTRO_FORM_ID;
  rt.freezeTitle = freezeTitle;
  rt.rop5RouteNodes = rop5RouteNodes;
  rt.rop5CheckMenu = rop5CheckMenu;
  rt.rop5TitleBytes = rop5TitleBytes;
  rt.rop5ImageKey = rop5ImageKey;
  rt.rop5IntroCloseVisibility = rop5IntroCloseVisibility;
  rt.ROP5_INTRO_CLOSE_SPRITE_FRAMES = ROP5_INTRO_CLOSE_SPRITE_FRAMES;
  rt.ROP5_INTRO_CLOSEPROC_VIA = ROP5_INTRO_CLOSEPROC_VIA;
  rt.ROP5_TITLE_TOUCH_PHASE = ROP5_TITLE_TOUCH_PHASE;
  rt.ROP5_BGM_MILESTONE_GAIN = ROP5_BGM_MILESTONE_GAIN;
  rt.ROP5_FX_MILESTONE_GAIN = ROP5_FX_MILESTONE_GAIN;
  rt.rop5StopAndReleaseFxEntry = rop5StopAndReleaseFxEntry;
  rt.ROP5_DATA_BASE = ROP5_DATA_BASE;
}

function rop5TitleBuildHosts(rt) {
  return Object.freeze({
    formHost: rt.formHost,
    painters: rt.painters,
    audio: rt.audio,
    assets: rt.assets,
    dispose() {
      for (const d of rt.drawables.values()) releaseDrawable(d);
      rt.drawables.clear();
      rt.images.clear();
      rt.spriteSets.clear();
      rt.anims.clear();
      for (const el of rt.elements.values()) rt.releaseAudioEl(el);
      rt.elements.clear();
      rt.fxEls.clear();
      rt.voiceEls.clear();
    },
    stats: freezeTitle({
      formId: ROP5_INTRO_FORM_ID,
      registered: rt.form.regOrder.length,
      spriteCtrls: rt.spriteCtrls.length,
      spriteSets: rt.spriteSets.size,
      imageKeys: rt.images.size,
      imagePaths: rt.imagePaths, // [p5-Y] loader census: hot JSON vs container decode
    }),
  });
}

/**
 * @param {{
 *   fetchJson: (path: string) => Promise<any>,
 *   fetchBytes: (path: string) => Promise<Uint8Array>,
 *   manifest?: any,
 *   tables: any,
 *   surface: { width: number, height: number },
 *   menuState?: Record<string, any>,
 *   replayState?: Record<string, any>,
 *   voiceOwned?: boolean,
 *   vm?: any,
 *   createDrawable?: any,
 *   createAudioElement?: any,
 *   patchPolicy?: any,
 * }} [args]
 * @returns {Promise<any>}
 */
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
  const rt = {};
  Object.assign(rt, { fetchJson, fetchBytes, manifest, tables, surface, menuState, voiceOwned, vm, createDrawable, createAudioElement, titlePatchPolicy });
  // Replay rows derive live from the chapter the Intro is showing
  // (`rt.introMeta` swaps per chapter in the StartUp leg), under any
  // host-supplied explicit replayState.
  Object.defineProperty(rt, 'replayState', {
    enumerable: true,
    get() {
      const derived = rop5ReplayStateForChapter(rt.tables, rt.introMeta?.index ?? ROP5_BOOT_INTRO_CHAPTER);
      return derived ? { ...derived, ...replayState } : { ...replayState };
    },
  });
  rop5BindTitleMethods(rt);
  rop5BindTitleBootHelpers(rt);
  await rop5InitTitleA(rt);
  await rop5InitTitleB(rt);
  return rop5TitleBuildHosts(rt);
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
    big: Object.freeze({ family: 'RoP5Yba', size: 38, height: 38, lineHeight: 0 }),
    small: Object.freeze({ family: 'RoP5Yba', size: 28, height: 28, lineHeight: 0 }),
  }),
  slot1: Object.freeze({ family: 'RoP5NanumGothic', size: 20, height: 20, lineHeight: 0 }),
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

/**
 * `GetCharWidth @0x140eec` returns a FIXED-POINT advance; truncating the
 * canvas measurement with `Math.floor` drops the fractional right edge, and
 * `EFont::SetFontLetterSpace @0x181a8e` plus the bold stroke overhang sit
 * OUTSIDE the glyph box. The TalkS/BackLog clip then shears terminal `!`/`?`
 * glyphs in half (P5-UI-12). Measure with `Math.ceil` and the shared outline
 * pad + letter space so the box contains the whole painted glyph; Korean
 * characters stay 3-byte runs and keep breaking on character boundaries.
 */
function rop5RestoreMeasureState(ctx2d, prevFont, hasSpacing, prevSpacing) {
  try {
    if (prevFont === undefined) delete ctx2d.font;
    else ctx2d.font = prevFont;
    if (!hasSpacing) return;
    if (prevSpacing === undefined) delete ctx2d.letterSpacing;
    else ctx2d.letterSpacing = prevSpacing;
  } catch {
    // expected: read-only canvas stubs refuse state restoration; the measurement stands
  }
}

export function makeRoP5ByteMeasure(ctx2d, font, customMeasure, onFail) {
  if (typeof customMeasure === 'function') return customMeasure;
  const letterSpace = Number.isFinite(font?.letterSpace) ? Math.max(0, font.letterSpace) : 0;
  const strokePad = rop5TextOutlinePad(font?.outlineWidth ?? ROP5_TEXT_OUTLINE_WIDTH);
  const cssFont = formatRop5CssFont(font);
  const decoder = new TextDecoder();
  return (bytes, pos, len) => {
    if (!ctx2d || typeof ctx2d.measureText !== 'function') {
      if (typeof onFail === 'function') onFail('dialogue layout needs a measure callback or a 2d context');
    }
    if (!ctx2d) return letterSpace + strokePad;
    const prevFont = ctx2d.font;
    let width = 0;
    try {
      ctx2d.font = cssFont;
      const measured = typeof ctx2d.measureText === 'function'
        ? ctx2d.measureText(decoder.decode(bytes.subarray(pos, pos + len)))
        : null;
      width = Number.isFinite(measured?.width) ? measured.width : 0;
    } finally {
      rop5RestoreMeasureState(ctx2d, prevFont, false, undefined);
    }
    return Math.ceil(width) + letterSpace + strokePad;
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

export function rop5CreateEffState() {
  return { slots: [null, null, null], fixSlots: [null, null, null] };
}

const ROP5_EFF_FADE = Object.freeze({ NONE: 0, IN: 1, CROSS: 2, OUT: 3 });

function rop5EffFadeStepTicks(fade) {
  return Number.isFinite(fade) && fade > 1 ? Math.max(1, Math.trunc(100 / fade)) : 1;
}

function rop5EffCutCountOf(mount, setNo, motNo) {
  const data = typeof mount?.cutData === 'function' ? mount.cutData(setNo, motNo) : null;
  return Array.isArray(data?.cuts) && data.cuts.length > 0 ? data.cuts.length : null;
}

function rop5EffAllowFade(mount, setNo, motNo, fade) {
  if (!Number.isFinite(fade) || fade <= 1) return false;
  const cuts = rop5EffCutCountOf(mount, setNo, motNo);
  return cuts === null || cuts <= 1;
}

function rop5EffFadeStateOf(s) {
  if (Number.isInteger(s?.fadeState)) return s.fadeState;
  if (s?.fadeDir === 'in') return ROP5_EFF_FADE.IN;
  if (s?.fadeDir === 'cross') return ROP5_EFF_FADE.CROSS;
  if (s?.fadeDir === 'out') return ROP5_EFF_FADE.OUT;
  return ROP5_EFF_FADE.NONE;
}

function rop5EffFadeFields(fade, state, alpha, allowFade = true) {
  const useFade = allowFade && Number.isFinite(fade) && fade > 1;
  if (!useFade) {
    return { fadeState: ROP5_EFF_FADE.NONE, fadeDir: null, fadeStep: 0, ticksLeft: 0, alpha };
  }
  return {
    fadeState: state,
    fadeDir: state === ROP5_EFF_FADE.OUT ? 'out' : (state === ROP5_EFF_FADE.CROSS ? 'cross' : 'in'),
    fadeStep: rop5EffFadeStepTicks(fade),
    ticksLeft: Math.trunc(fade),
    alpha,
  };
}

function rop5SetEffSlot(effState, e, tables, surface, mount) {
  const [id = -1, mot = 0, loopByte = 0, slot = 0, pxPct = 0, pyPct = 0, fade = 0] = e.args ?? [];
  if (!Number.isInteger(slot) || slot < 0 || slot > 2) return;
  const setNo = roP5ResolveEffSetNo(tables, id);
  if (setNo === null) {
    effState.slots[slot] = null;
    return;
  }
  const { x, y } = roP5EffPoint(pxPct, pyPct, surface);
  const wantsFade = Number.isFinite(fade) && fade > 1;
  const allowFade = rop5EffAllowFade(mount, setNo, mot, fade);
  effState.slots[slot] = {
    slot, id, setNo, motNo: mot, loop: loopByte, x, y, fade,
    ...rop5EffFadeFields(fade, ROP5_EFF_FADE.IN, wantsFade && allowFade ? 0 : 100, allowFade),
    cutIdx: 0, tick: 0, done: false,
  };
  mount?.requestSet?.(setNo);
}

function rop5ChangeEffSlot(effState, e, mount) {
  const [id = -1, mot = 0, loopByte = 0, fade = 0] = e.args ?? [];
  const idx = effState.slots.findIndex((s) => s && s.id === id);
  if (idx < 0) return;
  const prev = effState.slots[idx];
  const wantsFade = Number.isFinite(fade) && fade > 1;
  const allowFade = rop5EffAllowFade(mount, prev.setNo, mot, fade);
  const next = {
    ...prev,
    motNo: mot,
    loop: loopByte,
    fade,
    ...rop5EffFadeFields(fade, ROP5_EFF_FADE.CROSS, wantsFade && allowFade ? 0 : 100, allowFade),
    cutIdx: 0,
    tick: 0,
    done: false,
  };
  if (allowFade) {
    next.prevMotNo = prev.motNo;
    next.prevAction = prev.motNo;
    next.prevCutIdx = prev.cutIdx;
    next.prevTick = prev.tick;
    next.prevAlpha = 100;
  } else {
    delete next.prevMotNo;
    delete next.prevAction;
    delete next.prevCutIdx;
    delete next.prevTick;
    delete next.prevAlpha;
  }
  effState.slots[idx] = next;
  mount?.requestSet?.(prev.setNo);
}

function rop5EffStartFadeOut(s, fade) {
  if (!Number.isFinite(fade) || fade <= 1) return null;
  const alpha = Number.isFinite(s.alpha) ? s.alpha : 100;
  return {
    ...s,
    fade,
    ...rop5EffFadeFields(fade, ROP5_EFF_FADE.OUT, alpha),
  };
}

export function rop5DeleteEffSlots(effState, e) {
  const [id = -1, fade = 0] = e.args ?? [];
  for (let i = 0; i < 3; i += 1) {
    const s = effState.slots[i];
    if (!s || (id >= 0 && s.id !== id)) continue;
    effState.slots[i] = rop5EffStartFadeOut(s, fade);
  }
}

/**
 * op192 SetFixedEffSpr / op193 FreeFixedEffSpr (pinned fixed effsprites,
 * DrawFixedEffSpr @0x151668). Script args are (setNo, motNo, loopFlag,
 * slot, x, y); the fixed slots are NEVER cleared by ProcEffDelay — only
 * op193 (free by id/setNo), op191 DeleteEffSprite, or a scene reset.
 */
function rop5FreeFixedEff(effState, id) {
  for (let i = 0; i < effState.fixSlots.length; i += 1) {
    const s = effState.fixSlots[i];
    if (s && (s.id === id || s.setNo === id)) effState.fixSlots[i] = null;
  }
}

function rop5FixedEffSlot(effState, e, args) {
  const slotArg = e.slot ?? args[3];
  if (Number.isInteger(slotArg) && slotArg >= 0 && slotArg <= 2) return slotArg;
  const free = effState.fixSlots.findIndex((s) => !s);
  return free < 0 ? 0 : free;
}

function rop5FixedEffRecord(e, args, setNo, slot, surface) {
  const point = roP5EffPoint(e.pxPct ?? args[4] ?? 0, e.pyPct ?? args[5] ?? 0, surface);
  const rawLoop = e.loop ?? args[2] ?? 0;
  return {
    slot,
    id: setNo,
    setNo,
    motNo: e.motNo ?? e.motion ?? args[1] ?? 0,
    loop: rawLoop === 1 ? 0 : 1,
    x: point.x,
    y: point.y,
    alpha: 100,
    fade: 0,
    fadeState: ROP5_EFF_FADE.NONE,
    fadeDir: null,
    fadeStep: 0,
    ticksLeft: 0,
    cutIdx: 0,
    tick: 0,
    done: false,
    fixed: true,
    args: Object.freeze([...args]),
  };
}

export function rop5ApplyFixedEff(effState, e, mount = null, surface = null) {
  if (!Array.isArray(effState.fixSlots)) effState.fixSlots = [null, null, null];
  const args = Array.isArray(e?.args) ? e.args : [];
  if (e?.op === 193 || e?.name === 'FreeFixedEffSpr') {
    rop5FreeFixedEff(effState, e.id ?? args[0] ?? -1);
    return;
  }
  const setNo = e.setNo ?? args[0] ?? -1;
  if (!Number.isInteger(setNo) || setNo < 0) return;
  const slot = rop5FixedEffSlot(effState, e, args);
  effState.fixSlots[slot] = rop5FixedEffRecord(e, args, setNo, slot, surface ?? mount?.surface ?? null);
  mount?.requestSet?.(setNo);
}

function rop5EffSnapFade(s) {
  const state = rop5EffFadeStateOf(s);
  if (state === ROP5_EFF_FADE.OUT) return null;
  const next = { ...s, alpha: 100, fadeState: ROP5_EFF_FADE.NONE, fadeDir: null, fadeStep: 0, ticksLeft: 0 };
  delete next.prevMotNo;
  delete next.prevAction;
  delete next.prevCutIdx;
  delete next.prevTick;
  delete next.prevAlpha;
  return next;
}

function rop5StepEffFadeValue(s, skip) {
  const state = rop5EffFadeStateOf(s);
  if (state === ROP5_EFF_FADE.NONE) return s;
  if (skip) return rop5EffSnapFade(s);
  const step = Number.isFinite(s.fadeStep) && s.fadeStep > 0
    ? s.fadeStep
    : (Number.isFinite(s.fade) && s.fade > 1 ? rop5EffFadeStepTicks(s.fade) : 100);
  const startTicks = Number.isFinite(s.ticksLeft)
    ? s.ticksLeft
    : (Number.isFinite(s.fade) && s.fade > 1 ? Math.trunc(s.fade) : 1);
  const ticksLeft = Math.max(0, startTicks - 1);
  let alpha = Number.isFinite(s.alpha) ? s.alpha : (state === ROP5_EFF_FADE.OUT ? 100 : 0);
  if (state === ROP5_EFF_FADE.IN) {
    alpha = Math.min(100, alpha + step);
    const settled = ticksLeft <= 0 || alpha >= 100;
    return { ...s, alpha: settled ? 100 : alpha, fadeState: settled ? 0 : 1, fadeDir: settled ? null : 'in', ticksLeft, fadeStep: settled ? 0 : step };
  }
  if (state === ROP5_EFF_FADE.OUT) {
    alpha = Math.max(0, alpha - step);
    if (ticksLeft <= 0 || alpha <= 0) return null;
    return { ...s, alpha, fadeState: 3, fadeDir: 'out', ticksLeft, fadeStep: step };
  }
  let prevAlpha = Number.isFinite(s.prevAlpha) ? s.prevAlpha : 100;
  prevAlpha = Math.max(0, prevAlpha - step);
  alpha = Math.min(100, alpha + step);
  const settled = ticksLeft <= 0 || (prevAlpha <= 0 && alpha >= 100);
  if (!settled) {
    return { ...s, alpha, prevAlpha, fadeState: 2, fadeDir: 'cross', ticksLeft, fadeStep: step };
  }
  const next = { ...s, alpha: 100, prevAlpha: 0, fadeState: 0, fadeDir: null, ticksLeft: 0, fadeStep: 0 };
  delete next.prevMotNo;
  delete next.prevAction;
  delete next.prevCutIdx;
  delete next.prevTick;
  return next;
}

function rop5StepEffCut(s, mount) {
  if (s.done && s.loop === 0) return s;
  const d = mount?.cutData?.(s.setNo, s.motNo) ?? null;
  let { cutIdx, tick, done } = s;
  let pendingFrames = s.pendingFrames ?? 0;
  if (d && Array.isArray(d.cuts) && d.cuts.length > 0) {
    const step = describeRoP5NextCut(d, { ...freshRoP5Anim(s.motNo), cutIdx, tick });
    cutIdx = step.state.cutIdx;
    tick = step.state.tick;
    if (step.wrapped && s.loop === 0) {
      cutIdx = Math.max(0, d.cuts.length - 1);
      done = true;
    }
  } else if (s.loop === 0) {
    // P5-UI-09: a null cutData while the set is still LOADING is a pending
    // frame, not a finished one. The `126002` opening effect sprites (op189
    // 155/5/6) otherwise died on frame 0 and left the warning/logo black.
    // `mount.parsed` is the tri-state cache: undefined = in flight, null =
    // refused/404 (silent skip, @0x192aac).
    const setState = typeof mount?.parsed === 'function' ? mount.parsed(s.setNo) : null;
    if (setState === undefined) pendingFrames += 1;
    if (setState !== undefined || pendingFrames >= 300) done = true;
  }
  return { ...s, cutIdx, tick, done, pendingFrames };
}

function rop5StepEffPrevCut(s, mount) {
  if (rop5EffFadeStateOf(s) !== ROP5_EFF_FADE.CROSS) return s;
  const prevAction = Number.isInteger(s.prevAction)
    ? s.prevAction
    : (Number.isInteger(s.prevMotNo) ? s.prevMotNo : -1);
  if (prevAction < 0) return s;
  const stepped = rop5StepEffCut({
    ...s,
    motNo: prevAction,
    cutIdx: Number.isInteger(s.prevCutIdx) ? s.prevCutIdx : 0,
    tick: Number.isFinite(s.prevTick) ? s.prevTick : 0,
    done: false,
  }, mount);
  return { ...s, prevCutIdx: stepped.cutIdx, prevTick: stepped.tick };
}

export function rop5StepOneEffSlot(s, mount, skip = false) {
  if (!s) return null;
  let next = skip ? s : rop5StepEffPrevCut(s, mount);
  next = rop5StepEffFadeValue(next, skip);
  if (!next) return null;
  if (skip) {
    if (next.loop === 0) {
      const d = mount?.cutData?.(next.setNo, next.motNo) ?? null;
      const last = Array.isArray(d?.cuts) && d.cuts.length > 0 ? d.cuts.length - 1 : (next.cutIdx ?? 0);
      next = { ...next, cutIdx: last, tick: 0, done: true, pendingFrames: 0 };
    }
    return next;
  }
  if (next.done && next.loop === 0) return next;
  return rop5StepEffCut(next, mount);
}

function rop5EffSnapIfMultiCut(s, mount) {
  if (!s) return null;
  const state = rop5EffFadeStateOf(s);
  if (state !== ROP5_EFF_FADE.IN && state !== ROP5_EFF_FADE.CROSS) return s;
  const cuts = rop5EffCutCountOf(mount, s.setNo, s.motNo);
  if (!(cuts > 1)) return s;
  return rop5EffSnapFade(s);
}

export function rop5StepEffState(effState, mount, skip = false) {
  for (let i = 0; i < 3; i += 1) {
    effState.slots[i] = rop5StepOneEffSlot(rop5EffSnapIfMultiCut(effState.slots[i], mount), mount, skip);
  }
  if (Array.isArray(effState.fixSlots)) {
    for (let i = 0; i < effState.fixSlots.length; i += 1) {
      effState.fixSlots[i] = rop5StepOneEffSlot(rop5EffSnapIfMultiCut(effState.fixSlots[i], mount), mount, skip);
    }
  }
}

export function rop5EffDelayReady(effState, mount) {
  if (!mount) return true;
  return effState.slots.every((s) => {
    if (!s) return true;
    const fadingOut = rop5EffFadeStateOf(s) === ROP5_EFF_FADE.OUT || s.fadeDir === 'out';
    if (fadingOut) return false;
    return s.loop !== 0 || s.done === true;
  });
}

export function rop5ClearEffOnDelay(effState, mount) {
  for (let i = 0; i < 3; i += 1) {
    const s = effState.slots[i];
    if (!s) continue;
    if (!mount || rop5EffFadeStateOf(s) === ROP5_EFF_FADE.OUT || s.fadeDir === 'out') effState.slots[i] = null;
  }
}

function rop5EffViewOne(s, stage) {
  const out = [];
  const state = rop5EffFadeStateOf(s);
  const prevMot = Number.isInteger(s.prevMotNo) ? s.prevMotNo : s.prevAction;
  if (state === ROP5_EFF_FADE.CROSS && Number.isInteger(prevMot) && prevMot >= 0) {
    const prev = resolveRoP5EffSprite(s.setNo, prevMot, {
      x: s.x, y: s.y, cutIdx: s.prevCutIdx ?? 0, tick: s.prevTick ?? 0,
      ...(stage ? { stage } : {}),
    });
    out.push({ ...prev, alpha: Number.isFinite(s.prevAlpha) ? s.prevAlpha : 0, ...(stage ? { fixed: true } : {}) });
  }
  const cur = resolveRoP5EffSprite(s.setNo, s.motNo, {
    x: s.x, y: s.y, cutIdx: s.cutIdx, tick: s.tick,
    ...(stage ? { stage } : {}),
  });
  out.push({ ...cur, alpha: s.alpha, ...(stage ? { fixed: true } : {}) });
  return out;
}

export function rop5EffViewSprites(effState) {
  const out = [];
  for (const s of effState.slots) {
    if (s) out.push(...rop5EffViewOne(s, null));
  }
  for (const s of effState.fixSlots ?? []) {
    if (s) out.push(...rop5EffViewOne(s, 'fixedEff'));
  }
  return out;
}

/**
 * P5-UI-09: `cmdArgs` publishes mono text as its RAW pool pointer, while the
 * parser keeps the decoded string on `argv[i].text`. Index the decoded script
 * once (`block:op:pointer` -> text) so `op72..74` keep their actual caption
 * instead of rendering a blank overlay.
 */
export function rop5ScriptTextIndex(decoded) {
  const index = new Map();
  for (const chunk of decoded?.chunks ?? []) {
    for (const block of chunk.blocks ?? []) {
      for (const cmd of block.commands ?? []) {
        if (cmd.op < 72 || cmd.op > 74) continue;
        const arg = cmd.args?.argv?.[0];
        if (typeof arg?.text === 'string' && arg.text.length > 0) {
          index.set(`${block.id}:${cmd.op}:${arg.raw}`, arg.text);
        }
        const arg2 = cmd.op === 74 ? cmd.args?.argv?.[4] : null;
        if (typeof arg2?.text === 'string' && arg2.text.length > 0) {
          index.set(`${block.id}:${cmd.op}:${arg2.raw}`, arg2.text);
          index.set(`${cmd.op}:${arg2.raw}`, arg2.text);
        }
      }
    }
  }
  return index;
}

function rop5MonoSlotTimings(mode, args, second = false) {
  if (second) {
    return {
      inTicks: Math.max(0, args[5] ?? 10),
      holdTicks: Math.max(0, args[6] ?? 40),
      outTicks: Math.max(0, args[7] ?? 10),
    };
  }
  if (mode === 0) {
    return { inTicks: 0, holdTicks: Math.max(0, args[1] ?? 40), outTicks: Math.max(0, args[2] ?? 10) };
  }
  return {
    inTicks: Math.max(0, args[1] ?? 10),
    holdTicks: Math.max(0, args[2] ?? 40),
    outTicks: Math.max(0, args[3] ?? 10),
  };
}

function rop5MonoOnceAlpha(slot, ticks) {
  const inTicks = Math.max(0, Number.isFinite(slot?.inTicks) ? slot.inTicks : 0);
  const holdTicks = Math.max(0, Number.isFinite(slot?.holdTicks) ? slot.holdTicks : 0);
  const outTicks = Math.max(0, Number.isFinite(slot?.outTicks) ? slot.outTicks : 0);
  const total = inTicks + holdTicks + outTicks;
  if (ticks <= 0) return 0;
  if (ticks < inTicks) return Math.round((100 * ticks) / inTicks);
  if (ticks < inTicks + holdTicks) return 100;
  const left = total - ticks;
  return outTicks > 0 ? Math.max(0, Math.round((100 * left) / outTicks)) : 0;
}

function rop5MonoSlotState(slot, ticks, mode) {
  const len = Number.isFinite(slot.visibleCount) ? slot.visibleCount : [...String(slot.text ?? '')].length;
  const total = slot.inTicks + slot.holdTicks + slot.outTicks;
  if (mode === 0) {
    if (ticks <= 0) return { alphaPct: 100, charCount: 0 };
    if (ticks < slot.inTicks) {
      return { alphaPct: 100, charCount: Math.min(len, Math.floor((len * ticks) / slot.inTicks)) };
    }
    if (ticks < slot.inTicks + slot.holdTicks) return { alphaPct: 100, charCount: len };
    const left = total - ticks;
    return {
      alphaPct: slot.outTicks > 0 ? Math.max(0, Math.round((100 * left) / slot.outTicks)) : 0,
      charCount: len,
    };
  }
  const delay = Number.isFinite(slot.startDelay) && slot.startDelay > 0 ? slot.startDelay : 0;
  if (delay > 0) {
    if (ticks < delay) return { alphaPct: 0, charCount: len };
    return { alphaPct: rop5MonoOnceAlpha(slot, ticks - delay), charCount: len };
  }
  return { alphaPct: rop5MonoOnceAlpha(slot, ticks), charCount: len };
}

function rop5MonoSlot(text, timings, ticks, mode, extra = {}) {
  return Object.freeze({
    ...extra,
    text: text ?? '',
    inTicks: timings.inTicks,
    holdTicks: timings.holdTicks,
    outTicks: timings.outTicks,
    totalTicks: timings.inTicks + timings.holdTicks + timings.outTicks,
    ...rop5MonoSlotState({ ...extra, text, ...timings }, ticks, mode),
  });
}

function rop5MonoOptions(opts, defaultFont) {
  if (typeof opts === 'function') {
    return { font: defaultFont, measure: opts, ctx2d: null, viewW: 960, patchPolicy: null };
  }
  if (opts && typeof opts === 'object' && !Array.isArray(opts)) {
    if (typeof opts.family === 'string' || Number.isFinite(opts.size) || Number.isFinite(opts.height)) {
      return { font: opts, measure: null, ctx2d: null, viewW: 960, patchPolicy: null };
    }
    const font = opts.font ?? defaultFont;
    const ctx2d = opts.ctx2d && typeof opts.ctx2d.measureText === 'function' ? opts.ctx2d : null;
    const measure = typeof opts.measure === 'function'
      ? opts.measure
      : (ctx2d ? makeRoP5ByteMeasure(ctx2d, font, null, null) : null);
    return {
      font,
      measure,
      ctx2d,
      viewW: Number.isFinite(opts.viewW) && opts.viewW > 0 ? opts.viewW : 960,
      patchPolicy: opts.patchPolicy ?? null,
    };
  }
  return { font: defaultFont, measure: null, ctx2d: null, viewW: 960, patchPolicy: null };
}

function rop5MonoFallbackMeasure(font) {
  const size = Number.isFinite(font?.size) && font.size > 0 ? font.size : 38;
  return (bytes, pos) => {
    const lead = bytes?.[pos] ?? 0;
    return (lead & 0xe0) === 0xe0 ? size : Math.max(1, Math.round(size * 0.55));
  };
}

function rop5MonoLayout(text, opts, measure) {
  const raw = String(text ?? '');
  const bytes = new TextEncoder().encode(raw);
  try {
    return { bytes, layout: layoutRoP5Dialogue(bytes, { maxWidth: Math.max(1, opts.viewW), measure, patchPolicy: opts.patchPolicy }) };
  } catch {
    const fallback = Math.max(1, [...raw].filter((ch) => ch.charCodeAt(0) >= 0x20).length * (opts.font?.size ?? 38));
    return { bytes, layout: { lines: [{ start: 0, end: bytes.length, width: fallback }], endFill: 0, endOutline: 0 } };
  }
}

function rop5MonoGlyphCums(bytes, layout, measure, patchPolicy) {
  const out = [];
  for (const line of layout?.lines ?? []) {
    const plain = stripRoP5Line(bytes, line.start, line.end, { patchPolicy });
    const cums = [];
    let acc = 0;
    let p = 0;
    while (p < plain.length) {
      const len = (plain[p] & 0xe0) === 0xe0 ? 3 : 1;
      const step = Math.min(len, plain.length - p);
      const w = Number(measure(plain, p, step));
      acc += Number.isFinite(w) ? w : 0;
      cums.push(acc);
      p += step;
    }
    out.push(cums);
  }
  return out;
}

function rop5MonoVisibleCount(text, opts, measure) {
  const laid = rop5MonoLayout(text, opts, measure);
  const cums = rop5MonoGlyphCums(laid.bytes, laid.layout, measure, opts.patchPolicy);
  let count = 0;
  for (const line of cums) count += line.length;
  return { laid, cums, count };
}

function rop5MonoCloneTw(tw) {
  if (!tw) return null;
  return { ...tw, widths: [...(tw.widths ?? [])], xs: [...(tw.xs ?? [])] };
}

function rop5MonoTypingTicks(tw) {
  if (!tw) return 0;
  const probe = rop5MonoCloneTw(tw);
  let ticks = 0;
  while (!isRoP5TypingEnd(probe) && ticks < 100000) {
    tickRoP5Typewriter(probe);
    ticks += 1;
  }
  return ticks;
}

function rop5MonoClipsOf(tw) {
  const widths = tw?.widths ?? [];
  return widths.map((_, i) => typewriterLineClip(tw, i));
}

function rop5MonoCharCount(cums, clips) {
  let count = 0;
  for (let lineIdx = 0; lineIdx < cums.length; lineIdx += 1) {
    const clip = clips[lineIdx] ?? 0;
    if (clip <= 0) continue;
    for (const cum of cums[lineIdx]) {
      if (cum <= clip + 0.001) count += 1;
      else break;
    }
  }
  return count;
}

function rop5MonoOrderSlot(text, args, opts, measure) {
  const holdTicks = Math.max(0, args[1] ?? 40);
  const outTicks = Math.max(0, args[2] ?? 10);
  const visible = rop5MonoVisibleCount(text, opts, measure);
  const tw = createRoP5Typewriter({
    widths: visible.laid.layout.lines.map((ln) => ln.width),
    xs: visible.laid.layout.lines.map(() => 0),
    mode: 1,
    step: 10,
  });
  const inTicks = rop5MonoTypingTicks(tw);
  const totalTicks = inTicks + holdTicks + outTicks;
  const clips = rop5MonoClipsOf(tw);
  const phase = inTicks > 0 ? 'typing' : (holdTicks > 0 ? 'hold' : 'out');
  return Object.freeze({
    text: text ?? '',
    font: opts.font,
    tw,
    typewriter: tw,
    widths: tw.widths,
    xs: tw.xs,
    glyphCums: visible.cums,
    visibleCount: visible.count,
    clips,
    clip: clips[tw.current] ?? 0,
    revealed: tw.revealed,
    typingEnd: inTicks === 0,
    phase,
    inTicks,
    holdTicks,
    outTicks,
    totalTicks: Math.max(1, totalTicks),
    alphaPct: 100,
    charCount: 0,
  });
}

function rop5MonoSecondText(event, textIndex, args) {
  const byBlock = textIndex?.get(`${event?.block}:${event?.op}:${args[4]}`);
  const byRef = textIndex?.get(`${event?.op}:${args[4]}`);
  if (typeof byBlock === 'string') return byBlock;
  if (typeof byRef === 'string') return byRef;
  return typeof event?.text2 === 'string' ? event.text2 : '';
}

/**
 * `ProcMonoFade @0x13f198` visual state: op72 OrderFade reveals the caption
 * char-by-char over args[1] frames (then fades out over args[2]); op73
 * OnceFade fades the whole caption in/hold/out (args[1..3]); op74
 * OnceFade2 runs TWO mono slots concurrently (slot 1 = args[4..7]), so the
 * park total is the longer slot, never their sum.
 */
function rop5MonoBuildSlots(mode, event, text, args, textIndex, options) {
  const measure = options.measure ?? rop5MonoFallbackMeasure(options.font);
  if (mode === 0) {
    const slot = rop5MonoOrderSlot(text, args, options, measure);
    return {
      slots: [slot],
      timings: { inTicks: slot.inTicks, holdTicks: slot.holdTicks, outTicks: slot.outTicks },
    };
  }
  const timings = rop5MonoSlotTimings(mode, args, false);
  const visible = rop5MonoVisibleCount(text, options, measure);
  const slots = [rop5MonoSlot(text, timings, 0, mode, { font: options.font, visibleCount: visible.count })];
  if (mode === 2) {
    const text2 = rop5MonoSecondText(event, textIndex, args);
    const visible2 = rop5MonoVisibleCount(text2, options, measure);
    const startDelay = slots[0].inTicks;
    slots.push(rop5MonoSlot(text2, rop5MonoSlotTimings(mode, args, true), 0, mode, {
      font: options.font, visibleCount: visible2.count, startDelay,
    }));
  }
  return { slots, timings };
}

function rop5MonoOptionalSlot(slots) {
  return slots.length > 1 ? slots[1] : null;
}

function rop5MonoFirstFields(first) {
  const tw = first?.tw ?? null;
  return {
    tw,
    typewriter: tw,
    widths: first?.widths ?? null,
    xs: first?.xs ?? null,
    clips: first?.clips ?? null,
    clip: first?.clip ?? 0,
    revealed: first?.revealed ?? 0,
    typingEnd: first?.typingEnd ?? false,
    phase: first?.phase ?? null,
  };
}

function rop5MonoModelRecord(event, mode, text, args, built, options) {
  const slots = built.slots;
  const frozenSlots = Object.freeze(slots);
  const totalTicks = Math.max(1, ...slots.map((s) => (Number.isFinite(s.startDelay) ? s.startDelay : 0) + s.totalTicks));
  const first = slots[0];
  const second = rop5MonoOptionalSlot(slots);
  return {
    active: true,
    mode,
    op: event?.op ?? 72,
    block: event?.block ?? null,
    text,
    text2: second?.text ?? null,
    secondText: second?.text ?? null,
    second,
    phase2: second,
    slots: frozenSlots,
    phases: frozenSlots,
    font: options.font,
    args: Object.freeze([...args]),
    inTicks: built.timings.inTicks,
    holdTicks: built.timings.holdTicks,
    outTicks: built.timings.outTicks,
    ticks: 0,
    totalTicks,
    ticksLeft: totalTicks,
    alphaPct: first.alphaPct,
    charCount: first.charCount,
    ...rop5MonoFirstFields(first),
  };
}

export function rop5MonoFadeModel(event, textIndex = null, opts = null) {
  const args = Array.isArray(event?.args) ? event.args : [];
  const mode = Number.isInteger(event?.mode) ? event.mode : Math.max(0, (event?.op ?? 72) - 72);
  const text = textIndex?.get(`${event?.block}:${event?.op}:${args[0]}`)
    ?? (typeof event?.text === 'string' ? event.text : '');
  const options = rop5MonoOptions(opts, ROP5_PLAY_FONTS.slot0.big);
  const built = rop5MonoBuildSlots(mode, event, text, args, textIndex, options);
  return Object.freeze(rop5MonoModelRecord(event, mode, text, args, built, options));
}

function rop5MonoOrderPhase(mono, slot, ticks, typingEnd) {
  const typingTicks = slot.inTicks ?? mono.inTicks ?? 0;
  const holdTicks = slot.holdTicks ?? mono.holdTicks ?? 0;
  const outTicks = slot.outTicks ?? mono.outTicks ?? 0;
  if (ticks >= typingTicks + holdTicks) {
    const left = mono.totalTicks - ticks;
    const alphaPct = outTicks > 0 ? Math.max(0, Math.min(100, Math.round((100 * left) / outTicks))) : 0;
    return { phase: 'out', alphaPct };
  }
  return { phase: (ticks >= typingTicks || typingEnd) ? 'hold' : 'typing', alphaPct: 100 };
}

function rop5MonoOrderNextSlot(slot, tw, clips, info, charCount) {
  const clip = tw ? (clips[tw.current] ?? 0) : 0;
  return Object.freeze({
    ...slot,
    tw,
    typewriter: tw,
    widths: tw?.widths ?? [],
    xs: tw?.xs ?? [],
    clips,
    clip,
    revealed: tw?.revealed ?? 0,
    typingEnd: info.typingEnd,
    phase: info.phase,
    alphaPct: info.alphaPct,
    charCount,
  });
}

function rop5StepMonoOrderFade(mono, ticks) {
  const slot = mono.slots?.[0] ?? {};
  const tw = rop5MonoCloneTw(slot.tw ?? mono.tw);
  if (tw && !isRoP5TypingEnd(tw)) tickRoP5Typewriter(tw);
  const clips = rop5MonoClipsOf(tw);
  const typingEnd = !tw || isRoP5TypingEnd(tw);
  const phaseInfo = rop5MonoOrderPhase(mono, slot, ticks, typingEnd);
  const charCount = phaseInfo.phase === 'out'
    ? (slot.visibleCount ?? 0)
    : rop5MonoCharCount(slot.glyphCums ?? [], clips);
  const info = { typingEnd, phase: phaseInfo.phase, alphaPct: phaseInfo.alphaPct };
  const nextSlot = rop5MonoOrderNextSlot(slot, tw, clips, info, charCount);
  const slots = Object.freeze([nextSlot]);
  return Object.freeze({
    ...mono,
    ...rop5MonoOrderNextSlot({}, tw, clips, info, charCount),
    ticks,
    ticksLeft: mono.totalTicks - ticks,
    slots,
    phases: slots,
    second: null,
    phase2: null,
  });
}

/** One drawn frame of the mono fade; null when the motion has ended. */
export function rop5StepMonoFade(mono) {
  if (!mono?.active) return null;
  const ticks = mono.ticks + 1;
  if (ticks >= mono.totalTicks) return null;
  if (mono.mode === 0) return rop5StepMonoOrderFade(mono, ticks);
  const slots = Object.freeze((mono.slots ?? []).map((s) => rop5MonoSlot(
    s.text, s, ticks, mono.mode, s,
  )));
  return Object.freeze({
    ...mono,
    ticks,
    ticksLeft: mono.totalTicks - ticks,
    slots,
    phases: slots,
    second: slots[1] ?? null,
    phase2: slots[1] ?? null,
    alphaPct: slots[0]?.alphaPct ?? mono.alphaPct,
    charCount: slots[0]?.charCount ?? mono.charCount,
  });
}

function rop5GoalText(tables, idx) {
  const sheet = tables?.sheets?.SET_08;
  if (!sheet || !Number.isInteger(idx) || idx < 0 || idx >= sheet.count) return '';
  try {
    const rowOff = idx * sheet.stride;
    const off = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength).getUint32(rowOff, true);
    return getRoP5Text(tables, 'pool', off);
  } catch {
    // expected: an out-of-range SET_08 pool row stays blank (silent row skip)
    return '';
  }
}

/** SET_08 goal banner (`ShowAllLastSmallGoal @0x11a4d8` / op235/236/238). */
export function rop5GoalBannerModel(tables, opts = {}) {
  const idx = Number.isInteger(opts.idx) ? opts.idx : -1;
  const text = rop5GoalText(tables, idx);
  if (!text) return null;
  const kind = opts.kind === 'big' ? 'big' : 'goal';
  const duration = kind === 'big' ? Math.max(30, Math.min(180, opts.startShown ?? 90)) : 72;
  return Object.freeze({
    kind,
    idx,
    text,
    ticks: 0,
    duration,
    ticksLeft: duration,
    alphaPct: 100,
  });
}

export function rop5StepGoalBanner(banner) {
  if (!banner) return null;
  const ticks = banner.ticks + 1;
  if (ticks >= banner.duration) return null;
  const left = banner.duration - ticks;
  return Object.freeze({
    ...banner,
    ticks,
    ticksLeft: left,
    alphaPct: Math.max(0, Math.min(100, Math.round((100 * Math.min(left, 12)) / 12))),
  });
}

/** `ShowPrintWindow @0x1472cc` publish shape (P5-UI-09): the box stays visible. */
export function rop5PrintBoxModel(show, surface = null) {
  if (!show) return null;
  const form = 'S';
  const box = printTextBox(form, rop5IsSmallUi(surface) ? 'small' : 'big');
  return Object.freeze({
    show: true,
    form,
    box: Object.freeze({ ...box }),
    ticks: 0,
  });
}

export function rop5StepPrintBox(printBox) {
  return printBox ? Object.freeze({ ...printBox, ticks: printBox.ticks + 1 }) : null;
}

/**
 * op90/91 camera focus receipt (the field surface owns the actual pan).
 * `focus` (when a mounted field resolved the op90 target to an object
 * centre) rides along so the published state names the pan destination.
 */
export function rop5CameraVisualState(event, surfaceKind = 'unmounted', focus = null) {
  return Object.freeze({
    op: event?.op ?? 90,
    args: Object.freeze([...(Array.isArray(event?.args) ? event.args : [])]),
    surface: surfaceKind,
    withheld: false,
    on: event?.on !== false,
    target: Number.isFinite(event?.target) ? event.target : null,
    focus: focus ? Object.freeze({ ...focus }) : null,
  });
}

/**
 * Decode an op89/90/91 camera event against a mounted field view: op90's
 * resolved u16 target (fallback raw `args[0]`) addresses a field object by
 * uid (index fallback, `roP5FieldObjectIndex`); the focus point is that
 * object's centre in FIELD coords. op91 (focus off) and unresolvable
 * targets return null — the caller keeps/publishes the receipt only.
 */
export function rop5CameraFocusPoint(view, event) {
  if (!view || !event || event.on === false) return null;
  const raw = Number.isFinite(event.target)
    ? event.target
    : (Array.isArray(event.args) ? event.args[0] : null);
  if (!Number.isFinite(raw)) return null;
  const index = roP5FieldObjectIndex(view, raw);
  if (index < 0) return null;
  const o = view.objects[index];
  if (!o || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return null;
  return Object.freeze({
    uid: o.uid ?? null,
    index,
    tx: Math.round(o.x + (o.w ?? 0) / 2),
    ty: Math.round(o.y + (o.h ?? 0) / 2),
  });
}

/** Pointer-drag pan: a press that travels at least this far (px, Euclidean
 *  from the press point) is a camera drag, not a tap (P5-G01). */
export const ROP5_FIELD_DRAG_THRESHOLD_PX = 6;

/**
 * Pure drag-pan step for one pointer move (P5-G01): given the press record
 * `{x,y,camX,camY,moved}` and the current point, returns the updated record
 * plus the next camera origin. Below the threshold the camera does not move
 * and `moved` stays false (the release still inspects the field); at/above
 * it `moved` latches true and the camera follows `cam - delta`, clamped to
 * the field/viewport by the caller-supplied bounds. No view mutation.
 */
export function rop5FieldDragStep(drag, x, y, bounds) {
  if (!drag || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const dx = x - drag.x;
  const dy = y - drag.y;
  const moved = drag.moved === true || Math.hypot(dx, dy) >= ROP5_FIELD_DRAG_THRESHOLD_PX;
  const maxX = Math.max(0, (bounds?.fieldW ?? 0) - (bounds?.viewW ?? 0));
  const maxY = Math.max(0, (bounds?.fieldH ?? 0) - (bounds?.viewH ?? 0));
  const camX = moved ? Math.max(0, Math.min(maxX, drag.camX - dx)) : drag.camX;
  const camY = moved ? Math.max(0, Math.min(maxY, drag.camY - dy)) : drag.camY;
  return Object.freeze({
    drag: Object.freeze({ ...drag, moved }),
    camX: Math.round(camX),
    camY: Math.round(camY),
    moved,
  });
}

const ROP5_MAPNAME_DATA_IDX = Object.freeze([[1, 4], [0, 3], [2, 5]]);
const ROP5_MAPNAME_FALLBACK_TICKS = Object.freeze([16, 43, 10]);
const ROP5_MAPNAME_HOLD_TICKS = 43;

function rop5MapNameCutTicks(data) {
  const cuts = data?.cuts;
  if (!Array.isArray(cuts) || cuts.length === 0) return 0;
  let total = 0;
  for (const cut of cuts) total += Math.max(0, Number.isFinite(cut?.duration) ? cut.duration : 0) + 1;
  return total;
}

function rop5MapNameDurations(mount) {
  const out = [];
  for (let state = 0; state < 3; state += 1) {
    if (state === 1) {
      out.push(ROP5_MAPNAME_HOLD_TICKS);
      continue;
    }
    let ticks = 0;
    for (const dataIdx of ROP5_MAPNAME_DATA_IDX[state]) {
      const d = mount?.cutData?.(70, dataIdx);
      const t = rop5MapNameCutTicks(d);
      if (t > ticks) ticks = t;
    }
    out.push(ticks > 0 ? ticks : ROP5_MAPNAME_FALLBACK_TICKS[state]);
  }
  return Object.freeze(out);
}

export function rop5CreateMapName(tables, mapNo, opts = null) {
  const sh = tables?.sheets?.SET_07;
  if (!sh || !Number.isInteger(mapNo) || mapNo < 0 || mapNo >= sh.count) return null;
  const view = new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength);
  const base = mapNo * sh.stride;
  let name = '';
  let subName = '';
  try { name = getRoP5Text(tables, 'pool', view.getUint32(base, true)); } catch { /* expected: blank MapName name stays blank */ name = ''; }
  try { subName = getRoP5Text(tables, 'pool', view.getUint32(base + 4, true)); } catch { /* expected: blank MapName subName stays blank */ subName = ''; }
  if (!name && !subName) return null;
  const mount = opts && typeof opts.cutData === 'function' ? opts : (opts?.mount ?? null);
  return {
    active: true,
    name,
    subName,
    state: 0,
    counter: 0,
    alpha: 0,
    tick: 0,
    setNo: 70,
    durations: mount ? rop5MapNameDurations(mount) : null,
  };
}

function rop5MapNameOpts(mountOrOpts, opts) {
  if (mountOrOpts && typeof mountOrOpts.cutData === 'function') {
    return { mount: mountOrOpts, skip: opts?.skip === true || opts === true };
  }
  const mount = mountOrOpts?.mount ?? opts?.mount ?? null;
  const skip = opts?.skip === true || mountOrOpts?.skip === true || mountOrOpts === true || opts === true;
  return { mount, skip };
}

function rop5MapNameDurationsFor(mn, mount) {
  if (Array.isArray(mn.durations) && mn.durations.length === 3) return mn.durations;
  return mount ? rop5MapNameDurations(mount) : ROP5_MAPNAME_FALLBACK_TICKS;
}

function rop5MapNameNext(mn, durations) {
  let state = Number.isInteger(mn.state) ? mn.state : 0;
  let counter = (Number.isFinite(mn.counter) ? mn.counter : 0) + 1;
  const tick = (Number.isFinite(mn.tick) ? mn.tick : 0) + 1;
  if (state === 0 && counter >= durations[0]) {
    state = 1;
    counter = 0;
  } else if (state === 1 && counter >= durations[1]) {
    state = 2;
    counter = 0;
  } else if (state === 2 && counter >= durations[2]) {
    return null;
  }
  return { state, counter, tick };
}

function rop5MapNameAlpha(state, counter) {
  if (state === 0) return Math.min(100, Math.max(20, (counter + 1) * 10));
  if (state === 1) return 100;
  return Math.max(0, 100 - counter * 10);
}

export function rop5StepMapName(mn, mountOrOpts = null, opts = null) {
  if (!mn || !mn.active) return null;
  const cfg = rop5MapNameOpts(mountOrOpts, opts);
  if (cfg.skip) return null;
  const durations = rop5MapNameDurationsFor(mn, cfg.mount);
  const next = rop5MapNameNext(mn, durations);
  if (!next) return null;
  const alpha = rop5MapNameAlpha(next.state, next.counter);
  return { ...mn, state: next.state, counter: next.counter, tick: next.tick, alpha, durations };
}

export function rop5DismissMapName(mn, reason = null) {
  if (!mn) return null;
  return {
    ...mn,
    active: false,
    dismissed: true,
    state: 2,
    reason: reason ?? 'dismiss',
  };
}

function rop5ScreenFxFadeEvent(entry, a) {
  const enable = Number(a[0] ?? 0) === 1;
  const total = Math.max(1, Number.isFinite(a[1]) ? Math.floor(a[1]) : 1);
  if (enable) return { state: 'in', tick: 0, total, alpha: 0 };
  if (!entry) return null;
  return {
    ...entry,
    state: 'out',
    tick: 0,
    total,
    alpha: Number.isFinite(entry.alpha) ? Math.max(0, Math.min(1, entry.alpha)) : 1,
  };
}

function rop5ScreenFxFadeStep(entry, delayedHold = false) {
  if (!entry) return null;
  const total = Math.max(1, Number.isFinite(entry.total) ? entry.total : 1);
  const tick0 = Number.isFinite(entry.tick) ? entry.tick : 0;
  // Flashback transitions one draw after reaching full val: its Draw
  // checks `counter*255/total > 254` at draw start (@0x11ea92), while
  // Negative transitions in its alpha-update tail the same draw its
  // alpha reaches 100 (@0x11ed06). `delayedHold` models that extra draw
  // (the in-leg paints full alpha for one frame before ChangeState(2)).
  const done = (tick) => (delayedHold ? tick > total : tick >= total);
  if (entry.state === 'in') {
    const tick = tick0 + 1;
    if (done(tick)) return { ...entry, state: 'hold', tick: total, total, alpha: 1 };
    return { ...entry, state: 'in', tick: Math.min(total, tick), total, alpha: Math.min(1, tick / total) };
  }
  if (entry.state === 'out') {
    const tick = tick0 + 1;
    if (done(tick)) return null;
    return { ...entry, state: 'out', tick, total, alpha: Math.max(0, 1 - tick / total) };
  }
  return { ...entry, state: 'hold', tick: tick0 + 1, total, alpha: 1 };
}

function rop5ScreenFxFocusEvent(a) {
  return {
    fixed: false,
    mode: 'timed',
    size: a[0] ?? 0,
    lineType: a[1] ?? 0,
    remaining: Math.max(1, a[2] ?? 1),
    cutIdx: 0,
    tick: 0,
  };
}

function rop5ScreenFxFixedFocusEvent(a) {
  if (a[0] !== 1) return null;
  return { fixed: true, mode: 'fixed', size: a[1] ?? 0, lineType: a[2] ?? 0, cutIdx: 0, tick: 0 };
}

function rop5ScreenFxOldFilmEvent(prev, a) {
  if (Number(a[0] ?? 0) === 1) {
    return { active: true, state: 'in', cutIdx: 0, tick: 0 };
  }
  if (!prev || prev.active === false) return null;
  return { ...prev, active: true, state: 'out', cutIdx: 0, tick: 0 };
}

// Frame bars (`GameScreenEffect_Frame` @0x11ed40 ctor / @0x11ed74 Draw):
// target height is the ctor arg 0x3c (60) and the default speed factor
// at +0xc is the literal float 3.0, so the in-leg reaches full height
// after 20 draws (ChangeState(2) on the draw whose counter*3 >= 60).
// `ChangeState` @0x11ed6c resets the +8 counter, which the entry mirrors
// as `tick` (`h` stays the painted height the scene painter reads).
const ROP5_FRAME_TARGET_H = 60;
const ROP5_FRAME_SPEED = 3;

function rop5ScreenFxFrameEvent(prev, a) {
  const alpha = Number.isFinite(prev?.alpha) ? prev.alpha : 100;
  if (Number(a[0] ?? 0) === 1) {
    return { active: true, state: 'in', tick: 0, h: 0, alpha: 100 };
  }
  // EnableFrame(0) creates the effect when absent and enters the out
  // leg (ChangeState(1) @0x11ed6c): counter reset, first out draw
  // paints the full target height, then it closes by ROP5_FRAME_SPEED.
  return { active: true, state: 'out', tick: 0, h: ROP5_FRAME_TARGET_H, alpha };
}

const ROP5_SCREENFX_SPECS = Object.freeze({
  EnableFocusLine: (a) => ['focusLine', rop5ScreenFxFocusEvent(a)],
  EnableFixedFocusLine: (a) => ['focusLine', rop5ScreenFxFixedFocusEvent(a)],
  EnableFixedHorizontalFocusLine: (a) => ['focusLine', a[0] === 1 ? { fixed: true, mode: 'fixed', horizontal: true, cutIdx: 0, tick: 0 } : null],
  EnableFlashback: (a, e) => ['flashback', rop5ScreenFxFadeEvent(e?.flashback ?? null, a)],
  EnableOldFilm: (a, e) => ['oldFilm', rop5ScreenFxOldFilmEvent(e?.oldFilm ?? null, a)],
  EnableFrame: (a, e) => ['frame', rop5ScreenFxFrameEvent(e?.frame ?? null, a)],
  EnableBlur: (a) => ['blur', a[0] === 1 ? { active: true, alpha: 100 } : null],
  EnableNegative: (a, e) => ['negative', rop5ScreenFxFadeEvent(e?.negative ?? null, a)],
  EnableGray: (a) => ['gray', a[0] === 1 ? { active: true, alpha: 100 } : null],
  SetInitRGB: (a) => ['initRgb', Object.freeze([a[0] ?? 0, a[1] ?? 0, a[2] ?? 0])],
  SetFireEffectEnable: (_a, e) => ['fire', e.enabled === true ? { active: true, cutIdx: 0, tick: 0 } : null],
  SetVignettingEffectEnable: (_a, e) => ['vignette', e.enabled === true ? { active: true, cutIdx: 0, tick: 0 } : null],
  // Mgr `Enable*Activated` leaves go straight to ChangeState(2) (hold):
  // frame full height, oldFilm loop data, fades at full alpha. Their
  // tick/total are pinned at completion so painters read full strength.
  EnableFrameActivated: () => ['frame', { active: true, state: 'hold', tick: 0, h: ROP5_FRAME_TARGET_H, alpha: 100 }],
  EnableOldFilmActivated: () => ['oldFilm', { active: true, state: 'hold', cutIdx: 0, tick: 0 }],
  EnableNegativeActivated: () => ['negative', { state: 'hold', tick: 1, total: 1, alpha: 1 }],
  EnableFlashbackActivated: () => ['flashback', { state: 'hold', tick: 1, total: 1, alpha: 1 }],
});

// Native `GameScreenEffect_*::ChangeState` observers record only these
// four layers (guest §screenfx_state). Web entry states map to the
// native codes: in=0 (enter), out=1 (close), hold=2 (active), and a
// removed entry=-1 (released). Emission walks MgrDraw slot order
// (flashback type1, negative type3, frame type4, oldFilm type5) so a
// same-draw multi-transition matches the engine's draw sequence.
const ROP5_SCREENFX_STATE_NAMES = Object.freeze({
  flashback: 'flashback', negative: 'negative', frame: 'frame', oldFilm: 'oldfilm',
});
const ROP5_SCREENFX_STATE_ORDER = Object.freeze(['flashback', 'negative', 'frame', 'oldFilm']);

function rop5ScreenFxStateCode(entry) {
  if (!entry) return -1;
  // External entries may carry the native code directly.
  if (Number.isFinite(entry.stateCode)) return entry.stateCode;
  const state = String(entry.state ?? entry.phase ?? '').toLowerCase();
  if (state === 'in' || state === 'appear' || state === 'show') return 0;
  if (state === 'out' || state === 'close' || state === 'hide') return 1;
  if (state === 'hold') return 2;
  return null;
}

function rop5ScreenFxRecordChange(nextSfx, key, code, onStateChange) {
  const name = ROP5_SCREENFX_STATE_NAMES[key];
  if (!name || code === null || code === undefined) return nextSfx;
  const entry = Object.freeze(['screenfx_state', name, code]);
  const prev = Array.isArray(nextSfx.stateChanges) ? nextSfx.stateChanges : [];
  const withChange = { ...nextSfx, stateChanges: [...prev, entry] };
  if (typeof onStateChange === 'function') {
    try { onStateChange(name, code); } catch { /* expected: recorder seam never breaks the frame pump */ }
  }
  return withChange;
}

function rop5ScreenFxApplyCode(name, a) {
  if (typeof name !== 'string') return null;
  if (name.endsWith('Activated')) return 2;
  if (!name.startsWith('Enable')) return null;
  return Number(a?.[0] ?? 0) === 1 ? 0 : 1;
}

export function rop5CreateScreenFx() {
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
    initRgb: Object.freeze([0, 0, 0]),
    // Recorded `screenfx_state` transitions (frozen
    // `['screenfx_state', name, code]` triples), appended immutably by
    // apply/step. Callers without a recorder simply carry the list;
    // `rop5DrainScreenFxStateChanges` consumes it for event traces.
    stateChanges: [],
  };
}

/**
 * Drain the recorded screenfx state changes: returns the frozen change
 * list plus a fresh sfx with the list cleared (the input is untouched).
 */
export function rop5DrainScreenFxStateChanges(sfx) {
  const cur = sfx ?? rop5CreateScreenFx();
  const changes = Array.isArray(cur.stateChanges) ? cur.stateChanges : [];
  return Object.freeze({
    sfx: { ...cur, stateChanges: [] },
    changes: Object.freeze([...changes]),
  });
}

export function rop5ApplyScreenFxEvent(sfx, e, opts = null) {
  const cur = sfx ?? rop5CreateScreenFx();
  const a = Array.isArray(e?.args) ? e.args : [];
  if (e?.k === 'focusline') {
    return { ...cur, focusLine: rop5ScreenFxFocusEvent(a) };
  }
  const fn = ROP5_SCREENFX_SPECS[e?.name];
  if (!fn) return cur;
  const [key, val] = fn(a, {
    ...e, flashback: cur.flashback, negative: cur.negative,
    oldFilm: cur.oldFilm, frame: cur.frame,
  });
  const onStateChange = opts?.onStateChange ?? e?.onStateChange ?? null;
  const code = rop5ScreenFxApplyCode(e?.name, a);
  return rop5ScreenFxRecordChange({ ...cur, [key]: val }, key, code, onStateChange);
}

const ROP5_FOCUS_LINE_SPRITES = Object.freeze([
  [209, 0], [212, 0], [209, 1],
  [210, 0], [213, 0], [210, 1],
  [211, 0], [214, 0], [211, 1],
]);

function rop5FocusLineSpec(fl) {
  if (!fl) return null;
  if (fl.horizontal === true) return [276, 0];
  const size = Math.max(0, Math.min(2, (fl.size ?? 0) | 0));
  const lineType = Math.max(0, Math.min(2, (fl.lineType ?? fl.type ?? 0) | 0));
  return ROP5_FOCUS_LINE_SPRITES[size * 3 + lineType] ?? [209, 0];
}

function rop5FocusLineCutCount(fl, mount) {
  if (Number.isInteger(fl?.cutCount) && fl.cutCount > 0) return fl.cutCount;
  const spec = rop5FocusLineSpec(fl);
  if (!spec) return 1;
  const data = typeof mount?.cutData === 'function' ? mount.cutData(spec[0], spec[1]) : null;
  const cuts = Array.isArray(data?.cuts) ? data.cuts.length : 0;
  return cuts > 0 ? cuts : 3;
}

function rop5StepFocusLine(fl, skip, mount = null) {
  if (!fl || skip) return null;
  const cutCount = rop5FocusLineCutCount(fl, mount);
  const tick = (Number.isFinite(fl.tick) ? fl.tick : 0) + 1;
  const cutIdx = ((Number.isFinite(fl.cutIdx) ? fl.cutIdx : 0) + 1) % Math.max(1, cutCount);
  const timed = fl.mode === 'timed' || (fl.fixed !== true && fl.mode !== 'fixed');
  if (!timed) return { ...fl, tick, cutIdx };
  const remaining = Math.max(0, (Number.isFinite(fl.remaining) ? fl.remaining : 1) - 1);
  if (remaining <= 0) return null;
  return { ...fl, tick, cutIdx, remaining };
}

function rop5ScreenFxCutData(mount, setNo, dataIdx, count) {
  const direct = typeof mount?.cutData === 'function' ? mount.cutData(setNo, dataIdx) : null;
  if (direct && Array.isArray(direct.cuts) && direct.cuts.length > 0) {
    const cutCount = Number.isInteger(direct.cutCount) && direct.cutCount > 0
      ? direct.cutCount : direct.cuts.length;
    return direct.cutCount === cutCount ? direct : { ...direct, cutCount };
  }
  const n = Math.max(1, count);
  return { cuts: Array.from({ length: n }, () => ({ duration: 0 })), cutCount: n };
}

function rop5StepLoopCut(entry, mount, setNo, dataIdx, count) {
  const data = rop5ScreenFxCutData(mount, setNo, dataIdx, count);
  const start = freshRoP5Anim(dataIdx);
  start.cutIdx = Number.isFinite(entry.cutIdx) ? Math.max(0, entry.cutIdx) : 0;
  start.tick = Number.isFinite(entry.tick) ? Math.max(0, entry.tick) : 0;
  const step = describeRoP5NextCut(data, start);
  return { cutIdx: step.state.cutIdx, tick: step.state.tick, wrapped: step.wrapped === true };
}

function rop5StepOldFilm(entry, mount) {
  if (!entry || entry.active === false) return null;
  const state = String(entry.state ?? entry.phase ?? 'hold').toLowerCase();
  const dataIdx = state === 'in' || state === 'appear' || state === 'show'
    ? 1 : (state === 'out' || state === 'close' || state === 'hide' ? 2 : 0);
  const count = dataIdx === 1 ? 9 : (dataIdx === 2 ? 10 : 16);
  const step = rop5StepLoopCut(entry, mount, 200, dataIdx, count);
  if (!step.wrapped) {
    const nextState = dataIdx === 1 ? 'in' : (dataIdx === 2 ? 'out' : 'hold');
    return { ...entry, active: true, state: nextState, cutIdx: step.cutIdx, tick: step.tick };
  }
  if (dataIdx === 2) return null;
  return { ...entry, active: true, state: 'hold', cutIdx: 0, tick: 0 };
}

function rop5StepLoopSpriteFx(entry, mount, setNo, dataIdx, count) {
  if (!entry || entry.active === false) return null;
  const step = rop5StepLoopCut(entry, mount, setNo, dataIdx, count);
  return { ...entry, active: true, cutIdx: step.cutIdx, tick: step.tick };
}

function rop5StepFrameFx(entry) {
  if (!entry || entry.active === false) return null;
  const state = String(entry.state ?? entry.phase ?? '').toLowerCase();
  const alpha = Number.isFinite(entry.alpha) ? entry.alpha : 100;
  const tick0 = Number.isFinite(entry.tick) ? Math.max(0, entry.tick) : null;
  const h0 = Number.isFinite(entry.h) ? entry.h : (state === 'out' ? ROP5_FRAME_TARGET_H : 0);
  if (state === 'out' || state === 'close' || state === 'hide') {
    if (tick0 === null) {
      const h = h0 - ROP5_FRAME_SPEED;
      return h <= 0 ? null : { ...entry, active: true, state: 'out', h, alpha };
    }
    const tick = tick0 + 1;
    const h = ROP5_FRAME_TARGET_H - tick * ROP5_FRAME_SPEED;
    return h <= 0 ? null : { ...entry, active: true, state: 'out', tick, h, alpha };
  }
  if (state === 'hold') {
    return {
      ...entry, active: true, state: 'hold',
      tick: tick0 === null ? 1 : tick0 + 1, h: ROP5_FRAME_TARGET_H, alpha,
    };
  }
  if (tick0 === null) {
    const h = Math.min(ROP5_FRAME_TARGET_H, h0 + ROP5_FRAME_SPEED);
    return { ...entry, active: true, state: h >= ROP5_FRAME_TARGET_H ? 'hold' : 'in', h, alpha };
  }
  const tick = tick0 + 1;
  const h = tick * ROP5_FRAME_SPEED;
  if (h >= ROP5_FRAME_TARGET_H) {
    return { ...entry, active: true, state: 'hold', tick, h: ROP5_FRAME_TARGET_H, alpha };
  }
  return { ...entry, active: true, state: 'in', tick, h, alpha };
}

function rop5ScreenFxEmitTransitions(sfx, next, onStateChange) {
  let out = next;
  for (const key of ROP5_SCREENFX_STATE_ORDER) {
    if (!sfx[key]) continue;
    const before = rop5ScreenFxStateCode(sfx[key]);
    const after = rop5ScreenFxStateCode(out[key] ?? null);
    if (before === null || after === null || before === after) continue;
    out = rop5ScreenFxRecordChange(out, key, after, onStateChange);
  }
  return out;
}

/** @param {boolean | {skip?: boolean, mount?: any, onStateChange?: (name: string, state: number) => void}} skipOrOpts */
export function rop5StepScreenFx(sfx, skipOrOpts = false, maybeMount = null) {
  if (!sfx) return sfx;
  const asOpts = typeof skipOrOpts === 'object' && skipOrOpts !== null;
  const skip = asOpts ? skipOrOpts.skip === true : skipOrOpts === true;
  const mount = (asOpts ? skipOrOpts.mount : maybeMount) ?? null;
  const onStateChange = asOpts && typeof skipOrOpts.onStateChange === 'function'
    ? skipOrOpts.onStateChange : null;
  let next = sfx;
  const change = (key, value) => {
    if (next === sfx) next = { ...sfx };
    next[key] = value;
  };
  if (sfx.focusLine) change('focusLine', rop5StepFocusLine(sfx.focusLine, skip, mount));
  if (sfx.flashback) change('flashback', rop5ScreenFxFadeStep(sfx.flashback, true));
  if (sfx.negative) change('negative', rop5ScreenFxFadeStep(sfx.negative));
  if (sfx.oldFilm) change('oldFilm', rop5StepOldFilm(sfx.oldFilm, mount));
  if (sfx.frame) change('frame', rop5StepFrameFx(sfx.frame));
  if (sfx.fire && sfx.fire.active) change('fire', rop5StepLoopSpriteFx(sfx.fire, mount, 1035, 0, 50));
  if (sfx.vignette && sfx.vignette.active) {
    change('vignette', { ...sfx.vignette, tick: (sfx.vignette.tick ?? 0) + 1 });
  }
  // Emit native ChangeState transitions (in->hold=2, out->gone=-1) in
  // MgrDraw slot order, both to the optional callback and the recorded
  // `stateChanges` list; step-then-paint callers see the same codes the
  // engine records during the draw that crosses the threshold.
  return rop5ScreenFxEmitTransitions(sfx, next, onStateChange);
}

function roP5SpeakerSide(speaker, slots) {
  if (!Number.isInteger(speaker) || speaker < 0 || !Array.isArray(slots)) return 'L';
  const idx = slots.findIndex((s) => s && s.char >= 0 && (s.char === speaker || s.char % 100 === speaker % 100));
  return idx >= 3 ? 'R' : 'L';
}

function rop5TalkSetNo(tables, char) {
  const sheet = tables?.sheets?.SET_06;
  if (!sheet?.rows || !Number.isInteger(char) || char < 0 || char >= sheet.count) return -1;
  try {
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    return dv.getUint16(char * sheet.stride + 0x22, true);
  } catch {
    // expected: a malformed CHARACTER row leaves the slot unanimated
    return -1;
  }
}

function rop5Set04Row(dv, base, stride) {
  const out = [];
  for (let off = 0; off + 2 <= stride && base + off + 2 <= dv.byteLength; off += 2) {
    const v = dv.getInt16(base + off, true);
    if (v < 0) break;
    out.push(v);
  }
  return out;
}

function rop5Set04Rows(sheet) {
  if (!sheet?.rows || !Number.isInteger(sheet.stride) || sheet.stride < 2) return [];
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const rows = [];
  for (let r = 0; r < sheet.count; r += 1) {
    const base = r * sheet.stride;
    if (base + 2 > dv.byteLength) break;
    rows.push(rop5Set04Row(dv, base, sheet.stride));
  }
  return rows;
}

function rop5Set04Neighbors(rows, value) {
  const out = [];
  for (const row of rows) {
    if (!row.includes(value)) continue;
    for (const member of row) out.push(member);
  }
  return out;
}

export function rop5SameSpeaker(tables, a, b) {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return false;
  if (a === b || a % 100 === b % 100) return true;
  const rows = rop5Set04Rows(tables?.sheets?.SET_04);
  const seen = new Set([a]);
  const queue = [a];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const member of rop5Set04Neighbors(rows, cur)) {
      if (member === b) return true;
      if (seen.has(member)) continue;
      seen.add(member);
      queue.push(member);
    }
  }
  return false;
}

function rop5TalkNewAnim(s) {
  const motion = Number.isInteger(s.motion) ? s.motion : -1;
  const slotAction = Number.isInteger(s.action) ? s.action : -1;
  const afterMot = Number.isInteger(s.afterMot) ? s.afterMot : -1;
  const action = motion >= 0 ? motion : slotAction;
  return {
    char: s.char,
    enter: s.enter,
    a1: s.enter,
    tick: 0,
    bounceTick: 0,
    action,
    afterMot,
    sourceAction: action,
    sourceMotion: motion,
    sourceAfterMot: afterMot,
    mot: motion,
    spriteCutIdx: 0,
    spriteTick: 0,
  };
}

function rop5TalkSyncAnim(prev, s) {
  const slotMotion = Number.isInteger(s.motion) ? s.motion : -1;
  const slotAfter = Number.isInteger(s.afterMot) ? s.afterMot : -1;
  if (!prev || prev.char !== s.char || prev.enter !== s.enter) return rop5TalkNewAnim(s);
  if (prev.sourceMotion === slotMotion && prev.sourceAfterMot === slotAfter) {
    return { ...prev, mot: slotMotion >= 0 ? slotMotion : prev.mot };
  }
  if (prev.sourceMotion === slotMotion) {
    return {
      ...prev,
      mot: slotMotion >= 0 ? slotMotion : prev.mot,
      afterMot: slotAfter,
      sourceAfterMot: slotAfter,
    };
  }
  return {
    ...rop5TalkNewAnim(s),
    a1: prev.a1,
    tick: prev.tick,
    bounceTick: prev.bounceTick,
  };
}

function rop5TalkBounceStep(anim, skip = false) {
  const bounceAnim = Boolean(skip) && (anim.a1 === 0 || anim.a1 === 2)
    ? { ...anim, bounceTick: 5 } : anim;
  const stepped = advanceRoP5Bounce({ a1: bounceAnim.a1, tick: bounceAnim.bounceTick ?? bounceAnim.tick ?? 0 });
  if (stepped.cleared) return null;
  return { ...bounceAnim, a1: stepped.a1, tick: stepped.tick, bounceTick: stepped.tick };
}

function rop5TalkIsTalking(s, ctx) {
  if (ctx.backlogOpen === true) return false;
  const speaker = Number.isInteger(ctx.activeSpeaker)
    ? ctx.activeSpeaker
    : (Number.isInteger(ctx.speaker) ? ctx.speaker : -1);
  if (speaker < 0 || !rop5SameSpeaker(ctx.tables ?? null, speaker, s.char)) return false;
  const typingEnd = ctx.typingEnd === true;
  const voicePlaying = ctx.voicePlaying === true;
  return !typingEnd || voicePlaying;
}

function rop5TalkBaseAction(anim, s) {
  const mot = Number.isInteger(s.motion) ? s.motion : anim.mot;
  return Number.isInteger(mot) && mot >= 0 ? mot : anim.action;
}

function rop5TalkCutDataOf(ctx) {
  return typeof ctx.mount?.cutData === 'function'
    ? ctx.mount.cutData.bind(ctx.mount)
    : (typeof ctx.cutData === 'function' ? ctx.cutData : null);
}

function rop5TalkApplyPreStep(anim, talking, cutData) {
  if (anim.afterMot >= 0 || !Number.isInteger(anim.action) || anim.action < 0) return anim;
  if (talking && (anim.action & 1) === 1) {
    return { ...anim, action: anim.action - 1, spriteCutIdx: 0, spriteTick: 0 };
  }
  if (!talking && (anim.action & 1) === 0) {
    if (cutData && !cutData(anim.setNo, anim.action + 1)) return anim;
    return { ...anim, action: anim.action + 1, spriteCutIdx: 0, spriteTick: 0 };
  }
  return anim;
}

function rop5TalkStepSprite(anim, s, ctx) {
  const setNo = Number.isInteger(anim.setNo) ? anim.setNo : rop5TalkSetNo(ctx.tables ?? null, s.char);
  const cutDataOf = rop5TalkCutDataOf(ctx);
  const data = setNo >= 0 && cutDataOf ? cutDataOf(setNo, anim.action) : null;
  if (!data || !Array.isArray(data.cuts) || data.cuts.length === 0) {
    return { anim: { ...anim, setNo }, wrapped: false };
  }
  const fresh = freshRoP5Anim(anim.action);
  fresh.cutIdx = anim.spriteCutIdx ?? 0;
  fresh.tick = anim.spriteTick ?? 0;
  const stepped = describeRoP5NextCut(data, fresh);
  return {
    anim: { ...anim, setNo, spriteCutIdx: stepped.state.cutIdx, spriteTick: stepped.state.tick },
    wrapped: stepped.wrapped === true || stepped.state.endFlag === 1,
  };
}

function rop5TalkPostStep(anim, wrapped) {
  if (!wrapped) return anim;
  if (anim.afterMot >= 0) {
    return { ...anim, action: anim.afterMot, afterMot: -1, spriteCutIdx: 0, spriteTick: 0 };
  }
  return anim;
}

export function rop5StepTalkChars(prevAnims, slots, onCleared = null, opts = null) {
  let handler = onCleared;
  let ctx = opts;
  if (handler && typeof handler === 'object' && ctx === null) {
    ctx = handler;
    handler = null;
  }
  const normalized = ctx && typeof ctx === 'object' ? ctx : {};
  const context = typeof normalized.cutData === 'function' && !normalized.mount
    ? { ...normalized, mount: normalized }
    : normalized;
  const list = Array.isArray(slots) ? slots : [];
  const cutDataOf = rop5TalkCutDataOf(context);
  return list.map((s, i) => {
    if (!s || s.char < 0 || s.char >= ROP5_CHARACTER_ROWS) return null;
    let anim = rop5TalkSyncAnim(Array.isArray(prevAnims) ? prevAnims[i] : null, s);
    anim = rop5TalkBounceStep(anim, Boolean(context.skip));
    if (!anim) {
      if (typeof handler === 'function') handler(i);
      return null;
    }
    const talking = rop5TalkIsTalking(s, context);
    const setNo = rop5TalkSetNo(context.tables ?? null, s.char);
    if (anim.setNo !== setNo) anim = { ...anim, setNo };
    anim = rop5TalkApplyPreStep(anim, talking, cutDataOf);
    const stepped = rop5TalkStepSprite(anim, s, context);
    return rop5TalkPostStep(stepped.anim, stepped.wrapped);
  });
}

function rop5TalkCharSlotAnim(anims, slot, idx) {
  const anim = anims?.[idx] ?? null;
  if (!anim || anim.char !== slot.char || anim.enter !== slot.enter) return null;
  return anim;
}

function rop5TalkCharSlotAction(slot, anim) {
  if (anim && Number.isInteger(anim.action)) return anim.action;
  if (Number.isInteger(slot.motion) && slot.motion >= 0) return slot.motion;
  return slot.action;
}

function rop5TalkCharSlotTick(anim) {
  if (!anim) return 0;
  return anim.bounceTick ?? anim.tick ?? 0;
}

function rop5TalkCharSpriteSpec(slot, anim) {
  return {
    char: slot.char,
    motion: rop5TalkCharSlotAction(slot, anim),
    motionFlag: 0,
    tick: rop5TalkCharSlotTick(anim),
    a1: anim ? anim.a1 : slot.enter,
    shake: slot.shake,
  };
}

function rop5TalkCharSpriteResult(resolved, anim) {
  return {
    ...resolved,
    cutIdx: anim?.spriteCutIdx ?? 0,
    tick: rop5TalkCharSlotTick(anim),
    spriteTick: anim?.spriteTick ?? 0,
  };
}

function rop5ResolveOneTalkCharSlot(tables, slot, anims, idx, opts) {
  const charSheet = opts?.charSheet ?? tables?.sheets?.SET_06 ?? null;
  if (!slot || slot.char < 0 || !charSheet) return null;
  if (slot.char >= ROP5_CHARACTER_ROWS || slot.char >= charSheet.count) return null;
  const slotAnim = rop5TalkCharSlotAnim(anims, slot, idx);
  try {
    const resolved = resolveRoP5CharSprite(tables, rop5TalkCharSpriteSpec(slot, slotAnim));
    if (!resolved) return null;
    return rop5TalkCharSpriteResult(resolved, slotAnim);
  } catch {
    // expected: missing CHARACTER row or out-of-range char stays a silent skip
    return null;
  }
}

function roP5ResolveTalkChars(tables, slots, anims) {
  const opts = { charSheet: tables?.sheets?.SET_06 ?? null };
  return (slots ?? []).map((slot, idx) => rop5ResolveOneTalkCharSlot(tables, slot, anims, idx, opts));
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

/**
 * HUD unread collection count, matching GameSwitch::GetCollUpdateCount
 * (0x11aa24): rows count only when getSwitchCollData(kind, i) is 1, and
 * for kind 3 (SET_18) a row whose signed int16 at offset 0 is -1 is a
 * sentinel/dummy row that does not increment the count.
 */
export function roP5UnreadCount(gameSwitch, tables) {
  if (!gameSwitch || !tables?.sheets) return 0;
  let total = 0;
  for (const [kind, name] of ROP5_HUD_COLL_SHEETS) {
    const sh = tables.sheets[name];
    if (!sh) continue;
    let set18View = null;
    if (kind === 3 && sh.rows && Number.isInteger(sh.stride) && sh.stride >= 2) {
      try {
        if (ArrayBuffer.isView(sh.rows)) {
          set18View = new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength);
        } else if (sh.rows instanceof ArrayBuffer) {
          set18View = new DataView(sh.rows);
        }
      } catch {
        set18View = null;
      }
    }
    for (let i = 0; i < sh.count; i += 1) {
      if (gameSwitch.getSwitchCollData(kind, i) !== 1) continue;
      if (set18View) {
        const offset = i * sh.stride;
        if (offset + 2 <= set18View.byteLength && set18View.getInt16(offset, true) === -1) continue;
      }
      total += 1;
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
      if (v.unequip === true && typeof ctx.unequipItem === 'function') {
        ctx.unequipItem();
        hudState.passArt = 'rest';
        ctx.logEvent('hud:itembut:unequip');
        return { status, seq, handled: true, panel: 'itemBut', verb: 'itembut-unequip', type: 3, unequip: true };
      }
      const menu = ctx.openMenu('itembut');
      if (menu.status === 'drawer-open') hudState.passArt = 'open';
      else hudState.passArt = 'rest';
      ctx.logEvent(menu.status === 'drawer-open' ? 'hud:itembut:open' : 'hud:itembut:locked');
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
    case 'observeBtn': { // [P5-G26] NetCB_UseObserve req 0x13, answered offline
      const granted = ctx.grantObserve?.() === true;
      if (granted) hudState.observeActive = true;
      ctx.logEvent(granted ? 'hud:observe:on' : 'hud:observe:refused');
      return {
        status, seq, handled: true, panel: 'observeBtn',
        verb: granted ? 'observe-on' : 'observe-refused',
        refusal: granted ? null : (v.refusal ?? 'rop5-offline-net:hud-observe-req-0x13'),
        granted, type: 3,
      };
    }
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

function rop5ResolveEffDelayPark(effState, mount, session) {
  let skip = false;
  try { skip = session?.state?.().skip === true; } catch { /* expected: headless session without state() stands as non-skip */ }
  if (skip) rop5StepEffState(effState, mount, true);
  if (!rop5EffDelayReady(effState, mount)) return;
  if (typeof session?.notifyEffCutEnd === 'function') {
    for (const slot of [0, 1, 2]) session.notifyEffCutEnd(slot);
  }
  rop5ClearEffOnDelay(effState, mount);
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

function roP5HandleTalkPanelsRelease({ printForm, surface, x, y, wasDown, rec, talkPanel, hide = false }) {
  if (!wasDown || hide) return null; // [P5-G19] hidden buttons never answer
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
// [P5-G14] the fresh-profile goal lanes: InitSaveDGameData memsets the four
// GS goal scalars to 0xffff, so a fresh profile arms NO goal (-1) — the old
// hardcoded 0 wrongly armed SET_08 row 0. The live values now ride the
// GameSwitch store (goalScalars/restoreGoalScalars, persisted in the Dg
// record's u16_016..022 lanes); these constants name the fresh state only.
export const ROP5_OFFLINE_GOAL_IDX = -1;
export const ROP5_OFFLINE_GOAL_SHOWN = -1;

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
/** [P5-G06] chapter index whose SET_32 start map (`chapterArg` s16@+0x18) is `mapNo`, else null. */
export function rop5ChapterOfMap(tables, mapNo) {
  if (!Number.isInteger(mapNo) || mapNo < 0 || !tables) return null;
  try {
    const row = rop5RouteNodes(tables).find((r) => r.chapterArg === mapNo);
    return row ? row.index : null;
  } catch {
    return null;
  }
}

/** [w3-worldmap] SET_07 location name/district for one map (pool offsets @+0/+4). */
function rop5MapLocationInfo(tables, mapNo) {
  const sheet = tables?.sheets?.SET_07;
  if (!sheet || !Number.isInteger(mapNo) || mapNo < 0 || mapNo >= sheet.count) {
    return { name: '', district: '' };
  }
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const base = mapNo * sheet.stride;
  let name = '';
  let district = '';
  try { name = getRoP5Text(tables, 'pool', view.getUint32(base, true)); } catch { /* expected: invalid SET_07 name offset stays blank */ name = ''; }
  try { district = getRoP5Text(tables, 'pool', view.getUint32(base + 4, true)); } catch { /* expected: invalid SET_07 district offset stays blank */ district = ''; }
  return { name, district };
}

/** SET_15 world-map pins (22 rows): u32@0 label, i32@4 x, i32@8 y, s16@12 pinSpriteSet. */
export function rop5WorldMapSet15Rows(tables) {
  const sheet = tables?.sheets?.SET_15;
  if (!sheet?.rows || !Number.isInteger(sheet.count) || sheet.count <= 0) return Object.freeze([]);
  const stride = Number.isInteger(sheet.stride) && sheet.stride >= 14 ? sheet.stride : 20;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const rows = [];
  for (let r = 0; r < sheet.count; r += 1) {
    const base = r * stride;
    if (base + 14 > dv.byteLength) break;
    let label = '';
    try { label = getRoP5Text(tables, 'pool', dv.getUint32(base, true)); } catch { /* expected: blank SET_15 pin label stays blank */ label = ''; }
    rows.push(Object.freeze({
      index: r,
      loc: r,
      label,
      x: dv.getInt32(base + 4, true),
      y: dv.getInt32(base + 8, true),
      pinSpriteSet: dv.getInt16(base + 12, true),
    }));
  }
  return Object.freeze(rows);
}

/**
 * [P5-G06] form-35 model from the SET_14 row (`SetWorldMapParam` @0x179fac):
 * entries enriched with the SET_07 Korean `label`/`district`, the SET_15
 * pin coordinates/`pinSpriteSet`, and `unlocked`. Every real destination
 * unlocks structurally (SET_14 rows are mid-chapter investigation maps with
 * no chapter start); only an explicit `opts.lockedMaps` entry or
 * `opts.isUnlocked(e) === false` locks one, and `mapNo < 0` padding never
 * unlocks. Null = no row.
 */
export function rop5BuildWorldMapModel(tables, mapParam, opts = {}) {
  if (!Number.isInteger(mapParam) || mapParam < 0 || !tables) return null;
  let rows;
  try {
    rows = roP5WorldMapRows(tables);
  } catch {
    return null;
  }
  const row = rows[mapParam];
  if (!row) return null;
  const pins = rop5WorldMapSet15Rows(tables);
  const lockedInput = opts?.lockedMaps;
  const lockedSet = lockedInput && typeof lockedInput[Symbol.iterator] === 'function'
    ? new Set(lockedInput)
    : new Set();
  const entries = row.entries.map((e) => {
    const ch = rop5ChapterOfMap(tables, e.mapNo);
    const info = e.mapNo >= 0 ? rop5MapLocationInfo(tables, e.mapNo) : { name: '', district: '' };
    const pin = Number.isInteger(e.loc) && e.loc >= 0 && e.loc < pins.length ? pins[e.loc] : null;
    const explicitlyLocked = lockedSet.has(e.mapNo)
      || (typeof opts?.isUnlocked === 'function' && opts.isUnlocked(e) === false);
    const unlocked = e.mapNo >= 0 && !explicitlyLocked;
    const label = info.name || pin?.label || (ch !== null ? `chapter-${ch}` : `map-${e.mapNo}`);
    return {
      ...e,
      label,
      district: info.district || '',
      unlocked,
      x: pin?.x ?? 0,
      y: pin?.y ?? 0,
      pinSpriteSet: pin?.pinSpriteSet ?? -1,
      pin: pin ? { ...pin } : null,
      pinLabel: pin?.label ?? '',
    };
  });
  const cursorPin = Number.isInteger(row.cursor) && row.cursor >= 0 && row.cursor < pins.length
    ? pins[row.cursor]
    : null;
  return {
    map: mapParam,
    cursor: row.cursor,
    cursorPin: cursorPin ? { ...cursorPin } : null,
    entries,
    pins,
    set15: pins,
  };
}

/**
 * [P5-G06] form-35 selection transition (`SetLoadMapForWorldMap` @0x150e58):
 * deps are the play loop's legs. Form 35 is a mandatory destination choice;
 * an out-of-range / -1 selection is ignored rather than synthesizing a cancel.
 */
export function rop5SelectWorldMapLocation(deps, mapNo, second) {
  if (!Number.isInteger(mapNo) || mapNo < 0) return false;
  deps.teardown();
  deps.session?.resolveWorldMap?.(mapNo, second);
  const armed = (second | 0) !== -1 ? (second | 0) : (deps.mapEdge?.bandOfSlot(mapNo) ?? deps.mapBandOf(mapNo).band);
  deps.loadStateMap(3, {
    via: 'worldmap-select',
    firstPlay: true,
    fallback: Number.isInteger(armed) && armed >= 0 ? { kind: 'caller', block: armed } : null,
  });
  deps.logEvent(`worldmap-select:map${mapNo}:second${second}:band${armed}`);
  return true;
}

/**
 * [P5-G10] pos-vs-band gate (extracted): a saved pos wins over the band head
 * only when it lies INSIDE the map's band [band, nextBand) — the EP.1 case
 * (saved at block 2002 of map 0's 2000 band). A pos below the band is a
 * caller-named entry head, and the band head still wins (native Continue).
 */
export function rop5PosWinsOverBand(fallback, band, nextBand) {
  if (fallback?.kind !== 'pos' || !Number.isInteger(band)) return false;
  if (!Number.isInteger(fallback.block) || fallback.block < band) return false;
  return !Number.isInteger(nextBand) || fallback.block < nextBand;
}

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
const ROP5_ROUTER_SUBFORM_IDS = Object.freeze([
  4, 8, 12, 13, 14, 15, 35, 43, 44, 48, 49, 50, 51, 52,
  55, 56, 57, 58, 59, 62, 63, 64,
]);

export async function rop5RouterForms(fetchBytes) {
  if (typeof fetchBytes !== 'function') fail('rop5RouterForms: fetchBytes required');
  const forms = {};
  // [P5-C31] form 37 (Jigsaw), [p5-P4] form 1 (cFormInGame HUD), and the
  // native router sub-forms (collection pages, extra, shop/social, small
  // popups, intro 44) ride along: the play loop reads their placed rects/
  // sprites through `router.formOf(...)`.
  for (const extraId of [ROP5_HUD_FORM_ID, 37, ...ROP5_ROUTER_SUBFORM_IDS]) {
    if (forms[extraId]) continue;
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

/** Form-3 inventory (`cFormInven`, `blobs/gameui.png/1_2.bin`) geometry loader, alongside the HUD loader. */
export async function rop5InvenFormGeometry(fetchBytes, surface = null) {
  return loadRoP5InvenFormGeometry(fetchBytes, surface);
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
  // [P5-G06] op77: the loop mounts form 35 (router worldmap screen) and
  // releases on the player's location pick through resolveWorldMap.
  'worldmap',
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
    // P5-UI-14: the native reg 4 plate is clamped to the live viewport
    // (`rop5StaffSkipRect`), so small surfaces can never right-crop it.
    touchSkip: Object.freeze(rop5StaffSkipRect(surfW, surfH)),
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

// SetChangeMot @0x196198 clamps the loop byte: ==1 -> 1, else 0
// (sub/rsbs/adc). The poll is the bounded [el+0xcc] fadeFrames countdown
// (SetChangeObjMot @0x10d28c -> SetChangeFade @0x19606c /
// ProcChangeFade @0x1960d8), never looping cut-list completion.
function rop5LoopFlag(val) {
  return val === 1 ? 1 : 0;
}

function rop5ObjFadeFrames(e, args) {
  return Math.max(0, (e.fadeFrames ?? args[1] ?? 0) | 0);
}

function rop5ObjFadeStep(fadeFrames) {
  return Math.max(1, Math.trunc(100 / fadeFrames));
}

function rop5Obj127Params(e, args) {
  return {
    fadeFrames: rop5ObjFadeFrames(e, args),
    motion: (e.motion ?? args[2] ?? 0) | 0,
    loop: rop5LoopFlag(e.loop ?? args[3] ?? 1),
  };
}

function rop5Obj129Params(e, args) {
  return {
    fadeFrames: rop5ObjFadeFrames(e, args),
    motion: (e.motion ?? e.p1 ?? args[2] ?? 0) | 0,
    loop: rop5LoopFlag(e.loop ?? e.p2 ?? args[3] ?? 1),
  };
}

const ROP5_OBJ_EVENT_SETTLED = Object.freeze({
  eventActive: false, eventMode: null, eventFramesLeft: 0,
});

/**
 * Field-object patches from the verified vm-session payloads (op127..133),
 * matching SetChangeMot @0x196198 / ProcChangeMot @0x1962cc /
 * SetChangeFade @0x19606c / ProcChangeFade @0x1960d8: op127
 * (mode 2) changes motion with only a bounded countdown, op128 (mode 0)
 * hides, op129 (mode 1) shows; op130 shake, op131 door, op133 observable
 * each carry their own fields.
 */
function rop5ObjPatch127(e, args, visible) {
  const { fadeFrames, motion, loop } = rop5Obj127Params(e, args);
  const base = {
    visible, motion, loop, cutIdx: 0, tick: 0, pendingTicks: 0, animating: false, motionDone: true,
  };
  if (fadeFrames <= 0) return { ...base, ...ROP5_OBJ_EVENT_SETTLED };
  return {
    ...base, fadeDone: true, fading: false, eventActive: true, eventMode: 2, eventFramesLeft: fadeFrames,
  };
}

function rop5ObjPatch128(e, args) {
  const fadeFrames = rop5ObjFadeFrames(e, args);
  if (fadeFrames <= 0) {
    return {
      visible: false, fade: 0, fadeTarget: 0, fadeTo: 0, fadeStep: 0, fadeDone: true, fading: false,
      ...ROP5_OBJ_EVENT_SETTLED, animating: false, motionDone: true,
    };
  }
  return {
    visible: true, fade: 100, fadeTarget: 0, fadeTo: 0, fadeStep: rop5ObjFadeStep(fadeFrames),
    fadeDone: false, fading: true, eventActive: true, eventMode: 0, eventFramesLeft: fadeFrames,
    animating: false, motionDone: true,
  };
}

function rop5ObjPatch129(e, args) {
  const { fadeFrames, motion, loop } = rop5Obj129Params(e, args);
  const base = {
    visible: true, motion, loop, cutIdx: 0, tick: 0, pendingTicks: 0, animating: false, motionDone: true,
  };
  if (fadeFrames <= 0) {
    return {
      ...base, fade: 100, fadeTarget: 100, fadeTo: 100, fadeStep: 0, fadeDone: true, fading: false,
      ...ROP5_OBJ_EVENT_SETTLED,
    };
  }
  return {
    ...base, fade: 0, fadeTarget: 100, fadeTo: 100, fadeStep: rop5ObjFadeStep(fadeFrames),
    fadeDone: false, fading: true, eventActive: true, eventMode: 1, eventFramesLeft: fadeFrames,
  };
}

function rop5ObjPatch130(e, args) {
  const on = e.on ?? (args[3] === 1);
  const a = e.a ?? args[1] ?? 0;
  const b = e.b ?? args[2] ?? 0;
  const dur = Math.max(1, Math.abs(e.e ?? args[4] ?? 10) || 10);
  return { shake: on ? { dx: a, dy: b, amp: Math.max(Math.abs(a), Math.abs(b)), timer: dur } : null };
}

function rop5ObjPatch131(e, args) {
  const open = e.open ?? args[1] ?? 0;
  return {
    doorOpen: open !== 0,
    motion: open,
    cutIdx: 0,
    tick: 0,
    motionDone: true,
    animating: false,
    ...ROP5_OBJ_EVENT_SETTLED,
  };
}

const ROP5_OBJ_EVENT_PATCHERS = Object.freeze({
  127: rop5ObjPatch127,
  128: rop5ObjPatch128,
  129: rop5ObjPatch129,
  130: rop5ObjPatch130,
  131: rop5ObjPatch131,
  133: (e, args) => ({ observable: e.enable ?? ((e.value ?? args[1]) === 1) }),
});

const ROP5_OBJ_EVENT_OP_BY_MODE = Object.freeze({ 0: 128, 1: 129, 2: 127 });

function rop5ObjPatchOp(e) {
  return Number.isInteger(e?.op) ? e.op : (ROP5_OBJ_EVENT_OP_BY_MODE[e?.mode] ?? null);
}

export function rop5ObjEventPatch(e, visible) {
  const args = Array.isArray(e?.args) ? e.args : [];
  const patcher = ROP5_OBJ_EVENT_PATCHERS[rop5ObjPatchOp(e)];
  return patcher ? patcher(e, args, visible) : { visible };
}

function rop5ObjSettled131(e, args) {
  const open = e.open ?? args[1] ?? 0;
  return { doorOpen: open !== 0, motion: open };
}

const ROP5_OBJ_SETTLED_PATCHERS = Object.freeze({
  127: (e, args) => {
    const { motion, loop } = rop5Obj127Params(e, args);
    return { motion, loop };
  },
  128: () => ({ visible: false, fade: 0 }),
  129: (e, args) => {
    const { motion, loop } = rop5Obj129Params(e, args);
    return { visible: true, fade: 100, motion, loop };
  },
  130: rop5ObjPatch130,
  131: rop5ObjSettled131,
  133: (e, args) => ({ observable: e.enable ?? ((e.value ?? args[1]) === 1) }),
});

/**
 * The settled (post-countdown) slice persisted to `rt.autoObjState`:
 * transient live values (fade-in start `fade: 0`, `eventActive: true`)
 * must never become permanent room-revisit state.
 */
export function rop5ObjSettledPatch(e, visible) {
  const args = Array.isArray(e?.args) ? e.args : [];
  const patcher = ROP5_OBJ_SETTLED_PATCHERS[rop5ObjPatchOp(e)];
  return patcher ? patcher(e, args, visible) : { visible };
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

export /** [p5-S12] P5-C47: the TalkS corner panels (release-inside, CheckAreaTouchTypeState type 3 @0x1a067e). */
function rop5PlayTalkPanel(rt, panel, rec) {
    if (panel.name === 'skip') { // _pnlTouchSkip__OnKeypress @0x1429f8 (type 3 @0x142a0e)
      const was = Boolean(rt.session?.state().skip);
      rt.session?.setSkip(true); // SetSkip(ev,1) @0x142a18 -> strb [ev+8] @0x13e9fc
      if (!was && typeof rt.audio.playAudioEvent === 'function') { // ChStopVoice(0) @0x13ea0a (PlusCntValueByGoal(3) @0x13ea1c: S25)
        try { rt.audio.playAudioEvent({ k: 'skipStart' }); } catch { /* expected: reducer refusal: the skip stands */ }
      }
      const k = rt.keyProcPrint(); // KeyProcPrint(ev,1) @0x142a20
      rt.eventLog.push('panel:skip');
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, panel: 'skip', verb: 'skip', key: k.verb ?? k.where });
    }
    if (panel.name === 'auto') { // _pnlTouch_AutoBtn__OnKeypress @0x142990 (type 3 @0x1429b4): SetAutoMode(![0xa], 1) @0x1429c6
      rt.setAutoMode(!rt.autoMode, true);
      rt.eventLog.push(`panel:auto:${rt.autoMode ? 'on' : 'off'}`);
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, panel: 'auto', verb: rt.autoMode ? 'auto-on' : 'auto-off' });
    }
    if (panel.name === 'backlog') { // _pnlTouch_BackLogBtn__OnKeypress @0x145e3c (type 3 @0x145e5c)
      // [G-BL] P5-C58: CheckExistForm(9) @0x145e72 — an existing form 9 skips BOTH ShowForm and SetAutoMode (cbnz @0x145e78).
      if (!rt.backlogExists()) {
        rt.backlogRequests.push(Object.freeze({ via: 'cEventTalkS::_pnlTouch_BackLogBtn__OnKeypress @0x145e3c', frame: rt.frames }));
        rt.backlogOpen('talkS'); // ShowForm<cGameInBackLogMenu>(9) @0x145e8a (OnConstruct @0x13d8cc runs inside)
        rt.setAutoMode(false, true); // SetAutoMode(ev, 0, 1) @0x145e94
      }
      rt.eventLog.push('panel:backlog');
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, panel: 'backlog', verb: 'backlog', backlog: rt.backlogSummary() });
    }
    if (panel.name === 'voice') { // _pnlTouchVoice__OnKeypress: replay the line voice, never advance
      const voice = rt.print?.voice;
      const waits = rt.session ? rt.session.waits() : [];
      if (!Number.isInteger(voice) || voice < 0 || !waits.includes('text')) {
        return frozenPlay({ status: 'release', seq: rec.seq, handled: false, panel: 'voice', where: 'voice-none' });
      }
      try { rt.audio.playAudioEvent({ k: 'play', bus: 2, ch: 0, id: voice, loop: 1, line: true }); } catch { /* expected: reducer refusal: the replay verdict stands */ }
      rt.eventLog.push(`voice:replay:${voice}`);
      return frozenPlay({ status: 'release', seq: rec.seq, handled: true, panel: 'voice', verb: 'voice-replay', voice });
    }
    return frozenPlay({ status: 'release', seq: rec.seq, handled: false, panel: panel.name, where: 'talk-panel-unknown' });
  }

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
function rop5PlayBuildGameStatePartA(rt) {
  return {
// [p5-S13] the QTE singleton hooks (render/rop5/qte-engine.js):
procQte: () => rt.qteProc(),
// ProcQTE @0x140010 -> Update @0x11dedc: 1 done / 0 busy (the poll result)
qteActivate: (op, args) => roP5QteActivate(rt.qteEngine, op, args, { w: rt.surface.width, h: rt.surface.height }),
qteActive: () => rt.qteEngine.state !== -1,
// [qte+0x10] != -1 (IsTimerOnState @0x150068)
exitQte: () => roP5QteExit(rt.qteEngine),
// ExitQTE from DrawTimer @0x1515be / ProcTimer2 @0x15107e
    // --- real reads ---
getLoadingGuard: () => rt.loadingGuard,
// [guard+0x27] model (op119/121 wrap)
getGoalRow: (idx) => rop5ReadGoalRow(rt.tables, idx, rt.playPatchPolicy),
getSwitchClearChapter: (ch) => rt.serverData.getSwitchClearChapter(ch),
// op217 @0x112e80 -> ServerData @0x11ff18
    // [p5-DA] GameSwitch::GetMainCharacter @0x11a800 = `ldrsb r0,[this,#0x26]`
    // (paired SetMainCharacter s8 @0x11a7fa, written by op203 @0x112c1c).
    // InitSaveDGameData seeds +0x26 = 0xff (@0x119d68 `strb r3,[r0,#0x26]`
    // with r3 = 0xffff) -> FRESH s8 is -1; op203 (26 closure instances) moves
    // it like the device. Never a stub 0.
getMainCharacter: () => rt.gameSwitch.getMainCharacter(),
setMainCharacter: (v) => rt.gameSwitch.setMainCharacter(v),
// ---- [p5-DA] the GameSwitch flag store (byte model above): op205 writes
    // through setSwitchEvent, op216/220/221 read through getSwitchEvent ----
getSwitchEvent: (id) => rt.gameSwitch.getSwitchEvent(id),
// @0x11a054 -> @0x119bd8
setSwitchEvent: (id, val) => rt.gameSwitch.setSwitchEvent(id, val),
// @0x11a038 -> @0x119c04
    // [p5-HA] GD-H3 (the fifth GameSwitch-vs-ServerData stop): op223/226 read
    // `GameSwitch::GetSwitchExtra` @0x11ae6d (verified: kind 0..3, idx 0..199,
    // else -1 @0x11ae8c), op117/118/209/210 write `SetSwitchExtra` @0x11bffc —
    // a LOCAL table (@+0x259cc, 4 x 0x3fc, ending exactly where the collection
    // bits begin @+0x269bc, same 0x2c1d0 GameSwitch alloc @0x11becd). The read
    // previously hit the throwing default and named block 159005's walk
    // `unknown-game-query:getSwitchExtra`; the store answers it offline.
getSwitchExtra: (kind, idx) => rt.gameSwitch.getSwitchExtra(kind, idx),
setSwitchExtra: (kind, idx, value) => {
      const prev = rt.gameSwitch.getSwitchExtra(kind, idx);
      const ok = rt.gameSwitch.setSwitchExtra(kind, idx, value);
      if (ok && prev === 0 && value > 0 && rt.loadingGuard === 0) {
        rt.serverData.addExtraDataList(kind, idx);
        if (rt.hostProfile.addExtra(kind, idx)) rt.persistHost('switch-extra');
        if (kind > 0) {
          rt.extraPop.add(kind, idx, rt.extraPopCB);
          try { rt.audio.playUiSound?.(110); } catch { /* expected: : headless/test host without audio element or SET_31 for PlayUISoundFx(110) @0x11c120 */ }
        }
      }
      return ok;
    },
// [p5-EA] op132's map-back write (@0x11a43c Set4ByteSwitch @0x119cd4). The
    // table (GS+0x24a68, 500 x i32, -1 init) is written but not read by any
    // offline opcode — the readers are the field back-nav lane. Wired so the
    // scripted write actually lands instead of being dropped.
setSwitchMapBackScpIdx: (idx, value) => rt.gameSwitch.setSwitchMapBackScpIdx(idx, value),
getSwitchMapBackScpIdx: (idx) => rt.gameSwitch.getSwitchMapBackScpIdx(idx),
isHaveItemIdx: (id) => rt.item.isHaveItemIdx(id),
// op222 @0x112f16
insertItem: (id) => rt.item.insertItem(id),
// op113 @0x111824 / op114 @0x111848
removeItemIdx: (id) => rt.item.removeItemIdx(id),
// op115 @0x111862
useSpecificItem: (v) => rt.item.useSpecificItem(v),
// op246 @0x113724
checkCursor: (id) => rt.item.checkCursor(id),
// op219/220 -> @0x110868
getSelectPrecheck: () => rt.item.selectPrecheck(),
// op221 @0x113150-64 (fresh {0xffff,-1})
isItemCursorState: () => rt.item.isItemCursorState(),
// op224 gate @0x1131ee
getItemCursor: () => rt.item.cursorItem(),
// op224 compare @0x11323e
    // --- documented offline invariants (fresh profile; NOT reversed rows) ---
getSwitchNetGuard: () => ROP5_OFFLINE_NET_GUARD,
  };
}

function rop5PlayBuildGameStatePartB(rt) {
  return {
// [GS+0x27] net-op-pending
getSwitchCollData: (kind, idx) => rt.gameSwitch.getSwitchCollData(kind, idx),
// op212-215/218 @0x112ede/@0x112ef4
setSwitchCollData: (kind, idx, val, flag) => {
      const r = rt.gameSwitch.setSwitchCollData(kind, idx, val, flag);
      if (r.journal && rt.loadingGuard === 0) rt.serverData.addCollDataList(r.journal[0], r.journal[1]); // guard [GS+0x27] @0x120fe8
      return r;
    },
setSwitchCollLock: (kind, val) => rt.gameSwitch.setSwitchCollLock(kind, val),
// op108 @0x111670
    // [P5-G14] live GameSwitch-backed goal lane (persisted via goalScalars
    // in the Dg record): op235/236/238 read/write through here, and the
    // 'goal'/'bigoal' events publish the same live idx on Form 27 + GameMenu.
getSwitchGoalIdx: () => rt.gameSwitch.getSwitchGoalIdx(),
// @0x11a560 lane (+0x1e)
getSwitchGoalShown: (idx) => rt.gameSwitch.getSwitchGoalShown(idx),
setSwitchGoalState: (idx, mode) => rt.gameSwitch.setSwitchGoalState(idx, mode),
// @0x11a560
startBigGoalIdx: (idx) => rt.gameSwitch.startBigGoalIdx(idx),
// banner -> published as 'bigoal'
setSwitchGoalShown: (idx) => rt.gameSwitch.setSwitchGoalShown(idx),
// --- scene read (op135/137 flag=1): SET_20 TALK_MOTION lookup (`GetTalkCharBefMotData @0x18d4ac`) ---
getTalkCharBefMotData: (ch, mot) => (rt.tables?.sheets?.SET_20 ? getRoP5TalkMot(rt.tables, ch, mot) : mot),
// [p5-S03] P5-C20: SetTimerMotion @0x150090 (SET_40 s16@+0x94 set /
    // s8@+0x96 action, shipped 11/0) — the same table read the digit
    // planner uses, answered from the live sheet.
getTimerMotionArt: () => {
      const art = roP5TimerArt(rt.tables);
      return { set: art.motionSet, action: art.motionAction };
    },
// [p5-S04] P5-C05: StartClue @0x17facc-e0 reads SET_25 [xls+0x50]+row*24
    // and returns sxtb(ldrh +2) — the clue row's slot count (op155's `a` row).
    // A host table read; out-of-range rows are a script error, never a silent 0.
getClueSlotCount: (row) => {
      const sh = rt.tables?.sheets?.SET_25;
      if (!sh || !Number.isInteger(row) || row < 0 || row >= sh.count) {
        throw new Error(`rop5 play: clue row ${row} outside SET_25`);
      }
      return new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength).getInt8(row * sh.stride + 2);
    },
getClueIconSet: (row) => {
      const sh = rt.tables?.sheets?.SET_25;
      if (!sh || !Number.isInteger(row) || row < 0 || row >= sh.count) return -1;
      return new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength).getInt16(row * sh.stride, true);
    },
// StartClue @0x17fad6 ldrh + sxth @0x17fade
    // --- [p5-AA] host state the interpreter reads (additive; the VM calls
    //     these only through their byte-cited cases):
    // Inquiry form (index 0x1f) mount state (BC H1): op153 SetInquiryDamage
    // arms [ev+0x162] ONLY when the Inquiry form exists (@0x14946a `cbz` past
    // @0x149478, form check @0x13e5ac); CloseInquiry (op154) parks only with
    // it open (@0x1494b6). [p5-CA] the router mounts a real inquiry screen
    // (BC H2), so this now reports the mounted frame — with no router or no
    // frame the loop keeps the engine's `cbz` arm (passes sync), unchanged.
isInquiryFormOpen: () => Boolean(rt.router?.vmViewOf?.('inquiry')),
// [p5-S01-mfix] the shipped host never mounts a type-1 form, so the
    // RunEventScript deferral stash is unreachable in play (native only
    // stashes when FindFormWithType(1) is non-null @0x150eb8) — and no
    // close-callback refire leg is needed: native consumes the stash on a
    // later same-id fire, which the port models exactly. The stash model
    // exists for byte-exactness + tests.
isFormType1Open: () => false,
// same form-registry read, other caller
    // Fight damage byte gs[+0x2c1b0] (`AddFightValue` @0x1409e4 / op225's
    // read @0x11328c). [p5-S13] S09 U2: the byte lives in the GameSwitch
    // singleton, not the script session: InitSaveDGameData @0x119d56 writes 10,
    // LoadEandDGameData @0x18a830 restores it, StartFight @0x140a2e /
    // AddFightValue @0x1409ee/@0x1409fe write it. The session owns it while a fight record
    // exists; otherwise the loop's carried image `dPass.fightByte` answers (10
    // fresh and after InitEandD, the Dg byte after a load, mirrored from the
    // fight events in applyEvent).
readMgrByte: (off) => (off === 0x2c1b0
      ? ((rt.session?.vmRunnerState().fight?.damage ?? rt.dPass.fightByte ?? 10) & 0xff)
      : 0),
// [p5-S09-mfix] A-01: op120/op122/op123 execute inline at the opcode boundary
    // (@0x1119e0/@0x111aa2/@0x111af2). Drain any prior events in the block first so
    // earlier side effects (e.g. block 1603's op97 sound before op122) land in order.
saveDataType: (saveType, arg, via) => {
      if (rt.session) { for (const prev of rt.session.takeEvents()) rt.applyEvent(prev); }
      return rt.doSave({ via, saveType, arg });
    },
loadDataType: (loadType, arg, via) => {
      if (rt.session) { for (const prev of rt.session.takeEvents()) rt.applyEvent(prev); }
      return rt.loadDataType(loadType, arg, { via });
    },
  };
}

function rop5PlayBuildGameStatePartC(rt) {
  return {
setTutorialSwitch: (idx, val) => rt.gameSwitch.setTutorialSwitch(idx, val),
objEventPending: () => rop5FieldObjEventPending(rt.fieldView),
  };
}

function rop5PlayBuildGameState(rt) {
  return { ...rop5PlayBuildGameStatePartA(rt), ...rop5PlayBuildGameStatePartB(rt), ...rop5PlayBuildGameStatePartC(rt) };
}

function rop5InitPlayOptsA(rt) {
rt.playPatchPolicy = rt.opts?.patchPolicy ?? null;
({boot: rt.boot, tables: rt.tables, audio: rt.audio, surface: rt.surface, measure: rt.measure = null, storage: rt.storage = null, now: rt.now = () => Date.now(), rng: rt.rng = null, onState: rt.onState = () => {}, router: rt.router = null, art: rt.art = null, lockpickGeometry: rt.lockpickGeometry = null, scratchForeSizes: rt.scratchForeSizes = null, scratchCancelRect: rt.scratchCancelRect = null, scratchOrigin: rt.scratchOrigin = null} = rt.opts);
}

function rop5InitPlayOptsB(rt) {
({scratchGeometry: rt.scratchGeometry = null, rollGeometry: rt.rollGeometry = null, keypadGeometry: rt.keypadGeometry = null, montageGeometry: rt.montageGeometry = null, dialCenter: rt.dialCenter = null, mapEdge: rt.mapEdge = null, loadField: rt.loadField = null, jigsowBoard: rt.jigsowBoard = null, hudForm: rt.hudForm = null, invenForm: rt.invenForm = null, fetchBytes: rt.fetchBytes = null, mount: rt.sharedMount = null, passChars: rt.passChars = null, onSaveFailure: rt.onSaveFailure = null, cflUiBridge: rt.cflUiBridge = null} = rt.opts);
}

function rop5InitPlayValidate(rt) {
if (!rt.boot?.script?.streams) playFail('boot.script.streams required (rop5DecodeScript keeps the decompressed streams for the VM)');
if (!(rt.boot.script.streams instanceof Map) || !rt.boot.script.streams.get(1)) playFail('script chunk 1 (range table + boot blocks) missing from the stream map');
if (!rt.tables?.sheets?.SET_01) playFail('parsed xlsx tables required (SOUND rows bound every played id)');
if (rt.router && typeof rt.router.bindTables === 'function') rt.router.bindTables(rt.tables);
if (!rt.audio || typeof rt.audio.playAudioEvent !== 'function' || typeof rt.audio.tickSound !== 'function'
    || typeof rt.audio.snapshot !== 'function') {
    playFail('the title-host audio executor (P5-M methods) is required — script actions execute through it, never silently');
  }
if (!rt.surface || !Number.isInteger(rt.surface.width) || !Number.isInteger(rt.surface.height)
    || rt.surface.width <= 0 || rt.surface.height <= 0) {
    playFail('live surface {width,height} required (never a baked size — flSetup CODE 0x1bb898)');
  }
rt.ctx2d = typeof rt.boot.ctx2dOf === 'function' ? rt.boot.ctx2dOf() : null;
setRoP5ChoiceSurface(rt.surface.width, rt.surface.height);
rt.slotFonts = rop5PlaySlotFonts(rt.surface);
rt.measureBytes = makeRoP5ByteMeasure(rt.ctx2d, rt.slotFonts.slot0, rt.measure, playFail);
rt.staffMeasure = makeRoP5ByteMeasure(rt.ctx2d, rt.slotFonts.slot1, rt.measure, playFail);
}

function rop5InitPlayA(rt) {
  rop5InitPlayOptsA(rt);
  rop5InitPlayOptsB(rt);
  rop5InitPlayValidate(rt);
}

function rop5InitPlayA2(rt) {
rt.session = null;
rt.phase = 'menu';
rt.world = 'title';
rt.worldLog = [];
rt.refusal = null;
rt.pump = 'idle';
rt.lastBlock = null;
rt.finishedBlock = null;
rt.loadingGuard = 0;
rt.print = null;
rt.printWindow = 0;
rt.selectDraft = null;
rt.choiceState = null;
rt.choiceOpen = false;
rt.choicePressedIdx = -1;
rt.rollCancelDown = false;
rt.requestedFieldMap = null;
rt.enterIntroPending = null;
rt.talkPressTracker = createRoP5TalkPressTracker();
rt.effState = rop5CreateEffState();
rt.monoState = null;
rt.mapNameState = null;
rt.bgEffect = createRoP5BgEffectState();
rt.screenFx = rop5CreateScreenFx();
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
rt.bgEffectParkTicks = 0;
rt.invenDrawer = null;
rt.invenCapture = null;
rt.invenFormPromise = null;
rt.scriptTextIndex = rop5ScriptTextIndex(rt.boot?.script?.decoded);
rt.talkCharAnims = [null, null, null, null, null];
rt.talkAnimTick = 0;
rt.choiceAnimTick = 0;
rt.backlogAppearTick = 0;
rt.smallGoalToasts = [];
rt.invenOpen = false;
rt.invenTick = 0;
rt.invenSlideFrames = 0;
rt.observeCutIdx = 0;
rt.observeTick = 0;
rt.observeDone = false;
rt.inGame = null;
rt.popupPark = null;
rt.worldMapPark = null;
rt.collStall = null;
rt.printPark = false;
rt.subsIntro = null;
rt.routerLogAt = 0;
rt.cutin = null;
rt.closeup = null;
rt.closeupPark = false;
rt.fightSpr = [null, null, null, null];
rt.deadScreen = null;
rt.staff = null;
rt.staffCapture = null;
rt.lastRenderPaint = { dead: [], fight: [], staff: null };
rt.qteEngine = createRoP5QteEngine({ art: roP5QteArtTables(rt.tables), patchPolicy: rt.playPatchPolicy });
rt.touchParser = createRoP5TouchParser({ patchPolicy: rt.playPatchPolicy });
rt.lastQteOps = [];
rt.jigsow = null;
rt.jigsowPending = null;
rt.jigsowInputs = [];
rt.jigsowGeom = null;
}

function rop5InitPlayB(rt) {
rt.minigameMounted = null;
rt.minigamePress = null;
rt.minigameRefusal = null;
rt.montage = null;
rt.lockpickGame = null;
rt.lockpickTouch = null;
rt.scratchGame = null;
rt.scratchPointer = [];
rt.scratchRefusal = null;
rt.keypadMachine = null;
rt.keypadQueue = [];
rt.rollCtl = null;
rt.rollDrag = null;
rt.dialMachine = null;
rt.dialSoundsPlayed = 0;
rt.dialCancelRect = null;
rt.dialPointer = { down: null, move: null, up: false, cancel: false };
rt.routeEvent = null;
rt.withheld = [];
{
  const shared = rt.sharedMount ?? rt.art ?? null;
  const isMount = shared && (typeof shared.parsed === 'function' || typeof shared.cutData === 'function' || shared.assets);
  rt.mountShared = Boolean(isMount);
  rt.mount = isMount ? shared : (shared && typeof shared.loadSetBytes === 'function' ? createRoP5ArtMount(shared) : null);
}
rop5WarmPlayMount(rt.mount);
{
  const fetchBytes = typeof rt.fetchBytes === 'function' ? rt.fetchBytes : (typeof rt.boot?.fetchBytes === 'function' ? rt.boot.fetchBytes : null);
  rt.fetchBytes = fetchBytes;
  if (!rt.invenForm?.form && !rt.invenForm && fetchBytes) {
    rt.invenFormPromise = loadRoP5InvenFormGeometry(fetchBytes, rt.surface)
      .then((g) => { if (g) rt.invenForm = g; return g; })
      .catch(() => null);
  }
}
rt.ART_NONE = { spriteDatas: [], frames: [], header: {} };
rt.downPoint = null;
rt.chapter = null;
rt.introChapter = ROP5_BOOT_INTRO_CHAPTER;
rt.fieldView = null;
rt.fieldMap = null;
rt.lastFieldTouch = null;
rt.fieldDrag = null;
rt.autoObjState = {};
rt.fieldCursor = createRoP5CursorState();
rt.fieldTouchLog = boundedLogArray();
rt.autoMode = false;
rt.autoFrm = 0;
rt.autoSprMotion = 3;
rt.backlogRequests = boundedLogArray();
rt.backlog = null;
rt.backlogMeasure = { session: null, cache: null };
rt.fieldSets = new BoundedAssetCache({ maxBytes: 16 * 1024 * 1024 });
rt.fieldLog = boundedLogArray();
rt.clearLog = boundedLogArray();
rt.gameSwitch = createRoP5GameSwitch({ collSheets: rop5CollSheets(rt.tables), isSmallUi: () => isRoP5SmallUi(rt.surface.width, rt.surface.height), patchPolicy: rt.playPatchPolicy });
rt.item = createRoP5Item({ imgSetOf: (id) => rop5ItemImgSet(rt.tables, id), patchPolicy: rt.playPatchPolicy });
rt.item.initValue();
rt.item.initInventorySlot();
rt.eventLog = boundedLogArray();
rt.audioLog = boundedLogArray();
rt.saveLog = boundedLogArray();
rt.netLog = boundedLogArray();
rt.kPass = rt.freshKPass();
rt.dPass = createRoP5EandDPass();
rt.pendingVmLanes = null;
rt.mapLoad = null;
rt.loadLog = boundedLogArray();
rt.chapterClearDirection = null;
rt.dcompareCmp = new Array(26).fill(0);
rt.mainMenuClearEffect = 0;
rt.agreementsVersion = 0;
rt.endingReplay = false;
}

function rop5InitPlayB2(rt) {
rt.clearReturnBoast = false;
rt.boastPending = false;
rt.lastSaveFailure = null;
rt.pendingSaveFailure = null;
rt.unconsumedSaveFailure = null;
rt.invalidatedPosChapters = new Set();
rt.sfaCache = null;
rt.hostProfile = loadRoP5HostProfile(rt.storage);
if (rt.hostProfile.refusal) rt.netLog.push(`host-profile:${rt.hostProfile.refusal}`);
rt.serverData = createRoP5ServerData(rt.hostProfile, { patchPolicy: rt.playPatchPolicy });
}

function rop5InitPlayC(rt) {
rt.extraPop = createRoP5ExtraPop({
    netGuard: () => rt.loadingGuard, // [GS+0x27]
    patchPolicy: rt.playPatchPolicy,
    onNet: (req, front) => {
      if (req === 0x42) {
        if (rt.hostProfile.addExtra(front.kind, front.idx)) rt.persistHost();
        rt.netLog.push(`extrapop-net:0x42:${front.kind}:${front.idx}`);
      } else {
        rt.uploadCollection('extrapop');
      }
    },
    onExtraSet: (kind, idx) => { // SetSwitchExtra(2, idx, 1, b1=0, b2=0) @0x11bffc
      if (rt.gameSwitch.getSwitchExtra(kind, idx) > 0) return; // dup -> early return (cb 0)
      rt.gameSwitch.setSwitchExtra(kind, idx, 1);
      if (rt.loadingGuard === 0) rt.serverData.addExtraDataList(kind, idx); // AddExtraDataList @0x11c0e8 (guard @0x121158)
      // CheckGettableExtraTaskForExtra @0x11c2d4 cascade: S24 hand-off
    },
  });
// [p5-S07] GameScript_ExtraPopCB @0x10fc34 (strb 1,[eng+0x36d]) is the one callback every S07 popup
  // source installs: op258 type 3 (@0x10fd7e) and the 100% collection leg (@0x11c654). The slot is single
  // (last wins), so they all pass this same function. `presentHold` marks the only network wait the popup
  // owns: op258's, whose 0x4c reply arm (@0x10fd5e) hands [0x36d] to the popup instead of re-arming it.
rt.presentHold = false;
// [p5-S08] cGameManager::LoadSaveFileForGameEnter @0x109fd4 (Title_NetCB @0x178d2c): LoadDataType(2) options, (5)
  // DCompare, (3) K -- BEFORE the main-menu CollectionList/ExtraList replies, so the K newread bits (k6, k1) are live
  // when hydrateCollection computes newRead ? 1 : 2 (@0x11c684 / @0x11c454).
rt.bootLoadNote = rt.loadSaveFileForGameEnter();
if (rt.bootLoadNote) rt.netLog.push(`boot-load:${rt.bootLoadNote}`);
rt.hydrateCollection();
rt.frames = 0;
rt.lastVerdict = null;
// [p5-S04] P5-C05: the last DrawClue record (session.drawClue() in the Draw
  // stage). Published as `view.clue`/`published.clue`; null when the stage was
  // skipped so the painter drops the strip.
rt.lastCluePaint = null;
// [p5-S03-mfix] NotifySuspend/Resume act at their own clocks, even when
  // the browser produces no hidden frames. _cusAfterDraw resumes once per
  // constructed InGame form ([form+0x240] @0x14aca8), never every frame.
rt.timerSuspended = false;
rt.timerFormDrawn = -1;
rt.timerMenuReturnMode = null;
// [p5-S10] P5-C14: the in-game menu chain (LoadState 5/7/8 + the option/confirm forms they open). The chain starts from an
  // empty router stack (a corner panel opens only then) and the native hops keep one of these mounted until the last close.
rt.ROP5_INGAME_MENU_SCREENS = new Set(['gameMenu', 'menu', 'options', 'collection', 'confirm']);
rt.boot.bindGameLifecycle?.({ suspend: rt.suspendTimers, resume: rt.resumeTimers });
rt.boot.bindIntroHost?.({ startUp: () => rt.introStartUp(), closeProc: (rec) => rt.introCloseProc(rec) });
rt.gameState = rop5PlayBuildGameState(rt);
rt.playSuspended = false;
// [p5-S05] P5-C02: a mounted investigation screen is not modal over the
  // dialogue its own fire starts. The talk forms (ShowPrintWindow @0x1472cc ->
  // ManageShowForm<cEventTalkS/B/N>) own pnlTouchTalk -> KeyProcPrint @0x13ef80;
  // the inquiry AllTouch returns 0 outside state 0 (@0x17eac4 -> @0x17eaf6) and
  // cflUiElement::ProcTouchEvent bubbles an unhandled touch (@0x19b1a6-b4).
  // While the VM parks on a dialogue line or a choice, the loop's own legs own
  // the touch.
rt.ROP5_VM_INVESTIGATION = new Set(['inquiry', 'subs', 'insight']);
// ---- [p5-S12 seam: hud] Full Form-1 (cFormInGame, 1_0.bin) HUD controls ----
rt.hudState = roP5InitPlayHudState();
rt.hudFormSerial = -1; // the constructed cFormInGame (MakeInGameForm @0x150814 on each return to state 0)
}

function rop5BindPlayBootMethods(rt) {
  rt.talkPanel = rop5PlayTalkPanel.bind(null, rt);
  rt.paintSceneFrame = paintSceneFrame.bind(null, rt);
  rt.stepCutInAndCloseup = stepCutInAndCloseup.bind(null, rt);
}

function rop5BindPlayMethods(rt) {
  rop5BindPlayCore(rt);
  rop5BindPlayView(rt);
  rop5BindPlayEvents(rt);
  rop5BindPlayParks(rt);
  rop5BindPlayInput(rt);
  rop5BindPlayMap(rt);
  rop5BindPlayBootMethods(rt);
}

function rop5BindPlayBootHelpers(rt) {
  rt.ROP5_OFFLINE_NET_GUARD = ROP5_OFFLINE_NET_GUARD;
  rt.rop5CreateEffState = rop5CreateEffState;
  rt.rop5CreateScreenFx = rop5CreateScreenFx;
  rt.frozenPlay = frozenPlay;
  rt.rop5ChapterClearArtCfg = rop5ChapterClearArtCfg;
  rt.playFail = playFail;
  rt.ROP5_PLAY_NEWGAME_VIA = ROP5_PLAY_NEWGAME_VIA;
  rt.rop5RouteNodes = rop5RouteNodes;
  rt.ROP5_PLAY_NEWGAME_REPLY = ROP5_PLAY_NEWGAME_REPLY;
  rt.rop5IsSmallUi = rop5IsSmallUi;
  rt.rop5SpeakerSide = roP5SpeakerSide;
  rt.rop5ChoiceRowVisible = roP5ChoiceRowVisible;
  rt.ROP5_PLAY_PRINT_STYLE = ROP5_PLAY_PRINT_STYLE;
  rt.rop5ResolveTalkChars = roP5ResolveTalkChars;
  rt.ROP5_PLAY_CLEAR_COLOR = ROP5_PLAY_CLEAR_COLOR;
  rt.rop5EffViewSprites = rop5EffViewSprites;
  rt.rop5ChapterClearFx = rop5ChapterClearFx;
  rt.rop5CameraFocusPoint = rop5CameraFocusPoint;
  rt.rop5CameraVisualState = rop5CameraVisualState;
  rt.rop5BuildWorldMapModel = rop5BuildWorldMapModel;
  rt.rop5PrintBoxModel = rop5PrintBoxModel;
  rt.rop5SetEffSlot = rop5SetEffSlot;
  rt.rop5ChangeEffSlot = rop5ChangeEffSlot;
  rt.rop5DeleteEffSlots = rop5DeleteEffSlots;
  rt.rop5ApplyFixedEff = (effState, e, mount, surface) => rop5ApplyFixedEff(effState, e, mount, surface ?? rt.surface);
  rt.rop5GoalBannerModel = rop5GoalBannerModel;
  rt.rop5MountRawImageSize = roP5MountRawImageSize;
  rt.rop5MonoFadeModel = (e, textIndex) => rop5MonoFadeModel(e, textIndex, {
    patchPolicy: rt.playPatchPolicy,
    font: rt.slotFonts?.slot0 ?? ROP5_PLAY_FONTS.slot0.big,
    measure: rt.measureBytes ?? null,
  });
  rt.rop5BeginMapName = (tables, mapNo) => rop5CreateMapName(tables, mapNo, { mount: rt.mount });
  rt.rop5CreateMapName = rt.rop5BeginMapName;
  rt.rop5DismissMapName = (reason) => {
    if (!rt.mapNameState) return null;
    rt.mapNameState = rop5DismissMapName(rt.mapNameState, reason);
    return rt.mapNameState;
  };
  rt.dismissMapName = rt.rop5DismissMapName;
  rt.rop5ApplyScreenFxEvent = rop5ApplyScreenFxEvent;
  rt.rop5DrainScreenFxStateChanges = rop5DrainScreenFxStateChanges;
  rt.rop5ObjEventPatch = rop5ObjEventPatch;
  rt.rop5ObjSettledPatch = rop5ObjSettledPatch;
  rt.s16 = s16;
  rt.rop5ProfileArtIdx = rop5ProfileArtIdx;
  rt.rop5ResolvePopupPark = roP5ResolvePopupPark;
  rt.rop5ResolveEffDelayPark = rop5ResolveEffDelayPark;
  rt.rop5SelectWorldMapLocation = rop5SelectWorldMapLocation;
  rt.ROP5_ROUTE_ENTER_GAME_VIA = ROP5_ROUTE_ENTER_GAME_VIA;
  rt.rop5DrainScratchPointerQueue = rop5DrainScratchPointerQueue;
  rt.rop5StepDialPointer = rop5StepDialPointer;
  rt.rop5OpenCollectionFx = roP5OpenCollectionFx;
  rt.rop5StepEffState = rop5StepEffState;
  rt.rop5StepMonoFade = rop5StepMonoFade;
  rt.rop5StepMapName = (mn) => rop5StepMapName(mn, { mount: rt.mount });
  rt.rop5StepScreenFx = (sfx, extraOpts = null) => {
    let skip = false;
    try { skip = Boolean(rt.session?.state?.().skip); } catch { /* expected: headless session without state() stands as non-skip */ }
    return rop5StepScreenFx(sfx, { skip, mount: rt.mount ?? null, ...(extraOpts ?? {}) });
  };
  rt.rop5StepPrintBox = rop5StepPrintBox;
  rt.rop5StepGoalBanner = rop5StepGoalBanner;
  rt.rop5StepTalkChars = (prevAnims, slots, onCleared) => {
    let voicePlaying = false;
    let skip = false;
    try {
      const snap = rt.audio?.snapshot?.();
      voicePlaying = snap?.voicePlaying === true || snap?.ch?.[4]?.playing === true;
    } catch { /* expected: headless/mock audio snapshot unavailable stands as silent */ }
    try { skip = Boolean(rt.session?.state?.().skip); } catch { /* expected: headless session without state() stands as non-skip */ }
    return rop5StepTalkChars(prevAnims, slots, onCleared, {
      mount: rt.mount ?? null,
      tables: rt.tables ?? null,
      skip,
      speaker: Number.isInteger(rt.print?.speaker)
        ? rt.print.speaker
        : (Number.isInteger(rt.session?.vmPrintState?.().nameId) ? rt.session.vmPrintState().nameId : -1),
      typingEnd: rt.print ? isRoP5TypingEnd(rt.print.tw) : false,
      voicePlaying,
      backlogOpen: typeof rt.backlogExists === 'function' ? Boolean(rt.backlogExists()) : Boolean(rt.backlog),
    });
  };
  rt.rop5StepChapterClear = rop5StepChapterClear;
  rt.rop5FieldDragStep = rop5FieldDragStep;
  rt.ROP5_PLAY_AUTO_FRAMES = ROP5_PLAY_AUTO_FRAMES;
  rt.rectHit = rectHit;
  rt.rop5InitPlayHudState = roP5InitPlayHudState;
  rt.rop5StepHudControl = roP5StepHudControl;
  rt.rop5UnreadCount = roP5UnreadCount;
  rt.classifyRoP5Flick = classifyRoP5Flick;
  rt.rop5StaffFormRects = rop5StaffFormRects;
  rt.rop5EmitScratchFxSounds = rop5EmitScratchFxSounds;
  rt.rop5SyncChoicePress = roP5SyncChoicePress;
  rt.rop5HandleChoiceRelease = roP5HandleChoiceRelease;
  rt.rop5HandleTalkPanelsRelease = roP5HandleTalkPanelsRelease;
  rt.ROP5_PLAY_TALK_RECT = ROP5_PLAY_TALK_RECT;
  rt.ROP5_LOOP_POS_FORMAT = ROP5_LOOP_POS_FORMAT;
  rt.rop5LoopPosKey = rop5LoopPosKey;
  rt.s8 = s8;
  rt.rop5PosWinsOverBand = rop5PosWinsOverBand;
  rt.ROP5_BOOT_INTRO_CHAPTER = ROP5_BOOT_INTRO_CHAPTER;
  rt.ROP5_INTRO_CLOSEPROC_VIA = ROP5_INTRO_CLOSEPROC_VIA;
  rt.ROP5_PLAY_ENTRY_BLOCK = ROP5_PLAY_ENTRY_BLOCK;
}

function rop5PlayBuildApi(rt, enterChapter) {
  const markExtraRead = (kind, idx) => {
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) return false;
    if (rt.gameSwitch.getSwitchExtra(kind, idx) !== 1) return false;
    rt.gameSwitch.setSwitchExtra(kind, idx, 2);
    rt.doSave(ROP5_HOST_WRITE_POINTS.extraMenuItemRead);
    return true;
  };
  return {
    format: 'roomofprey5-play-v1', newGame: rt.newGame, startBlock: rt.startBlock, enterChapter: enterChapter, continueChapter: rt.continueChapter,
    crossChapter: (node) => rt.crossChapter(node),
    continueAvailableOf: (ch = rt.chapter) => rt.dgFileExists(ch),
    introChapterOf: () => rt.introChapter, introStartUp: rt.introStartUp, introCloseProc: rt.introCloseProc,
    answerGameOverRetry: rt.answerGameOverRetry, dismissPopup: rt.dismissPopup, dismissBoast: rt.dismissBoast, answerPopupTimeUp: rt.answerPopupTimeUp, // [p5-FA/S02] decision legs
    openGameMenu: ({ via = 'host' } = {}) => frozenPlay(rt.openInGameMenu(via)),
    gameMenuMetaOf: () => frozenPlay(rop5PlayGameMenuMeta(rt)),
    openInven: ({ via = 'host', itemSnapshot = null, form = null } = {}) => frozenPlay(rt.openInvenDrawer(via, { itemSnapshot, form })), invenOf: () => rt.invenDrawer,
    invenTouch: (rec) => rt.invenTouch(rec), closeInven: (via = 'host') => rt.closeInvenDrawer(via),
    takeBacklogRequest: () => rt.backlogRequests.shift() ?? null,
    backlogView: () => (rt.backlog ? roP5BacklogView(rt.backlog) : null), backlogOpenOf: () => rt.backlogExists(),
    closeBacklog: (via = 'host') => rt.backlogClose(via), autoModeOf: () => rt.autoMode,
    positionOf: rt.positionOf, resumePosition: rt.resumePosition, // [p5-Y] in-chapter checkpoint (roomofprey5.pos)
    get clearedChapters() { return rt.serverData.clearedChapters(); },
    clearedChaptersOf: () => rt.serverData.clearedChapters(),
    gameSwitchState: () => rt.gameSwitch.snapshot(), // [p5-DA]
    gameSwitchBytes: () => rt.gameSwitch.serializeEvents(), // [p5-DA] the m2 lane shape
    mapBackOf: (idx) => rt.gameSwitch.getSwitchMapBackScpIdx(idx), // [p5-EA] op132's write
    collectionOf: (kind, idx) => rt.gameSwitch.getSwitchCollData(kind, idx), // [p5-S07] P5-C40
    markExtraRead,
    markEndingRead: (idx) => markExtraRead(0, idx),
    extraOf: (kind, idx) => rt.gameSwitch.getSwitchExtra(kind, idx), // [p5-S07-mfix] A-02
    tutorialStateOf: () => rt.gameSwitch.tutorialState(), // GS+0x2c1b1 (op252 @0x11a6e4 / @0x11a750)
    setTutorialSwitch: (idx, val) => rt.gameSwitch.setTutorialSwitch(idx, val),
    selectBefOf: (kind, sel) => rt.gameSwitch.getSwitchSelectBef(kind, sel), // GS+0x2588a K k10
    profileNewReadOf: (idx) => rt.gameSwitch.getSwitchProfileNewRead(idx), // GS+0x259af K k2
    closeProfileMenu: rt.closeProfileMenu,
    frame: rt.frame, paintFrame: rt.paintFrame, suspend: rt.suspend, resume: rt.resume, handleTouch: rt.handleTouch,
    touchCancel: () => rt.handleTouch(Object.freeze({ kind: 'touch', phase: 'cancelled', seq: 0 })),
    takeEnterIntro: () => { const v = rt.enterIntroPending; rt.enterIntroPending = null; return v; },
    // [P5-C31] the live form-37 controller + its CancelBtn verb (ACT3
    // @0x163666): the app shell's back/cancel control calls it; tests and
    // solvers read piece geometry through jigsowOf().
    jigsowOf: () => rt.jigsow,
    cancelJigsow: () => {
      if (!rt.jigsow) return false;
      cancelRoP5Jigsow(rt.jigsow);
      return true;
    },
    doSave: rt.doSave,
    loadDataType: (type, arg) => rt.loadDataType(type, arg, { via: 'host' }),
    noteSaveFailure: rt.noteSaveFailure,
    consumeSaveFailure: rt.consumeSaveFailure,
    restoreSave: rt.restoreSave,
    setSaveGates({ endingReplay: er } = {}) {
      if (typeof er === 'boolean') rt.endingReplay = er;
      return { endingReplay: rt.endingReplay };
    },
    setMainMenuClearEffect: (on) => rt.setMainMenuClearEffect(on === true, 'host'),
    sceneView: rt.sceneView,
    status: rt.status,
    sessionOf: () => rt.session,
    setChapter(ch) {
      if (!Number.isInteger(ch) || ch < 0 || ch > 999) playFail(`chapter ${String(ch)} outside the s16 save range 0..999`);
      rt.chapter = ch;
      return rt.chapter;
    },
    phaseOf: () => rt.phase,
    worldOf: () => rt.world,
    refusalOf: () => rt.refusal,
    dispose() {
      try { if (!rt.mountShared) rt.mount?.dispose?.(); } catch { /* expected: art mount dispose */ }
      rt.fieldSets.clear();
      rt.fieldView = null;
      rt.backlog = null;
      rt.backlogMeasure = { session: null, cache: null };
    },
  };
}

const ROP5_SMALL_GOAL_ACCESSORS = Object.freeze([
  'smallGoalStates', 'getSmallGoalStates', 'smallGoalSlots', 'getSmallGoalSlots',
  'smallGoals', 'getSmallGoals', 'getSwitchSmallGoals', 'getSwitchSmallGoalStates',
  'getSwitchGoalStates', 'goalStates', 'smallGoalStateMap',
]);

function rop5SmallGoalEntry(value) {
  if (Number.isInteger(value)) return value >= 0 ? { idx: value, state: 1 } : null;
  if (!value || typeof value !== 'object') return null;
  const idx = [value.idx, value.goalIdx, value.goal, value.id, value.row, value[0]]
    .find((v) => Number.isInteger(v));
  if (!Number.isInteger(idx) || idx < 0) return null;
  if (value.active === false) return null;
  const rawState = Number.isInteger(value.state) ? value.state : (Number.isInteger(value.status) ? value.status : null);
  const done = value.done === true || value.cleared === true || value.completed === true || rawState === 2;
  const active = rawState === null ? true : (rawState === 1 || rawState === 2);
  return active ? { idx, done } : null;
}

function rop5SmallGoalSources(gs) {
  const sources = [];
  if (!gs) return sources;
  for (const name of ROP5_SMALL_GOAL_ACCESSORS) {
    const value = gs[name];
    if (typeof value === 'function') {
      try { const r = value.call(gs); if (r != null) sources.push(r); } catch { /* expected: optional GameSwitch small-goal accessor unavailable */ }
    } else if (value != null) {
      sources.push(value);
    }
  }
  return sources;
}

function rop5AddSmallGoalEntry(byIdx, value) {
  const entry = rop5SmallGoalEntry(value);
  if (entry && !byIdx.has(entry.idx)) byIdx.set(entry.idx, entry.done);
}

function rop5MergeSmallGoalStateMap(byIdx, source) {
  for (const [key, value] of Object.entries(source)) {
    if (!/^\d+$/.test(key)) continue;
    const idx = Number(key);
    if (Number.isInteger(value)) {
      rop5AddSmallGoalEntry(byIdx, { idx, state: value });
    } else {
      rop5AddSmallGoalEntry(byIdx, { ...(value && typeof value === 'object' ? value : {}), idx });
    }
  }
}

function rop5MergeSmallGoalSource(byIdx, source) {
  if (source instanceof Set) {
    for (const value of source) rop5AddSmallGoalEntry(byIdx, value);
    return;
  }
  if (source instanceof Map) {
    for (const [key, value] of source.entries()) {
      const idx = Number(key);
      if (!Number.isInteger(idx) || idx < 0) continue;
      if (Number.isInteger(value)) rop5AddSmallGoalEntry(byIdx, { idx, state: value });
      else rop5AddSmallGoalEntry(byIdx, { ...(value && typeof value === 'object' ? value : {}), idx });
    }
    return;
  }
  if (Array.isArray(source)) {
    const looksLikeStates = source.length > 7
      && source.every((value) => Number.isInteger(value) && value >= 0 && value <= 3);
    if (looksLikeStates) {
      source.forEach((state, idx) => rop5AddSmallGoalEntry(byIdx, { idx, state }));
    } else {
      for (const value of source) rop5AddSmallGoalEntry(byIdx, value);
    }
    return;
  }
  if (source && typeof source === 'object') rop5MergeSmallGoalStateMap(byIdx, source);
}

function rop5SmallGoalsFromGameSwitch(gs) {
  const byIdx = new Map();
  for (const source of rop5SmallGoalSources(gs)) rop5MergeSmallGoalSource(byIdx, source);
  return byIdx;
}

function rop5SubGoalsForMeta(rt) {
  const goals = rop5SmallGoalsFromGameSwitch(rt?.gameSwitch);
  if (goals.size === 0) return [];
  const out = [];
  for (const [idx, done] of goals) {
    const text = rop5GoalText(rt.tables, idx);
    if (text) out.push({ idx, text, done });
  }
  return out.map((g) => ({ text: g.text, done: g.done }));
}

/** Live GameMenu meta seed (`1_3.bin` regs 49/57): current SET_08 goal + map. */
export function rop5PlayGameMenuMeta(rt) {
  let goalIdx = -1;
  try {
    goalIdx = rt.gameSwitch.getSwitchGoalIdx();
  } catch { /* expected: a fresh GameSwitch still answers goal -1 */ goalIdx = -1; }
  const curMap = rt.session?.mapState?.()?.cur;
  // The mounted room is the one visible behind the pause menu. The VM's
  // transition lane may still refer to the previous room on Continue.
  const fieldMap = Number.isInteger(rt.fieldMap) && rt.fieldMap >= 0 ? rt.fieldMap : curMap;
  return {
    mainGoal: rop5GoalText(rt.tables, goalIdx),
    subGoals: rop5SubGoalsForMeta(rt),
    goalIdx,
    fieldMap: Number.isInteger(fieldMap) && fieldMap >= 0 ? fieldMap : null,
    chapter: Number.isInteger(rt.chapter) ? rt.chapter : null,
  };
}

function rop5IsTalkOverlayOp(op) {
  if (!op) return false;
  if (op.kind === 'print' || op.kind === 'name' || op.kind === 'choice' || op.kind === 'marker') return true;
  const role = typeof op.role === 'string' ? op.role : '';
  if (role === 'auto-mark' || role === 'voice-mark') return true;
  if (op.stage !== 'uiOverlay') return false;
  return role.startsWith('talk-') || role.startsWith('choice-');
}

function rop5SplitTalkOverlay(plan) {
  const baseOps = [];
  const lateOps = [];
  for (const op of plan?.ops ?? []) {
    if (rop5IsTalkOverlayOp(op)) lateOps.push(op);
    else baseOps.push(op);
  }
  if (lateOps.length === 0) return { basePlan: plan, latePlan: null };
  return {
    basePlan: { ...plan, ops: baseOps },
    latePlan: { ...plan, ops: lateOps },
  };
}

function rop5PlayChapterClearPaintTarget(view, rt) {
  const list = Array.isArray(view?.fx) ? view.fx : [];
  const fx = list.find((op) => op?.role === 'chapter-clear-direction' && op.external !== true);
  if (fx) return fx;
  const dir = rt.chapterClearDirection ?? rt.chapterClear ?? null;
  return dir && dir.active ? dir : null;
}

function paintSceneFrame(rt, { repaint = false } = {}) {
    let painted = 0;
    let plan = null;
    let view = null;
    const backlogPaint = rt.backlogPaint;
    const router = rt.router;
    const ctx2d = rt.ctx2d;
    try {
      const { timerPaint, cluePaint, qteOps, renderPaint } = rt.collectSceneDrawState(repaint);
      view = rt.sceneView(timerPaint, qteOps, cluePaint, renderPaint);
      plan = planRoP5Scene(view);
      const assets = rt.sceneRenderAssets();
      if (rt.ctx2d) {
        rop5WithDesignTransform(rt.ctx2d, rt.surface.width, rt.surface.height, () => {
          const overlayAbove = typeof rt.vmScreenYieldsTouch === 'function' && rt.vmScreenYieldsTouch() === true;
          const split = overlayAbove ? rop5SplitTalkOverlay(plan) : { basePlan: plan, latePlan: null };
          painted = paintRoP5Scene(rt.ctx2d, split.basePlan, assets) + rt.paintJigsowOverlay(assets);
          // [G-BL] Form 9 is BELOW every router frame: paint the log first,
          // then the router stack, so GameMenu/SystemMenu/SavePopup modals
          // always sit on top instead of disappearing behind the BackLog.
          painted += backlogPaint(ctx2d, assets);
          if ((router?.stackOf?.() ?? []).length > 0) painted += paintRoP5RouterStack(ctx2d, router, assets, {
            surface: rt.surface,
            tables: rt.tables,
            unreadCount: rt.rop5UnreadCount(rt.gameSwitch, rt.tables),
            gameMenuMeta: rop5PlayGameMenuMeta(rt),
            artMount: rt.mount ?? null,
            cflUiBridge: rt.cflUiBridge ?? null,
          });
          if (split.latePlan) painted += paintRoP5Scene(ctx2d, split.latePlan, assets);
          const chapterClear = rop5PlayChapterClearPaintTarget(view, rt);
          if (chapterClear) {
            painted += paintRoP5ChapterClearDirection(
              rt.ctx2d, chapterClear, assets, { surface: rt.surface, tables: rt.tables },
            );
          }
          const extraPopDrawn = rt.extraPop?.drawn?.() ?? null;
          if (extraPopDrawn) {
            painted += paintRoP5ExtraPop(ctx2d, extraPopDrawn, assets, { surface: rt.surface, tables: rt.tables });
          }
          painted += rt.paintRoP5GoalBanner(rt.ctx2d, assets);
          painted += rt.paintRoP5InvenDrawer(rt.ctx2d, assets);
        });
      } else {
        painted += rt.paintJigsowOverlay(assets);
      }
    } catch (err) {
      rt.refuse(`rop5-play-paint:${String(err?.message ?? err)}`);
    }
    return { painted, plan, view };
  }

function rop5CutsceneLive(rt) {
  return Boolean(rt.ctx2d || typeof rt.art?.loadImage === 'function');
}

function rop5CutsceneArtSet(model) {
  if (Number.isInteger(model?.art)) return model.art;
  if (Number.isInteger(model?.artSet)) return model.artSet;
  return null;
}

function rop5CutsceneLoading(rt, model) {
  if (!rop5CutsceneLive(rt)) return false;
  const artSet = rop5CutsceneArtSet(model);
  if (!Number.isInteger(artSet)) return false;
  if (!(typeof rt.mount?.pendingCount === 'function' && rt.mount.pendingCount() > 0)) return false;
  return typeof rt.mount?.imageAt === 'function' && rt.mount.imageAt(artSet, 0) === null;
}

function stepCutInAndCloseup(rt) {
    // ---- [p5-CA] draw-then-tick (K §3): advance the mounted cut-in / close-up
    // AFTER the paint, and release the park the frame the model self-ends
    // (ProcCutIn IsEnd @0x141d18; ProcCloseup action<=0 @0x141e19 — the close-up
    // ART stays up after the thread release, until a hide op201). Only when the
    // art cache is mounted (the real app); offline the park already
    // advanced as a parked frame in resolveParks, pixels withheld. ----
    if (rt.mount && rt.cutin && !rt.cutin.torn) {
      const loading = rop5CutsceneLoading(rt, rt.cutin);
      rt.cutin = stepRoP5CutIn(rt.cutin, {
        patchPolicy: rt.playPatchPolicy,
        skip: !!rt.session.state().skip, // [p5-EA H-DB2] u8[ev+8] @0x1418dc -> InitCutIn
        // (the fast-forward release leg BB specified; without it the mounted
        // cut-in can only self-end on the art sprite wrap, so a real skip tap
        // never reached it).
        cutData1: rt.mount.cutData(rt.cutin.spriteSet, rt.cutin.img1),
        cutData2: rt.mount.cutData(rt.cutin.spriteSet, rt.cutin.img2),
        pending: rt.mount?.parsed?.(rt.cutin.spriteSet) === undefined,
        ...(loading ? { loading: true } : {}),
      }).model;
      if (roP5CutInDone(rt.cutin)) { rt.session.resolveCutIn(); rt.cutin = null; }
    }
    if (rt.mount && rt.closeup && !rt.closeup.torn) {
      const loading = rop5CutsceneLoading(rt, rt.closeup);
      const s = stepRoP5Closeup(rt.closeup, {
        cutData: rt.mount.cutData(rt.closeup.baseSet, rt.closeup.action),
        pending: rt.mount?.parsed?.(rt.closeup.baseSet) === undefined,
        ...(loading ? { loading: true } : {}),
      });
      rt.closeup = s.model;
      if (rt.closeupPark && roP5CloseupDone(rt.closeup)) {
        rt.closeupPark = null;
        rt.session.resolveCloseup();
      }
    }
  }

export function createRoP5PlayLoop(opts = {}) {
  const rt = { opts };
  rop5BindPlayMethods(rt);
  rop5BindPlayBootHelpers(rt);
  rop5InitPlayA(rt);
  rop5InitPlayA2(rt);
  rop5InitPlayB(rt);
  rop5InitPlayB2(rt);
  rop5InitPlayC(rt);
  function enterChapter(node, entryBlock) { return rop5PlayEnterChapter(rt, node, entryBlock); }
  return rop5PlayBuildApi(rt, enterChapter);
}
