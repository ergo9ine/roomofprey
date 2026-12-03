/**
 * Pack 4 (`검은방 4` / Room of Prey 4) canonical entry & host mount (`E5`, Phase 2C Wave 2).
 *
 * Extracted from `src/app.js` onto the shared `host-shell.js` contract so `?game=4`
 * boots lazily via dynamic `import()` without loading Packs 1–3, 5, or 6.
 */

import { createPackPlugin } from '../../platform/contracts/pack-plugin.js';
import { createHostShell, navigateToPackSelector } from '../../platform/shell/host-shell.js';
import { BoundedAssetCache, PACK_MEMORY_BUDGETS } from '../../platform/adapters/resource-scope.js';
import { bits1LsbGet } from '../../platform/primitives/bitbank.js';
import { ROP4_PACK } from '../../game/registry.js';
import { siteBaseFromUrl, resolveAssetSrc } from '../../resources/assets.js';
import { createGestureGate } from '../../ui/gesture-gate.js';
import { ROP4_DESCRIPTOR } from './descriptor.js';
import { createRoP4PatchPolicy, getActiveRoP4PatchPolicy, setActiveRoP4PatchPolicy } from './core/patches/policy.js';

import {
  createTitleFlow, evalScene0Entry, enterGameFromSave,
} from './core/titleflow.js';
import { launchMinigame, VERDICT_TRIGGER } from './core/minigames/host.js';
import {
  RoP4EndingScreen, isDeathEnding, isGalleryEnding, ROP4_CREDITS_PAIRED_ID,
  getEndingField, countUnlocked, // [p4-H4] ending profile store (bank + 192E/m22 sides)
} from './render/endingscreen.js';
import { buildRoP4RoomDrawList } from './render/scene.js';
import { parseRoP4Markup } from './render/markup.js';
import { layoutRoP4Dialogue, layoutRoP4Select, resolveRoP4SelectSlot } from './render/dialogue.js';
import { selComponent } from './core/select.js'; // [P4-C12] the choice-bar component of the host seam (SetSelectSelMot @0x7f8b8)
import {
  hitIngameControl4, skipRefusedWait4, skipDispatch4, menuPauseLatch4, touchInRegion4,
} from './render/controls.js';
import { tapAction4, touchPhase4, classifyKey4, keyFromEvent4 } from './core/input.js';
import { createInvSeam } from './core/inventory-seam.js';
import { createLiveInvCells } from './core/inventory-live-cells.js';
import { createInvTables4 } from './core/inventory-tables.js';
import { resolveEvtIdx } from './core/events.js';
import {
  makeCursor4, pressCursor4, dragCursor4,
  unlatchCursor4, resetCursorForOp4, resetCursorForSceneLoad4,
  stepCursorDir4,
} from './core/cursor.js';
import {
  ROP4_GAMEOVER_MISS_DISPATCH,
  rop4GameOverMaxFrames, startRoP4GameOverRoll, stepRoP4GameOverRoll, resolveRoP4GameOverFrame, paintRoP4GameOverFrame,
} from './render/gameover.js';
import { createRoP4Boot, rop4LogicalSize, isTimedWait4 } from './core/boot.js';
import { createRoP4AudioPlayer, createRoP4AudioHost } from './ui/audio-host.js';
import {
  peekRoP4Run as peekRoP4RunSave, loadRoP4Profile, saveRoP4Profile, ROP4_OPTION_DEFAULTS,
  peekRoP4Slot, hasRoP4SlotSave, saveRoP4Slot, loadRoP4Slot,
  saveRoP4SlotEvent, loadRoP4SlotEvent, copyRoP4SlotEvent,
  saveRoP4KGame, markRoP4FirstSave,
} from './core/save.js';
import { ROP4_COUNTER_SAVE, ROP4_COUNTER_MENU } from './core/common-record.js';
import { createRoP4QuickSave, rop4QuickSaveRefused, rop4QuickSaveShouldBumpCounter } from './ui/quicksave.js';
import { createEventPresenter } from './ui/eventpresenter.js';
import { createMapSetBack } from './render/map-edge-sliver.js'; // GameFrame::DrawMapSetBack @0x94a64
import { createUiAssets } from './resources/ui-assets.js';
import { isSaveAbleSlot4 } from './core/state.js';
import { umRand4 as rop4MiniRand } from './core/rng.js'; // UtilMgr::UM_Rand @0xd286c (the minigame boards / answers)
import { loadRoP4SpriteDef } from './render/spritedef.js';
import { expandStagedChild } from './render/images.js';
import { buildRoP4CursorPaint4, paintRoP4Cursor, cursorArtRecordName4 } from './render/cursor.js';
import { buildRoP4TimerHud, paintRoP4TimerHud } from './render/timerhud.js';
import { getNativeMxFont, setNativeMxFont } from './render/nativefont.js';
import { createCp949Encoder, createMxFont } from './render/mxtext.js';
import { isItemCursor4, changeCursor4, changeHandCursor4 } from './core/cursor-type.js';
import { CUR4 } from './core/cursor-move.js';
import { createFrontMount, FRONT_PHASE } from './ui/frontmount.js';
import { createRoP4Device } from './ui/device-facade.js';
import { createRoP4OfflineService } from './ui/offline-service.js';
import { createPageHooks } from './ui/page-hooks.js';
import { createCollectServices } from './ui/collection-facade.js';
import { FRAME as ROP4_FRAME } from './ui/framehost.js';
import {
  rop4CreditsRollFromText, createRoP4CreditsState, stepRoP4Credits, rop4CreditsNativeLineCount, rop4CreditsLayout,
  paintRoP4CreditsFrame565,
} from './render/credits.js';
import { createSurface4 } from './render/prim565.js';
import { surface565ToRgba4 } from './render/roompaint.js';

export { ROP4_DESCRIPTOR };

// v6 lambda188 @0x3cea8: readiness/pause is checked at guest delivery.
function hostKeyDeliveryAllowed(hidden = false, ready = true) {
  return ready && !hidden && (typeof document === 'undefined' || document.hidden !== true);
}

const ROP4_BOOT_OPTIONS = new WeakMap();

function readPatchModeParam(options) {
  const explicit = options.patchMode;
  if (explicit === 'strict-original' || explicit === 'patched') return explicit;
  const search = options.search || (typeof location !== 'undefined' ? location.search : '');
  if (!search) return null;
  const qs = new URLSearchParams(search);
  const param = qs.get('patchMode') || qs.get('patch');
  return param === 'strict-original' || param === 'patched' ? param : null;
}

function resolveRoP4PatchPolicy(options) {
  const opts = options || {};
  const injected = opts.patchPolicy ?? opts.policy;
  if (injected && typeof injected.isEnabled === 'function') return injected;
  const mode = readPatchModeParam(opts);
  if (!mode && !opts.overrides && !opts.onPatchFired) return null;
  return createRoP4PatchPolicy({
    mode: mode || getActiveRoP4PatchPolicy().mode,
    overrides: opts.overrides || null,
    onPatchFired: opts.onPatchFired || null,
  });
}

function acquireRoP4PatchPolicy(host) {
  const options = host ? ROP4_BOOT_OPTIONS.get(host) : null;
  if (host) ROP4_BOOT_OPTIONS.delete(host);
  const explicitPatchPolicy = resolveRoP4PatchPolicy(options);
  const prevPatchPolicy = explicitPatchPolicy ? getActiveRoP4PatchPolicy() : null;
  if (explicitPatchPolicy) setActiveRoP4PatchPolicy(explicitPatchPolicy);
  return {
    explicitPatchPolicy,
    prevPatchPolicy,
    rop4PatchPolicy: explicitPatchPolicy || getActiveRoP4PatchPolicy(),
  };
}

function releaseRoP4PatchPolicy(patchCtx) {
  if (patchCtx?.explicitPatchPolicy && patchCtx.prevPatchPolicy) {
    setActiveRoP4PatchPolicy(patchCtx.prevPatchPolicy);
  }
}

function rop4Vibrate(ms) {
  try { navigator.vibrate?.(ms); } catch { /* expected: browser-only adaptation */ }
}

function rop4IgnoreHostTarget(event) {
  let cur = event?.target;
  if (!cur) return false;
  if (typeof cur.closest === 'function') {
    return Boolean(cur.closest('#account-shell, #rop4-shell, button, a, input, select, textarea'));
  }
  while (cur) {
    const tag = String(cur.tagName ?? '').toLowerCase();
    if (cur.id === 'account-shell' || cur.id === 'rop4-shell'
      || tag === 'button' || tag === 'a' || tag === 'input' || tag === 'select' || tag === 'textarea') {
      return true;
    }
    cur = cur.parentNode ?? cur.parentElement ?? null;
  }
  return false;
}

const ROP4_ONLINE_PAUSE_FRAMES = new Set(['BuyCollection', 'Community', 'MiniGamePage', 'Redeem']);
const ROP4_PLAYTIME_FRAMES = new Set([
  'CharMenu', 'Keyword', 'ColEnd', 'Mission', 'Timeline', 'MiniMap',
  'ProfileBase', 'CollectDetail', 'CostumePageBase', 'CostumePageList',
  'CostumePageIndividually', 'CostumePageBuy',
]);
// EventMgr SetTextScript ops owned by the native event frame (65 DrawTextBackGround @0x84530 added).
const ROP4_EVENT_TEXT_OPS = new Set([55, 56, 57, 58, 61, 63, 65, 66, 67, 69, 71, 72, 73, 74, 78]);

function bindRoP4HostBoundary(bindFn, gesture, isLive, point, signal, release) {
  return bindFn({ gesture, isLive, point, ignore: rop4IgnoreHostTarget, signal, release });
}

/** GAME-PACK 4 in-game boot (pack-scoped, `?game=4`): title flow -> new
 *  game -> scene 0 -> the 0 -> 48/163 funnel, with the scene renderer,
 *  dialogue layout and input layer connected.
 *
 *  Native shape (all `libroomofprey4.arm32`; module citations, not new
 *  claims): boot chain `dynamic_ctor @0x98b50` -> (1,1) TitleFrame ->
 *  splash -> (1,0) MenuFrame -> entry 0 -> (1,10) GameStart -> button ->
 *  (2,11) NewLoad -> slot -> (1,2) GameFrame -> scene 0 entry (buy-gate
 *  -> 48/163) — driven here through src/game/rop4/titleflow.js
 *  (createTitleFlow/evalScene0Entry). Scene pixels come from
 *  src/render/rop4/scene.js (buildRoP4RoomDrawList), dialogue boxes from
 *  src/render/rop4/markup.js + dialogue.js (parseRoP4Markup ->
 *  layoutRoP4Dialogue; selects layoutRoP4Select), room taps from
 *  src/game/rop4/input4.js (tapAction4/touchPhase4 -> trigger 2 dispatch
 *  via DoingOkKey @0x5f38c).
 *
 *  Hand-offs (module-author specs, followed verbatim, never reinvented):
 *  - op34 -> minigame host: `execOp34 @0x8b814` in `src/packs/rop4/core/vm.js`
 *    parks `wait === 'minigame'` via `launchMinigame({ gameIdx, prompt, winEvt: d8,
 *    loseEvt: d9, data })`; live frames run via `rop4MiniSync`/`rop4MiniProcess`/
 *    `rop4MiniCommit`, and `rop4FeedVerdict(miniSession, won)` routes directly into
 *    the live VM wait via `rop4MiniCommit` -> `session.resolveMinigame(win)` in
 *    native `@0x89810` order (`TimerPause(1)`, `FreeMiniGame`, `StopScript`,
 *    `CheckAndDoEvent(-1, winEvt/loseEvt)`).
 *  - op26/op111 -> ending screen: RoP4EndingScreen per
 *    src/render/rop4/endingscreen.js (death ids 0..34 hold the op26
 *    gameover wait @0x870c0; gallery ids 35..39 carry none; credits run
 *    ONLY when the same chunk carries op43 — attested ending 35 only).
 *    Both op111 (ending+quicksavePrompt) and op43 (`LoadStaff @0x83630` /
 *    `resolveCredits`) are implemented in `src/packs/rop4/core/vm.js`.
 *  - Audio decodes (src/resources/rop4/audio.js) are sibling-owned: never
 *    touched here (no import, no stub, no fake playback). The collection
 *    model (src/render/rop4/collection.js) is mounted by the ColEnd (5,8)
 *    gallery over the hub's comp 6 (gallery-mount.md §5).
 *
 *  Pack orientation is NOT decided here: the host already locks it from
 *  the registry via getPackOrientation(getActiveGamePack()) (landscape
 *  for game 4). Title captions are art, not text (unaudited pixels), so
 *  the title stage is the pack-4-owned DOM shell below, never a fake
 *  canvas painting. */

/**
 * Project a viewport pointer point into Pack 4 logical coordinates (`400x240`),
 * matching the shipped v6 `classes.dex` `FixedRenderGeometry` (`<init>` codeOff
 * 247340, `touchX` codeOff 247032, `touchY` codeOff 247112) and
 * `MainActivity$GameSurface.{onMeasure,onSurfaceChanged,onTouchEvent}`
 * (codeOff 249836, 250000, 247928; v4 `@0x3c4b8`):
 *   `scale = min(viewW / logicalW, viewH / logicalH)`
 *   `marginX = (viewW - logicalW * scale) * 0.5`
 *   `marginY = (viewH - logicalH * scale) * 0.5`
 *   `x = clamp(trunc((rawX - marginX) / scale), 0, logicalW - 1)`
 *   `y = clamp(trunc((rawY - marginY) / scale), 0, logicalH - 1)`
 * Letterbox-bar touches clamp to the nearest frame edge pixel.
 */
export function projectRoP4TouchPoint({
  clientX,
  clientY,
  rect,
  logicalWidth = 400,
  logicalHeight = 240,
}) {
  const lw = Math.max(1, Number(logicalWidth) || 400);
  const lh = Math.max(1, Number(logicalHeight) || 240);
  const viewW = Math.max(1, Number(rect?.width) || 0);
  const viewH = Math.max(1, Number(rect?.height) || 0);
  const scale = Math.min(viewW / lw, viewH / lh);
  const marginX = (viewW - lw * scale) * 0.5;
  const marginY = (viewH - lh * scale) * 0.5;
  const rawX = (Number(clientX) || 0) - (Number(rect?.left) || 0);
  const rawY = (Number(clientY) || 0) - (Number(rect?.top) || 0);
  const x = Math.max(0, Math.min(lw - 1, Math.trunc((rawX - marginX) / scale)));
  const y = Math.max(0, Math.min(lh - 1, Math.trunc((rawY - marginY) / scale)));
  return { x, y };
}

export async function startRoP4(hostShell = null) {
  const host = hostShell ?? createHostShell({ pack: ROP4_PACK, setDataPack: true });
  const {
    canvas, startBtn, newcycleBtn, gate, notify, reportError, inspect,
    shouldSkipVisibleBlurForFocusLoss, isEditableKeyTarget, bindPackHostInput,
  } = host;
  const fetchJson = async (rel) => {
    const url = new URL(`${ROP4_DESCRIPTOR.dataBase}${rel}`, location.href);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`자료를 불러오지 못했습니다: ${rel}`);
    return response.json();
  };
  const rop4PatchCtx = acquireRoP4PatchPolicy(host);
  const { rop4PatchPolicy } = rop4PatchCtx;
  const sessionAbort = typeof AbortController === 'function' ? new AbortController() : null;
  const listenerOpts = sessionAbort ? { signal: sessionAbort.signal } : undefined;
  const captureOpts = sessionAbort ? { capture: true, signal: sessionAbort.signal } : true;
  const token = gate.issue();
  try {
    notify('검은방 4 자료를 불러오는 중…');
    const [content, textbanks] = await Promise.all([
      fetchJson('content.json'),
      fetchJson('textbanks.json'),
    ]);
    if (!gate.isCurrent(token)) {
      releaseRoP4PatchPolicy(rop4PatchCtx);
      return;
    }
    if (!content || content.format !== 'roomofprey4-content-v1'
      || !Array.isArray(content.endings) || content.endings.length !== 40) {
      throw new Error('rop4 boot: content.json is not the 40-ending roomofprey4-content-v1');
    }
    canvas.dataset.game = '4';
    canvas.dataset.rop4State = 'title';
    canvas.dataset.rop4PatchMode = rop4PatchPolicy.mode;
    // [p4-H3] `tap-mapping-bakes-400x240` (second half): the mapper reads the
    // LIVE halves, so the halves must BE the landscape playfield from mount —
    // the shared pack-1 Renderer constructor bakes portrait 240x400 before
    // dispatch (src/render/renderer.js:187) and the old code papered over it
    // with the baked literals. Native basis: the registry lock
    // (`ROP4_PACK.orientation 'landscape'`, screenOrientation=0) + the
    // 400x240 playfield (`rop4LogicalSize()`, getGraphics @0x97c1c); the
    // funnel boot re-applies the same size (boot.js mount), so this is the
    // title-phase twin of that resize, never a new geometry claim.
    {
      const mount = rop4LogicalSize();
      canvas.width = mount.width;
      canvas.height = mount.height;
    }
    if (startBtn) startBtn.hidden = true;
    if (newcycleBtn) newcycleBtn.hidden = true;

    // ---- title-flow driver (pure shell machine; VM untouched) ----
    const flow = createTitleFlow({ content });
    flow.boot();
    // the shell record of the title flow (the frames own navigation now): popping an empty record is not an error
    const rop4FlowBack = (o) => { try { flow.back(o); } catch { /* record only */ } };
    canvas.dataset.rop4Phase = 'splash';
    notify('타이틀 — 검은방 4 (터치하여 시작)');
    // Pointer sample in pack-4 LOGICAL pixels: client px are scaled by the
    // canvas CSS rect against the LIVE mounted halves (the same read the
    // room-tap cursor frame and the dialogue/select paths make —
    // getGraphics @0x97c1c, never a baked literal), and every DISPLAY number
    // the mounts below consume is read live from the canvas
    // (the cursor frame) — never baked.
    // [p4-H3] tap-mapping-bakes-400x240: the mapper scales client px by the
    // LIVE canvas halves (`canvas.width`/`canvas.height` — the browser-side
    // getGraphics @0x97c1c read; the boot mounts from rop4LogicalSize() and
    // the dialogue/select paths already read the halves live per tap). The
    // registry halves (`rop4LogicalSize()`, the SAME source the boot mount
    // uses) are the pre-boot fallback for the title-phase surfaces — never
    // literals: a registry/logical drift moves the mapper with it.
    const rop4CanvasPx = (event) => {
      const rect = canvas.getBoundingClientRect();
      const live = rop4LogicalSize();
      const logicalW = Number(canvas.width) > 0 ? Number(canvas.width) : live.width;
      const logicalH = Number(canvas.height) > 0 ? Number(canvas.height) : live.height;
      // [rop4-parity-room] v6 `FixedRenderGeometry.touchX/touchY` (classes.dex codeOff 247032/247112) &
      // `MainActivity$GameSurface.onSurfaceChanged/onTouchEvent` (codeOff 250000/247928; v4 `@0x3c4b8`):
      // `(int)((raw - margin) / touchScale)` (float-to-int truncation) clamped to [0, logicalW - 1] x [0, logicalH - 1].
      return projectRoP4TouchPoint({
        clientX: event.clientX,
        clientY: event.clientY,
        rect,
        logicalWidth: logicalW,
        logicalHeight: logicalH,
      });
    };

    // ---- pack-4 save wiring (RoP4 job only): persistence through the host.
    // The browser host owns storage; the VM owns the checkpoint bytes
    // (`src/game/rop4/save4.js` envelopes `exportRoP4Checkpoint` verbatim).
    // The mechanism is the one packs 2 and 3 use: injected localStorage-like
    // storage under the pack-namespaced keys (`roomofprey4.save.run` /
    // `roomofprey4.profile` from `ROP4_PACK.storage`), JSON envelopes,
    // corrupt-fails-closed. All dataset keys below are `rop4*` (no
    // RoP1/RoP2/RoP3 reader touches them).
    const rop4StorageOf = () => {
      try {
        return typeof localStorage !== 'undefined' ? localStorage : null;
      } catch { return null; }
    };
    // New-game vs Continue arming. The title flow's `saveExists` argument is
    // the overwrite guard (a save a FRESH game would destroy), not the
    // Continue gate: the host gates Continue on the stored run itself and
    // always drives the noSave arms, so the committed contract is used
    // exactly as proven (`gameStartButton(1)` -> (2,12), occupied slot ->
    // (1,2)) with no titleflow edit.
    let rop4EnterMode = 'new';
    // Continue gate before any scene boot exists: probe the stored run
    // directly through the transport (the boot seam delegates to the same
    // probe once it exists). False, never a throw, without storage.
    const rop4HasRunSaveDirect = () => {
      try {
        const storage = rop4StorageOf();
        if (!storage) return false;
        const peeked = peekRoP4RunSave(storage);
        return !!peeked && peeked.ok === true;
      } catch { return false; }
    };
    const rop4PublishSave = (key, value) => {
      try {
        if (value === null || value === undefined) delete canvas.dataset[key];
        else canvas.dataset[key] = String(value);
      } catch { /* dataset publish is best-effort */ }
    };

    // ---- minigame hand-off adapter (op34 spec, minigame-host.js NOTE) ----
    // op34 width-4 operands [gameIdx @ev+0xd6][strTok @ev+0xd7][win @ev+0xd8]
    // [lose @ev+0xd9]; d8 = WIN, d9 = LOSE (FinishMiniGame @0x89810).
    const rop4DispatchLog = [];
    function rop4LaunchForOp34({ gameIdx, prompt = null, winEvt, loseEvt, data = {} }) {
      return launchMinigame({ gameIdx, prompt, winEvt, loseEvt, data });
    }
    function rop4FeedVerdict(miniSession, won) {
      const vm = rop4Boot?.session ?? null;
      const target = miniSession ?? vm?.minigame ?? null;
      if (!target) return null;
      const win = won === true;
      // Native order @0x89810: TimerPause(1), FreeMiniGame (ev+0xf4=2, UI
      // 0x13 re-enable), StopScript, then CheckAndDoEvent(ev, trigger 0xFF,
      // bool ? ev+0xf5 : ev+0xf6). When the live VM is parked on this op34
      // wait, deliver directly through rop4MiniCommit -> resolveMinigame(win).
      if (vm && vm.wait === 'minigame' && vm.minigame === target) {
        const verdict = rop4MiniCommit({ bool: win });
        const entry = {
          timerPause: 1,
          freeMiniGame: true,
          trigger: VERDICT_TRIGGER,
          event: verdict.event,
          bool: verdict.win === true,
          live: true,
        };
        rop4DispatchLog.push(entry);
        rop4PublishSurface('rop4MinigameVerdict', `${entry.bool ? 'win' : 'lose'}:${entry.event}`);
        void rop4SurfaceTail();
        return { trigger: VERDICT_TRIGGER, event: entry.event, bool: entry.bool, live: true };
      }
      // Detached standalone minigame session (unit/host adapter without live VM wait).
      const dispatch = target.resolve(win);
      if (dispatch === null) return null;
      rop4DispatchLog.push({
        timerPause: 1,
        freeMiniGame: true,
        trigger: VERDICT_TRIGGER,
        event: dispatch.event,
        bool: dispatch.bool,
        live: false,
      });
      return dispatch;
    }

    // ---- ending hand-off adapter (op26/op111 spec, endingscreen.js NOTE) ----
    function rop4BeginEnding({ endingId, gameoverInChunk, creditsInChunk = false, trailingTexts = [] }) {
      const screen = new RoP4EndingScreen({ endings: content.endings });
      screen.start({ endingId, gameoverInChunk, creditsInChunk, trailingTexts });
      canvas.dataset.rop4Ending = String(endingId);
      return screen;
    }

    // ---- room render + dialogue + input adapters (connected call sites) ----
    function rop4RenderRoom({ scene, mapFile, bg }) {
      return buildRoP4RoomDrawList({ scene, mapFile, bg });
    }
    function rop4LayoutDialogue(body, what = 'chunk') {
      return layoutRoP4Dialogue(parseRoP4Markup(body, what), what);
    }
    function rop4LayoutSelect(group, what = 'select') {
      return layoutRoP4Select(group, what);
    }
    // One tap all the way to the cond-chunk resolution (placement +
    // resolveEvtIdx; trigger 2 via DoingOkKey @0x5f38c when the caller
    // dispatches the hit). Pure: the caller owns dispatch.
    function rop4TapAt(decodedMap, sceneRecord, x, y) {
      return tapAction4(decodedMap, sceneRecord, x, y);
    }
    // Input-layer seams (input4.js/events4.js): key classification
    // (IsOkKey @0x93dcc / skip arm @0x86310 / IsDirectionKey @0x93d8c),
    // touch-phase routing (GameFrame::Touch_Proc @0x94ca8) and the raw
    // evtIdx -> cond-chunk resolution (DoEvent @0xa0010).
    function rop4KeyKind(mask) {
      return classifyKey4(mask);
    }
    function rop4TouchPhase(phase, insideFrame) {
      return touchPhase4(phase, insideFrame);
    }
    function rop4ResolveEvt(sceneRecord, evtIdx) {
      return resolveEvtIdx(sceneRecord, evtIdx);
    }

    // ---- pack-4-owned title shell (DOM only under ?game=4) ----
    let shell = document.getElementById('rop4-shell');
    if (!shell) {
      shell = document.createElement('div');
      shell.id = 'rop4-shell';
      shell.setAttribute('data-rop4-shell', '1');
      document.body.appendChild(shell);
    }
    shell.hidden = false;
    const paint = (title, buttons) => {
      if (!gate.isCurrent(token)) return;
      shell.replaceChildren();
      const head = document.createElement('p');
      head.textContent = title;
      shell.appendChild(head);
      for (const { label, disabled, onClick } of buttons) {
        const button = document.createElement('button');
        button.textContent = label;
        button.disabled = disabled === true;
        button.setAttribute('data-rop4-control', label);
        button.addEventListener('click', () => { void onClick(); });
        shell.appendChild(button);
      }
    };
    // Pack-4 live scene boot (RoP4 job only): the browser host enters a
    // scene through src/game/rop4/boot.js — landscape mount, VM funnel,
    // committed draw-call list, dialogue layout, input4 tap routing. All
    // dataset keys below are `rop4*` (no RoP1/RoP2/RoP3 reader touches
    // them) and every listener installed here is removed when a newer
    // request generation supersedes this boot.
    let rop4Boot = null;
    let rop4Frontend = null;
    const rop4Gesture = createGestureGate();
    let rop4HostBoundary = null;
    const rop4InputLive = () => hostKeyDeliveryAllowed(rop4AppHidden,
      gate.isCurrent(token) && (rop4Boot !== null || rop4Frontend?.fe != null));
    // The resident GameData (native: ONE gd shared by the title, the game and the collection frames): the running boot, else the boot of
    // the game that quit to the title (its in-memory lanes / banks survive until the next New Game), else a menu boot made at title time.
    let rop4Resident = null;
    let rop4MenuBoot = null;
    let rop4MenuBootPromise = null;
    const rop4ResidentBoot = () => rop4Boot ?? rop4Resident ?? rop4MenuBoot;
    let rop4Preview = null; // { scene, fxMark } while the ending replay of the collection runs on the GameFrame (see rop4PreviewCheck)
    // ---- pack-4 stepped cursor state (cursor-build.md §4) ----------------
    // ONE cursor session per game session, created in showFunnel AFTER the
    // room bank syncs and the first frame paints: frame = the LIVE canvas
    // halves (getGraphics @0x97c1c — never a literal), bg = the staged room
    // dims from boot.roomDims() (CONSTANT-RAM @0x5f8cc). `rop4WorldGesture`
    // marks the press that fell through the overlay branches into the press
    // arm; the confirm runs on pointerup. `rop4CursorFxSeen` /
    // `rop4CursorSceneId` drive the drain seam: every `moveCenter` session
    // effect (op14 @0x8b524 -> MoveCenter) recenters, and every bank
    // re-anchor (scene-load reset @0x9696c/@0x96c08) re-centers the cursor
    // on the ARRIVING room's staged dims.
    let rop4Cursor = null;
    let rop4CanvasTouch = false; // the canvas pointer handlers are installed once per startRoP4 generation
    let rop4BarTouch = false; // the letterbox-bar pointer forwarders are installed once per startRoP4 generation
    let rop4WorldGesture = false;
    let rop4CursorSceneId = null;
    let rop4CursorFxSeen = 0;
    const rop4CursorFrameLive = () => ({
      x0: 0, y0: 0, w: Number(canvas.width), h: Number(canvas.height),
    });
    // [p4-room] the world cursor lives in the shipped Cursor:: cells over the
    // LIVE camera (cursormove4.js, replayed against the ARM code): map-space
    // x/y, touch mapped through viewX/curX, scroll through MoveX/MoveY.
    // `EventMgr::CanMoveMap @0x7ddd8`: edgeMap[dir] (s8) > 0 arms the edge.
    const rop4CursorWorld = () => ({
      camera: () => rop4Boot.session.game.cameraFx4,
      map: () => { const d = rop4Boot.roomDims(); return { imgW: d.w, imgH: d.h }; },
      canMoveMap: (dir) => dir >= 0 && dir <= 3
        && (((rop4Boot.session.game.edgeMap?.[dir] ?? 0) << 24) >> 24) > 0,
      checkCtx: () => rop4Boot.objectCheckCtx(),
      screen: { w: Number(canvas.width) > 0 ? Number(canvas.width) : 400, h: Number(canvas.height) > 0 ? Number(canvas.height) : 240 },
    });
    const rop4ReanchorCursor = () => {
      // ChangeLoadRes @0x9696c / LoadGameRes @0x96c08: scene-load recenter.
      if (!rop4Boot) return;
      let dims = null;
      try { dims = rop4Boot.roomDims(); } catch { dims = null; }
      if (dims) {
        // The arriving bank carries NEW bg halves — rebase the whole session
        // (fresh MoveCenter at the live disp centre on the new clamp
        // window); this IS the scene-load reset with its runtime inputs.
        try {
          rop4Cursor = makeCursor4({ frame: rop4CursorFrameLive(), bg: dims, world: rop4CursorWorld() });
          rop4Boot.session.cursorSession4 = rop4Cursor; // the scripted cursor ops (9..12) move THIS cursor
        } catch { /* live halves non-integer: keep the plain reset */ }
        return;
      }
      if (rop4Cursor) resetCursorForSceneLoad4(rop4Cursor);
    };
    const rop4MaybeReanchorCursor = () => {
      if (!rop4Boot || !rop4Cursor) return;
      if (rop4CursorSceneId !== rop4Boot.currentSceneId) {
        rop4CursorSceneId = rop4Boot.currentSceneId;
        rop4ReanchorCursor();
      }
    };
    const rop4CursorDrainEffects = () => {
      if (!rop4Boot) return;
      try {
        const fresh = rop4Boot.session.effects.slice(rop4CursorFxSeen);
        // op14 @0x8b524 (DEFAULT @0x8ae10): MoveCenter recenters. op25/46/61
        // arms push no moveCenter effect — the cursor persists there
        // (CURSOR4_RESET_OPS pin), so nothing else resets.
        for (const e of fresh) {
          if (e?.type === 'moveCenter' && rop4Cursor) resetCursorForOp4(rop4Cursor, 14, e.flag ? 1 : 0);
        }
      } catch { /* the cursor seam never breaks a drain */ }
      rop4CursorFxSeen = rop4Boot.session.effects.length;
    };
    // Pack-4 audio playback (RoP4 job only): the VM records bgm/sound/
    // soundStop effects; fresh ones become staged-track playback through
    // the pack-4 audio host (disjoint BGM/SFX namespaces, 100-restore
    // replays the last playable, negative stops). All dataset keys below
    // are `rop4Audio*` (no RoP1/RoP2/RoP3 reader touches them); the player
    // owns only elements it created (never the shared audioOwner, whose
    // RoP1-native loop/restart semantics are unverified for pack 4).
    let rop4AudioCursor = 0;
    // Pack-4 dialogue paging (dialogue job): the VM publishes ONE dialogue
    // wait per string and knows nothing of pages (no VM-visible page budget
    // — paging lives in TickTextBox @0x84a50 / IsTalkState @0x7e6c4 UI
    // state), so the host owns the page turn keyed to the live line,
    // mirroring the pack-2 precedent (rop2DialoguePaging). Reset on every
    // new line and on every whole-string advance below.
    let rop4DialoguePaging = { key: null, pageIndex: 0, pageCount: 0 };
    // Audio elements live in a dedicated body-level container, NEVER in the
    // title shell: `paint()` calls `shell.replaceChildren()` on every phase
    // change, which would detach a shell-homed element mid-track.
    let rop4AudioBox = document.getElementById('rop4-audio');
    if (!rop4AudioBox) {
      rop4AudioBox = document.createElement('div');
      rop4AudioBox.id = 'rop4-audio';
      rop4AudioBox.setAttribute('data-rop4-audio', '1');
      try { document.body.appendChild(rop4AudioBox); } catch { /* attach is best-effort */ }
    }
    const rop4AudioPlayer = createRoP4AudioPlayer({
      patchPolicy: rop4PatchPolicy,
      createAudio: (src) => {
        const el = new Audio(src);
        try { el.style.display = 'none'; } catch { /* tag is best-effort */ }
        try { rop4AudioBox.appendChild(el); } catch { /* attach is best-effort */ }
        return el;
      },
    });
    try {
      // A superseded generation's elements never linger into the new one.
      for (const stale of rop4AudioBox.querySelectorAll('audio[data-rop4]')) stale.remove();
    } catch { /* cleanup is best-effort */ }
    const rop4PublishAudio = (key, value) => {
      try {
        if (value === null || value === undefined) delete canvas.dataset[key];
        else canvas.dataset[key] = String(value);
      } catch { /* dataset publish is best-effort */ }
    };
    /** Play the VM audio effects recorded since the last drain. */
    const drainRoP4Audio = () => {
      if (!gate.isCurrent(token) || !rop4Boot) return null;
      let descriptors = [];
      try {
        const fresh = rop4Boot.session.effects.slice(rop4AudioCursor);
        rop4AudioCursor = rop4Boot.session.effects.length;
        descriptors = rop4Boot.audioHost.consumeEffects(fresh);
      } catch (error) {
        rop4PublishAudio('rop4AudioError', String(error?.message ?? error).slice(0, 160));
        return null;
      }
      let bgm = null;
      let sfx = null;
      for (const descriptor of descriptors) {
        if (!descriptor || typeof descriptor.action !== 'string') continue;
        try {
          if (descriptor.kind === 'bgm') {
            rop4AudioPlayer.playBgm(descriptor);
            if (descriptor.action === 'play') {
              bgm = `play:${descriptor.bgmId}`;
              rop4PublishAudio('rop4AudioBgmSrc', descriptor.src);
            } else if (descriptor.action === 'stop') {
              bgm = 'stop';
            } else if (descriptor.action === 'none') {
              bgm = `none:${descriptor.reason ?? 'none'}`;
            } else {
              bgm = `skip:${descriptor.reason ?? 'skip'}`;
            }
          } else if (descriptor.kind === 'sfx' && descriptor.action === 'play') {
            rop4AudioPlayer.playSfx(descriptor);
            sfx = `play:${descriptor.byte}`;
          }
        } catch (error) {
          rop4PublishAudio('rop4AudioError', String(error?.message ?? error).slice(0, 160));
        }
      }
      if (bgm !== null) rop4PublishAudio('rop4AudioBgm', bgm);
      if (sfx !== null) rop4PublishAudio('rop4AudioSfx', sfx);
      try {
        const snap = rop4AudioPlayer.snapshot();
        rop4PublishAudio('rop4AudioBlocked', snap.blocked ? '1' : null);
        if (snap.error) rop4PublishAudio('rop4AudioError', snap.error);
      } catch { /* snapshot is best-effort */ }
      return descriptors;
    };
    // [P4-C08] An async tail re-checks the game between its paint and its publish: the pump may have left it for the title
    // menu while the paint was awaited (rop4TitleReturnCheck -> rop4QuitToTitle sets rop4Boot = null). True when it is gone.
    const rop4TailGone = () => !gate.isCurrent(token) || !rop4Boot;
    const publishRoP4Drain = (drain, frame) => {
      canvas.dataset.rop4Scene = String(drain.sceneId);
      canvas.dataset.rop4Map = String(drain.mapId);
      canvas.dataset.rop4Wait = drain.wait ?? 'idle';
      canvas.dataset.rop4Canvas = `${canvas.width}x${canvas.height}`;
      if (drain.wall) canvas.dataset.rop4Wall = String(drain.wall).slice(0, 300);
      else delete canvas.dataset.rop4Wall;
      if (drain.parked) canvas.dataset.rop4Parked = String(drain.parked);
      else delete canvas.dataset.rop4Parked;
      canvas.dataset.rop4Transitions = JSON.stringify(drain.transitions ?? []);
      if (drain.dialogue?.layout?.stats) {
        canvas.dataset.rop4DialoguePages = String(drain.dialogue.layout.stats.pageCount);
      } else delete canvas.dataset.rop4DialoguePages;
      if (drain.dialogue?.caption) canvas.dataset.rop4Caption = String(drain.dialogue.caption).slice(0, 120);
      else delete canvas.dataset.rop4Caption;
      if (frame) {
        canvas.dataset.rop4Calls = String(frame.calls);
        canvas.dataset.rop4Painted = String(frame.painted);
        canvas.dataset.rop4Sprites = String(frame.spritesPainted);
      }
      canvas.dataset.rop4AudioTracks = String(rop4Boot?.audioTracks?.length ?? 0);
      if (rop4Boot?.audioFirstSrc) canvas.dataset.rop4AudioFirst = String(rop4Boot.audioFirstSrc);
      else delete canvas.dataset.rop4AudioFirst;
      // Refresh the scene line here rather than at boot: eleven publish paths
      // reach this function and only boot used to notify, so the line sat on
      // the first room for an entire four-map walk.
      // Cursor drain seam (cursor-build.md §4): op14 `moveCenter` session
      // effects recenter the stepped cursor and every bank re-anchor runs
      // the scene-load reset — BEFORE the notify so all eleven publish
      // paths feed the same seam.
      rop4CursorDrainEffects();
      rop4MaybeReanchorCursor();
      // [p4-H4] Every publish edge is a mount/unmount edge for the four
      // host-resolved surfaces (minigame/QTE/battle/ending prompt); the
      // ending's profile store runs here too (2-bit bank + 192E + m22).
      rop4SyncSurfaces(drain);
      notify(`검은방 4 — 장면 ${drain.sceneId} (대기 ${drain.wait ?? 'idle'})`);
    };
    // Shared canvas-chrome helpers (route/item-popup/inventory): hoisted
    // beside the tap handlers (cursor-build.md §4 split) so the press,
    // release and drain tails all reach them.
    // [p4-H2] ---- pack-4 frame painter: staged composites + per-frame hooks ----
    // One `images/<asset>.json` fetch/expand cache for every host-side
    // composite below (the bar-strip precedent): children
    // are resolved to {w,h,rgba} rasters by `expandStagedChild`, never
    // hand-authored, and a missing asset resolves to null (fail closed).
    const ROP4_HOST_BUDGET = PACK_MEMORY_BUDGETS[4];
    const rop4ChildCache = new BoundedAssetCache({
      maxBytes: Math.floor(ROP4_HOST_BUDGET * 0.34),
      sizeOf: (kids) => (Array.isArray(kids) ? kids.reduce((a, k) => a + (k?.rgba?.byteLength ?? 0), 0) : 64),
    });
    const rop4StagedChildren = async (asset) => {
      if (rop4ChildCache.has(asset)) return rop4ChildCache.get(asset);
      try {
        const doc = await fetchJson(`images/${asset}.json`);
        const kids = (doc?.children ?? []).map((c) => (c
          ? { w: c.w, h: c.h, rgba: expandStagedChild(c) } : null));
        rop4ChildCache.set(asset, kids);
        return kids;
      } catch {
        rop4ChildCache.set(asset, []);
        return [];
      }
    };
    const rop4StagedChild = async (asset, child = 0) => {
      const kids = await rop4StagedChildren(asset);
      return kids[child] ?? null;
    };
    // MEM-07: key by Uint8Array object identity (not w/h/first-2-bytes string) so
    // distinct rasters sharing dimensions & transparent corner bytes never collide.
    const rop4RasterCanvases = new BoundedAssetCache({
      maxBytes: Math.floor(ROP4_HOST_BUDGET * 0.34),
      autoReleaseDrawable: true,
    });
    const rop4RasterCanvas = (raster) => {
      if (!raster || !raster.rgba) return null;
      const key = raster.rgba;
      if (rop4RasterCanvases.has(key)) return rop4RasterCanvases.get(key);
      try {
        const cv = document.createElement('canvas');
        cv.width = raster.w;
        cv.height = raster.h;
        const cx = cv.getContext('2d');
        cx.putImageData(new ImageData(new Uint8ClampedArray(raster.rgba), raster.w, raster.h), 0, 0);
        rop4RasterCanvases.set(key, cv);
        return cv;
      } catch { return null; }
    };
    // ---- per-frame overlay hooks (audit `cursor-reticle-never-painted`,
    // `timer-hud-never-painted`, `showtitle-card-not-painted`) ----
    // The paintSceneFrame wrapper: the live session state supplies the
    // dialogue mode cell and the host debug flag (op81's title card is the
    // VM's own Draw, painted by boot.js from session.showTitleDraw4 [P4-C27]);
    // after every room composite the countdown clocks and the cursor
    // reticle composite on top (native `GameFrame::PostRender @0x96294`
    // order: popup/camera in the map pass, DrawTimer `@0x9653c`, then the
    // cursor arm `@0x962e4/@0x962e8` every state).
    let rop4LastFrameArgs = { caption: null };
    // [rop4-parity-text] the native event frame state (functions below, next to rop4SurfaceTail)
    let rop4Event = null; // { presenter, key, kind, op } while a native box is up
    let rop4EventPresenter = null;
    let rop4EventLoading = false;
    // [P4-C12 CS-02] a sync asked for while a mount is in flight (a later park published during the await): replayed once that mount settles
    let rop4EventSyncAgain = false;
    let rop4EventSnap = null; // the room frame under the event layer (ImageData)
    let rop4EventSnapDirty = true;
    let rop4EventInputs = 0;
    // [P4-C30] the op64 cut-in on the event frame: a park whose picture could not be mounted (the pump stops holding the VM for it), and
    // the key the frame took during a VM-owned cut-in (applied to the VM in that frame's Process, before its TickMovie: rop4CutinProcess)
    let rop4CutinUnmounted = null;
    let rop4CutinInput = null;
    // [A-01] a skip the cut-in's Process raised on the VM for this pump tick's own MovieSkip arm: cleared right after that tick (the pulse)
    let rop4CutinSkipInTick = false;
    // [P4-C29] the event sprites the page drew last (surfaces().evtSpr): the room surface's receipt (boot.js paintSceneFrame) or the event
    // frame's (its evtSprite sink); `rop4EvtSprEnsuring` while a sprite the mounted frame met unprepared is fetched
    let rop4EvtSprLast = null;
    let rop4EvtSprEnsuring = false;
    const rop4CursorCanvases = new BoundedAssetCache({
      maxBytes: Math.floor(ROP4_HOST_BUDGET * 0.08),
      autoReleaseDrawable: true,
    });
    // [p4-H5] Monotonic frame clock with pause-gap freeze (MIDASKernelManager::currentTime @0x97f68,
    // JNI pause pair nativeFocusLost @0xbc68 -> pauseClet @0x3caa0 / TimerPause @0x91cd8 / AllTimerPause @0x91d88).
    let rop4ClockPausedMs = 0;
    let rop4HideStampMs = null;
    let rop4ClockSource = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const rop4ClockMs = () => rop4ClockSource();
    const rop4EffectiveClockMs = () => {
      // [p4-H5] Native currentTime @0x97f68 returns ms integer; clamp fractional performance.now()
      const raw = rop4ClockMs();
      if (rop4AppHidden && rop4HideStampMs !== null) {
        return Math.floor(rop4HideStampMs - rop4ClockPausedMs);
      }
      return Math.floor(raw - rop4ClockPausedMs);
    };
    const rop4RepaintFrame = async () => {
      if (!gate.isCurrent(token) || !rop4Boot) return;
      if (canvas.dataset.rop4Phase !== 'game') return;
      try {
        await rop4PaintFrame({ ...rop4LastFrameArgs });
      } catch { /* a repaint may race a phase change */ }
    };
    async function rop4PaintFrame(args = {}) {
      if (!rop4Boot) return null;
      rop4LastFrameArgs = { ...args };
      rop4EventCutinCheck({ repaint: false }); // [P4-C30] a lane that ended the cut-in outside the pump (the skip key) paints no stale picture
      if (rop4Event !== null) { // the native event frame draws the text: the legacy caption painter stays off
        args = { ...args, caption: null, dialogueRuns: null };
        rop4EventSnapDirty = true;
      }
      const extra = {};
      if (!('textMode' in args)) {
        const dlg = rop4Boot.session.dialogue;
        if (Number.isInteger(dlg?.mode)) extra.textMode = dlg.mode;
        else {
          const fx = [...rop4Boot.session.effects].reverse()
            .find((e) => e?.type === 'dialogue' && Number.isInteger(e?.mode));
          if (fx) extra.textMode = fx.mode;
        }
      }
      if (!('debugOverlay' in args)) extra.debugOverlay = inspect === true;
      // [rop4-parity-room] the world cursor block rides the frame: DrawMap draws the foot cursor's press sprite inside the room frame
      // and PostRender draws the tap ripple (the native draws no hand / foot reticle at all)
      if (!('cursor' in args)) extra.cursor = rop4Cursor?.blk ? { blk: rop4Cursor.blk } : null;
      // [p4-res] the room's particle layer runs one Process per native frame off the effective clock
      if (!('frameClockMs' in args)) extra.frameClockMs = rop4EffectiveClockMs();
      if (!('framePeriodMs' in args)) extra.framePeriodMs = rop4PumpPeriodNow();
      // [P4-C29] DrawEffSprite is EventMgr::PreRender's: the mounted event frame draws it (after its DrawCloseUp), else the room surface
      if (!('evtSprLayer' in args)) extra.evtSprLayer = rop4EventPaints() ? 'event' : 'room';
      if (!('dialogueRuns' in args) && typeof args.caption === 'string' && args.caption.length > 0) {
        // The markup-resolved per-run colours of the FIRST page (native ink
        // cells `@0x7bd34` via parseRoP4Markup): the runs ride the paint
        // whenever the caption is exactly that page's text; a page turn
        // passes `dialogueRuns` explicitly at the paging site instead.
        try {
          const fx = [...rop4Boot.session.effects].reverse()
            .find((e) => e?.type === 'dialogue' && e?.hex);
          if (fx) {
            const laid = rop4Boot.layoutDialogueHex(fx.hex, 'paint-runs',
              Number(canvas.width) > 0 ? Number(canvas.width) : undefined);
            const page0 = laid?.pages?.[0] ?? null;
            if (page0 && page0.lines.map((l) => l.text).join('\n') === args.caption) {
              extra.dialogueRuns = page0.lines.map((l) => (l.runs?.length ? l.runs : l.text));
            }
          }
        } catch { /* runs stay unset — the caption still paints unwrapped */ }
      }
      const frame = await rop4Boot.paintSceneFrame({ ...args, ...extra });
      if (frame?.evtSpr?.layer !== 'event') rop4EvtSprLast = frame?.evtSpr ?? null; // [P4-C29] (the event frame's sink owns the other)
      await rop4PaintFrameOverlays();
      return frame;
    }
    // GameFrame::DrawMapSetBack @0x94a64 (flag [+0x180] = game.mapSetBack4, written by cond 18; gate curY + viewH >= imgH - 15):
    // the df2123_0 sliver (def 2135) is stepped once per native frame (the frame byte [+0x178] counts the draws).
    let rop4MapSetBack = null;
    let rop4MapSetBackLoading = false;
    let rop4MapSetBackFrame = null;
    function rop4PaintMapSetBackTail(ctx) {
      const s = rop4Boot?.session;
      // GameFrame::PreRender @0x965d0 calls DrawMapSetBack only on its state-3 arm (@0x96604 -> @0x966f0 ... bl @0x94a64): an idle room.
      // State 2 (a script / surface owns the room) and state 4 (system menu) draw the map only.
      const hudF = frontMount.hud.live ? frontMount.hud.frame : null;
      if (!s?.game?.mapSetBack4 || rop4Mini !== null || ROP4_EVENT_HIDING_WAITS.has(s.wait ?? '') || !hudF || hudF.state !== 3) { rop4MapSetBackFrame = null; return; }
      if (rop4MapSetBack === null) {
        if (!rop4MapSetBackLoading) {
          rop4MapSetBackLoading = true;
          const m = createMapSetBack({ assets: createUiAssets({ fetchJson: (p) => fetchJson(String(p).replace(/^assets4\//, '')), root: 'assets4' }) });
          m.preload().then(() => { rop4MapSetBack = m; void rop4RepaintFrame(); }).catch(() => { rop4MapSetBackLoading = false; });
        }
        return;
      }
      const fx = s.game.cameraFx4;
      let dims = null;
      try { dims = rop4Boot.roomDims(); } catch { dims = null; }
      if (!fx || !dims) return;
      const nowFrame = rop4EffectiveClockMs();
      const period = rop4PumpPeriodNow();
      const n = rop4MapSetBackFrame === null ? 1 : Math.max(0, Math.min(64, Math.floor((nowFrame - rop4MapSetBackFrame) / period)));
      rop4MapSetBackFrame = rop4MapSetBackFrame === null || n === 64 ? nowFrame : rop4MapSetBackFrame + n * period;
      for (let i = 0; i < n; i += 1) rop4MapSetBack.step({ curY: fx.curY, viewH: fx.viewH, imgH: dims.h });
      const ops = rop4MapSetBack.lastOps; // the last drawn frame (null while the gate is closed)
      if (ops === null) return;
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      rop4MapSetBack.paint(img.data, ops, canvas.width, canvas.height);
      ctx.putImageData(img, 0, 0);
    }
    async function rop4PaintFrameOverlays() {
      try {
        if (canvas.dataset.rop4Phase !== 'game') return;
        if (typeof canvas.getContext !== 'function') return;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof ctx.getImageData !== 'function') return;
        rop4PaintMapSetBackTail(ctx); // DrawMapSetBack @0x94a64 follows the map, under the event layer / HUD tails
        rop4HudPaintTail(ctx); // GameFrame::PostRender state 3 / 4: the side bar / system menu over the room
        rop4EventPaint(ctx);
        rop4MiniPaint(ctx);
        await rop4PaintTimerHudTail(ctx);
        // [P4-C31] no select countdown here: DrawSTimer @0x85a3c has one caller, DrawSelect (bl @0x85fc0), so the countdown is part of
        // the choice box (src/game/rop4/select4.js on the event frame) and nothing paints one while the box is not up
        await rop4PaintCursorTail(ctx);
      } catch { /* overlays never break a paint */ }
    }
    // The in-game stopwatch (`GameData::DrawTimer @0x92214`, PostRender arm
    // `bl @0x9653c`): gated on the VM's show byte `timerShow4` (gd+0x18b9)
    // and the op44 clock's run flag (gd+0x18b8), the digits read the live
    // clock through timer4.remainingMs (the `@0x97f68` thunk equivalent).
    async function rop4PaintTimerHudTail(ctx) {
      const s = rop4Boot.session;
      const t = s.game?.insTimer4 ?? null;
      const show = (s.timerShow4 | 0) !== 0;
      const run = !!t && (t.runFlag | 0) !== 0;
      // DrawTimer is a state-3 PostRender call (`bl @0x9653c`) and an
      // EventMgr::PostRender call only while a QTE / minigame is live
      // (`@0x8a738` / `@0x8a88c`): never over an event script or a menu.
      s.timerHold4 = rop4TimerHoldNow();
      // [rop4-parity-ui] the idle room (GameFrame state 3) draws its stopwatch inside the HUD frame (frames/gamehud.js drawTimer,
      // replayed against the shipped DrawTimer); this tail keeps the EventMgr::PostRender arms (a live QTE / minigame) only
      if (s.wait !== 'minigame' && s.wait !== 'qte') { delete canvas.dataset.rop4TimerHud; return; }
      if (!show || !run || !s.timerRunning4()) { delete canvas.dataset.rop4TimerHud; return; }
      const [frame, strip] = await Promise.all([
        rop4StagedChild('df2119_0', 0), rop4StagedChild('df2120_0', 0),
      ]);
      if (!frame || !strip) return;
      // [p4-H5] Stopwatch reads the monotonic effective clock (gap-free)
      const remaining = s.timerRemain4(rop4EffectiveClockMs());
      if (remaining === null) return;
      const plan = buildRoP4TimerHud({
        w: Number(canvas.width), h: Number(canvas.height),
        remainingMs: remaining, show: 1, run: 1, stripW: strip.w, stripH: strip.h,
      });
      const receipt = paintRoP4TimerHud(ctx, plan, { frame, strip });
      canvas.dataset.rop4TimerHud = `${plan.text}:${receipt.painted}`;
    }
    // The moving reticle (`Cursor::DrawCursor @0x5e7d8`, called from
    // `Map::DrawMap @0xaa70c` every frame + the PostRender `DrawEffect
    // @0x5e6a0` arm): art staged by `scripts/rop4-stage.mjs` per
    // `Cursor::LoadRes @0x60508` — hand def 0x754/img 0x757 (df1876/df1879),
    // foot def 0x755/img 0x758 (df1877/df1880), effect def 0x756/img 0x759
    // (df1878/df1881). The paint module resolves the art record BY NAME
    // (`cursorArtRecordName4` over the live +0x14/+0x15/+0x16 cells).
    // The six cursor records are NOT yet staged (they fail the committed
    // GBM/spritedef decoders — a cursor sprite family of its own), so the
    // allow-list is EMPTY and the reticle fails closed to zero pixels with
    // [p4-H6] Cursor reticle art staged per Cursor::LoadRes @0x60508:
    // Slot 0 hand def 1879 / img 1876 (df1876_0), Slot 1 foot def 1880 / img 1877
    // (df1877_0), Slot 2 effect def 1881 / img 1878 (df1878_0). Decoded via
    // decodeContainer (images) and parseRoP4SpriteDef (defs) with exact EOF.
    const ROP4_CURSOR_ART_STAGED = Object.freeze({ 0: 'df1876_0', 1: 'df1877_0', 2: 'df1878_0' });
    async function rop4PaintCursorTail(ctx) {
      if (!rop4Cursor) return;
      // [rop4-parity-room] the shipped cursor draws NO hand / foot reticle: `Cursor::DrawCursor @0x5e7d8` only draws the foot
      // cursor's press sprite (inside Map::DrawMap) and `DrawEffect @0x5e6a0` the tap ripple (GameFrame::PostRender) - both are part
      // of the room frame now (boot.js paintSceneFrame, src/game/rop4/cursorframe4.js, ARM-verified). The old overlay
      // painted the first child of df1876 under every state; it stays off.
      if (rop4Cursor.blk) { canvas.dataset.rop4CursorPaint = 'native:room-frame'; return; }
      // While a full-screen surface owns the frame (mounted minigame/QTE/
      // battle or the ending prompt), the reticle is not the room's cursor
      // anymore — those lanes own their own pointer semantics.
      if (canvas.dataset.rop4EndingPrompt !== undefined) return;
      const art = rop4Cursor.art ?? { s14: 0, s15: 0, s16: 0 };
      const name = cursorArtRecordName4(art);
      let stagedArt = {};
      const cached = rop4CursorCanvases.get(name);
      if (cached !== undefined) {
        stagedArt = cached === null ? {} : { [name]: cached };
      } else if (ROP4_CURSOR_ART_STAGED[0] || ROP4_CURSOR_ART_STAGED[1] || ROP4_CURSOR_ART_STAGED[2]) {
        const slot = (art.s14 | 0) === 2 ? 1 : (art.s14 | 0) === 3 ? 2 : 0;
        const asset = ROP4_CURSOR_ART_STAGED[slot] ?? ROP4_CURSOR_ART_STAGED[0];
        const kids = asset ? await rop4StagedChildren(asset) : [];
        if (kids.length > 0) {
          const cell = (((art.s16 | 0) % kids.length) + kids.length) % kids.length;
          const cv = rop4RasterCanvas(kids[cell]);
          rop4CursorCanvases.set(name, cv ?? null);
          stagedArt = cv ? { [name]: cv } : {};
        } else {
          rop4CursorCanvases.set(name, null);
        }
      }
      const plan = buildRoP4CursorPaint4({
        // DrawMap's cursor slot: screen = viewX + x - curX (the room origin offset)
        cursor: (() => {
          const cam = rop4Boot?.session?.game?.cameraFx4;
          const offX = cam ? cam.viewX - cam.curX : 0;
          const offY = cam ? cam.viewY - cam.curY : 0;
          return { x: rop4Cursor.cursor.x + offX, y: rop4Cursor.cursor.y + offY };
        })(),
        drawGate: rop4Cursor.drawGate ?? 1,
        art,
        stagedArt,
        canvasW: Number(canvas.width) > 0 ? Number(canvas.width) : null,
        canvasH: Number(canvas.height) > 0 ? Number(canvas.height) : null,
      });
      paintRoP4Cursor(ctx, plan);
      canvas.dataset.rop4CursorPaint = `${plan.art.name}:${plan.art.status}:${plan.pixelCalls.length}`;
    }
    // [rop4-parity-ui] the item / keyword / profile / character / mission cards are the HUD frame's free-running collect popup
    // (src/ui/rop4/frames/collectpopup.js); the pre-audit host chrome (a parked 'itemPopup' wait with an invented dismiss bar) is gone.

    // ---- [p4-H3] the player owns the waits: shared live-drain arms -------
    // `live-drain-eats-dialogue-and-select`: the native BUSY terminus
    // (`EventMgr::TickMovie` @0x86dd0 `mov r0,#1 / pop` — return 1 = STAY
    // PARKED, released only by the UI OK path @0x86d30) and the op104-107
    // release box (`@0x8658c`-`@0x86624`, `SetSelectOkKey @0x85990`) hold
    // the script until the PLAYER taps. Every live-answer tail of this host
    // drains with BOTH flags, so a drain stops at the first dialogue/select
    // exactly like the terminus — the eat-through defaults stay only for
    // the scripted harness drives (boot.js `runToIdle` docblock).
    // [rop4-parity-room] `holdTimed`: the frame-clock waits (camera / tone / mosaic / delay / yield) are walked by the
    // game pump one native frame at a time (rop4SurfaceTick), with a repaint per frame - never drained in one go.
    const rop4LiveDrain = Object.freeze({ holdDialogue: true, holdSelect: true, holdTimed: true });

    // ---- [p4-H3] ui-interaction-sounds-missing: component-side SFX ------
    // The original plays SoundMgr ids straight from component code — submenu
    // press/hover/open 0x652 (`@0x946cc` hover, `@0x97578`-`@0x9757c` open),
    // system back 0x656 (`@0x975b8`), select confirm 0x66a
    // (`@0x8658c`-`@0x865fc`) — all through `SoundMgr::PlaySound @0xc9574`
    // (SFX namespace base 0x652 == staged tracks df1618..df1682). The port's
    // audio host consumed only VM script effects; every UI tap resolves
    // through this lane (the same gates: the SFX option byte mutes at
    // `@0xc95ac`, the previous voice is NOT cut — the host's skip
    // descriptor models exactly that) and plays on the shared SFX voice.
    let rop4UiAudioHost = null;
    const rop4UiAudioHostGet = async () => {
      if (rop4Boot?.audioHost) return rop4Boot.audioHost;
      if (rop4UiAudioHost) return rop4UiAudioHost;
      try {
        const [audioJson, manifestJson] = await Promise.all([
          fetchJson('audio.json').catch(() => null),
          fetchJson('manifest.json').catch(() => null),
        ]);
        const siteBase = siteBaseFromUrl(typeof location !== 'undefined' ? location.href : '/');
        const byRecord = new Map();
        for (const entry of manifestJson?.audio ?? []) {
          if (entry?.name && entry?.src) byRecord.set(entry.name, resolveAssetSrc(entry.src, siteBase));
        }
        const srcFor = (track) => {
          const byManifest = track?.record ? byRecord.get(track.record) : null;
          if (byManifest) return byManifest;
          const hash = track?.vfs?.hash;
          if (typeof hash === 'string' && /^[0-9a-f]+$/.test(hash)) return resolveAssetSrc(`/assets4/audio/${hash}.ogg`, siteBase);
          return null;
        };
        rop4UiAudioHost = createRoP4AudioHost({
          tracks: Array.isArray(audioJson?.tracks) ? audioJson.tracks : [],
          srcFor,
        });
      } catch { rop4UiAudioHost = null; }
      return rop4UiAudioHost;
    };
    const rop4UiSfx = async (soundId, site) => {
      try {
        const host = await rop4UiAudioHostGet();
        if (!host) return;
        const [descriptor] = host.consumeEffects([{ type: 'sound', soundId }]);
        if (descriptor?.kind === 'sfx' && descriptor.action === 'play') {
          rop4AudioPlayer.playSfx(descriptor);
          rop4PublishAudio('rop4AudioSfx', `ui:${descriptor.byte}`);
        }
        canvas.dataset.rop4AudioUiSfx = `${soundId}:${descriptor?.action ?? 'none'}:${descriptor?.reason ?? 'play'}:${site}`;
      } catch { /* the click sound never breaks the tap path */ }
    };

    // ---- in-game HUD: GameFrame UI scene 0 (src/ui/rop4/frames/gamehud.js, replayed frame by frame against the shipped GameFrame by
    // tests/rop4-parity-ui-hud.test.js) ----------------------------------------------------------------------------------------
    // The side bar of buttons (state 3), the system menu (state 4: comp 12 `01_m_menu` -> SelectMenu(6,1) @0x97614 -> StopSound +
    // AllTimerPause(1) + SetGFState(4) @0x97488) and the menu lock popup are the HUD frame's own UI components: it is the frame the
    // title's NewLoad created with ChangeFrame(1,2), it keeps running under the room, takes the pointer events the world gesture would
    // (UICore touch first, the world only when no component was pressed: GameFrame::Touch_Proc @0x94ca8), runs one native frame per
    // the applied FPS period and its draw list is composited over the room frame. The frames the HUD pushes (Option / Help / save slots / inventory /
    // the collection frames ...) are CallFrame(2, x) requests of the same frame host (frontMount); ReturnFrame lands back on the HUD.
    let rop4HudOps = null; // the last draw list of the HUD frame (GameImpl::draw)
    let rop4HudSig = '';
    let rop4HudGesture = false; // the press hit a HUD component: the world gesture is suppressed (Touch_InitTouchAll)
    let rop4HudTimer = null;
    // SDKMIDlet::run @0x741c0 re-reads trunc(1000 / getMaxFPS) each frame. Fresh speed byte 2 applies 30 FPS (33 ms).
    const rop4PumpPeriodNow = () => frontMount.fe?.periodMs ?? 33;
    let rop4HudPeriod = 33;
    let rop4HudCg9 = 0; // [_cGVar+9], the byte the menu arms clear / set
    // the Cursor object's type cells as the shipped Cursor:: routines see them (src/game/rop4/cursortype4.js): the hand / item type is the VM's
    // game.cursorType, the item the cursor holds [+0x18] is game.cursorItem4 (follows the use item until the HUD drops it), the foot arrow and
    // the draw gate live in the world cursor block
    const rop4CursorCells = () => {
      const g = rop4Boot?.session?.game ?? null;
      const blk = rop4Cursor?.blk ?? null;
      const foot = blk !== null && ((blk[CUR4.type] << 24) >> 24) === 2;
      return {
        type: foot ? 2 : ((g?.cursorType ?? 0) & 0xff),
        item: Number.isInteger(g?.cursorItem4) ? g.cursorItem4 : (g?.useData?.[0] ?? -1),
        show: blk === null ? true : blk[CUR4.draw] !== 0,
        footPrev: blk === null ? 0x64 : blk[CUR4.footPrev],
      };
    };
    const rop4CursorApply = (c) => {
      const g = rop4Boot?.session?.game;
      if (!g) return;
      if (c.type !== 2) g.cursorType = c.type;
      g.cursorItem4 = c.item;
    };
    let rop4Cp949 = null;
    const rop4CollectBytes = (text) => (rop4Cp949 ??= createCp949Encoder(getNativeMxFont()))(String(text ?? ''));
    const rop4HudGf = {
      // [cG+0xf] = the ending replay's context byte (CollectDetail @0x5431c; the VM's contextFlag cell): it locks every side bar arm
      cGByte: (o) => (o === 9 ? rop4HudCg9 : o === 0xf ? ((rop4Boot?.session?.game?.contextFlag ?? 0) & 0xff) : 0),
      cGSet: (o, v) => { if (o === 9) rop4HudCg9 = v & 0xff; },
      gd: (o) => {
        const g = rop4Boot?.session?.game ?? null;
        if (!g) return 0;
        if (o === 0) return (g.heroChar ?? 0) & 0xff; // the hero [gd+0]
        if (o === 0x1855) return (g.contextByte ?? g.heroChar ?? 0) & 0xff; // the use char
        if (o >= 0x1878 && o <= 0x187a) return (g.menuFlags4?.[o - 0x1878] ?? 0) & 0xff; // op 33 kind 0
        if (o === 0x187b) return (g.menuByte4 ?? 0) & 0xff;
        if (o === 0x192b) return (g.counterBytes4?.[ROP4_COUNTER_MENU.index] ?? 0) & 0xff;
        return 0;
      },
      gdSet: (o, v) => {
        const g = rop4Boot?.session?.game;
        if (!g) return;
        if (o === 0x1855) g.contextByte = ((v & 0xff) << 24) >> 24; // GameData::InitUseChar @0x90020
        else if (o === 0x192b && g.counterBytes4) g.counterBytes4[ROP4_COUNTER_MENU.index] = v & 0xff;
      },
      cursor: {
        isItemCursor: () => isItemCursor4(rop4CursorCells()),
        itemIdx: () => rop4CursorCells().item,
        setShow() {}, checkObject() {}, // the world cursor draws from the room frame
        changeCursor: (dir) => { const c = rop4CursorCells(); changeCursor4(c, dir); rop4CursorApply(c); }, // Cursor::ChangeCursor @0x5e360
        changeHandCursor: () => { const c = rop4CursorCells(); changeHandCursor4(c); rop4CursorApply(c); }, // Cursor::ChangeHandCursor @0x5e348
      },
      timerPause() {}, insTimerPause() {}, allTimerPause() {}, // the timers hold through `rop4TimerHoldNow` (the HUD state is published below)
      camera: () => {
        const fx = rop4Boot?.session?.game?.cameraFx4;
        return { x: fx?.viewX ?? 18, y: fx?.viewY ?? 0, w: fx?.viewW ?? 324, h: fx?.viewH ?? 240 };
      },
      isHero: () => {
        const g = rop4Boot?.session?.game;
        return !g || ((g.contextByte ?? g.heroChar ?? 0) << 24 >> 24) === ((g.heroChar ?? 0) << 24 >> 24); // GameData::GetCurUserIsHero @0x90214
      },
      haveItem: (i) => (rop4Boot?.session?.game?.itemSlots ?? []).includes(i),
      // GameData::DrawTimer @0x92214: armed (limit != 0) and the show byte [gd+0x18b9]; the digits read the live clock
      timerHud: () => {
        const s = rop4Boot?.session;
        const t = s?.game?.insTimer4 ?? null;
        if (!s || !t) return null;
        return { limit: t.accMs !== 0, show: (s.timerShow4 | 0) !== 0, remain: s.timerRemain4(rop4EffectiveClockMs()) ?? 0 };
      },
      useCharName: () => { const g = rop4Boot?.session?.game; return rop4CollectBytes(content.chars?.[(g?.contextByte ?? g?.heroChar ?? 0) & 0xff]?.name); },
      skipping: () => rop4Boot?.session?.skipping === true, // EventMgr +0x7c5
      // the CSV strings of the collect popup (items [csv+0x24] +8, profiles [csv+0x20] +4 under the character [csv+0x1c] id / 10, keywords
      // [csv+0x34] +8, characters, missions [csv+0x40]); tests/rop4-parity-ui-hud2.test.js pins them against the shipped tables
      collectStrings: (kind, id) => {
        switch (kind) {
          case 0: return { name: rop4CollectBytes(content.items?.[id]?.name) };
          case 1: return { char: rop4CollectBytes(content.chars?.[Math.trunc(id / 10)]?.name), profile: rop4CollectBytes(content.profiles?.[id]?.subject) };
          case 2: return { name: rop4CollectBytes(content.keywords?.[id]?.subject) };
          case 3: return { name: rop4CollectBytes(content.chars?.[id]?.name) };
          default: return { name: rop4CollectBytes(content.missions?.[id]?.title) };
        }
      },
      // GameData::SetMiniMapSwitch / ... : CSV 9 row of the current room (the scene header's entry node = [_cGVar+4]): byte 0 is the room's episode, 0 = no minimap
      miniMapGate: () => {
        const entry = rop4Boot?.scenario?.byScene?.get(rop4Boot.currentSceneId)?.header?.entry;
        return Number.isInteger(entry) ? (content.rooms?.[entry]?.episode ?? 0) : 0;
      },
      setMissionSwitch: (i, v) => { rop4Boot?.session?.setMissionSwitch4?.(i, v); },
      playGameBgMusic: () => { // GameFrame::PlayGameBgMusic @0x945ec: [_cGVar+7] + 0x63c
        const last = rop4Boot?.audioHost?.lastRequestedBgm;
        return Number.isInteger(last) && last >= 0 && last <= 0x15 ? last : -1; // IsBGSound @0xc90e0: 22 BGM ids
      },
      stopSound: () => { frontMount.fe?.host.stopSound(); },
      checkAndDoEvent: (_trigger, eventId) => { void rop4HudDoEvent(eventId); },
    };
    // ---- the Inventory frame's seam (frame 3, src/ui/rop4/frames/inventory.js): Item bag, Cursor, GameData use cells, EvtPopup ------------
    // The cells are the running game's (rop4Boot.session.game, read at call time): the bag is the VM's compact `itemSlots` (the native
    // RemoveItem compacts it), the use item / use char / hero are `useData[0]` / `contextByte` / `heroChar`, the Cursor's type / item / slot
    // are `cursorType` / `cursorItem4` / `cursorSlot4` (the foot arrow and the draw gate live in the world cursor block).
    const rop4InvCells = createLiveInvCells(() => rop4Boot?.session?.game ?? null, () => rop4Cursor?.blk ?? null);
    const rop4InvSeam = createInvSeam({
      tables: createInvTables4(content, rop4CollectBytes),
      bag: rop4InvCells.bag,
      cursorCells: rop4InvCells.cursorCells,
      gdCells: rop4InvCells.gdCells,
      camera: () => rop4HudGf.camera(),
      skipping: () => rop4HudGf.skipping(),
      playSound: (...a) => frontMount.fe?.host.playSound(...a),
      hooks: {
        // Interpreter::CheckEvent(2) @0x9ffa8: the scene's event 2 would run (a pure probe)
        checkEventValue: () => rop4Boot?.session?.eventWouldFire?.(2) ?? false,
        playGameBgMusic: () => rop4HudGf.playGameBgMusic(),
        stopSound: () => { frontMount.fe?.host.stopSound(); },
      },
    });
    // EventMgr::CheckAndDoEvent(-1, id) @0x88eb8 for the GameFrame (the Inventory's event 2 after the bag changed, GameFrame::Process
    // @0x96820; the delivery icon's event 4, SelectMenu @0x97424): the tail the other dynamic events run.
    const rop4HudDoEvent = async (eventId) => {
      const sess = rop4Boot?.session;
      if (!sess || sess.wait !== null || (sess.funcQueue?.length ?? 0) > 0) return;
      if (sess.dispatchDynamicEvent(255, eventId)) {
        canvas.dataset.rop4TapDispatch = `255:${eventId}:hud`;
        const after = rop4Boot.runToIdle(rop4LiveDrain);
        rop4Boot.syncSceneFromVm();
        const frame = await rop4PaintFrame({ caption: after.dialogue?.caption ?? null });
        if (rop4TailGone()) return; // [P4-C08]
        publishRoP4Drain({ ...after, sceneId: rop4Boot.currentSceneId }, frame);
        drainRoP4Audio();
        return;
      }
      await rop4RepaintFrame();
    };
    const rop4HudBlocked = () => {
      const d = canvas.dataset;
      return rop4Event !== null || (rop4Mini !== null && rop4Mini.ready) || rop4QuickSave !== null
        || d.rop4EndingPrompt !== undefined || rop4AppHidden;
    };
    // Which frame state the room is in: idle -> 3 (the side bar), an event / surface -> 2 (the HUD holds), the system menu stays 4.
    const rop4HudSync = () => {
      if (!rop4Boot || canvas.dataset.rop4Phase !== 'game' || !frontMount.hud.live) return null;
      const hud = frontMount.hud.frame;
      if (hud.state === 4) return hud;
      const idle = (rop4Boot.session.wait ?? null) === null && !rop4HudBlocked();
      if (idle) {
        if (hud.state !== 3) { hud.setGFState(3); rop4HudSig = ''; }
        return hud;
      }
      if (hud.state === 3) hud.holdState();
      return null;
    };
    const rop4HudPublish = (hud) => {
      const d = canvas.dataset;
      if (hud && hud.state === 4) {
        if (d.rop4SystemMenu === undefined) { d.rop4SystemMenu = 'open'; d.rop4MenuPause = menuPauseLatch4('open'); }
      } else if (d.rop4SystemMenu !== undefined) {
        delete d.rop4SystemMenu;
        delete d.rop4MenuPause; // SetGFState(3): GameFrame::Process @0x96850 runs AllTimerPause(0) every room frame
      }
      if (hud && hud.lock) d.rop4MenuLock = hud.lockStr?.id === 12 ? 'menu:@0x95228' : 'save:@0x95228';
      else delete d.rop4MenuLock;
      const card = hud?.collect?.ch?.find((c) => c.active) ?? null;
      if (card) d.rop4CollectPopup = `${card.cls}:${card.idx}`; // the free-running collect card of the HUD frame (kind class : id)
      else if (d.rop4CollectPopup !== undefined) delete d.rop4CollectPopup;
      rop4HudPublishRects(hud);
    };
    // The side bar buttons (state 3) / the system menu rows and back button (state 4) as screen rectangles, for observers (the headless
    // harness taps the centres): UICore collision rectangles of the HUD frame's own components, republished while the slide moves them.
    let rop4HudRectSig = '';
    const rop4HudPublishRects = (hud) => {
      const d = canvas.dataset;
      if (!hud || (hud.state !== 3 && hud.state !== 4)) { if (d.rop4HudRects !== undefined) delete d.rop4HudRects; rop4HudRectSig = ''; return; }
      const rect = (i, j = 0) => { try { return { ...hud.ui.collisionRect(i, j) }; } catch { return null; } };
      const out = hud.state === 4
        ? { state: 4, rows: [0, 1, 2, 3].map((j) => rect(0xd, j)), back: rect(0x11) }
        : { state: 3, buttons: Object.fromEntries([4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => [i, rect(i)])) };
      const sig = JSON.stringify(out);
      if (sig !== rop4HudRectSig) { rop4HudRectSig = sig; d.rop4HudRects = sig; }
    };
    // SetCollectPopup(kind, id) calls the script ops queued (vm-rop4.js queueCollect4): op 48 / 110 / 114 / 117 and the mission switches
    const rop4CollectDrain = (hud) => {
      const q = rop4Boot?.session?.collectPopups4;
      if (!Array.isArray(q) || q.length === 0) return;
      for (const e of q.splice(0)) {
        try { hud.collect.set(e.kind, e.id); } catch (error) { canvas.dataset.rop4TapError = `collect-popup:${String(error?.message ?? error).slice(0, 200)}`; }
      }
    };
    const rop4HudTick = (fromPause = false) => {
      if (!gate.isCurrent(token) || !rop4Boot) {
        if (rop4HudTimer !== null) { clearInterval(rop4HudTimer); rop4HudTimer = null; }
        return;
      }
      rop4PumpRetime(); // fallback for a changed period: both pumps are re-armed together
      // The activity Pause publishes synchronously at hide (pauseApp runs
      // the frame Pause virtual at once, not on a later frame); only
      // timer/input-driven ticks stay frozen while hidden.
      if (rop4AppHidden && !fromPause) return;
      if (canvas.dataset.rop4Phase !== 'game') return; // a frame pushed over the room (or the front end) owns the screen
      if (rop4Preview !== null) { void rop4EventSync(); rop4PreviewCheck(); if (rop4Boot === null) return; } // the ending replay ends with its script (idle rooms run no pump)
      const hud = rop4HudSync();
      rop4HudPublish(hud);
      // GameFrame::PostRender draws the collect popup in EVERY state, and the cards queue from the script (SetCollectPopup): drain them
      // into the frame, which keeps running in state 2 (a script / surface owns the room) for as long as a card is up
      const live = frontMount.hud.live ? frontMount.hud.frame : null;
      if (live) rop4CollectDrain(live);
      if (!hud && !(live && live.collect.active)) {
        if (rop4HudOps !== null) { rop4HudOps = null; rop4HudSig = ''; void rop4RepaintFrame(); }
        return;
      }
      const ops = frontMount.hud.tick();
      if (ops === null) { rop4HudOps = null; return; } // a pushed frame took the screen
      const sig = JSON.stringify(ops);
      if (sig !== rop4HudSig) { rop4HudSig = sig; rop4HudOps = ops; void rop4RepaintFrame(); }
    };
    const rop4HudPumpSchedule = () => {
      if (rop4HudTimer !== null) clearInterval(rop4HudTimer);
      rop4HudPeriod = rop4PumpPeriodNow();
      rop4HudTimer = rop4AppHidden ? null : setInterval(rop4HudTick, rop4HudPeriod);
      if (rop4HudTimer !== null && typeof rop4HudTimer === 'object') rop4HudTimer.unref?.();
    };
    const rop4HudPumpStart = () => {
      rop4HudPumpSchedule();
      rop4HudSig = ''; rop4HudOps = null; rop4HudGesture = false;
    };
    const rop4HudPumpStop = () => {
      if (rop4HudTimer !== null) { clearInterval(rop4HudTimer); rop4HudTimer = null; }
      rop4HudOps = null; rop4HudSig = '';
    };
    // The HUD pass of a room frame (GameFrame::PostRender state 3 / 4): composite the last draw list over the painted room.
    const rop4HudPaintTail = (ctx) => {
      if (rop4HudOps === null || !frontMount.hud.live) return;
      const hud = frontMount.hud.frame;
      if (hud.state !== 2 && hud.state !== 3 && hud.state !== 4) return; // (state 2: the collect card only)
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      frontMount.hud.paintOver(img.data, rop4HudOps);
      ctx.putImageData(img, 0, 0);
    };
    // Pointer events of the room: GameImpl::appPointer* -> UICore touch first (the HUD components), the world gesture only when no
    // component was pressed. Returns true when the HUD owns the gesture.
    const rop4HudInput = (kind, x, y) => {
      if (kind === 'press') {
        const hud = rop4HudSync();
        if (!hud) return false;
        frontMount.hud.pointer('press', x, y);
        rop4HudGesture = hud.pressed !== -1 || hud.lock !== 0 || hud.state === 4;
        if (rop4HudGesture) rop4HudTick();
        return rop4HudGesture;
      }
      if (!rop4HudGesture) return false;
      if (!frontMount.hud.live) { rop4HudGesture = false; return false; }
      frontMount.hud.pointer(kind, x, y);
      if (kind === 'release') rop4HudGesture = false;
      rop4HudTick();
      return true;
    };
    // [U-B05-1] GameFrame::Touch_Proc @0x94ca8 owns the ring AND the room arms and closes the GameImpl latches at every lift; the
    // page owns the room arms (cursor4) and hands only the PRESS of a room gesture to the HUD frame (rop4HudInput), so it closes
    // the latches here. A lift in state 3 with the ring held to the full count ([+0x96] == 0x19, `@0x94dac-@0x94db4`) cancels the
    // hold (InitSaveFrame @0x94dbc + Touch_InitTouchAll @0x94dc8) and the room release does NOT run; any other lift goes on to the
    // room arms, which end in Touch_InitTouchAll (@0x94d84). Returns true when the lift cancelled a hold.
    const rop4HudLift = () => {
      const fe = frontMount.fe;
      if (!fe || !frontMount.hud.live) return false;
      const cancelled = frontMount.hud.frame.liftCancelsHold();
      fe.host.touchInitAll();
      return cancelled;
    };
    const rop4HudAppPause = () => { // GameFrame::Pause @0x976dc
      // the caller classified the room as idle (rop4PauseFrameClass 'gf3'): that IS GameFrame state 3 even when no native tick has
      // refreshed the frame since the script ended (rop4HudSync is the page's stand-in for GameFrame's own state changes)
      const hud = frontMount.hud.live ? frontMount.hud.frame : null;
      if (hud && hud.state !== 4) {
        if (hud.state !== 3) hud.setGFState(3);
        hud.selectMenu(6, 0);
        rop4HudTick(true);
      }
    };
    // ReturnFrame landed on the GameFrame (a pushed frame closed): the room is the page's again.
    const rop4HudReturn = () => {
      if (!gate.isCurrent(token) || !rop4Boot) return;
      canvas.dataset.rop4Phase = 'game';
      rop4HudSig = '';
      void rop4RepaintFrame();
    };
    // ---- [p4-H3] SelSaveSlotFrame (2,28) — the native THREE-slot picker --
    // `save-slot-trio-transport-orphaned`: the transport
    // (`rop4SlotKey`/`saveRoP4Slot`/`loadRoP4Slot`/`peekRoP4Slot`,
    // `isSaveAbleSlot @0xc84ec` trio) was never wired live — every slot
    // aliased slot 0. The picker writes per-slot through the controller's
    // `saveSlot` seam; Continue/NewLoad read per-slot.
    // SelSaveSlotFrame::DoSaveSlot @0xc8160: `[_cVar+0x11] := slot`, `[_cVar+0x10] := 1`,
    // ChangeFrame(2,13) -> the QuickSave popup (mode 1) whose ProcessSave state 2 runs
    // `FS_SaveGameData(slot, 1)` @0xc5f0c: DGame + Item + K + Common + Costume into the
    // slot, then `FS_SaveChangeSlotEventData(nowPlay, slot) @0x8f024` copies the playing
    // slot's chapter checkpoint onto it. The popup ("N번 슬롯 저장 완료") quits back to
    // the picker (the port's frame stack; native ChangeFrame(3,2) returns to the GameFrame
    // state-4 menu this picker was opened from).
    // QuickSave mode 0 (the side-bar ring, `[_cVar+0x10] := 0` @0x970b0, and the shell 저장 control that stands in for it) is the
    // same write for the NOW-PLAY slot: ProcessSave @0xc5ed8 `mov r1,#0` -> FS_SaveDataType(0) @0x8f0ac-@0x8f0d0 = the first-save
    // marker when missing (FS_isExistFirstSaveFile / FS_SaveFirstSave @0x8f0ac-@0x8f0bc), then FS_SaveGameData(nowPlay, 0): the
    // same five records, but flag 0 skips the checkpoint copy (`cmp r6,#0` @0x8effc). `onPerformed(ok)` runs right after the write.
    const rop4DoSaveSlot = (slot, { onQuit: onQuitOverride = null, mode = 1, onPerformed = null } = {}) => {
      const storage = rop4StorageOf();
      if (!storage || !rop4Boot) return false;
      void rop4QuickSaveBegin({
        mode,
        slot,
        perform: () => {
          let ok = false;
          try {
            // `QuickSave::ProcessSave @0xc5ee0-@0xc5f0c` mode 1: the first-save marker when missing
            // (`FS_SaveFirstSave @0xc5f98`), then `FS_SaveGameData(slot, 1) @0x8efc0` = DGame + Item
            // (`saveRoP4Slot`), K (`FS_SaveSGameData`), Common (`FS_SaveCommonDGameData`), Costume,
            // and the checkpoint copy `FS_SaveChangeSlotEventData` (flag 1 only).
            markRoP4FirstSave(storage);
            const saved = saveRoP4Slot(storage, rop4Boot.session, { slot, publish: rop4PublishSave });
            saveRoP4KGame(storage, rop4Boot.session.kgame4Record(), { slot, publish: rop4PublishSave });
            rop4Boot.saveProfile(storage);
            rop4Boot.saveCostume(storage); // FS_SaveCostumeData @0x8eff8 (the equip bank)
            if (mode === 1) copyRoP4SlotEvent(storage, { from: rop4PlaySlot, to: slot }); // FS_SaveGameData @0x8effc-@0x8f024
            rop4PublishSave('rop4SaveStored', `checkpoint@${saved.key}`);
            rop4PublishSave('rop4SaveError', null);
            ok = true;
          } catch (error) {
            rop4PublishSave('rop4SaveError', String(error?.message ?? error).slice(0, 300));
          }
          if (typeof onPerformed === 'function') onPerformed(ok);
        },
        onQuit: onQuitOverride ?? (async () => {}),
      });
      return true;
    };
    // The shell 저장 control stands in for the side-bar quick-save ring (GameFrame comp 16), which only charges while the GameFrame
    // is the top frame in state 3: GameFrame::Touch_Proc @0x94cc8-@0x94cd0 (`ldrsb r3,[r5,#0x99]; cmp r3,#3; beq @0x94d04`) -> the
    // hold arm @0x94dcc-@0x94ea8. Null when a save may start, else the reason the page publishes.
    const rop4ShellSaveRefusal = () => {
      const s = rop4Boot?.session ?? null;
      // the VM rests (exportRoP4Checkpoint's own idle test, vm-rop4.js 2771-2776): no parked wait, no queued chunk, no hand-off
      const vmIdle = s !== null && s.wait === null && !(Array.isArray(s.funcQueue) && s.funcQueue.length > 0)
        && s.pendingRequest == null && s.pendingMapId == null;
      // the GameFrame state the page keeps (null while another frame, an event frame, a minigame or the ending prompt covers the
      // room); read from the frame itself, not from the published rop4SystemMenu flag, which trails it by one HUD period
      const hud = rop4HudSync();
      if (vmIdle && rop4QuickSave === null && hud !== null && hud.state === 3) return null;
      const where = hud === null ? 'covered' : `state ${hud.state}`;
      return `shell save refused: the GameFrame is not in state 3 (${where}, vm ${vmIdle ? 'idle' : 'busy'}; Touch_Proc @0x94cc8)`;
    };
    // ---- [p4-H3] the title return (system-menu Title row + ending) -------
    // `ChangeFrame(1,0)` (MenuFrame) with StopSound first (@0x97238); the
    // QuickQuit tail of the ending's QuickSave frame runs the same return
    // (`QuickSave::QuickQuit @0xc59ac` -> `ChangeFrame @0xc5a30/@0xc5a54`).
    /** The ending replay's script ended (op 27 raised [evmgr+0xb9] and nothing else runs): TickEvent @0x8948c -> ChangeFrame(3, 6) with
     *  `strb 0,[_cGVar+0xf]` @0x88e8c. */
    function rop4PreviewCheck() {
      const p = rop4Preview;
      if (p === null || !rop4Boot) return;
      const s = rop4Boot.session;
      if (s.wait !== null && s.wait !== undefined) return;
      if (rop4Event !== null || rop4QuickSave !== null) return;
      if (!s.effects.slice(p.fxMark).some((e) => e?.type === 'soundStop' && e?.flagByte === 0xb9)) return;
      rop4PreviewEnd('script-end @0x8948c');
    }
    function rop4PreviewEnd(via) {
      rop4Preview = null;
      try { rop4AudioPlayer.stopAll(); } catch { /* stop is best-effort */ }
      rop4PublishAudio('rop4AudioBgm', 'stop');
      rop4HudPumpStop();
      for (const k of ['rop4SystemMenu', 'rop4MenuLock', 'rop4MenuPause', 'rop4Ending', 'rop4Tap', 'rop4TapDispatch', 'rop4EndingReplay', 'rop4Event']) delete canvas.dataset[k];
      rop4EventClose({ repaint: false });
      rop4Boot = null;
      rop4Cursor = null;
      rop4WorldGesture = false;
      rop4DialoguePaging = { key: null, pageIndex: 0, pageCount: 0 };
      canvas.dataset.rop4EndingReplayEnd = via;
      if (frontMount.fe) frontMount.fe.host.cGVar.f0f = 0; // @0x88e8c
      void frontMount.resume(); // ReturnFrame onto the collection (GameHud::free clears cGVar[0xa])
    }
    function rop4QuitToTitle(via, { menuUp = false } = {}) {
      rop4EventClose({ repaint: false });
      try { rop4AudioPlayer.stopAll(); } catch { /* stop is best-effort */ }
      rop4PublishAudio('rop4AudioBgm', 'stop');
      rop4HudPumpStop();
      delete canvas.dataset.rop4SystemMenu;
      delete canvas.dataset.rop4MenuLock;
      delete canvas.dataset.rop4MenuPause;
      delete canvas.dataset.rop4Ending;
      delete canvas.dataset.rop4Tap;
      delete canvas.dataset.rop4TapDispatch;
      try { flow.quickQuitToTitle({ via }); } catch { /* the shell state is host-side */ }
      rop4Resident = rop4Boot; // the resident GameData stays in memory (FS_LoadCommonDGameData reloads it at GameStart::Init)
      rop4Boot = null;
      rop4Cursor = null;
      rop4WorldGesture = false;
      rop4DialoguePaging = { key: null, pageIndex: 0, pageCount: 0 };
      canvas.dataset.rop4State = 'menu';
      canvas.dataset.rop4QuitToTitle = via;
      notify('검은방 4 — 타이틀로 종료');
      if (!menuUp) showMenu(); // the system menu's Title row already created the MenuFrame (ChangeFrame(1, 0) @0x97244)
    }
    /**
     * [P4-C08] The GameFrame asked for ChangeFrame(1, 0) at the end of a script whose op39 raised [ev+0xb8] (TickEvent @0x89480 ->
     * @0x895e8-0x895f0; the VM holds `pendingRequest = { type: 'titleReturn', due }`): the next GameImpl::update (framemgr_proc
     * @0x98818) frees the whole frame stack (BaseFrame::ChangeFrame(0) @0x49a38; GameFrame::Free @0x96b00 saves nothing) and
     * creates the MenuFrame, exactly the system menu's Title row (StopSound @0x97238 + ChangeFrame(1, 0) @0x97244; op39 already
     * stopped the sound @0x8b1f4). The op39 death rolls, the ending tails and the episode decline (scenes 48 / 89) end here.
     * True when the game was left.
     */
    function rop4TitleReturnCheck() {
      const req = rop4Boot?.session?.pendingRequest ?? null;
      if (req?.type !== 'titleReturn' || req.due !== true) return false;
      if (rop4Preview !== null) { // unreachable with the shipped data: no collection replay runs an op39 chunk (B-S04 design §1.6)
        rop4Preview = null;
        delete canvas.dataset.rop4EndingReplay;
      }
      rop4EventClose({ repaint: false }); // the event frame (faces, buttons) dies with its GameFrame
      rop4QuitToTitle(`op39:${req.mapId} @0x895e8`, { menuUp: true });
      canvas.dataset.rop4Phase = 'menu';
      void frontMount.show(ROP4_FRAME.MENU);
      return true;
    }

    // [p4-H3] `no-keyboard-lane`: the pack-4 keyboard lane over the native
    // masks. The listener maps browser keys to the engine codes at the
    // boundary (`keyFromEvent4`, input4.js — digit 2 = DOWN / 8 = UP per the
    // host convention, internal codes native) and feeds the SAME stepped
    // cursor + answer paths the touch arms ride: d-pad ->
    // `Cursor::MoveAndCheck @0x5feac` 5px steps (`stepCursorDir4`), OK ->
    // `PressOkKey @0x5f178` at the cursor cell, the '#' release ->
    // `EventMgr::KeyReleased @0x861f0` skip synth (`@0x86310` cmp /
    // `@0x86338` set, consumed by `MovieSkip @0x86758`), and 0x80000 cancel
    // ONLY where the menu-class frames honor it (`Menu::IsCancelKey
    // @0xabccc`, `MenuFrame::KeyPressed @0xabe80`-`@0xabea4`,
    // `QuickSave::KeyReleased @0xc5b3c`) — every other frame's KeyPressed is
    // a 4-byte `bx lr` stub, so the room keeps NO cancel affordance here.
    // [P4-C13 CS-03] No page-side select cursor: the only cursor of a choice is the box's own (EvtPopup +0, Menu::GetCurSel @0xab740),
    // -1 from SetSelect (`mvn r1,#0; bl Menu::SetCurSel` @0x87748-@0x8774c / @0x87614-@0x87618) until a TOUCH highlights a bar
    // (onReleasedComponent @0x865d4-@0x865dc). No key moves it: EventMgr::KeyPressed @0x847c8 feeds only the QTE, and the KeyReleased select
    // arm takes GameFrame::IsOkKey @0x93dcc keys (0x10 / 0x1000) only (@0x86360-@0x86370). The old arrow navigation is gone (user decision).
    const rop4KeyOk = async () => {
      const s = rop4Boot?.session ?? null;
      const d = canvas.dataset;
      if (!s) return null;
      if (d.rop4EndingPrompt !== undefined) {
        // `QuickSave::KeyReleased @0xc5b28`: OK (0x10/0x1000) runs the same
        // release tail the touch does (handled by the ending branch below).
        await rop4TapChainCommit(0, 0);
        return 'ending:ok-release';
      }
      if (s.wait === 'dialogue') {
        // [U-B06-1] a key PRESS never turns a line: EventMgr::KeyPressed @0x847c8 has no text-box arm (the skip flag @0x847c8, then the
        // QTE @0x847d4-@0x847e4). KeyPressedInTextBox @0x85874 runs from the KeyReleased OK arm (IsOkKey @0x86304 -> `b @0x85874`
        // @0x86408): the line answers the release (the keyup lane), and an auto-repeat answers nothing.
        return 'dialogue:press-ignored';
      }
      if (s.plate4 !== null) {
        return 'plate:press-ignored';
      }
      if (s.wait === 'select') {
        // [P4-C13 CS-03] a key PRESS never answers a choice (EventMgr::KeyPressed @0x847c8 has no select arm): the OK key acts on its
        // release (the keyup lane), on the open box only
        return 'select:press-ignored';
      }
      if (s.wait === 'credits') {
        await rop4TapChainCommit(0, 0);
        return 'credits:ok';
      }
      if (s.wait === null && rop4Cursor) {
        // `PressOkKey @0x5f178` at the stepped cursor point (never the
        // finger): the same cursor-cell confirm a release performs.
        await rop4KeyOkWorld();
        return 'world:ok';
      }
      return null;
    };
    // Keyboard OK in the room = `PressOkKey @0x5f178` + `DoingOkKey
    // @0x5f38c` over the cursor cell: scan at the CURSOR point (the
    // CheckObject @0x5ea0c cell the key always confirms), dispatch trigger
    // 2, drain with the player-owned waits held.
    // `EventMgr::OnMsgMoveEdge @0x897d4`: CanMoveMap(dir) then
    // CheckAndDoEvent(-1, s8(edgeMap[dir])) — the map-edge walk event.
    const rop4EdgeMove = async (dir) => {
      const g = rop4Boot.session.game;
      const eventId = ((g.edgeMap?.[dir] ?? 0) << 24) >> 24;
      if (!(eventId > 0)) return false;
      if (!rop4Boot.session.dispatchDynamicEvent(255, eventId)) return false;
      canvas.dataset.rop4TapDispatch = `255:${eventId}:edge${dir}`;
      const after = rop4Boot.runToIdle(rop4LiveDrain);
      rop4Boot.syncSceneFromVm();
      const frame = await rop4PaintFrame({ caption: after.dialogue?.caption ?? null });
      if (rop4TailGone()) return true; // [P4-C08]
      publishRoP4Drain({ ...after, sceneId: rop4Boot.currentSceneId }, frame);
      drainRoP4Audio();
      return true;
    };
    // [rop4-parity-room] the FOOT cursor's deferred OK (`Cursor::ProcCursor @0x5f418` -> `DoingOkKey @0x5f38c`, one frame at a time
    // from the pump): the same dispatch tail a release performs, run when the press animation reached its last frame.
    let rop4PendingOk = false;
    const rop4WorldPendingDispatch = async (tap) => {
      if (rop4PendingOk) return;
      rop4PendingOk = true;
      try {
        if (tap.kind === 'edge') { await rop4EdgeMove(tap.dir); return; }
        if (tap.tap?.kind === 'hit' && tap.resolution?.status === 'chunk') {
          rop4Boot.session.dispatchEvent(2, tap.resolution.condId);
          canvas.dataset.rop4TapDispatch = `2:${tap.resolution.condId}:item-cursor`;
          const after = rop4Boot.runToIdle(rop4LiveDrain);
          rop4Boot.syncSceneFromVm();
          const frame = await rop4PaintFrame({ caption: after.dialogue?.caption ?? null });
          if (rop4TailGone()) return; // [P4-C08]
          publishRoP4Drain({ ...after, sceneId: rop4Boot.currentSceneId }, frame);
          drainRoP4Audio();
          unlatchCursor4(rop4Cursor);
        }
      } catch (error) {
        canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300);
      } finally {
        rop4PendingOk = false;
      }
    };
    const rop4KeyOkWorld = async () => {
      if (!rop4Cursor) return;
      const { x, y } = rop4Cursor.cursor;
      const tap = rop4Cursor.world ? rop4Boot.cursorConfirm(rop4Cursor) : rop4Boot.tapAt(x, y);
      if (tap.kind === 'edge') { // PressOkKey + DoingOkKey on an armed map edge (OnMsgMoveEdge @0x897d4)
        await rop4EdgeMove(tap.dir);
        return;
      }
      canvas.dataset.rop4Tap = `${x},${y}:key-${tap.tap?.kind ?? 'miss'}`;
      if (tap.tap?.kind === 'hit' && tap.resolution?.status === 'chunk') {
        rop4Boot.session.dispatchEvent(2, tap.resolution.condId);
        canvas.dataset.rop4TapDispatch = `2:${tap.resolution.condId}`;
        const after = rop4Boot.runToIdle(rop4LiveDrain);
        rop4Boot.syncSceneFromVm();
        const frame = await rop4PaintFrame({ caption: after.dialogue?.caption ?? null });
        if (rop4TailGone()) return; // [P4-C08]
        publishRoP4Drain({ ...after, sceneId: rop4Boot.currentSceneId }, frame);
        drainRoP4Audio();
        unlatchCursor4(rop4Cursor);
      }
    };
    const rop4KeyDirection = (dir) => {
      const d = canvas.dataset;
      const s = rop4Boot.session;
      if (s.wait !== null && s.wait !== undefined) return null;
      if (!rop4Cursor) return null;
      // [p4-H7] `keypad-dpad-throws`: `Cursor::MoveAndCheck @0x5feac` takes
      // r1 = the NATIVE direction code 0..3 (+X / -Y / +Y / -X per input4.js
      // `stepCursorDir4`), not the browser word — the string passed straight
      // through threw `RangeError: direction up outside 0..3` for every
      // arrow key. Map at the boundary (mask tables IsDirectionKey @0x93d8c:
      // 0x800 LEFT / 0x2000 RIGHT / 0x200..0x8000 face bits; up = -Y = 1,
      // down = +Y = 2).
      const dirCode4 = { right: 0, up: 1, down: 2, left: 3 }[dir];
      if (dirCode4 === undefined) return null;
      const out = stepCursorDir4(rop4Cursor, dirCode4);
      return `cursor:${dir}:${out.cursor.x},${out.cursor.y}`;
    };
    const rop4KeySkipRelease = async () => {
      // Key RELEASE of 0x40000 (`@0x86310` -> `@0x86338`), consumed by
      // `MovieSkip @0x86758` per parked op; the refusal set is the audited
      // `skipRefusedWait4` (route/gameover/dialogue/select/qte/minigame/
      // itemPopup), and a dialogue park fast-forwards one page (the held-key
      // DrawTextFrame arm `@0x83f40`/`@0x8402c`).
      const before = rop4Boot.session.wait ?? null;
      if (before === 'dialogue') {
        await rop4TapChainCommit(380, 220); // the skip-region point
        return `skip:released-dialogue`;
      }
      if (before === 'credits') {
        // KeyReleased @0x861f0 -> KeyStaff @0x7e720 (bne @0x862ac while staffBusy): one fast frame, never a release.
        if (rop4Credits === null) await rop4CreditsMount();
        rop4CreditsKey();
        canvas.dataset.rop4TapDispatch = 'keystaff:43';
        return 'skip:keystaff-credits';
      }
      if (skipRefusedWait4(before)) {
        canvas.dataset.rop4TapDispatch = skipDispatch4('refused', before);
        return `skip:refused-${before}`;
      }
      rop4Boot.session.setSkipEvent(true);
      rop4Boot.session.tick();
      rop4Boot.session.setSkipEvent(false);
      rop4Boot.syncSceneFromVm();
      const after = rop4Boot.runToIdle(rop4LiveDrain);
      rop4Boot.syncSceneFromVm();
      const frame = await rop4PaintFrame({ caption: after.dialogue?.caption ?? null });
      if (rop4TailGone()) return `skip:${before === null ? 'idle' : 'released'}-${before ?? 'idle'}`; // [P4-C08]
      if (canvas.dataset.rop4Phase === 'game') publishRoP4Drain({ ...after, sceneId: rop4Boot.currentSceneId }, frame);
      drainRoP4Audio();
      return `skip:${before === null ? 'idle' : 'released'}-${before ?? 'idle'}`;
    };
    const rop4KeyCancel = async () => {
      // 0x80000 is honored ONLY in menu-class contexts (`IsCancelKey @0xabccc`): the QuickSave prompt (KeyReleased @0xc5b3c cancels
      // through the SAME release tail as OK). GameFrame::KeyPressed @0x9619c handles states 2 / 3 only - the system menu (state 4)
      // has no key handler, and the room has no cancel affordance.
      const d = canvas.dataset;
      if (d.rop4EndingPrompt !== undefined) {
        await rop4TapChainCommit(0, 0);
        return 'cancel:quicksave-release';
      }
      return null;
    };
    try {
      document.addEventListener('keydown', (event) => {
        if (!rop4InputLive()) return;
        if (!gate.isCurrent(token) || !rop4Boot) return;
        if (canvas.dataset.rop4Phase !== 'game' && canvas.dataset.rop4Phase !== 'funnel') return;
        if (typeof isEditableKeyTarget === 'function' && isEditableKeyTarget(event.target)) return;
        const mapped = keyFromEvent4(event);
        if (mapped === null) return;
        { // GameFrame::KeyPressed @0x9619c: state 4 (system menu) and a lock popup take no key press; the release frees the popup
          const hud = frontMount.hud.live ? frontMount.hud.frame : null;
          if (hud && (hud.state === 4 || hud.lock)) { event.preventDefault?.(); return; }
        }
        if (rop4Event !== null) { // the native event frame: the key RELEASE acts (EventMgr::KeyReleased @0x861f0)
          if (mapped.kind === 'ok' || mapped.kind === 'skip') { event.preventDefault?.(); event.stopPropagation?.(); rop4Event.presenter.key('press', mapped.mask); return; }
          if (rop4Event.kind === 'route' && mapped.kind === 'direction' && (mapped.dir === 'left' || mapped.dir === 'right')) { // KeyRouteSel @0x82dd4: pad codes 4 / 8
            event.preventDefault?.(); event.stopPropagation?.(); rop4Event.presenter.key('press', mapped.dir === 'left' ? 4 : 8); return;
          }
        }
        // [p4-H4]'s mounted surfaces own the pad while they park (their
        // keydown leg is registered; the family tables stay native there).
        const wait = rop4Boot.session?.wait ?? null;
        if (wait === 'minigame' || wait === 'qte' || wait === 'battle') return;
        let verdict = null;
        const run = () => {
          if (mapped.kind === 'direction') return Promise.resolve(rop4KeyDirection(mapped.dir));
          if (mapped.kind === 'ok') return rop4KeyOk();
          if (mapped.kind === 'cancel') return rop4KeyCancel();
          return Promise.resolve(null);
        };
        verdict = run();
        if (verdict !== null && verdict !== undefined) {
          event.preventDefault?.();
          event.stopPropagation?.();
          canvas.dataset.rop4SoftkeyTap = `key:${String(event.key)}:mask0x${mapped.mask.toString(16)}`;
          void Promise.resolve(verdict)
            .then((v) => {
              if (v !== null && v !== undefined) {
                canvas.dataset.rop4SoftkeyTap = `key:${String(event.key)}:mask0x${mapped.mask.toString(16)}:${v}`;
              }
            })
            .catch((error) => { canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300); });
        }
      }, captureOpts);
      // The skip key is a RELEASE-family key (`@0x86310` sits in
      // `EventMgr::KeyReleased`); the '#' release arms the synth.
      document.addEventListener('keyup', (event) => {
        if (!rop4InputLive()) return;
        if (!gate.isCurrent(token) || !rop4Boot) return;
        if (canvas.dataset.rop4Phase !== 'game' && canvas.dataset.rop4Phase !== 'funnel') return;
        const mapped = keyFromEvent4(event);
        { // GameFrame::KeyReleased @0x9610c: the pressed HUD art is restored, a lock popup is dismissed
          const hud = frontMount.hud.live ? frontMount.hud.frame : null;
          if (hud && (hud.pressed !== -1 || hud.lock)) { hud.keyReleased(mapped?.mask ?? 0); rop4HudTick(); }
        }
        // [P4-C30] not during a VM-owned cut-in: its key cells are the VM's (the OK arm below, the skip lane at the end)
        const cutinLive = rop4Event !== null && rop4Event.kind === 'cutin' && !rop4Event.released;
        if (mapped !== null && rop4Event !== null && !cutinLive && (mapped.kind === 'ok' || mapped.kind === 'skip')) {
          event.preventDefault?.();
          rop4Event.presenter.key('release', mapped.mask);
          return;
        }
        if (mapped !== null && rop4Event !== null && rop4Event.kind === 'route' && mapped.kind === 'direction' && (mapped.dir === 'left' || mapped.dir === 'right')) {
          event.preventDefault?.();
          rop4Event.presenter.key('release', mapped.dir === 'left' ? 4 : 8);
          return;
        }
        if (mapped !== null && mapped.kind === 'ok' && rop4Boot.session?.wait === 'dialogue') {
          // [U-B06-1] EventMgr::KeyReleased @0x861f0, text arm: an OK key (GameFrame::IsOkKey @0x86304) on a box that is up runs
          // KeyPressedInTextBox (`b @0x85874` @0x86408). A mounted event frame took the release above; a line whose frame is not up
          // yet takes the legacy lane, the same lane a touch release takes.
          event.preventDefault?.();
          canvas.dataset.rop4SoftkeyTap = `keyup:${String(event.key)}:mask0x${mapped.mask.toString(16)}:dialogue:ok`;
          void Promise.resolve(rop4TapChainCommit(0, 0))
            .catch((error) => { canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300); });
          return;
        }
        if (mapped !== null && mapped.kind === 'ok' && rop4Boot.session?.plate4 !== null) {
          // [P4-C10] EventMgr::KeyReleased @0x861f0 -> IsOkKey @0x86304 -> IsTalkState @0x863dc -> KeyPressedInTextBox @0x85874:
          // when [+0x328] is set (@0x858dc), the release returns without closing the plate.
          event.preventDefault?.();
          canvas.dataset.rop4SoftkeyTap = `keyup:${String(event.key)}:mask0x${mapped.mask.toString(16)}:plate:ok-ignored`;
          return;
        }
        if (mapped !== null && mapped.kind === 'ok' && rop4Boot.session?.wait === 'cutin') {
          // [P4-C30] EventMgr::KeyReleased @0x861f0 -> IsOkKey @0x86304 -> no box up (IsTalkState @0x863dc) -> @0x86438: on latch 0x40 /
          // 0x46 the release lets the key hold +0x358 go (@0x86454; a counted cut-in ignores it, `beq` @0x86450). The VM owns the cell
          // (vm-rop4 cutinKey4): the next frame's TickMovie-64 releases, as the original does in the frame whose update read the key.
          event.preventDefault?.();
          const held = rop4Boot.session.cutinKey4();
          canvas.dataset.rop4SoftkeyTap = `keyup:${String(event.key)}:mask0x${mapped.mask.toString(16)}:cutin:${held ? 'hold-released' : 'ignored'}`;
          return;
        }
        if (mapped !== null && mapped.kind === 'ok' && rop4Boot.session?.wait === 'select') {
          // [P4-C13 CS-03] EventMgr::KeyReleased @0x861f0, select arm: the OK release answers only an OPEN box (+0x1c == 1, @0x86374-@0x86380)
          // with a highlighted bar (GetCurSel != -1, @0x86398-@0x863a4), through SetSelectOkKey @0x85990 (the box's own keyReleased,
          // src/game/rop4/select4.js, on the event frame above). Before the frame is up there is no box yet (natively it still opens in
          // state 0 with the cursor at -1): the release is ignored, and it re-tries the mount.
          event.preventDefault?.();
          canvas.dataset.rop4SoftkeyTap = `keyup:${String(event.key)}:mask0x${mapped.mask.toString(16)}:select:ok-ignored`;
          void rop4EventSync();
          return;
        }
        if (mapped === null || mapped.kind !== 'skip') return;
        event.preventDefault?.();
        canvas.dataset.rop4SoftkeyTap = 'keyup:#:skip:0x40000';
        void Promise.resolve(rop4KeySkipRelease())
          .then((v) => {
            canvas.dataset.rop4SoftkeyTap = `keyup:#:skip:0x40000:${v}`;
          })
          .catch((error) => { canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300); });
      }, listenerOpts);
    } catch { /* non-DOM harness */ }

    // ---- [p4-H4] op34 / op38 / op60 / op111 host surfaces (audit H4) ----
    // The four host-resolved parks get a mounted surface:
    // - minigame (op34, `minigame-wait-never-mounted`): the family surface
    //   from `src/render/rop4/minigame-ui.js` mounts over the parked
    //   session (play-mirror), every canvas tap routes to the session's own
    //   injectors, the sampled one-shot transition commits the FinishMiniGame
    //   tail through `resolveMinigame(bool)` (d8 WIN / d9 LOSE —
    //   FinishMiniGame @0x89810). Keypad digits at this browser boundary
    //   follow 2 = DOWN / 8 = UP for direction-reading families; the family
    //   tables (bits, bit->code, answers, band maps) stay native.
    // - QTE (op38, `qte-tap-anywhere-always-wins-no-timeout`): the driver
    //   (src/render/rop4/qte.js) + region acceptance (src/ui/rop4/qte.js):
    //   only an IN-REGION tap while the window is open latches [+0x6e]
    //   (strbls @0xc5408 analogue), and an UNTAPPED window times out at
    //   qteTimeoutTick (@0xc5334-50/@0xc546c-98) -> expire() + commit(false)
    //   -> the db (LOSE) dispatch. The win/lose cards paint through the
    //   staged def 2180 / df2174_0 layers.
    // - battle (op60, `battle-wait-never-mounted`): the six DrawBattle
    //   states walk on the native timers through the pump (state 0 letterbox
    //   10 -> state 1 face-in 10 -> state 2 @0x8969c/@0x897b4), the gauge
    //   motion arms per SetBattleGaugeMot @0x7ec98 (comp 3 state =
    //   param0+1 — the plan derives it), the verdict write-back is the park
    //   release `resolveBattle(2)` (>1 per TickMovie case-60 @0x86e2c), and
    //   the teardown/fade walk (4 @0x89788 timer 5+10, 5 @0x89738 timer 10
    //   -> 0xff) completes back over the script. Component releases
    //   (0x14/0x15/0x16, onReleasedComponent @0x86480) route through
    //   src/ui/rop4/battle.js and NEVER call a second verdict.
    // - ending (op111, `per-ending-return-not-proven-all-forty`): the
    //   presented ending now WRITES the profile (2-bit MSB bank through the
    //   saveProfile seam -> `roomofprey4.profile`; id-36 side flag and the
    //   all-40 mission switch 22 derive from the same bank — SetSwitchEnd
    //   @0x92f7c semantics) and its QuickSave frame (ChangeFrame(2,0xd)
    //   @0x97bc8, QuickSave::Touch_Proc @0xc5aa8) owns every canvas tap
    //   until the dismiss continues back to the owning scene.
    let rop4Mini = null; // { presenter, mg, vmSession, ready } while the native MiniGame object is up
    let rop4SurfaceTimer = null;
    let rop4SurfacePeriod = 33;
    const rop4LiveFrame = () => ({
      w: Number(canvas.width) || 400, h: Number(canvas.height) || 240,
    });
    const rop4CanvasCtx = () => (typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null);
    const rop4PublishSurface = (key, value) => {
      try {
        if (value === null || value === undefined) delete canvas.dataset[key];
        else canvas.dataset[key] = String(value);
      } catch { /* dataset publish is best-effort */ }
    };
    // Shared drain tail every surface verdict rides (same shape as the
    // dialogue/select/gameover answer tails): pump, repaint, publish, audio.
    async function rop4SurfaceTail() {
      if (!gate.isCurrent(token) || !rop4Boot) return null;
      // [p4-H3] surface verdicts settle with the PLAYER-OWNED waits held
      // (`rop4LiveDrain`, boot.js BUSY-terminus docblock) — a verdict that
      // lands on a dialogue line or a choice box parks them for the tap.
      const after = rop4Boot.runToIdle(rop4LiveDrain);
      rop4Boot.syncSceneFromVm();
      let frame = null;
      try {
        frame = await rop4PaintFrame({ caption: after.dialogue?.caption ?? null });
      } catch { /* the tail still publishes */ }
      if (rop4TailGone()) return after; // [P4-C08] the paint is asynchronous: a pump tick may have left the game meanwhile
      publishRoP4Drain({ ...after, sceneId: rop4Boot.currentSceneId }, frame);
      drainRoP4Audio();
      return after;
    }

    // ---- [rop4-parity-text] the NATIVE event frame: dialogue boxes + choice boxes ----
    // GameFrame state 2 (`GameFrame::PreRender/PostRender @0x965d0/@0x96294` with the EventMgr UI half): the TALK page of the
    // UI scene (src/ui/rop4/eventmgr.js on the frame host, replayed against the shipped code in tests/rop4-parity-dialogue /
    // -select.test.js) runs one native frame per pump tick, takes the pointer / key events like GameImpl::appPointer*,
    // and its draw list is blitted (565 primitives + the MX bitmap glyphs) over the room frame. The VM stays the owner of the
    // script: the box RELEASING (TickMovie `release` arm) resumes the park, the choice box's two-step answer is
    // SetSelectSwitch (commitSelect4) + the closing animation's CloseEvtPopup (releaseSelect4).
    let rop4EventFxMark = 0; // VM effects seen by the event frame (op 68 = ReleaseAllFaceData)
    let rop4RoutePick = null; // { index, dst }: the answer the route screen committed (TickEvent arm @0x893f0), applied after the frame
    let rop4EventNames = null; // { enc, npc } lazily (CP949 names of DrawNameBox)
    const rop4EventStringBytes = (id) => {
      const sess = rop4Boot?.session;
      const map = sess?.mapsById?.get(sess.mapId);
      const entry = map?.strings?.entries?.find((e) => e.id === id);
      if (!entry?.hex) return null;
      const out = Uint8Array.from(entry.hex.match(/../g) ?? [], (h) => parseInt(h, 16));
      const z = out.indexOf(0);
      return z < 0 ? out : out.subarray(0, z);
    };
    /** What the VM parks right now, when the native frame owns it: { kind, key, op, bytes } or null. */
    function rop4EventWanted() {
      const sess = rop4Boot?.session;
      if (!sess) return null;
      if (sess.wait === 'select' && sess.select && Number.isInteger(sess.select.opcode)) {
        const sel = sess.select;
        const withText = sel.opcode === 106 || sel.opcode === 107;
        const bytes = [sel.timerSec & 0xff];
        if (withText) bytes.push(sel.stimMode === 1 ? 1 : 0, sel.question?.textId ?? 0);
        for (const o of sel.options) bytes.push(o.textId & 0xff);
        bytes.push(sel.groupBase & 0xff);
        return { kind: 'select', key: sel, op: sel.opcode - 0x68 + 0x68, bytes };
      }
      if (sess.wait === 'battleCheck') { // op 25: the compare card (LoadEyePlay @0x80fbc)
        const fx = [...sess.effects].reverse().find((e) => e?.type === 'battleCheck' && e?.applied === true);
        if (!fx) return null;
        return { kind: 'eye', key: fx, op: 25, bytes: [(fx.operands?.[0] ?? 0) & 0xff] };
      }
      if (sess.wait === 'qte') { // op 38: the QTE object runs on the frame (QTE::QTE / QTE::init @0x8b6e4)
        const fx = [...sess.effects].reverse().find((e) => e?.type === 'qteStart');
        if (!fx) return null;
        return { kind: 'qte', key: fx, op: 38, bytes: [...(fx.operands ?? [])].map((v) => v & 0xff) };
      }
      if (sess.wait === 'battle') { // op 60: the intro runs on the frame (BattleStart @0x83320)
        const fx = [...sess.effects].reverse().find((e) => e?.type === 'battleStart');
        if (!fx) return null;
        return { kind: 'battle', key: fx, op: 60, bytes: [...(fx.operands ?? [])].map((v) => v & 0xff) };
      }
      if (sess.wait === 'route' && sess.route && content.routeSelect?.[sess.route.routeId]) { // op 41: LoadRouteSelect @0x87774, the route screen runs on the frame
        return { kind: 'route', key: sess.route, op: 0x29, bytes: [sess.route.routeId & 0xff] };
      }
      if (sess.wait === 'cutin' && sess.cutin && sess.cutin !== rop4CutinUnmounted) { // [P4-C30] op 64: LoadCutInImage @0x81de4 + the
        // TickMovie-64 park @0x86da4 (vm-rop4 counts it); the frame draws the picture (PreRender @0x8aa70-@0x8aad8)
        return { kind: 'cutin', key: sess.cutin, op: 64, bytes: [sess.cutin.image & 0xff, sess.cutin.frames & 0xff] };
      }
      if (sess.wait === 'dialogue') {
        const fx = [...sess.effects].reverse().find((e) => e?.type === 'dialogue' && e?.hex);
        if (!fx || !ROP4_EVENT_TEXT_OPS.has(fx.opcode)) return null;
        return { kind: 'dialogue', key: fx, op: fx.opcode, bytes: [...(fx.operands ?? [])].map((v) => v & 0xff) };
      }
      return null;
    }
    async function rop4EventSync() {
      if (!gate.isCurrent(token) || !rop4Boot) return;
      // [P4-C12 CS-02] Natively the box of a script op exists from the op on (SetSelect @0x874e4 builds the choice box inside the op): no
      // park can go without its frame. Here the mount is asynchronous; a park published while another mount awaits its preparation
      // (the first-use preload, a speaker's sprites) must not be dropped, or its box never comes up (the in-flight mount sees it is
      // stale and returns): the sync is replayed when that mount settles (the `finally` below).
      if (rop4EventLoading) { rop4EventSyncAgain = true; return; }
      rop4EventCutinCheck({ repaint: true }); // [P4-C30] a cut-in the VM ended since the frame's last step ends on the frame first
      rop4BattleApplyEffects();
      if (rop4Event?.presenter.battle?.active && rop4BattleMap !== null && rop4BattleMap !== rop4Boot.session.mapId) {
        rop4Event.presenter.battleRelease(); // a new scene releases the battle (InitTemp @0x87300 -> ReleaseBattle @0x80c88)
        rop4BattleMap = null;
      }
      const want = rop4EventWanted();
      if (want === null) {
        // GameFrame stays in the event state (faces, buttons) through every other script wait; it leaves it when the script ends
        // (a battle keeps it: the faces and the gauge draw until BattleEnd)
        const w = rop4Boot.session.wait;
        // a parked text op the frame does not own (ROP4_EVENT_TEXT_OPS: e.g. the op 74 title) hands the touch back to the legacy lane: a stale
        // frame (key null after the previous box released) would swallow every tap of it (GameImpl::appPointer* -> rop4EventPointer)
        if ((w === null || w === undefined || w === 'dialogue') && !rop4Event?.presenter.battle?.active) rop4EventClose();
        return;
      }
      if (rop4Event !== null && rop4Event.key === want.key) return;
      const wantBoot = rop4Boot;
      const wantSess = wantBoot.session;
      const wantQte = want.kind === 'qte' ? wantSess?.qte ?? null : null;
      rop4EventLoading = true;
      try {
        if (rop4EventPresenter === null) {
          const font = getNativeMxFont();
          const enc = createCp949Encoder(font);
          const tko = await fetchJson('data/t_ko.json');
          rop4EventPresenter = await createEventPresenter({
            fetchJson: (p) => fetchJson(String(p).replace(/^assets4\//, '')),
            root: 'assets4', clock: rop4EffectiveClockMs, font, patchPolicy: rop4PatchPolicy,
            hero: () => (Number.isInteger(rop4Boot?.session?.game?.heroChar) ? rop4Boot.session.game.heroChar : 0),
            costume: (part, ch) => rop4Boot?.session?.costume4?.(part, ch) ?? 0, // GameData::GetCostume(true, ch, part) over the session banks (costume4.js)
            charName: (id) => enc(String(content.chars?.[id]?.name ?? '')),
            npcName: (id) => enc(String(tko?.strings?.[0x130 + id] ?? '')),
            route: { // the route select CSV (CSVData::Set_RouteSel @0x4e220 rows; the room table's names / episodes, Set_Room @0x4e794)
              raw: (row) => content.routeSelect[row].raw,
              roomName: (i) => enc(String(content.rooms?.[i]?.name ?? '')),
              roomEpisode: (i) => content.rooms?.[i]?.episode ?? 0,
            },
          });
        }
        if (!gate.isCurrent(token) || rop4Boot !== wantBoot || rop4Boot.session !== wantSess) return;
        const again = rop4EventWanted();
        if (again === null || again.key !== want.key) return;
        const presenter = rop4EventPresenter;
        if (want.kind === 'dialogue' || want.kind === 'battle' || want.kind === 'qte' || want.kind === 'eye' || want.kind === 'route' || want.kind === 'cutin') await presenter.prepare(want.op, want.bytes);
        // [P4-C29] the event sprites the VM holds loaded: their containers before the frame draws them (evtSprPrepare never throws)
        await presenter.prepareContainers(await rop4Boot.evtSprPrepare());
        if (!gate.isCurrent(token) || rop4Boot !== wantBoot || rop4Boot.session !== wantSess) return;
        {
          const again2 = rop4EventWanted();
          if (again2 === null || again2.key !== want.key) return;
        }
        let dims = { w: 324, h: 240 };
        try { dims = rop4Boot.roomDims(); } catch { /* the room was not painted yet: the playfield */ }
        const sess = rop4Boot.session;
        presenter.begin({
          view: presenter.viewFor(dims.w, dims.h),
          getString: rop4EventStringBytes,
          sinks: {
            gotoMenu: () => { /* EventMgr::GotoCharacterMenu @0x80428: the host's menu lane owns it */ },
            switchWrite: () => {
              const ev = rop4Event;
              if (!ev || ev.kind !== 'select') return;
              // [P4-C14] SetSelectOkKey @0x85990 from an OK release, a release on the highlighted bar or the countdown running out
              // (DrawSTimer @0x85f10): the cursor is a bar here. The clock runs only once a bar is highlighted (STimerPause(1) at
              // SetSelect @0x875d4 / @0x876fc, DrawSelect @0x85f9c-@0x85fb4) and no release puts the cursor back to -1 (SetCurSel
              // @0xab6fc), so the original has no expiry with nothing highlighted; commitSelect4 refuses -1 loudly.
              const cur = presenter.em.select.cur;
              try { sess.commitSelect4(cur, ev.key.id); } catch (error) { canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300); }
            },
            closed: () => { void rop4EventSelectClosed(); },
            se: (id) => { void rop4UiSfx(id, 'event'); }, // SoundMgr::PlaySound of the choice box / the route arrows (EventMgr @0x865d0, @0x866f4 ...)
            routePick: (index, dst) => { rop4RoutePick = { index, dst }; return true; }, // CheckAndDoEvent(-1, dst) @0x89434: the VM dispatches it once the frame is out of its draw
            // the battle lane (battlehost.js): the gauge is GameData param cell 0 (the VM owns the writes)
            getParam0: () => sess.game.paramBytes4?.[0] ?? 0,
            setParam0: () => {},
            // the QTE (qtehost.js): UtilMgr::UM_Rand, the game timer's run byte (+0x18b8) and GameData::TimerPause (the VM freezes the timer by wait)
            rand: rop4MiniRand,
            timerPaused: () => (sess.game?.insTimer4?.paused ?? 0) !== 0,
            timerPause: () => {},
            qteVerdict: (v) => rop4EventQteVerdict(v),
            // [P4-C30] the keys the frame takes during a VM-owned cut-in (eventmgr.js keyReleasedText): applied after the frame's update
            cutinKey: () => { rop4CutinInput = 'key'; },
            cutinSkip: () => { rop4CutinInput = 'skip'; },
            // [P4-C29] EventMgr::PreRender's DrawEffSprite (@0x8abfc -> DrawScreenEffect @0x83b54 -> @0x837d4), called by the frame right
            // after its DrawCloseUp (eventmgr.js preRender): this frame's event sprites (vm-rop4 drawEffSprite4) as leaf calls at the live
            // camera view, then the native covers (effect-sprites.js evtSprUnitOps). A leaf whose container the frame does not hold yet is
            // left out and fetched (rop4EvtSprEnsure).
            evtSprite: (g) => {
              const unit = rop4Boot?.evtSprUnit() ?? null;
              if (unit === null) { rop4EvtSprLast = null; return; }
              let unready = unit.missing.length > 0;
              for (const o of unit.ops) {
                if (o.op !== 'fill' && !presenter.hasContainer(o.rec)) { unready = true; continue; }
                g.push({ ...o });
              }
              if (unready) rop4EvtSprEnsure();
              rop4EvtSprLast = Object.freeze({
                ...rop4EvtSprReceipt(unit), layer: 'event', painted: !unready,
              });
            },
          },
        });
        const fresh = rop4Event === null;
        // `fxMark` / `bytes`: [P4-C30] the cut-in's end is read from the VM effects after its mount (rop4EventCutinCheck)
        rop4Event = { presenter, key: want.key, kind: want.kind, op: want.op, bytes: want.bytes, released: false, fxMark: sess.effects.length };
        // VM effects of the script since the last box that act on the event frame: op 68 = ReleaseAllFaceData @0x80bc8
        // (a fresh session also takes the contiguous effects right before its first park: op 79 / op 68 ahead of the first box)
        if (fresh) {
          let k = sess.effects.length - 1;
          while (k > 0 && ['textParams', 'effectSlots'].includes(sess.effects[k - 1]?.type)) k -= 1;
          rop4EventFxMark = k;
        }
        for (const e of sess.effects.slice(rop4EventFxMark)) {
          if (e?.type === 'effectSlots') presenter.em.fm.releaseAllFaceData();
          else if (e?.type === 'textParams') presenter.em.textParams((e.operands ?? []).map((v) => v & 0xff));
        }
        rop4EventFxMark = sess.effects.length;
        if (want.kind === 'select') presenter.select(want.op, want.bytes);
        else if (want.kind === 'battle') { rop4BattleMap = sess.mapId; presenter.battleStart(want.bytes); }
        else if (want.kind === 'eye') presenter.eyeStart(want.bytes);
        else if (want.kind === 'route') presenter.routeStart(want.bytes);
        else if (want.kind === 'qte') {
          presenter.qteStart(want.bytes);
          // QTE::Touch_Proc tests the press against the view rectangle (GameFrame +0x7c / +0x80 / +0x8c / +0x90): published for the lanes
          rop4PublishSurface('rop4QteRegion', JSON.stringify({ x: 0, y: 0, w: 400 - 0x28, h: 240 }));
          delete canvas.dataset.rop4QteFreed; // [P4-C07 qte-001] a new QTE object: the previous one's clock-free marker is stale
        }
        else if (want.kind === 'cutin') {
          // [P4-C30] EventMgr::onFunction(64) on the frame (the TALK page, LoadCutInImage @0x81de4); the VM keeps the count. The op's own
          // frame is drawn now: natively PreRender paints the dim and DrawCloseUp right after the TickEvent that ran op64 (@0x8a958 ->
          // @0x8aad8)
          presenter.em.startVmCutin(want.op, want.bytes, want.key);
          presenter.render();
        }
        else presenter.text(want.op, want.bytes);
        canvas.dataset.rop4Event = `${want.kind}:${want.op}`;
        rop4EventSnapDirty = true;
        rop4PumpEnsure();
        void rop4RepaintFrame();
      } catch (error) {
        if (!gate.isCurrent(token) || rop4Boot !== wantBoot || rop4Boot.session !== wantSess) return;
        canvas.dataset.rop4TapError = `event-frame:${String(error?.message ?? error).slice(0, 240)}`;
        // [A-01] An obsolete preparation failure (e.g. a QTE freed by DrawTimer's DUR arm @0x92908 -> EventMgr::FreeQTE @0x8482c and
        // replaced while its fetch was in flight) must not close or resolve the replacement park: `finally` replays the queued sync.
        const again = rop4EventWanted();
        if (again === null || again.key !== want.key) return;
        if (want.kind === 'cutin') rop4CutinUnmounted = want.key; // [P4-C30] the count runs without the picture (the pump stops holding)
        rop4EventClose();
        // the compare card could not be mounted: the time-held park must not hang (the card is presentation only)
        if (want.kind === 'eye') { try { rop4Boot.session.resolveBattleCheck(); rop4Boot.syncSceneFromVm(); void rop4SurfaceTail(); } catch { /* released */ } }
        // [U-B03-3] a QTE whose object could not be built must not hang the VM in `qte` (nothing could ever answer it): it ends like a
        // window nobody answered, the init-0 result ([+0x6e] = 0, QTE::init) -> getProcEvtNum @0xc49d0 picks db (resolveQte(false))
        if (want.kind === 'qte') {
          try {
            if (rop4Boot.session.wait === 'qte' && rop4Boot.session.qte != null && rop4Boot.session.qte === wantQte) {
              rop4Boot.session.resolveQte(false);
              rop4Boot.syncSceneFromVm();
            }
            void rop4SurfaceTail();
          } catch (error) { canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300); }
        }
      } finally {
        rop4EventLoading = false;
        if (rop4EventSyncAgain) { rop4EventSyncAgain = false; void rop4EventSync(); } // [P4-C12] the park that came in meanwhile
      }
    }
    /** [P4-C30] `LoadCutInImage @0x81de4` loads op64's picture (GrpMgr::LoadGbm, synchronous) inside the frame whose TickEvent runs op64,
     *  so no native frame passes before it is loaded. True while the VM parks a cut-in whose picture the event frame is still fetching:
     *  the pump holds the VM (and with it the TickMovie-64 count) meanwhile; a mount that failed lets the count run. */
    function rop4CutinMounting() {
      const s = rop4Boot?.session;
      return Boolean(s && s.wait === 'cutin' && s.cutin && rop4Event?.key !== s.cutin && rop4CutinUnmounted !== s.cutin);
    }
    /** [P4-C30] The VM ended the cut-in the event frame draws: TickMovie-64's count ran out or a let-go key hold counted past 0
     *  (@0x86db0-@0x86dc0 -> FreeCloseImage @0x87268 -> release), or a skip ended it (MovieSkip @0x86a78 -> InitTextBox). The frame ends
     *  its EventMgr half the same way (eventmgr.js cutinRelease). If the script parked again on an op the frame owns, the frame stays
     *  (GameFrame state 2) for that op's mount and, after a counted end, keeps showing its last frame meanwhile: natively that op runs in
     *  the release frame's TickEvent (Interpreter::tick @0x89454), and the 30 shipped op64 followed by such an op are each followed by
     *  op63 with the same picture. Otherwise the frame closes. Returns true when it ended one (the frame draws nothing more this step). */
    function rop4EventCutinCheck({ repaint }) {
      const ev = rop4Event;
      if (ev === null || ev.kind !== 'cutin' || ev.released || !rop4Boot) return false;
      const s = rop4Boot.session;
      if (s.wait === 'cutin' && s.cutin === ev.key) return false;
      const end = s.effects.slice(ev.fxMark).reverse().find((e) => e?.type === 'cutinFree') ?? null;
      const skip = end?.via === 'MovieSkip';
      ev.released = true;
      ev.key = null;
      ev.updated = false; // [A-01] this frame's Process update is spent with the cut-in (rop4CutinProcess): no render-only step remains
      ev.presenter.em?.cutinRelease(skip ? 'skip' : 'free', ev.bytes[1] === 1 ? -1 : 0);
      if (rop4EventWanted() === null) rop4EventClose({ repaint });
      else if (skip) ev.presenter.render(); // the skip frame shows no picture (MovieSkip ran InitTextBox)
      return true;
    }
    /** [P4-C30] A key the event frame took during a VM-owned cut-in: a let-go key hold (an OK release, a tap on the playfield) goes to the
     *  VM's +0x358 (vm-rop4 cutinKey4), the skip button to the skip lane (its MovieSkip ends the park), after this frame's tick. The
     *  pump's own frames apply it in the Process instead (rop4CutinProcess, before the tick); this stays for an update rop4EventStep
     *  itself ran (no Process ran for it). */
    function rop4CutinInputApply() {
      const k = rop4CutinInput;
      rop4CutinInput = null;
      if (!rop4Boot || rop4Boot.session.wait !== 'cutin') return;
      if (k === 'key') rop4Boot.session.cutinKey4();
      else if (k === 'skip') queueMicrotask(() => { void rop4KeySkipRelease(); });
    }
    /**
     * [A-01] The cut-in's share of ONE GameFrame::Process (state 2), run as `session.tick`'s `hostProcess` hook like the QTE's
     * (rop4QteProcess): the event frame's update half (GameImpl::update @0x9969c dispatches the touch latches, virtual [vt+0x48]
     * @0x996ec, before SDKCanvas::paint -> EventMgr::PreRender `bl TickEvent` @0x8a958 -> TickMovie). A release the frame takes
     * here (the TALK skip button: onReleasedComponent @0x86698 -> KeyReleased(0x40000); a playfield tap on a key hold:
     * Touch_Proc -> KeyReleased(0x10) -> @0x86454) is applied to the VM's cells NOW, so this same tick's TickMovie-64 sees it:
     * the skip byte +0x7c5 takes the MovieSkip arm even at +0x35c 1 (@0x86a78; raised here, cleared by the pump right after the
     * tick - the port's skip pulse), and a let-go hold counts 0 -> -1 and releases in this frame (@0x86db0-@0x86dc0). The draw
     * half stays rop4EventStep's, after the tick (cutinSync, then render).
     */
    function rop4CutinProcess() {
      const ev = rop4Event;
      if (!ev || ev.kind !== 'cutin' || ev.released || rop4EventLoading || rop4Boot.session.wait !== 'cutin') return;
      ev.updated = false;
      try {
        ev.updated = ev.presenter.update();
      } catch (error) {
        // a presenter fault must not starve the VM's frame (this runs inside session.tick); the draw half still runs
        ev.updated = true;
        canvas.dataset.rop4TapError = `event-frame:${String(error?.message ?? error).slice(0, 240)}`;
      }
      const k = rop4CutinInput;
      rop4CutinInput = null;
      if (k === 'key') rop4Boot.session.cutinKey4(); // +0x358 let go (@0x86454): this tick's TickMovie-64 releases the hold
      else if (k === 'skip') { rop4Boot.session.setSkipEvent(true); rop4CutinSkipInTick = true; } // +0x7c5: this tick takes MovieSkip
    }
    function rop4EventClose({ repaint = true } = {}) {
      if (rop4Event === null) return;
      rop4Event.presenter.close();
      rop4Event = null;
      rop4EventSnap = null;
      delete canvas.dataset.rop4Event;
      delete canvas.dataset.rop4QteRegion;
      delete canvas.dataset.rop4Route;
      rop4RoutePick = null;
      if (repaint) void rop4RepaintFrame();
    }
    /** The choice box's closing animation finished (EvtPopup::CloseEvtPopup @0x8617c): TickMovie releases the script. */
    async function rop4EventSelectClosed() {
      const ev = rop4Event;
      if (!ev || ev.kind !== 'select' || ev.released) return;
      ev.released = true;
      try {
        rop4Boot.session.releaseSelect4(ev.key.id);
      } catch (error) { canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300); }
      await rop4EventResume();
    }
    /** The script resumes after a released box: run to the next park, then a following native box reuses the frame. */
    async function rop4EventResume() {
      const after = rop4Boot.runToIdle(rop4LiveDrain);
      rop4Boot.syncSceneFromVm();
      rop4Event.key = null; // the next park re-opens (or the session ends)
      const w = rop4Boot.session.wait;
      rop4BattleApplyEffects();
      if (w !== 'dialogue' && w !== 'select' && !rop4Event?.presenter.battle?.active) rop4EventClose({ repaint: false }); // GameFrame leaves state 2
      let frame = null;
      try { frame = await rop4PaintFrame({ caption: after.dialogue?.caption ?? null }); } catch { /* the tail still publishes */ }
      if (rop4TailGone()) return; // [P4-C08] a pump tick may have left the game during the paint (op39 ends a death roll)
      publishRoP4Drain({ ...after, sceneId: rop4Boot.currentSceneId }, frame);
      drainRoP4Audio();
    }
    /** The full-screen surfaces (minigame, QTE, battle, popups, endings) own the frame while they park: the event layer waits. */
    const ROP4_EVENT_HIDING_WAITS = new Set(['minigame', 'qte', 'battle', 'battleCheck', 'quicksave', 'gameover', 'credits', 'popup', 'episodebuy']);
    // (a parked battle is the event frame itself: the faces / gauge / intro run on it)
    const rop4EventHidden = () => {
      const w = rop4Boot?.session?.wait ?? '';
      if (w === 'battle' || w === 'qte') return false;
      if (w === 'battleCheck') return false; // the op 25 compare card IS the event frame (DrawEyePlay @0x819e8)
      return ROP4_EVENT_HIDING_WAITS.has(w);
    };
    /** [P4-C29] True when a mounted event frame owns this frame's PreRender: its preRender draws the event sprites (the evtSprite
     *  sink), so the room surface must not (boot.js paintSceneFrame `evtSprLayer`). `rop4EventLoading` is deliberately not read: the
     *  mount's own repaint (`void rop4RepaintFrame()` at the end of rop4EventSync) computes its layer while the flag is still up, and a
     *  room paint with the sprite would become the event layer's snapshot (a second, frozen copy under the dim). During a remount's
     *  preparation the old frame is not painted (rop4EventPaint) and the room skips the sprite: no copy is drawn for those few ms. */
    function rop4EventPaints() {
      return rop4Event !== null && !rop4EventHidden();
    }
    /** [P4-C29] A sprite the mounted frame met unprepared (an op20 / op21 while a frame stays mounted: a battle keeps it; no shipped
     *  chunk loads a sprite there): its resources for both layers, then a repaint. */
    function rop4EvtSprEnsure() {
      if (rop4EvtSprEnsuring || !rop4Boot) return;
      rop4EvtSprEnsuring = true;
      rop4Boot.evtSprPrepare()
        .then((names) => rop4EventPresenter?.prepareContainers(names))
        .catch(() => { /* the receipt keeps naming it missing */ })
        .finally(() => { rop4EvtSprEnsuring = false; rop4EventSnapDirty = true; void rop4RepaintFrame(); });
    }
    /** [P4-C29] The event layer's receipt fields (the room layer's come from boot.js paintSceneFrame `evtSpr`). */
    function rop4EvtSprReceipt(unit) {
      return { draw: '@0x837d4', arm: '@0x8abfc', draws: unit.draws, ops: unit.ops.length, missing: unit.missing, unpainted: unit.unpainted };
    }
    /** The route screen's state for the observers (headless harness): the cursor, the answers and the buttons that reach them (state 1 only). */
    function rop4RoutePublish(ev) {
      const em = ev.presenter.em;
      const r = em?.route;
      if (!r || !r.active || r.st !== 1 || !r.menu) { delete canvas.dataset.rop4Route; return; }
      const b = ev.presenter.routeButtons();
      const parked = rop4Boot.session.route;
      if (!b || !parked) { delete canvas.dataset.rop4Route; return; }
      const cur = r.menu.getCurSel();
      canvas.dataset.rop4Route = JSON.stringify({
        routeId: parked.routeId, count: parked.count, state: r.st, cur,
        // bar k: the OK button answers the highlighted option, the arrow moves the highlight toward k (EventMgr::KeyPressRouteSel @0x82d60)
        bars: parked.dsts.map((dst, index) => ({ index, dst, rect: index === cur ? b.ok : (index > cur ? b.right : b.left) })),
        buttons: b,
      });
    }
    /** One native frame per pump tick. */
    function rop4EventStep() {
      const ev = rop4Event;
      if (ev === null || rop4EventLoading || rop4EventHidden()) return;
      // [P4-C30] this frame's TickMovie-64 ended the cut-in (the count, a let-go hold, a skip): the frame ends it first, no step of its own
      if (rop4EventCutinCheck({ repaint: true })) return;
      if (ev.kind === 'cutin' && !ev.released) ev.presenter.em.cutinSync(rop4Boot.session.cutin); // +0x35c / +0x358 after this TickMovie
      // [P4-C07] a QTE frame whose update half already ran in this frame's Process (rop4QteProcess) only draws here
      if (ev.updated) { ev.updated = false; ev.presenter.render(); } else ev.presenter.step();
      if (rop4CutinInput !== null) rop4CutinInputApply(); // [P4-C30] a key the frame took during the cut-in goes to the VM's cells
      const em = ev.presenter.em;
      if (em === null || rop4Event !== ev) return; // a QTE verdict closed the frame during the update
      if (ev.kind === 'eye' && !ev.released && em.op !== 0x19) { // TickMovie 25 released (the card ended or MovieSkip @0x869ec)
        ev.released = true;
        try { if (rop4Boot.session.wait === 'battleCheck') rop4Boot.session.resolveBattleCheck(); } catch (error) { canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300); }
        void rop4EventResume();
        return;
      }
      if (ev.kind === 'battle' && !ev.released && em.op !== 0x3c) { // TickMovie released the op 60 hold (@0x86e2c) or MovieSkip did (@0x86a64)
        ev.released = true;
        const busy = ev.presenter.battle.busy & 0xff;
        try {
          if (rop4Boot.session.wait === 'battle') {
            if (busy > 1) rop4Boot.session.resolveBattle(busy);
            else rop4Boot.session.skipBattle();
          }
        } catch (error) { canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300); }
        void rop4EventResume();
        return;
      }
      if (ev.kind === 'route' && !ev.released && !em.route.active && rop4RoutePick !== null) { // the answer was committed and FreeRouteSelect ran
        ev.released = true;
        const pick = rop4RoutePick;
        rop4RoutePick = null;
        delete canvas.dataset.rop4Route;
        try {
          rop4Boot.session.respondRoute(pick.index);
          canvas.dataset.rop4TapDispatch = `255:${pick.dst}`;
        } catch (error) { canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300); }
        void rop4EventResume();
        return;
      }
      if (ev.kind === 'route') rop4RoutePublish(ev);
      if (ev.kind === 'dialogue' && !ev.released && em.op === -1) { // TickMovie released the text op
        ev.released = true;
        try { rop4Boot.session.advanceDialogue(); } catch (error) { canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300); }
        void rop4EventResume();
        return;
      }
      void rop4PaintFrameOverlays();
    }
    /** Blit the event layer over the room frame (called from the overlay pass, under the cursor / HUD tails). */
    function rop4EventPaint(ctx) {
      const ev = rop4Event;
      if (ev === null || rop4EventLoading || rop4EventHidden() || typeof ctx.getImageData !== 'function') return;
      if (rop4EventSnap === null || rop4EventSnapDirty) {
        rop4EventSnap = ctx.getImageData(0, 0, canvas.width, canvas.height);
        rop4EventSnapDirty = false;
      } else {
        ctx.putImageData(rop4EventSnap, 0, 0);
      }
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      ev.presenter.paint(img.data, canvas.width, canvas.height);
      ctx.putImageData(img, 0, 0);
    }
    function rop4EventPointer(kind, x, y) {
      if (rop4Event === null) return false;
      rop4Event.presenter.pointer(kind, x, y);
      rop4EventInputs += 1;
      canvas.dataset.rop4Tap = `${x},${y}:event-${kind}#${rop4EventInputs}`;
      return true;
    }

    // ---- minigame (op34) surface: the native MiniGame object on the frame host (src/ui/rop4/minigame.js) ----
    // Ported from MiniGame::* @0xac7d8-0xb2c2c and replayed under Unicorn (tests/rop4-parity-minigames.test.js): the
    // object draws, reads the touch latches and decides its own verdict; the VM session of op34 is only the park
    // token that carries the d8 / d9 events. No keyboard feed: EventMgr::KeyReleased @0x8634c tail-calls the
    // `bx lr` MiniGame_KeyProc @0xac7d8 and EventMgr::KeyPressed @0x847c8 only feeds the QTE.
    let rop4MiniPresenter = null;
    const rop4MiniSound = (id) => rop4UiSfx(id, 'minigame');
    let rop4MiniLoading = false;
    let rop4MiniSnap = null; // the room frame under the minigame (ImageData)
    let rop4MiniSnapDirty = true;
    function rop4MiniPaint(ctx) {
      const m = rop4Mini;
      if (!m || !m.ready || typeof ctx?.getImageData !== 'function') return;
      if (rop4MiniSnap === null || rop4MiniSnapDirty) {
        rop4MiniSnap = ctx.getImageData(0, 0, canvas.width, canvas.height);
        rop4MiniSnapDirty = false;
      } else {
        ctx.putImageData(rop4MiniSnap, 0, 0);
      }
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      m.presenter.paint(img.data, canvas.width, canvas.height);
      ctx.putImageData(img, 0, 0);
    }
    async function rop4MiniSync() {
      const session = rop4Boot?.session;
      if (!session || session.wait !== 'minigame' || !session.minigame) return;
      if (rop4Mini !== null || rop4MiniLoading) return;
      rop4MiniLoading = true;
      const vmSession = session.minigame;
      try {
        if (rop4MiniPresenter === null) {
          const { createMinigamePresenter } = await import('./ui/minigame.js');
          rop4MiniPresenter = await createMinigamePresenter({
            fetchJson: (p) => fetchJson(String(p).replace(/^assets4\//, '')),
            root: 'assets4', clock: rop4EffectiveClockMs, font: getNativeMxFont(), patchPolicy: rop4PatchPolicy,
          });
        }
        if (!gate.isCurrent(token) || !rop4Boot || rop4Boot.session.wait !== 'minigame' || rop4Boot.session.minigame !== vmSession) return;
        const prompt = typeof vmSession.prompt === 'string' ? vmSession.prompt : '';
        const str = Uint8Array.from(prompt, (ch) => ch.charCodeAt(0) & 0xff);
        const presenter = rop4MiniPresenter;
        const mg = await presenter.begin({
          gameIdx: vmSession.gameIdx,
          str,
          getSwitchEvent: (id) => bits1LsbGet(session.game?.eventBytes, id),
          rand: rop4MiniRand,
          sinks: { sound: (id, a, b) => { void rop4MiniSound(id, a, b); } },
        });
        if (!gate.isCurrent(token) || !rop4Boot || rop4Boot.session.minigame !== vmSession) { presenter.close(); return; }
        rop4Mini = { presenter, mg, vmSession, ready: true };
        rop4MiniSnap = null;
        rop4MiniSnapDirty = true;
        rop4PublishSurface('rop4MinigameMount', `gameIdx:${vmSession.gameIdx}`);
        rop4PumpEnsure();
        void rop4RepaintFrame();
      } catch (error) {
        rop4PublishSurface('rop4MinigameError', String(error?.message ?? error).slice(0, 200));
      } finally { rop4MiniLoading = false; }
    }
    function rop4MiniUnmount() {
      if (!rop4Mini) return;
      try { rop4Mini.presenter.free(); rop4Mini.presenter.close(); } catch { /* the object is already gone */ }
      rop4Mini = null;
      rop4MiniSnap = null;
      rop4PublishSurface('rop4Minigame', null);
      rop4PublishSurface('rop4MinigameMount', null);
      rop4PublishSurface('rop4MinigameError', null);
    }
    /** FinishMiniGame @0x89810: free the object, then the VM dispatches d8 (win) / d9 (lose) through CheckAndDoEvent. */
    function rop4MiniCommit(result) {
      const session = rop4Boot.session;
      const win = result.bool === true || result.win === true;
      let verdict = null;
      const vmSession = rop4Mini?.vmSession ?? session.minigame;
      if (vmSession && vmSession.dispatches.length === 0) vmSession.finish(win);
      // [P4-C05] A FinishMiniGame only ever frees ITS object ([ev+0xf0]): never commit into another op34's park.
      if (session.wait === 'minigame' && session.minigame === vmSession) {
        const mark = session.effects.length;
        session.resolveMinigame(win);
        verdict = session.effects.slice(mark).find((e) => e?.type === 'minigameVerdict') ?? null;
      }
      rop4MiniUnmount();
      if (verdict !== null) return verdict;
      // [P4-C05] One verdict source (SYN-04): a park the VM already settled publishes the VM's latched transition,
      // never the presenter's bool with an undefined event.
      const latched = vmSession?.dispatches?.[0] ?? null;
      return latched ? { win: latched.bool, event: latched.event, trigger: latched.trigger } : { win, event: result.event, trigger: result.trigger };
    }
    /** The VM still parks the mounted object: op34's park token is live (native `[ev+0xf4] == 1`, @0x8ad18-0x8ad20 / @0x8a640). */
    function rop4MiniParked() {
      const s = rop4Boot?.session;
      return Boolean(rop4Mini && s && s.wait === 'minigame' && s.minigame === rop4Mini.vmSession);
    }
    /**
     * [P4-C05] The MiniGame's share of ONE GameFrame::Process (state 2): EventMgr::Process @0x8acd8 -> MiniGame_Process
     * @0xb0818 (`bl @0x8adac`, behind the `[ev+0xf4] == 1` gate @0x8ad18-0x8ad20). A Result tail-calls FinishMiniGame
     * @0x89810 (`b @0xafc48`: TimerPause(1) @0x89840, FreeMiniGame @0x89848, StopScript @0x89850, CheckAndDoEvent d9 / d8
     * @0x8986c / @0x89880) inside the same Process. The pump runs this as the `hostProcess` hook of `session.tick`, i.e.
     * BEFORE the frame's DrawTimer arms. Returns the committed verdict, or null; starts no drain tail.
     */
    function rop4MiniProcess() {
      const m = rop4Mini;
      if (!m || !m.ready) return null;
      // FreeMiniGame @0x84864 already ran for this object ([ev+0xf4] = 2): nothing steps or touches it again.
      if (!rop4MiniParked()) { rop4MiniUnmount(); return null; }
      // A Result latched on the park token without its Finish: MiniGame_Result tail-calls FinishMiniGame, so it commits
      // before anything else in this Process (the old post-tick "H1 clock contract" commit, moved to its native phase).
      if (m.vmSession.dispatches.length > 0) return rop4MiniCommit(m.vmSession.dispatches[0]);
      // A presenter fault must not starve the VM's frame (this runs inside session.tick); a verdict reached before the
      // fault still commits.
      let failed = null;
      try { m.presenter.step(); } catch (error) { failed = error; }
      const v = m.presenter.takeVerdict();
      if (failed !== null) rop4PublishSurface('rop4MinigameError', String(failed?.message ?? failed).slice(0, 200));
      return v ? rop4MiniCommit({ bool: v.win }) : null;
    }
    /** Host seams (miniTap / miniPump): one minigame Process outside the pump, then the pump's verdict tail. */
    function rop4MiniStep() {
      const verdict = rop4MiniProcess();
      if (verdict !== null) {
        rop4PublishSurface('rop4MinigameVerdict', `${verdict.win ? 'win' : 'lose'}:${verdict.event}`);
        void rop4SurfaceTail();
        return;
      }
      if (rop4Mini?.ready) void rop4PaintFrameOverlays();
    }
    function rop4MiniPointer(kind, x, y) {
      if (!rop4Mini || !rop4Mini.ready) return false;
      rop4Mini.presenter.pointer(kind, x, y);
      canvas.dataset.rop4Tap = `${x},${y}:minigame-${kind}`;
      return true;
    }

    // ---- QTE (op38) surface ----
    // ---- QTE (op 38): the shipped QTE object on the event frame ----
    // EventMgr op 38 (case @0x8b6e4) news the QTE (`QTE::QTE` @0xc5788 over the camera view rect + `QTE::init` @0xc55cc), EventMgr::Process
    // @0x8acd8 polls `QTE::proc` @0xc5560 every frame, Touch_Proc @0x89124 / KeyPressed @0x847c8 feed it, PostRender draws it:
    // src/game/rop4/qte4.js (replayed against the shipped code under Unicorn, tests/rop4-parity-qte.test.js) bound to the event frame by
    // src/ui/rop4/qtehost.js. The VM keeps the park token (`resolveQte` dispatches da / db through CheckAndDoEvent).
    /** QTE::proc finished (FreeQTE @0x8482c ran): the VM dispatches the event the object chose (getProcEvtNum @0xc49d0). */
    function rop4EventQteVerdict(v) {
      const ev = rop4Event;
      if (!ev || ev.kind !== 'qte' || ev.released) return;
      ev.released = true;
      const session = rop4Boot.session;
      try {
        if (session.wait === 'qte') {
          const mark = session.effects.length;
          session.resolveQte(v.win);
          const verdict = session.effects.slice(mark).find((e) => e?.type === 'qteVerdict') ?? null;
          rop4PublishSurface('rop4QteVerdict', verdict ? `${verdict.win ? 'win' : 'lose'}:${verdict.event}` : `${v.win ? 'win' : 'lose'}:${v.event}`);
        }
      } catch (error) { canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300); }
      // [P4-C07] committed inside session.tick (EventMgr::Process): the drain / repaint tail runs after that tick
      if (rop4QteInProcess) { rop4QteResumeDue = true; return; }
      void rop4EventResume();
    }
    let rop4QteInProcess = false; // [P4-C07] rop4QteProcess is running the event frame's update half inside session.tick
    let rop4QteResumeDue = false; // [P4-C07] the verdict's rop4EventResume tail waits for the end of that tick
    /**
     * [P4-C07] The QTE's share of ONE GameFrame::Process (state 2), run as `session.tick`'s `hostProcess` hook: the event
     * frame's update half (GameImpl::update: the touch latches, then EventMgr::Process @0x8acd8 -> QTE::proc @0xc5560 at
     * @0x8ad54). A verdict commits through rop4EventQteVerdict -> resolveQte BEFORE the frame's DrawTimer arms; the frame's
     * draw half is rop4EventStep's, after the tick.
     */
    function rop4QteProcess() {
      const ev = rop4Event;
      if (!ev || ev.kind !== 'qte' || ev.released || rop4EventLoading || rop4Boot.session.wait !== 'qte') return;
      ev.updated = false;
      rop4QteInProcess = true;
      try {
        ev.updated = ev.presenter.update();
      } catch (error) {
        // a presenter fault must not starve the VM's frame (this runs inside session.tick); the draw half still runs
        ev.updated = true;
        canvas.dataset.rop4TapError = `event-frame:${String(error?.message ?? error).slice(0, 240)}`;
      } finally {
        rop4QteInProcess = false;
      }
    }
    /**
     * [P4-C07 qte-001] FreeQTE @0x8482c from the DrawTimer DUR arm (@0x92908): ~QTE @0xc5720 + delete, [ev+0xba] := 0 /
     * [ev+0xbc] := 0, with no verdict of its own (the arm dispatches the programmed event). The object was polled and drawn
     * in this frame (QTE::draw @0x8a778 precedes the DrawTimer leg @0x8a748); from the next frame on nothing polls, draws or
     * hit-tests it (EventMgr::Touch_Proc @0x891a0 and TickMovie case 38 @0x8715c read [ev+0xba]). The `rop4QteFreed` marker
     * describes the last QTE object: it stays until the next QTE mounts (rop4EventSync clears it there).
     */
    function rop4QteFreedByClock() {
      const ev = rop4Event;
      ev.released = true;
      ev.presenter.qte?.release();
      delete canvas.dataset.rop4QteRegion;
      rop4PublishSurface('rop4QteFreed', 'DrawTimer@0x92908');
    }
    /** A browser key as the EventMgr::KeyPressed mask the shipped table gives it (SDKCanvas::translateCode @0xe4bb4): arrows
     *  UP 1 / DOWN 2 / LEFT 4 / RIGHT 8, OK 0x10, the digits 0x80 << d, '*' 0x20000, '#' 0x40000. */
    function rop4QteKeyMask(event) {
      const k = event.key;
      const code = event.code ?? '';
      if (k === 'ArrowUp') return 0x1;
      if (k === 'ArrowDown') return 0x2;
      if (k === 'ArrowLeft') return 0x4;
      if (k === 'ArrowRight') return 0x8;
      if (k === 'Enter' || k === ' ') return 0x10;
      if (k === '*') return 0x20000;
      if (k === '#') return 0x40000;
      const m = /^(?:Digit|Numpad)([0-9])$/.exec(code);
      if (m) return 0x80 << Number(m[1]);
      if (/^[0-9]$/.test(k)) return 0x80 << Number(k);
      return null;
    }

    // ---- battle (ops 58 / 59 / 60): the native battle lane on the event frame ----
    // EventMgr::BattleStart @0x83320 / SetTextBox_BattleTwo @0x89bd4 / BattleEnd @0x898ac and the PostRender battle arm
    // (DrawBattle @0x89604, DrawBattleFace @0x811ac, the gauge / nameplate components) are src/game/rop4/battle4.js, replayed
    // against the shipped code under Unicorn (tests/rop4-parity-battle.test.js) and bound to the event frame by
    // src/ui/rop4/battlehost.js. The VM owns the script (op 60 parks `battle` until the intro states 0 / 1 ran out,
    // `resolveBattle` / `skipBattle` release it); the frame owns the pixels, the timers and the faces.
    let rop4BattleFxMark = 0;
    let rop4BattleMap = null; // the scene the battle started in: InitTemp @0x87300 (ReleaseBattle) runs at every scene start
    /** The VM's BattleEnd effects (op 59 and the gauge win of op 58 -> CalcBattleParam @0x89b44) reach the frame's battle object. */
    function rop4BattleApplyEffects() {
      const sess = rop4Boot?.session;
      if (!sess) return;
      const fx = sess.effects;
      if (rop4BattleFxMark > fx.length) rop4BattleFxMark = 0;
      for (let i = rop4BattleFxMark; i < fx.length; i += 1) {
        const e = fx[i];
        if (e?.type === 'battleTeardown' && rop4Event?.presenter.battle?.active) {
          try { rop4Event.presenter.battleEnd(e.result); } catch (error) { canvas.dataset.rop4TapError = `battle-end:${String(error?.message ?? error).slice(0, 200)}`; }
        }
      }
      rop4BattleFxMark = fx.length;
    }

    // ---- ending (op111) flow: profile store + dismissable quicksave ----
    function rop4EndingFlow(ending) {
      if (!ending || !Number.isInteger(ending.id)) return;
      // [rop4-parity-saves] op111 hands the frame to QuickSave mode 2 (`@0x87edc` + `ChangeFrame(2,0xd)
      // @0x87ee4`): the Common + K write and the popup belong to that frame (`rop4QuickSavePerform(2)`),
      // timed by its own machine — no host-invented prompt on top of it.
      if (rop4Boot.session.wait === 'quicksave' || rop4QuickSave !== null) return;
      const raw = rop4Boot.session.profile?.endings ?? [];
      const bank = Uint8Array.from(Array.from({ length: 11 }, (_, i) => (raw[i] | 0) & 0xff));
      // The STORE leg (2-bit MSB bank, @0x92f7c slots): the saveProfile
      // seam finally runs on the ending path (options-only until H4).
      let store = 'skipped';
      try {
        store = rop4Boot.saveProfile(rop4StorageOf()) ? 'stored' : 'refused';
      } catch (error) {
        store = `error:${String(error?.message ?? error).slice(0, 120)}`;
      }
      // The side legs ride the same bank (SetSwitchEnd @0x92f7c): id 36 ->
      // gd+0x192E, the all-40 loop -> SetSwitch(22,1) @0x92a48.
      // [p4-H10] V2-D1: id-36's `gd+0x192E` is now a persisted KGame byte
      // (`kgame4.allClear192E`, FS_SaveSGameData @0x8ef00 save / FS_LoadKGameData
      // @0x8f820 load) set by op111 id-36 (`@0x92fc4`). The phone keeps this
      // BYTE across Continue, so read it first; fall back to the bank-slot
      // derivation only when no live session byte exists (never a guess).
      const kg192E = rop4Boot.session?.game?.kgame4?.allClear192E;
      const flag192E = (kg192E === 0 || kg192E === 1) ? kg192E : (getEndingField(bank, 36) !== 0 ? 1 : 0);
      const mission22 = countUnlocked(bank) >= 40 ? 1 : 0;
      rop4PublishSurface('rop4EndingStore', `${ending.id}:${store}:192E=${flag192E}:m22=${mission22}:${[...bank].join(',')}`);
      if (ending.phase === 'quicksave' && canvas.dataset.rop4EndingPrompt === undefined) {
        canvas.dataset.rop4EndingPrompt = String(ending.id);
        rop4PaintEndingQuicksave(ending);
      }
    }
    function rop4PaintEndingQuicksave(ending) {
      const { w, h } = rop4LiveFrame();
      const copy = ending.copy ?? null;
      try {
        const ctx = rop4CanvasCtx();
        if (ctx) {
          const box = { x: (w - 320) / 2, y: (h - 120) / 2, w: 320, h: 120 };
          ctx.fillStyle = '#000';
          ctx.fillRect(box.x, box.y, box.w, box.h); // QuickSave frame backdrop (host chrome)
          ctx.strokeStyle = '#fff';
          ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w, box.h);
          ctx.fillStyle = '#fff';
          ctx.fillText(String(copy?.title ?? `ENDING ${ending.id}`).slice(0, 32), box.x + 8, box.y + 22);
          ctx.fillText(String(copy?.dsc ?? '').slice(0, 36), box.x + 8, box.y + 44);
          ctx.fillText('저장 — 확인 터치 (QuickSave (2,0xd) @0x97bc8)', box.x + 8, box.y + 96);
        }
      } catch { /* chrome paint is best-effort */ }
      rop4PublishSurface('rop4Ending', JSON.stringify({
        id: ending.id, phase: ending.phase, gameoverInChunk: ending.gameoverInChunk === true,
        title: copy?.title ?? null,
      }));
    }
    function rop4EndingDismissTap(x, y) {
      // QuickSave::Touch_Proc @0xc5aa8 release tail (port collapse): the
      // profile store already ran at the ending; this tap dismisses the
      // modal and continues to the OWNING scene (never title/gallery).
      let out = null;
      try {
        out = rop4Boot.dismissEndingQuicksave();
      } catch (error) {
        out = { route: 'already-dismissed', via: String(error?.message ?? error).slice(0, 120) };
      }
      delete canvas.dataset.rop4EndingPrompt;
      rop4PublishSurface('rop4EndingDismiss', JSON.stringify(out));
      return out;
    }

    // ---- shared pump (native applied FPS: fresh 30 FPS, trunc(1000 / FPS) = 33 ms) ----
    // [p4-H3] op25's battle-check card keeps the draw pump alive: TickMovie
    // case 25 `@0x870d0` holds while `[evmgr+#0xf7] != 0` and the byte is
    // cleared ONLY Draw-side (`@0x80a18` teardown — the resolveCredits
    // shape), minigame-side or by bulk init: a DRAW frame owns this park,
    // never the player (H1's `camera-effect-ops-collapse` ask 3). Without
    // the arm a live op25 park would strand the room tap tail on
    // parked:'battleCheck'.
    function rop4SurfaceActive() {
      // [p4-H5] Active surfaces + timers (insTimer4 chapter stopwatch / insTimerB4 cutscene timer / timed select):
      const s = rop4Boot?.session;
      const g = s?.game;
      const timerActive = Boolean(
        (g?.insTimer4?.runFlag === 1 && (g.insTimer4.accMs > 0 || g.insTimer4.durSs !== -1))
        || (g?.insTimerB4?.runFlag === 1 && g.insTimerB4.limitMs > 0)
        || (s?.wait === 'select' && (s?.select?.timerSec ?? 0) > 0)
      );
      return Boolean(rop4Mini || rop4Event !== null
        || rop4QuickSave !== null || s?.wait === 'quicksave'
        || rop4GameOver !== null || s?.wait === 'gameover'
        || rop4Credits !== null || s?.wait === 'credits'
        || timerActive
        || rop4RoomAnimated()
        || rop4TimedWaitNow()
        || s?.pendingRequest?.type === 'titleReturn' // [P4-C08] the request waits for the camera: the pump runs those frames
        || rop4Boot?.session?.wait === 'battleCheck');
    }
    // [rop4-parity-room] the frame-clock waits (camera / tone / mosaic / delay / yield latches, or a script that
    // resumes on the next frame): `GameFrame::Process @0x9678c` -> `EventMgr::Process @0x8acd8` runs one TickEvent
    // per native frame, so the pump - not the tap handler's drain - walks them, repainting every frame.
    function rop4TimedWaitNow() {
      try {
        const s = rop4Boot?.session;
        if (!s || canvas.dataset.rop4Phase !== 'game') return false;
        if (isTimedWait4(s.wait)) return true;
        return (s.wait === null || s.wait === undefined) && (s.funcQueue?.length ?? 0) > 0;
      } catch { return false; }
    }
    // [p4-res] a room with a visible particle (DrawObjects kind 5) repaints every native frame
    let rop4RoomRepaintBusy = false;
    function rop4RoomAnimated() {
      try {
        // an overlay that owns the frame (menus / inventory / save picker / ending prompt: GameFrame state 4, the room is not
        // re-drawn over them) pauses the per-frame repaint
        return (Boolean(rop4Boot?.roomAnimated?.()) || Boolean(rop4Boot?.cursorLive?.(rop4Cursor?.blk))
          || ((rop4Boot?.session?.evtSprDraw4?.length ?? 0) > 0 && !rop4EventPaints())) // [P4-C29] the room layer's event sprites
          && canvas.dataset.rop4Phase === 'game' && !rop4TimerHoldNow();
      } catch { return false; }
    }
    function rop4PumpEnsure() {
      // [p4-H3] the lifecycle owner freezes the pump while hidden (the
      // pauseClet pair keeps no background beats — mdaPause holds the clips
      // and the clocks wait with them).
      if (!rop4SurfaceActive() || rop4AppHidden) return;
      const period = rop4PumpPeriodNow();
      if (rop4SurfaceTimer != null && rop4SurfacePeriod === period) return;
      if (rop4SurfaceTimer != null) clearInterval(rop4SurfaceTimer);
      rop4SurfacePeriod = period;
      rop4SurfaceTimer = setInterval(() => {
        if (!gate.isCurrent(token)) {
          clearInterval(rop4SurfaceTimer);
          rop4SurfaceTimer = null;
          return;
        }
        rop4PumpRetime();
        try { rop4SurfaceTick(); } catch { /* the pump never breaks the host */ }
      }, rop4SurfacePeriod);
      try { rop4SurfaceTimer.unref?.(); } catch { /* browser interval has no unref */ }
    }
    function rop4PumpRetime() {
      const period = rop4PumpPeriodNow();
      if (period !== rop4HudPeriod || period !== rop4SurfacePeriod) {
        // Re-arm live intervals in the same turn; preserve HUD gestures/draws and native frame counters.
        if (rop4MapSetBackFrame !== null) rop4MapSetBackFrame = rop4EffectiveClockMs();
        if (rop4HudTimer !== null && period !== rop4HudPeriod) rop4HudPumpSchedule();
        else rop4HudPeriod = period;
        if (rop4SurfaceTimer !== null && period !== rop4SurfacePeriod) {
          clearInterval(rop4SurfaceTimer);
          rop4SurfaceTimer = null;
        }
        rop4SurfacePeriod = period;
        rop4PumpEnsure();
      }
    }
    function rop4PumpMaybeStop() {
      if (rop4SurfaceTimer != null && !rop4SurfaceActive()) {
        clearInterval(rop4SurfaceTimer);
        rop4SurfaceTimer = null;
      }
    }
    // ---- [p4-H3] the pack-4 LIFECYCLE OWNER (`background-audio-decision-
    // verified`, verifier-corrected): the shipped .so DOES pause on focus
    // loss — JNI `nativeFocusLost @0xbc68` -> `pauseClet @0x3caa0` ->
    // `SDKMIDlet::pauseApp @0x74170` -> the frame `Pause` virtuals ->
    // `SoundMgr::SM_Pause @0xc93fc` = the `MC_mdaPause @0xd92b4` wrapper
    // (BGM + active SFX clips PAUSED IN PLACE, `[mgr+0x10e]:=1`), the clocks
    // held beside it; `nativeFocusGained @0xbc9c` / `resumeClet @0x3cae8`
    // resumes. The same owner shape pack 2 (987f39d) and pack 3 ([p3-G3]
    // @20221) got for their packs: audio suspend/resume + the pump freeze,
    // gated on THIS boot's token (the RoP1 top-level onAppHidden only gates
    // pack-1's frameLoop). Blur/focus ride the set too — the finding's
    // browser-side twin of the focus-lost JNI pair.
    let rop4AppHidden = false;
    // [rop4-parity-saves] WHICH frame is current decides what the activity pause does (`pauseClet @0x3caa0`
    // -> the CURRENT frame's Pause / Resume virtuals, not a uniform audio suspend):
    //  - GameFrame (`GameFrame::Pause @0x976dc` / `Resume @0x95fc0`, state `[+0x99]`): only states 2 and 3
    //    act. State 3 (map idle) runs `SelectMenu(6,0) @0x97718` — the SYSTEM MENU opens (`StopSound`,
    //    `AllTimerPause(1)`, `SetGFState(4) @0x97458-@0x97488`) — then `SoundPause(1) = SM_Pause`; state 2
    //    (a script runs) only `SM_Pause`; state 4 (the system menu is already up) does NOTHING. Resume
    //    runs `SM_Resume` for states 2 / 3 only (a paused idle room is state 4 by then: no resume — the
    //    BGM stays stopped until the system menu's back button `PlayGameBgMusic @0x975d8`).
    //  - Inventory (`Inventory::Pause @0xa1ed0` / `Resume @0xa1e9c`): Pause = `StopSound @0xa1ee8` +
    //    `GameData::PausePlayTime(1)`, Resume = `PlayGameBgMusic @0xa1eb4` (`@0x945ec`: the BGM RESTARTS from
    //    its beginning) + `PausePlayTime(0)`.
    //  - the char-menu family (CharMenu @0x50a6c / Resume @0x50a3c, Mission, CollectDetail, Keyword, ColEnd,
    //    CostumePage*, ProfileBase; MiniMap @0xb4344 / Timeline @0xcc6f8 unconditionally): Pause / Resume are
    //    ONLY `GameFrame::PlayTimePause(1 / 0) @0x95eac` (gated on the in-game flag `[_cGVar+0xa]`) — NO
    //    sound call, so the BGM keeps playing across the activity pause. The host clocks already freeze at
    //    hide (the pump stops, like `CUSTOM_onPauseClet @0x3ca6c` -> `MC_knlUnsetTimer`).
    //  - every other frame (save slots, QuickSave, Help ...): `BaseFrame::Pause @0x49b50` = `SM_Pause`,
    //    `Resume @0x49b30` = `SM_Resume` (clips paused in place).
    function rop4TitlePauseClass(top) {
      if (top.state === 6) return 'base'; // TitleFrame::Pause @0xcdae8 state 6 -> SM_Pause / SM_Resume
      if (top.state === 4 || top.state === 0x16) return 'online'; // @0xcdae8 -> Network_Pause
      return 'noop'; // @0xcdae8 other states (1, 0x14) return immediately without pausing audio
    }
    function rop4PauseFrameClass() {
      const s = rop4Boot?.session;
      const d = canvas.dataset;
      if (d.rop4Phase === 'inventory') return 'subframe'; // the native Inventory frame (frames/inventory.js) is the top frame
      const top = typeof frontMount !== 'undefined' && frontMount?.active ? (frontMount.fe?.frame ?? null) : null;
      const topName = top?.constructor?.name ?? '';
      if (topName === 'Inventory') return 'subframe';
      if (topName === 'TitleFrame') return rop4TitlePauseClass(top);
      if (ROP4_ONLINE_PAUSE_FRAMES.has(topName)) return 'online';
      if (ROP4_PLAYTIME_FRAMES.has(topName)) return 'playtime';
      if (rop4QuickSave !== null) return 'base';
      if (d.rop4Menu !== undefined && d.rop4Phase === 'game') return 'playtime';
      if (!s || d.rop4Phase !== 'game') return 'base';
      if (d.rop4SystemMenu !== undefined) return 'gf4';
      const busy = s.wait !== null || (Array.isArray(s.funcQueue) && s.funcQueue.length > 0)
        || s.pendingRequest != null || s.pendingMapId != null;
      return busy ? 'gf2' : 'gf3';
    }
    function rop4OnAppHide() {
      if (!gate.isCurrent(token) || rop4AppHidden) return;
      rop4HostBoundary?.flush(); // 181/198: each stored-coordinate UP before pause
      const frameClass = rop4PauseFrameClass();
      const top = typeof frontMount !== 'undefined' && frontMount?.active ? (frontMount.fe?.frame ?? null) : null;
      rop4AppHidden = true;
      // [p4-H5] Freeze frame clock base at hide instant (TimerPause / AllTimerPause @0x91d88)
      rop4HideStampMs = rop4ClockMs();
      if (rop4SurfaceTimer != null) {
        clearInterval(rop4SurfaceTimer);
        rop4SurfaceTimer = null;
      }
      if (rop4HudTimer !== null) { clearInterval(rop4HudTimer); rop4HudTimer = null; }
      try {
        top?.pause?.();
        if (top?.constructor?.name === 'Inventory' && typeof frontMount !== 'undefined') {
          frontMount.fe?.host?.takeRequests?.();
        }
      } catch { /* expected: frame pause hook is best-effort */ }
      try {
        if (frameClass === 'gf3') {
          rop4HudAppPause(); // GameFrame::Pause @0x976dc: SelectMenu(6,0) @0x97718 = StopSound + SetGFState(4)
          rop4AudioPlayer.suspend(); // then SoundPause(1) = SM_Pause
        } else if (frameClass === 'subframe') {
          rop4AudioPlayer.stopAll(); // StopSound + PausePlayTime(1) (the last request stays in [_cGVar+7])
          rop4PublishAudio('rop4AudioBgm', 'stop');
        } else if (frameClass !== 'gf4' && frameClass !== 'playtime' && frameClass !== 'online' && frameClass !== 'noop') {
          rop4AudioPlayer.suspend(); // GameFrame state 2 / BaseFrame::Pause = SM_Pause
        } // 'playtime' / 'online' / 'noop': no sound call
      } catch { /* expected: the element voice is best-effort */ }
      canvas.dataset.rop4Hidden = '1';
    }
    function rop4OnAppShow() {
      if (!gate.isCurrent(token) || !rop4AppHidden) return;
      rop4AppHidden = false;
      // [p4-H5] Accumulate paused wall gap so hidden interval is never charged as game time
      if (rop4HideStampMs !== null) {
        rop4ClockPausedMs += Math.max(0, rop4ClockMs() - rop4HideStampMs);
        rop4HideStampMs = null;
      }
      const top = typeof frontMount !== 'undefined' && frontMount?.active ? (frontMount.fe?.frame ?? null) : null;
      try {
        top?.resume?.();
        if (top?.constructor?.name === 'Inventory' && typeof frontMount !== 'undefined') {
          frontMount.fe?.host?.takeRequests?.();
        }
      } catch { /* expected: frame resume hook is best-effort */ }
      try {
        const frameClass = rop4PauseFrameClass();
        if (frameClass === 'subframe') {
          // Resume = PlayGameBgMusic @0x945ec (replay the last request from the start) + PausePlayTime(0)
          const [descriptor] = rop4Boot?.audioHost?.consumeEffects([{ type: 'bgm', mode: 'lastRequested' }]) ?? [];
          if (descriptor?.action === 'play') {
            rop4AudioPlayer.playBgm(descriptor);
            rop4PublishAudio('rop4AudioBgm', `play:${descriptor.bgmId}`);
          }
        } else if (frameClass !== 'gf4' && frameClass !== 'playtime' && frameClass !== 'online' && frameClass !== 'noop') {
          // SM_Resume @0xc9380 (states 2 / 3, BaseFrame::Resume): gated on the live BGM / SFX option bytes
          rop4AudioPlayer.resume({
            bgm: rop4Boot?.audioHost?.bgmOption !== 0,
            sfx: rop4Boot?.audioHost?.sfxOption !== 0,
          });
        }
      } catch { /* expected: blocked resumes settle on the next gesture */ }
      if (rop4Boot) rop4HudPumpSchedule();
      rop4PumpEnsure(); // surfaces still live keep their clocks running again at the applied FPS period
      canvas.dataset.rop4Hidden = '0';
    }
    function rop4VisibilityRoute() {
      if (typeof document === 'undefined' || document.hidden) rop4OnAppHide();
      else rop4OnAppShow();
    }
    for (const [target, evt, fn] of [
      [typeof document !== 'undefined' ? document : null, 'visibilitychange', rop4VisibilityRoute],
      [typeof document !== 'undefined' ? document : null, 'pagehide', rop4OnAppHide],
      [typeof document !== 'undefined' ? document : null, 'pageshow', rop4OnAppShow],
      [typeof window !== 'undefined' ? window : null, 'blur', () => {
        if (shouldSkipVisibleBlurForFocusLoss()) return;
        rop4OnAppHide();
      }],
      [typeof window !== 'undefined' ? window : null, 'focus', rop4OnAppShow],
      [typeof window !== 'undefined' ? window : null, 'pagehide', rop4OnAppHide],
      [typeof window !== 'undefined' ? window : null, 'pageshow', rop4OnAppShow],
    ]) {
      try { target?.addEventListener?.(evt, fn, listenerOpts); } catch { /* non-DOM harness */ }
    }
    // [rop4-parity-saves] A host overlay owns the frame (system menu / inventory /
    // notebook family / save slots / help / quicksave popup): natively those are
    // OTHER frames whose Pause/Init paused the chapter + ins timers and the play
    // clock (`GameFrame::SelectMenu @0x972ec/@0x972f8`, `Inventory::Init
    // @0xa3880/@0xa388c`, `*::Pause -> GameFrame::PlayTimePause @0x95eac`,
    // `QuickSave::Init @0xc6124`).
    const rop4TimerHoldNow = () => {
      const d = canvas.dataset;
      return rop4AppHidden || rop4QuickSave !== null
        || d.rop4SystemMenu !== undefined || d.rop4MenuPause !== undefined
        || d.rop4EndingPrompt !== undefined
        || (d.rop4Phase !== undefined && d.rop4Phase !== 'game');
    };
    // ---- [rop4-parity-saves] the QuickSave frame (2,13) host: op42 = the chapter
    // checkpoint (QuickSave modes 5 / 6). `src/ui/rop4/quicksave.js` is the native
    // state machine (Init / Process / ProcessSave / PostRender / QuickQuit); the
    // WRITE (mode 5: `FS_SaveSlotEventData @0x8e870`) runs at its ProcessSave
    // state 2, the reload (mode 6: `FS_LoadEventData` + `SetGFState(1)`) at the quit.
    let rop4PlaySlot = 0; // FS_GetNowPlaySlot @0x8c968: the slot LoadDataType picked
    let rop4NoSlotExists = false; // NewLoad::onReleasedComponent @0xb9f84: no DGame file in any of the 3 slots
    let rop4QuickSave = null; // { machine, snapshot }
    let rop4QuickSaveDef = null;
    const rop4QuickSaveFrames = async () => {
      if (rop4QuickSaveDef === null) {
        try {
          const { def } = await loadRoP4SpriteDef((p) => fetchJson(String(p).replace(/^\/assets4\//, '')), 'df2136_0');
          // SP_GetMaxFrame @0xc993c = [spr+0x10 + 0x14*action + sub] - 1 where the table byte is
          // the sub's SEQUENCE count (`strb sl,[r3,r8] @0xcac8c`).
          rop4QuickSaveDef = { 1: def.actions[1].subs[0].seqCount - 1, 2: def.actions[2].subs[0].seqCount - 1 };
        } catch {
          rop4QuickSaveDef = {};
        }
      }
      return rop4QuickSaveDef;
    };
    const rop4QuickSavePerform = (mode) => {
      const s = rop4Boot.session;
      if (mode === 5) {
        // QuickSave::ProcessSave @0xc5e0c-0xc5e1c: FS_SaveDataType(5) -> FS_SaveSlotEventData(play slot).
        const rec = s.exportRoP4SlotEvent();
        saveRoP4SlotEvent(rop4StorageOf(), rec, { slot: rop4PlaySlot, publish: rop4PublishSave });
      } else if (mode === 2) {
        // QuickSave::ProcessSave @0xc5f1c -> FS_SaveDataType(3) @0x8f090: FS_SaveCommonDGameData (the
        // global collection record: endings, banks, missions, counters) then FS_SaveSGameData(now-play
        // slot) (the K record). NO DGame / Item / Costume write.
        const storage = rop4StorageOf();
        const ending = s.quickSave4?.endingId;
        let store = 'skipped';
        try {
          store = rop4Boot.saveProfile(storage) ? 'stored' : 'refused';
          saveRoP4KGame(storage, s.kgame4Record(), { slot: rop4PlaySlot, publish: rop4PublishSave });
        } catch (error) {
          store = `error:${String(error?.message ?? error).slice(0, 120)}`;
        }
        if (Number.isInteger(ending)) {
          const raw = s.profile?.endings ?? [];
          const bank = Uint8Array.from(Array.from({ length: 11 }, (_, i) => (raw[i] | 0) & 0xff));
          // SetSwitchEnd @0x92fc4: id 36 stamps gd+0x192E (the KGame byte); the all-40 loop sets mission 22.
          const kg192E = s.game?.kgame4?.allClear192E === 1 ? 1 : 0;
          const mission22 = ((s.game?.missionBytes4?.[2] ?? 0) >> 6) & 1;
          rop4PublishSurface('rop4EndingStore', `${ending}:${store}:192E=${kg192E}:m22=${mission22}:${[...bank].join(',')}`);
        }
      }
      // mode 6: FS_LoadEventData + SetGFState(1) take effect when the frame returns (QuickQuit).
    };
    /**
     * Open the QuickSave frame. `perform(machine)` is the WRITE (ProcessSave state 2),
     * `onQuit()` the QuickQuit tail (the caller's frame resumes). The timers + play
     * clock are held for the whole popup (QuickSave::Init AllTimerPause(1) @0xc6124).
     */
    async function rop4QuickSaveBegin({ mode, slot = rop4PlaySlot, perform, onQuit }) {
      if (!gate.isCurrent(token) || rop4QuickSave !== null || !rop4Boot) return;
      const frames = await rop4QuickSaveFrames();
      if (!gate.isCurrent(token) || rop4QuickSave !== null) return;
      const lockByte = rop4Boot.session.game?.menuByte4 ?? 0;
      const noSave = rop4QuickSaveRefused(mode, lockByte);
      if (rop4QuickSaveShouldBumpCounter(mode, lockByte, rop4PatchPolicy)) {
        rop4Boot.session.bumpCounter4(ROP4_COUNTER_SAVE);
      }
      let optAnim = true;
      try { optAnim = rop4OptionsRead()[10] === 1; } catch { /* default option byte 1 */ }
      let snap = null;
      try {
        const ctx = rop4CanvasCtx();
        if (ctx && typeof ctx.getImageData === 'function') snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
      } catch { /* QuickSave::Init CopyFrameBuffer @0xc60c0 is best-effort */ }
      rop4QuickSave = {
        mode, snap, onQuit,
        machine: createRoP4QuickSave({ mode, optAnim, noSave, slot, maxFrames: frames, perform }),
      };
      canvas.dataset.rop4QuickSave = `${mode}:open`;
      rop4PumpEnsure();
    }
    async function rop4QuickSaveMount() {
      const s = rop4Boot?.session;
      const mode = s?.quickSave4?.mode;
      if (mode !== 5 && mode !== 6 && mode !== 2) return;
      const endingId = s.quickSave4.endingId;
      if (Number.isInteger(endingId)) canvas.dataset.rop4EndingPrompt = String(endingId);
      await rop4QuickSaveBegin({
        mode,
        perform: () => rop4QuickSavePerform(mode),
        onQuit: async () => {
          let record = null;
          if (mode === 6) {
            try { record = loadRoP4SlotEvent(rop4StorageOf(), { slot: rop4PlaySlot }); } catch { record = null; }
          }
          if (Number.isInteger(endingId)) {
            // QuickQuit returns to the GameFrame: the script resumes in the OWNING scene.
            delete canvas.dataset.rop4EndingPrompt;
            rop4PublishSurface('rop4EndingDismiss', JSON.stringify({
              route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId,
            }));
          }
          s.resolveQuickSave4({ record });
          rop4Boot.syncSceneFromVm();
          await rop4SurfaceTail();
        },
      });
    }
    function rop4QuickSavePaint() {
      const q = rop4QuickSave;
      if (q === null) return;
      const m = q.machine.snapshot();
      canvas.dataset.rop4QuickSave = `${q.mode}:state${m.state}:mot${m.mot}:f${m.anim}:t${m.counter}:msg${m.msgId}`;
    }
    // [U-B05-1] QuickSave::NormalSave_Free @0xc5964 on the GameFrame under the QuickSave frame: [GF+0x95] := 0 (@0xc5980) and, in
    // mode 0, the side-bar ring (comp 16) off (@0xc5998-@0xc599c). Without it the ring keeps [+0x95] == 2 with comp 16 animating,
    // and its next UI_OnSpriteEndFrame(16, 2) opens another QuickSave with no input.
    const rop4NormalSaveFree = (mode) => { frontMount.hud.frame?.normalSaveFree(mode); };
    async function rop4QuickSaveQuit() {
      const q = rop4QuickSave;
      if (q === null || !rop4Boot) return;
      rop4QuickSave = null;
      delete canvas.dataset.rop4QuickSave;
      // QuickQuit, mode 0: NormalSave_Free before ChangeFrame(3, 2) (the normal arm @0xc5a5c-@0xc5a68, the cannot-save arm @0xc5a40)
      if (q.mode === 0) rop4NormalSaveFree(0);
      await q.onQuit();
    }
    function rop4QuickSaveFrame() {
      const q = rop4QuickSave;
      if (q === null) return;
      const m = q.machine.step();
      rop4QuickSavePaint();
      if (m.quit) void rop4QuickSaveQuit();
    }
    // [U-B05-1] QuickSave::Touch_Proc @0xc5aa8: a lift while the QuickSave frame is on top, whatever began the gesture. It closes the
    // GameImpl latches the GameFrame shares (Touch_InitTouchAll @0xc5b04 / @0xc5b18); in mode 0 the ring's own finger ([GF+0x95] ==
    // 2, @0xc5ae4-@0xc5aec) only steps [GF+0x95] to 3 (@0xc5b0c-@0xc5b10); any other lift runs NormalSave_Free (@0xc5af4) and then
    // QuickQuit (@0xc5afc: state 3 only, or at once on the cannot-save arm). Returns 'swallow' / 'release' (null: no popup).
    function rop4QuickSaveTouch() {
      const q = rop4QuickSave;
      if (q === null) return null;
      frontMount.fe?.host.touchInitAll();
      if (frontMount.hud.frame?.quickSaveLiftSwallowed(q.mode)) return 'swallow';
      rop4NormalSaveFree(q.mode);
      if (q.machine.touchRelease().quit) void rop4QuickSaveQuit();
      return 'release';
    }
    function rop4QuickSaveRelease(kind) {
      const q = rop4QuickSave;
      if (q === null) return false;
      if (kind !== 'key') { rop4QuickSaveTouch(); return true; }
      if (q.machine.keyRelease().quit) void rop4QuickSaveQuit();
      return true;
    }
    // ---- [rop4-parity-saves] the DEATH ROLL (op26 -> `LoadGameOver @0x80f6c` .. `DrawGameOver @0x81864` ..
    // `FreeGameOver @0x809a0`): a NON-INTERACTIVE 68-pump cutscene. The native takes no input on it
    // (`KeyReleased @0x8626c` swallows, `MovieSkip` refuses op26 @0x8697c, no touch arm) and frees the hold
    // by itself when the column counter passes 3 (`@0x8196c`); the old acknowledge tap is gone. One pump per
    // frame of the shared native-period host pump, drawing the staged df1535_0 / df1499_0 pair.
    let rop4GameOver = null; // { roll, maxFrames, def, children, base }
    let rop4GameOverLoading = false;
    let rop4GameOverAssets = null;
    async function rop4GameOverMount() {
      if (rop4GameOver !== null || rop4GameOverLoading || !rop4Boot) return;
      rop4GameOverLoading = true;
      try {
        if (rop4GameOverAssets === null) {
          const fetchRel = (p) => fetchJson(String(p).replace(/^\/assets4\//, ''));
          const [{ def }, pixels] = await Promise.all([
            loadRoP4SpriteDef(fetchRel, 'df1535_0'),
            fetchJson('images/df1499_0.json'),
          ]);
          rop4GameOverAssets = { def, children: pixels.children, maxFrames: rop4GameOverMaxFrames(def) };
        }
        if (!gate.isCurrent(token) || rop4Boot?.session?.wait !== 'gameover' || rop4GameOver !== null) return;
        let base = null;
        try {
          const ctx = rop4CanvasCtx();
          if (ctx && typeof ctx.getImageData === 'function') base = ctx.getImageData(0, 0, canvas.width, canvas.height);
        } catch { base = null; }
        rop4GameOver = { roll: startRoP4GameOverRoll(), ...rop4GameOverAssets, base };
        canvas.dataset.rop4Gameover = JSON.stringify({ overlay: 'gameover', roll: true, defAsset: 'df1535_0', imgAsset: 'df1499_0' });
        rop4PumpEnsure();
      } catch (error) {
        canvas.dataset.rop4GameoverError = String(error?.message ?? error).slice(0, 200);
        // honest fallback: no art -> the roll still ELAPSES (68 pumps of nothing) so the script is never stranded
        rop4GameOver = { roll: startRoP4GameOverRoll(), def: null, children: [], maxFrames: [6, 15, 39, 4], base: null };
        rop4PumpEnsure();
      } finally {
        rop4GameOverLoading = false;
      }
    }
    function rop4GameOverUnmount() {
      rop4GameOver = null;
      delete canvas.dataset.rop4Gameover;
    }
    async function rop4GameOverFree() {
      // FreeGameOver @0x809a0: +0x141 := 0xFF — the TickMovie-26 hold releases and the chunk resumes (op111 next).
      rop4GameOver = null;
      delete canvas.dataset.rop4Gameover;
      if (!rop4Boot || rop4Boot.session.wait !== 'gameover') return;
      try {
        const after = rop4Boot.resolveGameover(rop4LiveDrain);
        const frame = await rop4PaintFrame({ caption: after.dialogue?.caption ?? null });
        if (rop4TailGone()) return; // [P4-C08]
        publishRoP4Drain({ ...after, sceneId: rop4Boot.currentSceneId }, frame);
        drainRoP4Audio();
      } catch (error) {
        canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300);
      }
    }
    function rop4GameOverStep() {
      const g = rop4GameOver;
      if (g === null) return;
      // DrawGameOver: draw (column, frame), THEN bump the counters (@0x818e8 draw, @0x81904 bump).
      try {
        const ctx = rop4CanvasCtx();
        if (ctx && g.def && g.base && typeof ctx.putImageData === 'function') {
          const img = ctx.createImageData ? ctx.createImageData(g.base.width, g.base.height) : null;
          if (img) {
            img.data.set(g.base.data);
            const resolved = resolveRoP4GameOverFrame({ def: g.def, children: g.children, column: g.roll.column, frame: g.roll.frame, w: canvas.width, h: canvas.height });
            paintRoP4GameOverFrame(img, resolved, g.children);
            ctx.putImageData(img, 0, 0);
          }
        }
      } catch (error) {
        canvas.dataset.rop4GameoverError = String(error?.message ?? error).slice(0, 200);
      }
      const next = stepRoP4GameOverRoll(g.roll, g.maxFrames);
      g.roll = next;
      canvas.dataset.rop4GameoverRoll = `${next.column}:${next.frame}:${next.pumps}`;
      if (next.released) void rop4GameOverFree();
    }
    // ---- [rop4-parity-saves] the STAFF ROLL (op43 -> `LoadStaff @0x83630` .. `DrawStaff @0x81e2c` ..
    // `FreeStaff @0x7ff90`). One DrawStaff per frame of the shared native-period pump: `scrollY -= step`, the counter
    // (+1 normal / +5 fast), the black frame + the centred t_ko string 235 + the eight band rects, and the roll
    // FREES ITSELF when counter >= threshold (`@0x82044-@0x82050`). It cannot be skipped: `KeyReleased @0x861f0`
    // diverts every key release — and the skip button (synth 0x40000 @0x8669c) and a tap — to `KeyStaff
    // @0x7e720` while staffBusy `[+0x77c]` is set (`bne @0x862ac`), so an input is only a one-frame 15 px step.
    // The old instant-release tap needed the skip latch `[+0x7c5]`, which no path can set while the roll runs.
    let rop4Credits = null; // { state, layout, font, surface, image, fast }
    let rop4CreditsLoading = false;
    let rop4CreditsRoll = null; // the resolved string 235 ({ text, rows }), loaded once
    async function rop4CreditsMount() {
      if (rop4Credits !== null || rop4CreditsLoading || !rop4Boot) return;
      rop4CreditsLoading = true;
      try {
        if (rop4CreditsRoll === null) {
          const doc = await fetchJson('data/t_ko.json');
          rop4CreditsRoll = rop4CreditsRollFromText(doc?.strings?.[235]);
        }
        if (!gate.isCurrent(token) || rop4Boot?.session?.wait !== 'credits' || rop4Credits !== null) return;
        // the live Camera block `[_cGVar+0x98]`: frameX / frameY / frameW (= lcdW - 0x28) / frameH
        const cam = rop4Boot.session.game?.cameraFx4;
        const frameW = (cam?.frameW | 0) > 0 ? cam.frameW : 360;
        const frameH = (cam?.frameH | 0) > 0 ? cam.frameH : 240;
        const metrics = { m2: (cam?.frameX ?? 0) & 0xffff, m4: (cam?.frameY ?? 0) & 0xffff, m6: frameW & 0xffff, m8: frameH & 0xffff };
        const font = getNativeMxFont();
        let layout = null;
        let lineCount = null;
        if (font) {
          const bytes = createCp949Encoder(font)(rop4CreditsRoll.text);
          lineCount = rop4CreditsNativeLineCount(bytes, metrics.m6);
          layout = rop4CreditsLayout(bytes, metrics);
        } else {
          canvas.dataset.rop4CreditsError = 'native MX font not installed: the roll runs unpainted';
        }
        const state = createRoP4CreditsState({ roll: rop4CreditsRoll, metrics, lineCount });
        const ctx = rop4CanvasCtx();
        rop4Credits = {
          state, layout, font, fast: false,
          surface: createSurface4(400, 240),
          image: ctx && typeof ctx.createImageData === 'function' ? ctx.createImageData(400, 240) : null,
        };
        canvas.dataset.rop4Credits = JSON.stringify({ threshold: state.threshold, lineCount: state.lineCount, scrollY: state.scrollY });
        rop4PumpEnsure();
      } catch (error) {
        canvas.dataset.rop4CreditsError = String(error?.message ?? error).slice(0, 200);
      } finally {
        rop4CreditsLoading = false;
      }
    }
    function rop4CreditsUnmount() {
      rop4Credits = null;
      delete canvas.dataset.rop4Credits;
    }
    // KeyStaff @0x7e720 (step := max): any key release / skip button / tap while the roll runs.
    function rop4CreditsKey() {
      if (rop4Credits === null) return false;
      rop4Credits.fast = true;
      return true;
    }
    async function rop4CreditsFree() {
      // FreeStaff @0x7ff90: +0x77c := 0 (TickMovie-43 releases) and chunk 4 is unloaded; the chunk resumes.
      rop4Credits = null;
      delete canvas.dataset.rop4Credits;
      if (!rop4Boot || rop4Boot.session.wait !== 'credits') return;
      try {
        const after = rop4Boot.resolveCredits(rop4LiveDrain);
        const frame = await rop4PaintFrame({ caption: after.dialogue?.caption ?? null });
        if (rop4TailGone()) return; // [P4-C08]
        publishRoP4Drain({ ...after, sceneId: rop4Boot.currentSceneId }, frame);
        drainRoP4Audio();
      } catch (error) {
        canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300);
      }
    }
    function rop4CreditsStep() {
      const c = rop4Credits;
      if (c === null) return;
      const held = c.fast;
      c.fast = false;
      // DrawStaff: bookkeeping first (scroll, counter), then the draw at the NEW scrollY, then the completion check.
      const { state, events } = stepRoP4Credits(c.state, { held });
      c.state = state;
      try {
        const ctx = rop4CanvasCtx();
        if (ctx && c.font && c.layout && c.image && typeof ctx.putImageData === 'function') {
          c.surface.px.fill(0); // PreRender's full-screen black fill @0x8a9a8 precedes DrawStaff
          paintRoP4CreditsFrame565(c.surface, state, { font: c.font, layout: c.layout });
          surface565ToRgba4(c.surface, c.image.data);
          ctx.putImageData(c.image, 0, 0);
        }
      } catch (error) {
        canvas.dataset.rop4CreditsError = String(error?.message ?? error).slice(0, 200);
      }
      canvas.dataset.rop4CreditsRoll = `${state.frame}:${state.counter}:${state.threshold}:${state.scrollY}`;
      if (events.includes('free')) void rop4CreditsFree();
    }
    function rop4SurfaceTick(frames = 1) {
      if (!gate.isCurrent(token) || !rop4Boot) {
        if (rop4SurfaceTimer != null) { clearInterval(rop4SurfaceTimer); rop4SurfaceTimer = null; }
        return;
      }
      let timedRepaint = false;
      let timedTail = false;
      for (let i = 0; i < frames; i += 1) {
        // [rop4-parity-room] a frame-clock wait (camera / tone / mosaic / delay / yield) is frozen under a menu / popup
        // overlay exactly like the timers (GameFrame state 4 runs no EventMgr::Process, @0x968a4).
        const timedBefore = rop4TimedWaitNow();
        if (timedBefore && rop4TimerHoldNow()) continue;
        // [P4-C30] op64's picture is still loading on the event frame: the native frame that ran op64 has not ended yet (LoadGbm is
        // synchronous), so nothing ticks, the TickMovie-64 count included
        if (rop4CutinMounting()) { void rop4EventSync(); continue; }
        // [p4-H5] Hand the monotonic wall clock to the VM every frame (MIDASKernelManager::currentTime @0x97f68): DrawTimer
        // @0x92214 (EventMgr::PostRender @0x8a898 / GameFrame::PostRender @0x9653c) and ProcInsTimer @0x91e4c (PreRender @0x9672c).
        const nowMs = rop4EffectiveClockMs();
        const prevWait = rop4Boot.session.wait;
        const fxMark = rop4Boot.session.effects.length;
        rop4Boot.session.timerHold4 = rop4TimerHoldNow();
        // [P4-C05] SDKMIDlet::run @0x741c0 runs GameImpl::update (@0x74230 -> GameFrame::Process) BEFORE SDKCanvas::paint
        // (@0x74254 -> PreRender / PostRender). The mounted MiniGame's Process, with the FinishMiniGame its Result commits,
        // is the tick's `hostProcess` hook: it sees this frame's clock and runs before the DrawTimer arms, so a Result in
        // the expiry frame wins (d8) and frees the object before EventMgr::PostRender's sb = 1 leg could force-lose it.
        let miniVerdict = null;
        // [P4-C07] The event frame's QTE is the other half of this Process: EventMgr::Process @0x8acd8 polls QTE::proc
        // @0xc5560 (@0x8ad54) before the minigame gate (@0x8ad18-0x8ad20; the two never coexist) and commits its verdict
        // there (TimerPause(1) @0x8ad7c, FreeQTE @0x8ad84, CheckAndDoEvent(-1, da / db) @0x8ad98): before the DrawTimer arms.
        // [A-01] A VM-owned cut-in is the third share (the three parks never coexist): its frame takes this frame's touch in
        // the Process, before TickMovie-64, exactly as GameImpl::update precedes paint (rop4CutinProcess).
        rop4Boot.session.tick(nowMs, {
          hostProcess: () => {
            if (rop4Mini) miniVerdict = rop4MiniProcess();
            else if (rop4Event?.kind === 'cutin') rop4CutinProcess();
            else rop4QteProcess();
          },
        });
        // [A-01] the skip byte the cut-in's Process raised was this tick's alone (the port's skip pulse, rop4KeySkipRelease's shape)
        if (rop4CutinSkipInTick) { rop4CutinSkipInTick = false; rop4Boot.session.setSkipEvent(false); }
        // [P4-C08] this frame's TickEvent made the ChangeFrame(1, 0) request (at the script end, or in the frame the moving camera
        // stopped): the next update frees the GameFrame, so nothing else of this pump tick runs
        if (rop4TitleReturnCheck()) return;
        if (rop4QuickSave !== null) rop4QuickSaveFrame();
        if (rop4GameOver !== null) rop4GameOverStep();
        if (rop4Preview !== null) rop4PreviewCheck();
        if (rop4Credits !== null) rop4CreditsStep();
        rop4Boot.syncSceneFromVm();
        // [rop4-parity-room] `GameFrame::Process @0x9678c` state 3 runs `Cursor::ProcCursor @0x5f418` every frame (@0x96838): the item
        // cursor waits for its press animation here and then dispatches (DoingOkKey -> OnEventMsgOkKey).
        if (rop4Cursor?.world && rop4Boot.session.wait === null && !rop4TimerHoldNow()) {
          try {
            const pr = rop4Boot.cursorProcFrame(rop4Cursor);
            if (pr) void rop4WorldPendingDispatch(pr);
          } catch { /* the cursor frame never breaks the pump */ }
        }

        // [P4-C07] a QTE verdict committed in this frame's Process resumes the script now that the tick is over
        if (rop4QteResumeDue) { rop4QteResumeDue = false; void rop4EventResume(); }
        // [P4-C30] this frame's TickEvent ran op64 (a frame-clock wait publishes nothing): its picture goes up on the event frame now
        if (rop4CutinMounting()) void rop4EventSync();
        if (rop4Event !== null) rop4EventStep();
        // [P4-C07 qte-001] DrawTimer's DUR arm met the live QTE in this frame (EventMgr::PostRender sb = 0 @0x8a748 ->
        // [ev+0xba] @0x922f0 -> FreeQTE @0x92908): the VM dropped its park, so the frame's QTE object dies in this frame too.
        if (rop4Event !== null && rop4Event.kind === 'qte' && !rop4Event.released && rop4Boot.session.qte == null) rop4QteFreedByClock();
        // op25 (LoadEyePlay @0x80fbc): the compare card lives on the event frame (DrawEyePlay @0x819e8, battlehost.js); TickMovie 25 @0x870d0
        // holds while [+0xf7] != 0 and DrawEyePlay's own FreeEyePlay @0x809f0 (the sprite ran out) clears it: rop4EventStep resolves the park.
        if (miniVerdict !== null) {
          // [P4-C05] this frame's Process committed FinishMiniGame: publish the VM's verdict, one drain tail
          rop4PublishSurface('rop4MinigameVerdict', `${miniVerdict.win ? 'win' : 'lose'}:${miniVerdict.event}`);
          void rop4SurfaceTail();
        } else if (rop4Mini && !rop4MiniParked()) {
          // [P4-C05] DrawTimer's sb = 1 arm forced FinishMiniGame(false) in this frame (@0x928d4 / @0x92924): FreeMiniGame
          // @0x84864 freed the object ([ev+0xf4] = 2), so it is unmounted now (no later Process, touch or SFX reaches it)
          // and the VM's own verdict is published.
          const fx = rop4Boot.session.effects.slice(fxMark).filter((e) => e?.type === 'minigameVerdict').pop() ?? null;
          const d = rop4Mini.vmSession.dispatches[0] ?? null;
          const v = fx ? { win: fx.win, event: fx.event } : (d ? { win: d.bool, event: d.event } : null);
          rop4MiniUnmount();
          if (v !== null) rop4PublishSurface('rop4MinigameVerdict', `${v.win ? 'win' : 'lose'}:${v.event}`);
          void rop4SurfaceTail();
        } else if (rop4Boot.session.wait !== prevWait && (rop4Boot.session.wait === 'yield' || rop4Boot.session.rop4PendingGoto != null)) {
          // [p4-H5] Chapter timer (tickTimer4 DUR/zero) or InsTimer B (tickInsTimerB4) expired:
          void rop4SurfaceTail();
        } else if (rop4Mini?.ready) {
          // the mounted MiniGame's frame (MiniGame_Render @0xb1c40 closes EventMgr::PreRender) over the room
          void rop4PaintFrameOverlays();
        } else if (rop4Boot.session.timerShow4 && rop4Boot.session.game?.insTimer4?.runFlag) {
          // [p4-H5] Refresh live countdown on page
          void rop4PaintFrameOverlays();
        } else if (rop4Boot.session.wait === 'select' && (rop4Boot.session.select?.timerSec ?? 0) > 0) {
          // [p4-H5] Refresh select timer countdown digits
          void rop4PaintFrameOverlays();
        }
        // [rop4-parity-room] the frame clock of the time-held waits: this tick ran one TickEvent; while the wait is
        // still frame-clock held the next native frame continues it and this frame is REPAINTED (the camera ramps,
        // tone / mosaic cells and the object animation are read at paint time); once it hands over to the player
        // (dialogue / select / idle ...) the shared tail drains the rest with the player-owned waits held.
        if (timedBefore) {
          if (rop4TimedWaitNow()) timedRepaint = true;
          else timedTail = true;
        }
      }
      if (timedTail && rop4Boot.session.wait !== 'minigame') void rop4SurfaceTail();
      else if ((rop4RoomAnimated() || timedRepaint) && !rop4RoomRepaintBusy) {
        rop4RoomRepaintBusy = true;
        void rop4RepaintFrame().finally(() => { rop4RoomRepaintBusy = false; });
      }
      rop4PumpMaybeStop();
    }
    function rop4SyncSurfaces(drain) {
      if (!rop4Boot) return;
      // [P4-C08] a script that ran op39 ended (TickEvent @0x89480 -> ChangeFrame(1, 0) @0x895e8): the title menu replaces the game
      if (rop4TitleReturnCheck()) return;
      const wait = rop4Boot.session?.wait ?? null;
      if (wait === 'minigame') void rop4MiniSync();
      else rop4MiniUnmount();
      if (wait === 'episodebuy') void frontMount.presentEpisodeBuy(rop4Boot.session);
      if (wait === 'quicksave') void rop4QuickSaveMount();
      if (wait === 'gameover') void rop4GameOverMount();
      else if (rop4GameOver !== null) rop4GameOverUnmount();
      if (wait === 'credits') void rop4CreditsMount();
      else if (rop4Credits !== null) rop4CreditsUnmount();
      if (drain?.ending) rop4EndingFlow(drain.ending);
      void rop4EventSync();
      rop4PumpEnsure();
      rop4PumpMaybeStop();
    }
    // Browser keydown feed for the mounted surfaces ONLY (the room-keyboard
    // lane stays sibling-owned; every other key reaches the normal stack).
    const rop4SurfaceKey = (event) => {
      try {
        if (!rop4InputLive()) return;
        if (!gate.isCurrent(token) || !rop4Boot) return;
        if (canvas.dataset.rop4Phase !== 'game') return;
        const wait = rop4Boot.session?.wait ?? null;
        if (wait !== 'minigame' && wait !== 'qte') return;
        // The minigame has no keyboard: EventMgr::KeyReleased @0x8634c tail-calls the `bx lr` MiniGame_KeyProc
        // @0xac7d8 and EventMgr::KeyPressed @0x847c8 only feeds the QTE; every minigame input is a touch.
        if (wait === 'minigame') return;
        // QTE: the arrows and the digit / star keys as the shipped key table's masks (the OK / '#' keys ride the event key path above)
        const mask = rop4QteKeyMask(event);
        if (mask === null || mask === 0x10 || mask === 0x40000 || rop4Event === null) return;
        event.preventDefault?.();
        rop4Event.presenter.key('press', mask);
        rop4PublishSurface('rop4QteKey', `${event.key}:0x${mask.toString(16)}`);
      } catch { /* the surface key feed never breaks the page */ }
    };
    try { document.addEventListener('keydown', rop4SurfaceKey, listenerOpts); } catch { /* non-DOM harness */ }
    // [rop4-parity-saves] `QuickSave::KeyReleased @0xc5b28`: OK / CLR RELEASE (0x10, 0x1000, 0x80000).
    const rop4QuickSaveKeyUp = (event) => {
      try {
        if (!rop4InputLive()) return;
        if (!gate.isCurrent(token) || !rop4Boot || rop4QuickSave === null) return;
        const k = event.key;
        if (k === 'Enter' || k === ' ' || k === 'Escape' || k === 'Backspace') {
          event.preventDefault?.();
          rop4QuickSaveRelease('key');
        }
      } catch { /* the key feed never breaks the page */ }
    };
    try { document.addEventListener('keyup', rop4QuickSaveKeyUp, listenerOpts); } catch { /* non-DOM harness */ }
    // ---- [p4-H3] overlay-taps-consume-press-not-release: the gesture split
    // The original arms a component on PRESS visually only
    // (`GameFrame::onPressedComponent @0x94628` — highlight + hover SFX
    // 0x652) and resolves its action on RELEASE (`onReleasedComponent
    // @0x974c8` behind the `GameImpl::Touch_IsReleaseState @0x97dac` gate):
    // a finger that slides off before lifting never fires the row. The port
    // used to run every overlay hit-test inside the pointerdown handler.
    // Now: pointerdown CLASSIFIES the press (owner + element + a highlight
    // stroke), pointerup RE-MATCHES the release point against the pressed
    // element and only then runs the answer chain (`rop4TapChainCommit`,
    // the branch order unchanged); a slide-off publishes the drop and
    // leaves the park standing. The world-tap split below (press re-anchor,
    // release confirm) was already the faithful shape — untouched.
    let rop4Press = null; // { owner, element, rect, x, y }
    // v6 touch admission (mid 197 @0x3c878, byte-identical pack-1/4 body):
    // MOVE/UP are delivered only for a tracked DOWN, and CANCEL/hide/
    // resize flush one UP(20) at the LAST tracked XY (mid 181 @0x3cad0).
    const rop4GestureFor = (x, y) => {
      const s = rop4Boot?.session ?? null;
      if (!s) return { owner: 'none', element: null, rect: null };
      const d = canvas.dataset;
      // [p4-H4] surfaces keep their own tap adjudication (ending prompt /
      // minigame / battle / qte): the release routes the gesture to the
      // chain; the chain's mounted branch decides the hit.
      if (rop4QuickSave !== null) return { owner: 'quicksave', element: null, rect: null };
      if (d.rop4EndingPrompt !== undefined) return { owner: 'ending', element: null, rect: null };
      if (s.wait === 'credits') return { owner: 'credits', element: null, rect: null };
      if (s.wait === 'minigame') return { owner: 'minigame', element: null, rect: null };
      if (s.wait === 'battle') return { owner: 'battle', element: null, rect: null };
      if (s.wait === 'dialogue') {
        return { owner: 'dialogue', element: hitIngameControl4(x, y) === 'skip' ? 'skip-region' : 'textbox', rect: null };
      }
      if (s.wait === 'select') {
        try {
          const slot = resolveRoP4SelectSlot(s.select?.opcode ?? -1, x, y, Number(canvas.width), Number(canvas.height));
          return { owner: 'select', element: slot < 0 ? 'miss' : `bar${slot}`, rect: null };
        } catch { return { owner: 'select', element: null, rect: null }; }
      }
      const ingameHit = hitIngameControl4(x, y);
      if (ingameHit === 'skip') return { owner: 'skip', element: 'skip', rect: null };
      if (s.wait === 'route') return { owner: 'route', element: null, rect: null }; // the native route frame owns the touch (routehost.js); no stroke chrome
      // The death roll takes no input (see rop4GameOverMount): the gesture is owned and swallowed, no highlight.
      if (s.wait === 'gameover') return { owner: 'gameover', element: null, rect: null };
      if (s.wait === 'qte') return { owner: 'qte', element: null, rect: null };
      // [rop4-parity-room] while a frame-clock wait runs (a fade / wipe / tone / delay) the script owns the frame:
      // GameFrame state 2 runs EventMgr::Process, not the cursor (@0x967dc), so a room tap neither moves the
      // cursor nor dispatches an event; only the skip / menu controls above act.
      if (isTimedWait4(s.wait)) return { owner: 'script', element: null, rect: null };
      return { owner: 'world', element: null, rect: null };
    };
    // Press highlight (`onPressedComponent @0x94628` visual arm): a double
    // white stroke over the pressed element's rect. Cheap, best-effort, and
    // cleared on release (commit repaints the room, drop repaints the
    // surface chrome without the highlight).
    const rop4PaintPressHighlight = (g) => {
      if (!g || !g.rect) return;
      try {
        const ctx = rop4CanvasCtx();
        if (!ctx) return;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.strokeRect(g.rect.x + 1.5, g.rect.y + 1.5, Math.max(1, g.rect.w - 3), Math.max(1, g.rect.h - 3));
        ctx.lineWidth = 1;
      } catch { /* highlight is best-effort */ }
    };
    // The answer chain — the branch order is UNCHANGED from the pre-H3
    // pointerdown handler; it now runs from pointerup only (the press
    // classified + highlighted the gesture first). Returns after the first
    // consuming branch; a fall-through means the world owner (the press
    // arm already ran; the release handler confirms at the cursor).
    const rop4TapChainCommit = async (x, y) => {
      if (!gate.isCurrent(token) || !rop4Boot) return;
      if (canvas.dataset.rop4Phase !== 'game' && canvas.dataset.rop4Phase !== 'funnel') return;
      // The release-phase gate (`Touch_IsReleaseState @0x97dac` / the
      // `@0x97e78` selectable test): only a release inside the frame
      // dispatches a component (`touchPhase4('release', insideFrame)`).
      const phase = rop4Boot.tapPhase('release', true);
      if (phase.kind !== 'confirm-tap') return;
      try {
        // [rop4-parity-saves] the QuickSave frame (op42 popup / the save picker's mode-1
        // popup) is the TOPMOST frame: a touch RELEASE quits once the write is done
        // (`QuickSave::Touch_Proc @0xc5aa8` -> NormalSave_Free + QuickQuit @0xc59ac;
        // QuickQuit only acts at state 3).
        if (rop4QuickSave !== null) {
          delete canvas.dataset.rop4TapError;
          canvas.dataset.rop4Tap = `${x},${y}:quicksave-release`;
          rop4QuickSaveRelease('touch');
          return;
        }
        // [p4-H4] Ending QuickSave prompt (`per-ending-return-not-proven-all-forty`
        // + P4-C `ending-quicksave-prompt-never-dismissable`): while the
        // presented ending's ChangeFrame(2,0xd) modal is latched it owns
        // EVERY canvas tap — the native QuickSave::Touch_Proc @0xc5aa8
        // release tail (NormalSave_Free @0xc5af4 + QuickQuit @0xc5af8; the
        // notice byte 2->3 arm @0xc5b10 steps on the first release). The
        // port collapse: the ending's profile store already ran at the
        // publish edge; this release dismisses the modal through
        // boot.dismissEndingQuicksave and continues to the OWNING scene
        // (never title, never gallery — no such call on the path).
        if (canvas.dataset.rop4EndingPrompt !== undefined) {
          delete canvas.dataset.rop4TapError;
          const endingId = canvas.dataset.rop4EndingPrompt;
          const cont = rop4EndingDismissTap(x, y);
          canvas.dataset.rop4Tap = `${x},${y}:ending-quicksave-dismiss`;
          canvas.dataset.rop4TapDispatch = `ending:${endingId}:${cont.route ?? 'dismiss'}`;
          await rop4SurfaceTail();
          return;
        }
        // [rop4-parity-saves] Staff roll (op43, wait 'credits'): a tap is `KeyReleased @0x861f0` -> `KeyStaff
        // @0x7e720` (step := 15 for the next frame) — NEVER a release. `KeyReleased` diverts at `bne @0x862ac`
        // while staffBusy `[+0x77c]` != 0, so the skip latch `[+0x7c5]` (only set by the `@0x86338` arm below
        // that divert) can never arm MovieSkip slot 43 `@0x86968`: the roll runs to its threshold and frees
        // itself (rop4CreditsStep). The old instant-release tap was non-native.
        if (rop4Boot.session.wait === 'credits') {
          if (rop4Credits === null) await rop4CreditsMount(); // a roll whose publish never mounted it (direct drains)
          rop4CreditsKey();
          delete canvas.dataset.rop4TapError;
          canvas.dataset.rop4Tap = `${x},${y}:credits-keystaff`;
          canvas.dataset.rop4TapDispatch = 'keystaff:43';
          return;
        }
        // [p4-H4] Minigame surface: while op34 parks wait 'minigame' the native MiniGame object owns every canvas
        // touch (press / drag / release latch -> MiniGame_checkTouchPoint @0xb1cf4, see rop4MiniPointer): a tap that
        // reaches this chain (the object is still loading) is swallowed like any other consumed touch.
        if (rop4Boot.session.wait === 'minigame') {
          delete canvas.dataset.rop4TapError;
          canvas.dataset.rop4Tap = `${x},${y}:minigame-loading`;
          canvas.dataset.rop4TapDispatch = 'parked:minigame';
          return;
        }
        // Battle (op 60): the native event frame owns every canvas touch (GameImpl::appPointer*, rop4EventPointer); a tap that
        // reaches this chain is the frame still loading and is swallowed like any other consumed touch.
        if (rop4Boot.session.wait === 'battle') {
          delete canvas.dataset.rop4TapError;
          canvas.dataset.rop4Tap = `${x},${y}:battle-loading`;
          canvas.dataset.rop4TapDispatch = 'parked:battle';
          return;
        }
        // Pack-4 in-game menu/skip buttons (controls job only): the gameplay
        // UI scenes 1/2 wire skip (scene1 comp 0x0e / scene2 comp 0x11 ->
        // KeyReleased(0x40000) synth @0x8669c) and menu (scene1 comp 0x1a /
        // scene2 comp 0x15 -> GotoCharacterMenu @0x80428, gated on
        // [evmgr+0x7c4] > 0 @0x86528). Hit-test is the blob-rect union
        // (`hitIngameControl4`, skip wins the overlap); the pulse is the
        // verdict §4 shape (setSkipEvent(true); tick(); setSkipEvent(false))
        // so the VM's own arms decide: op97 tone (gated764 @0x869f4) and
        // op81 showTitle (@0x86a0c + FreeShowTitle @0x80a28) release, while
        // op41 route (StopSkip at entry @0x8b6bc; TickMovie-41 @0x86d7c)
        // and op26 gameover (refuse @0x8697c) stay parked via the explicit
        // refusals (`skipRefusedWait4` — never pulsed).
        // Character menu overlay (character-menu job only): GotoCharacterMenu
        // leads to the scene 0_COMMON overlay (comps 4..12 ->
        // `GameFrame::SelectMenu @0x9727c`), served here as stroke-only host
        // chrome from `src/render/rop4/charactermenu.js` (never hand-authored,
        // never native pixels). While open the overlay owns the frame, so its
        // hit-test runs BEFORE the skip/menu union below (comp 12 sits inside
        // the skip rect — native-faithful: menu exit is SelectMenu index 6,
        // dismiss `@0x97458`). Unbuilt entries fail closed with their own
        // named reasons; the latch lives on the canvas dataset (no VM import).
        // [p4-H3] SelSaveSlotFrame (2,28): while the picker is up its own
        // component table (@0xc8538 release dispatch: popup-first, slot
        // comps 4..6, back comp 3 inert, close comp 11 -> ChangeFrame(3,2)
        // @0xc862c) owns the frame. The controller answers through the
        // per-slot transport (the orphaned trio writers).
        // Pack-4 dialogue advance (dialogue job): while the VM parks the
        // text-box wait, a confirm-tap is the native OK-advance
        // (KeyPressedInTextBox @0x85874 two-phase: complete the stage
        // @0x85914-1c, then advance @0x85920-50 via SetCurLineLength
        // @0x848c4; TickTextBox @0x84a50 feeds the same routine) — never a
        // room-tap dispatch (the VM is event-busy and dispatchEvent throws,
        // probed live as `event busy (wait=dialogue, queued=1)`). The path
        // carries no component (CONTROLS_ROP4 textbox-advance comps []), so
        // any canvas tap while parked is the OK key — no hit-test. Host-owned
        // paging first: turn the page while one remains, else advanceDialogue
        // (the whole-string advance, src/game/vm.js) through the shared tail.
        // Placed before the menu/skip union because the text box owns the key
        // while parked (skip arm @0x86310 gates on no text-box owner; the
        // skip's audited refusals in skipRefusedWait4 already list dialogue,
        // so skip never pulses here). Menu/skip-during-dialogue policy is
        // UNKNOWN (GotoCharacterMenu gate [evmgr+0x7c4]>0 @0x86528 unaudited
        // for the text-box park): menu/skip regions do NOT open/pulse here
        // until that gate is reversed — report, do not extend. Select waits
        // are answered on the native event frame only (rop4EventPointer);
        // the select branch below refuses a tap that arrives before it.
        if (rop4Boot.session.wait === 'dialogue') {
          try {
            const dlg = rop4Boot.session.dialogue;
            // SKIP during dialogue (skip path): native held-0x40000
            // fast-forwards inside DrawTextFrame @0x83e40 (@0x83f40/@0x8402c)
            // instead of refusing — so a tap on the skip control advances
            // here (one press = one port-granularity fast-forward step: a
            // page turn, or the whole-string advance on the last page),
            // published under the skip dispatch word. The VM is NEVER pulsed
            // for this (skipRefusedWait4 keeps dialogue: the shared
            // tickSkipping dialogue arm would discard the string =
            // over-release). Menu-region taps keep the old advance path
            // (GotoCharacterMenu gate [evmgr+0x7c4] unaudited — report, do
            // not extend).
            const dlgSkipHit = hitIngameControl4(x, y) === 'skip';
            const key = `${rop4Boot.session.mapId}:${dlg?.textId ?? '?'}`;
            if (rop4DialoguePaging.key !== key) {
              rop4DialoguePaging = { key, pageIndex: 0, pageCount: 0 };
            }
            const fx = [...rop4Boot.session.effects].reverse()
              .find((e) => e?.type === 'dialogue' && e?.hex);
            if (!fx) throw new Error('rop4 dialogue: parked with no parking effect');
            // Live display W for native wrap (wrap check @0x7ca2c, raw
            // display-W path @0x7d90c): read from the live canvas per tap —
            // the host-side getGraphics @0x97c1c — never baked. Falls back
            // to the unwrapped shape when no live size is available.
            const tapW = Number(canvas.width);
            const laid = rop4Boot.layoutDialogueHex(fx.hex, 'dialogue-tap',
              Number.isInteger(tapW) && tapW > 0 ? tapW : undefined);
            rop4DialoguePaging.pageCount = laid.stats.pageCount;
            delete canvas.dataset.rop4TapError;
            // Live frame size for the dialogue paints below (wrap at live
            // W, box from live W/H — getGraphics @0x97c1c equivalent).
            const liveW = Number(canvas.width);
            const liveH = Number(canvas.height);
            const liveSize = (Number.isInteger(liveW) && liveW > 0
              && Number.isInteger(liveH) && liveH > 0)
              ? { displayW: liveW, displayH: liveH } : {};
            if (rop4DialoguePaging.pageIndex < laid.stats.pageCount - 1) {
              rop4DialoguePaging.pageIndex += 1;
              canvas.dataset.rop4Tap = `${x},${y}:${dlgSkipHit ? 'skip-dialogue-page' : 'dialogue-page'}`;
              canvas.dataset.rop4TapDispatch = dlgSkipHit
                ? skipDispatch4('released', 'dialogue')
                : `dialogue:page-${rop4DialoguePaging.pageIndex + 1}-of-${laid.stats.pageCount}`;
              const pageText = laid.pages[rop4DialoguePaging.pageIndex].lines
                .map((l) => l.text).join('\n');
              const frame = await rop4PaintFrame({
                caption: pageText,
                ...liveSize,
                dialogueRuns: laid.pages[rop4DialoguePaging.pageIndex].lines
                  .map((l) => (l.runs?.length ? l.runs : (l.text ?? ''))),
              });
              if (rop4TailGone()) return; // [P4-C08]
              publishRoP4Drain({
                sceneId: rop4Boot.currentSceneId, mapId: rop4Boot.session.mapId,
                wait: rop4Boot.session.wait ?? null, parked: null,
                dialogue: { caption: pageText, layout: laid }, transitions: [],
              }, frame);
              drainRoP4Audio();
              return;
            }
            rop4Boot.session.advanceDialogue();
            rop4DialoguePaging = { key: null, pageIndex: 0, pageCount: 0 };
            canvas.dataset.rop4Tap = `${x},${y}:${dlgSkipHit ? 'skip-dialogue-advance' : 'dialogue-advance'}`;
            canvas.dataset.rop4TapDispatch = dlgSkipHit
              ? skipDispatch4('released', 'dialogue')
              : 'dialogue:advance';
            const after = rop4Boot.runToIdle(rop4LiveDrain);
            rop4Boot.syncSceneFromVm();
            const frame = await rop4PaintFrame({
              caption: after.dialogue?.caption ?? null, ...liveSize,
            });
            if (rop4TailGone()) return; // [P4-C08]
            publishRoP4Drain({ ...after, sceneId: rop4Boot.currentSceneId }, frame);
            drainRoP4Audio();
            return;
          } catch (error) {
            canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300);
          }
          return;
        }
        // [P4-C12 CS-02] Pack-4 choice box (op104-107, wait 'select'): it is answered ON the native event frame only (rop4Event: the
        // two-step EventMgr::onReleasedComponent @0x86480 arm and the KeyReleased @0x861f0 arm of src/game/rop4/select4.js, fed through
        // rop4EventPointer / presenter.key). A release that reaches this chain finds no box yet: the frame is still loading, or its
        // mount failed. The native box exists from SetSelect @0x874e4 on, but it opens in state 0 (`str sl(0),[r3,#0x1c]` @0x87710,
        // `str r3(0),[r2,#0x1c]` @0x875ec) with the cursor at -1 (`mvn r1,#0; bl Menu::SetCurSel` @0x87748-@0x8774c / @0x87614-@0x87618),
        // and the release arm acts only in state 1 (`ldr r7,[r0,#0x1c]; cmp r7,#1; bne` @0x865a0-@0x865a8): this tap is that ignored
        // state-0 tap. It never answers (the old single blind tap committed and released the choice); it re-tries the mount. A slide-off
        // or an off-band press already dropped at the release (`drop:select:*`). Skip stays refused (skipRefusedWait4 lists select).
        if (rop4Boot.session.wait === 'select') {
          delete canvas.dataset.rop4TapError;
          canvas.dataset.rop4Tap = `${x},${y}:select-unmounted`;
          canvas.dataset.rop4TapDispatch = 'parked:select';
          void rop4EventSync();
          return;
        }
        const ingameHit = hitIngameControl4(x, y);
        if (ingameHit === 'skip') {
          const skipBefore = rop4Boot.session.wait ?? null;
          if (skipBefore === 'credits') {
            // the skip button synthesises KeyReleased(0x40000) @0x8669c: KeyStaff while staffBusy (see above)
            if (rop4Credits === null) await rop4CreditsMount();
            rop4CreditsKey();
            delete canvas.dataset.rop4TapError;
            canvas.dataset.rop4Tap = `${x},${y}:credits-keystaff`;
            canvas.dataset.rop4TapDispatch = 'keystaff:43';
            return;
          }
          if (skipRefusedWait4(skipBefore)) {
            delete canvas.dataset.rop4TapError;
            canvas.dataset.rop4Tap = `${x},${y}:skip-refused`;
            canvas.dataset.rop4TapDispatch = skipDispatch4('refused', skipBefore);
            return;
          }
          rop4Boot.session.setSkipEvent(true);
          rop4Boot.session.tick();
          rop4Boot.session.setSkipEvent(false);
          rop4Boot.syncSceneFromVm();
          delete canvas.dataset.rop4TapError;
          const skipAfter = rop4Boot.session.wait ?? null;
          const skipReleased = skipAfter === null || skipAfter !== skipBefore;
          canvas.dataset.rop4Tap = `${x},${y}:${skipBefore === null ? 'skip-idle' : 'skip'}`;
          canvas.dataset.rop4TapDispatch = skipBefore === null
            ? skipDispatch4('idle')
            : skipDispatch4(skipReleased ? 'released' : 'refused', skipBefore);
          const skipDrain = rop4Boot.runToIdle(rop4LiveDrain);
          rop4Boot.syncSceneFromVm();
          const skipFrame = await rop4PaintFrame({
            caption: skipDrain.dialogue?.caption ?? null,
          });
          if (rop4TailGone()) return; // [P4-C08]
          if (canvas.dataset.rop4Phase === 'game') publishRoP4Drain({ ...skipDrain, sceneId: rop4Boot.currentSceneId }, skipFrame);
          drainRoP4Audio();
          return;
        }
        // Route select (op 41, LoadRouteSelect @0x87774): the event frame owns every canvas touch (the arrows / OK button of the TALK scene,
        // EventMgr::onReleasedComponent @0x86644, through rop4EventPointer); a tap that reaches this chain is the frame still loading.
        if (rop4Boot.session.wait === 'route') {
          delete canvas.dataset.rop4TapError;
          canvas.dataset.rop4Tap = `${x},${y}:route-loading`;
          canvas.dataset.rop4TapDispatch = 'parked:route';
          rop4SyncSurfaces(null); // a park made outside a drain (host seam) mounts the route frame on the next tap
          return;
        }
        // [rop4-parity-saves] the QuickSave frame (op42 checkpoint popup): a touch
        // RELEASE quits once the write is done (`QuickSave::Touch_Proc @0xc5aa8`
        // -> NormalSave_Free + QuickQuit @0xc59ac; QuickQuit only acts at state 3).
        // Pack-4 DEATH ROLL (op26): natively a NON-INTERACTIVE 68-pump cutscene — `KeyReleased @0x8626c`
        // swallows every release while `[evm+0x141] != 0xFF`, `MovieSkip` refuses op26 (`@0x8697c`) and there
        // is no touch arm — so a tap on the hold does NOTHING. The roll frees itself (`FreeGameOver @0x8196c`)
        // when the column counter passes 3: see rop4GameOverMount / rop4GameOverStep.
        if (rop4Boot.session.wait === 'gameover') {
          delete canvas.dataset.rop4TapError;
          canvas.dataset.rop4Tap = `${x},${y}:gameover-swallow`;
          canvas.dataset.rop4TapDispatch = ROP4_GAMEOVER_MISS_DISPATCH;
          return;
        }
        // QTE (op 38): the event frame owns every canvas touch (QTE::Touch_Proc @0xc5154 through EventMgr::Touch_Proc @0x89124, the press / release
        // latches of GameImpl::appPointer*; rop4EventPointer): a tap that reaches this chain is the frame still loading and is swallowed.
        if (rop4Boot.session.wait === 'qte') {
          delete canvas.dataset.rop4TapError;
          canvas.dataset.rop4Tap = `${x},${y}:qte-loading`;
          canvas.dataset.rop4TapDispatch = 'parked:qte';
          return;
        }
        // Reaching the end means the chain did NOT consume the gesture — the
        // WORLD owner. The press arm ran at pointerdown (the re-anchor,
        // NO-WARP @0x6040c) and the confirm runs here at the release point,
        // so this fall-through returns to the release handler below.
      } catch (error) {
        canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300);
      }
    };
    // [p4-H3] pointerdown: classify + highlight only (press = visual
    // `@0x94628`); the world press arm keeps its native shape (re-anchor,
    // never dispatch). The confirm/commit rides pointerup.
    const onRoP4CanvasPress = (event) => {
      if (!rop4InputLive()) return;
      if (!gate.isCurrent(token) || !rop4Boot) return;
      if (canvas.dataset.rop4Phase !== 'game' && canvas.dataset.rop4Phase !== 'funnel') return;
      try {
        const { x, y } = rop4CanvasPx(event);
        // v6 admission: the DOWN is tracked however the guest answers it.
        const admission = rop4Gesture.pointerDown(event, x, y);
        for (const entry of admission.flushed) void onRoP4CanvasRelease(null, entry);
        if (!admission.admitted) return;
        if (rop4Mini !== null && rop4Mini.ready) { // the native minigame frame owns the touch (GameImpl::appPointerPressed)
          try { rop4AudioPlayer.retryBlocked(); } catch { /* retry is best-effort */ }
          rop4MiniPointer('press', x, y);
          return;
        }
        if (rop4Event !== null) { // the native event frame owns the touch (GameImpl::appPointerPressed -> UICore + latch)
          try { rop4AudioPlayer.retryBlocked(); } catch { /* retry is best-effort */ }
          rop4EventPointer('press', x, y);
          return;
        }
        // GameImpl::appPointerPressed -> UICore touch: the HUD components (side bar / system menu / lock popup) take the press before the world
        if (rop4HudInput('press', x, y)) { rop4Press = null; rop4WorldGesture = false; return; }
        const phase = rop4Boot.tapPhase('press', true);
        if (phase.kind !== 'cursor-track') return;
        rop4Press = { ...rop4GestureFor(x, y), x, y };
        // Native press arm: the hover SFX 0x652 (`@0x946cc`) rides a real
        // component highlight only.
        if (rop4Press.rect) {
          void rop4UiSfx(0x652, `press:${rop4Press.owner}:${rop4Press.element ?? '-'}`);
          rop4PaintPressHighlight(rop4Press);
        }
        canvas.dataset.rop4Press = `${x},${y}:${rop4Press.owner}:${rop4Press.element ?? '-'}`;
        if (rop4Press.owner !== 'world') {
          // An overlay/park owns the gesture — the cursor does NOT re-base
          // (the native component owns the touch: `Touch_IsInGameSelectable
          // @0x97e78` gates the world arm).
          rop4WorldGesture = false;
          return;
        }
        // UNPAUSE (SelectMenu resume contract, `menuPauseLatch4`): reaching
        // the world press means room-idle processing owns the frame again —
        // the dismiss-kept timer pause lifts at this frame-level edge.
        if (canvas.dataset.rop4MenuPause !== undefined) delete canvas.dataset.rop4MenuPause;
        if (!rop4Cursor) return;
        rop4MaybeReanchorCursor();
        const press = pressCursor4(rop4Cursor, { x, y });
        // Outside the -9 press band (@0x6045c/@0x5f82c): the gesture is
        // cancelled (@0x94f00) — no drag arm, no confirm.
        rop4WorldGesture = press.kind === 'tracked';
      } catch (error) {
        canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300);
      }
    };
    // World-tap DRAG arm (@0x94ff8/@0x95098, cursor-build.md §4): while the
    // press cells are live (IsPressState @0x97dd4) every sample walks the
    // cursor 1:1 through the [8, bg-9] clamp — no scale, no dead zone.
    const onRoP4CanvasMove = (event) => {
      // v6 (mid 197): a MOVE without a tracked DOWN is dropped; a tracked
      // MOVE re-stamps the last XY even where no guest arm takes it.
      if (!rop4InputLive()) return;
      if (!gate.isCurrent(token) || !rop4Boot) return;
      if (canvas.dataset.rop4Phase !== 'game' && canvas.dataset.rop4Phase !== 'funnel') return;
      const { x, y } = rop4CanvasPx(event);
      if (!rop4Gesture.pointerMove(event, x, y).deliver) return;
      if (rop4Mini !== null && rop4Mini.ready) {
        rop4MiniPointer('drag', x, y);
        return;
      }
      if (rop4Event !== null) {
        rop4EventPointer('drag', x, y);
        return;
      }
      if (rop4QuickSave !== null) return; // [U-B05-1] the QuickSave frame is on top: GameFrame::Touch_Proc does not run (no cursor drag)
      if (rop4HudGesture) {
        rop4HudInput('drag', x, y);
        return;
      }
      if (!rop4Cursor) return;
      if (!rop4WorldGesture) return;
      if (rop4Cursor.touch.pressX === -1) return; // IsPressState @0x97dd4
      dragCursor4(rop4Cursor, { x, y });
    };
    // [p4-H3] pointerup: the COMMIT edge (`GameImpl::Touch_IsReleaseState
    // @0x97dac`). An overlay/park gesture press-armed at pointerdown commits
    // ONLY when the release point still resolves to the same element — a
    // slide-off never fires the row (the native release-arm contract); the
    // world gesture keeps its cursor-confirm release unchanged.
    const onRoP4CanvasRelease = async (event, releaseXY = null) => {
      if (!gate.isCurrent(token) || !rop4Boot) return;
      if (canvas.dataset.rop4Phase !== 'game' && canvas.dataset.rop4Phase !== 'funnel') return;
      // v6 touch admission (mid 197): an UP without a tracked DOWN is
      // dropped. CANCEL/resize callers pass the last tracked XY (mid 181);
      // a genuine lift uses the event point.
      if (releaseXY === null) {
        if (!rop4InputLive() || !rop4Gesture.pointerUp(event).deliver) return;
      }
      const press = rop4Press;
      rop4Press = null;
      const { x, y } = releaseXY ?? rop4CanvasPx(event);
      if (rop4Mini !== null && rop4Mini.ready) { rop4WorldGesture = false; rop4MiniPointer('release', x, y); return; } // GameImpl::appPointerReleased
      if (rop4Event !== null) { rop4WorldGesture = false; rop4EventPointer('release', x, y); return; } // GameImpl::appPointerReleased
      // [U-B05-1] the QuickSave frame (2,13) is the top frame: it takes EVERY lift (QuickSave::Touch_Proc @0xc5aa8), the side-bar
      // ring's own finger included, whose press began as a room gesture before the ring opened the frame: never a room dispatch
      if (rop4QuickSave !== null) {
        rop4WorldGesture = false;
        delete canvas.dataset.rop4TapError;
        canvas.dataset.rop4Tap = `${x},${y}:quicksave-${rop4QuickSaveTouch()}`;
        return;
      }
      if (rop4HudGesture) { rop4WorldGesture = false; rop4HudInput('release', x, y); return; } // the HUD component owns the release
      // [U-B05-1] GameFrame::Touch_Proc's lift: the latches close; a full ring hold is cancelled with no room release (@0x94dac)
      if (rop4HudLift()) { rop4WorldGesture = false; canvas.dataset.rop4Tap = `${x},${y}:ring-cancel`; return; }
      if (press && press.owner !== 'world') {
        // Re-resolve the release point against the pressed element
        // (Touch_IsInRegion @0x97e24 inclusive AABB for rect-armed elements;
        // point-form re-classification for the no-rect parks).
        const now = rop4GestureFor(x, y);
        const same = now.owner === press.owner && now.element === press.element;
        if (!same || press.element === 'miss') {
          canvas.dataset.rop4Tap = `${x},${y}:press-drop`;
          canvas.dataset.rop4TapDispatch = `drop:${press.owner}:${press.element ?? 'miss'}`;
          return;
        }
        if (press.rect && !touchInRegion4(x, y, press.rect.x, press.rect.y, press.rect.w, press.rect.h)) {
          canvas.dataset.rop4Tap = `${x},${y}:press-drop`;
          canvas.dataset.rop4TapDispatch = `drop:${press.owner}:outside-rect`;
          return;
        }
        try { rop4AudioPlayer.retryBlocked(); } catch { /* retry is best-effort */ }
        await rop4TapChainCommit(x, y);
        return;
      }
      if (!rop4Cursor || !rop4WorldGesture) return;
      rop4WorldGesture = false;
      try {
        const tap = rop4Boot.cursorTapAt(rop4Cursor, x, y);
        delete canvas.dataset.rop4TapError;
        canvas.dataset.rop4Tap = `${x},${y}:${tap.tap?.kind ?? (tap.kind === 'dropped' ? `drop:${tap.why}` : tap.kind === 'edge' ? `edge:${tap.dir}` : 'latched')}`;
        if (tap.kind === 'edge') {
          // DoingOkKey @0x5f38c -> ChangeMapCursorDir @0x5f358 -> OnMsgMoveEdge
          // @0x897d4: CheckAndDoEvent(-1, edgeMap[dir]) (trigger 0xFF).
          await rop4EdgeMove(tap.dir);
          return;
        }
        if (tap.tap?.kind === 'hit' && tap.resolution?.status === 'chunk') {
          rop4Boot.session.dispatchEvent(2, tap.resolution.condId);
          canvas.dataset.rop4TapDispatch = `2:${tap.resolution.condId}`;
          const after = rop4Boot.runToIdle(rop4LiveDrain);
          rop4Boot.syncSceneFromVm();
          const frame = await rop4PaintFrame({
            caption: after.dialogue?.caption ?? null,
          });
          if (rop4TailGone()) return; // [P4-C08]
          // runToIdle returns mapId but no sceneId, so publishing `after` raw
          // left dataset.rop4Scene reading "undefined" after a room tap.
          publishRoP4Drain({ ...after, sceneId: rop4Boot.currentSceneId }, frame);
          // Pack-4 audio (RoP4 job only): fresh tap-chunk effects play.
          drainRoP4Audio();
          // Pack-4 route-select reveal (RoP4 job only): a tap that parks
          // the op41 menu leaves wait='route' with no affordance otherwise,
          // so the chrome + dataset publish ride this tail (the parking tap
          // is the only paint that runs post-park). The item-popup chrome
          // rides the same tail: a tap that parks op48/114/117 likewise
          // paints once post-park.
          // Consumed event: the +0x25 latch releases for the next confirm
          // (@0x5f358's own clear is the edge arm; the port answers once per
          // gesture, so the host treats the answered confirm as consumed —
          // a miss-latch left standing would early-return every later
          // PressOkKey until an op14/scene-load reset).
          unlatchCursor4(rop4Cursor);
          return;
        }
        if (tap.tap?.kind === 'miss') unlatchCursor4(rop4Cursor);
      } catch (error) {
        canvas.dataset.rop4TapError = String(error?.message ?? error).slice(0, 300);
      }
    };
    // pointercancel: v6 cancelActiveTouches (mid 181 @0x3cad0) emits UP(20)
    // per tracked id at its LAST tracked XY - never the cancel event's own
    // position. An untracked cancel is silent.
    const onRoP4CanvasCancel = (event) => {
      if (!gate.isCurrent(token)) return;
      if (!rop4InputLive()) { rop4Gesture.cancel(); return; }
      for (const entry of rop4Gesture.cancel()) void onRoP4CanvasRelease(event, entry);
    };
    const installRoP4SurfacePointers = () => {
      if (!rop4CanvasTouch) {
        rop4CanvasTouch = true;
        canvas.addEventListener('pointerdown', onRoP4CanvasPress, listenerOpts);
        canvas.addEventListener('pointermove', onRoP4CanvasMove, listenerOpts);
        canvas.addEventListener('pointerup', onRoP4CanvasRelease, listenerOpts);
        canvas.addEventListener('pointercancel', onRoP4CanvasCancel, listenerOpts);
      }
      // [rop4-parity-room] the letterbox bars belong to the surface too (GameSurface is the full-screen view; the touch maps
      // through touchMarginX/Y and clamps): forward the page-background pointers to the same arms - controls keep theirs.
      if (!rop4BarTouch) {
        rop4BarTouch = true;
        const onBar = (handler) => (event) => {
          const t = event.target;
          if (t === canvas || !(t === document.body || t === document.documentElement || t?.classList?.contains?.('stage'))) return;
          handler(event);
        };
        document.addEventListener('pointerdown', onBar((e) => onRoP4CanvasPress(e)), listenerOpts);
        document.addEventListener('pointermove', onBar((e) => onRoP4CanvasMove(e)), listenerOpts);
        document.addEventListener('pointerup', onBar((e) => onRoP4CanvasRelease(e)), listenerOpts);
        document.addEventListener('pointercancel', onBar((e) => onRoP4CanvasCancel(e)), listenerOpts);
      }
    };
    const showFunnel = async ({ restore = false, preview = null } = {}) => {
      // Scene 0 buy-gate (titleflow.js evalScene0Entry: C0 cond-0 arms to
      // F1/scene 48, default F0/scene 163; browser-local buys read false).
      // The fresh-install Cash default (bit 0 of gd+0x1847, FS_LoadCashData @0x8e7d0) takes the F1 arm -> scene 48.
      const funnel = evalScene0Entry({ buy1: true });
      canvas.dataset.rop4Phase = 'funnel';
      canvas.dataset.rop4Funnel = String(funnel.scene);
      // Scene banks ARE staged (public/assets4/scenario.json 172 scenes +
      // 139 system banks, maps.json 172 A-band files, images/scene_*.json
      // pixel groups): boot the scene for real, never half-boot.
      try {
        rop4Boot = await createRoP4Boot({ fetchJson, canvas, base: siteBaseFromUrl(typeof location !== 'undefined' ? location.href : '/'), setStatus: (m) => notify(m), vibrate: rop4Vibrate, patchPolicy: rop4PatchPolicy });
        if (!gate.isCurrent(token)) return;
        shell._rop4Boot = rop4Boot;
        rop4HudPumpStart(); // the GameFrame HUD (frontMount.hud) runs one frame per applied FPS period from here
        // [rop4-parity-saves] op42 hands the frame to QuickSave (the checkpoint popup).
        rop4Boot.session.hostQuickSave4 = true;
        rop4Boot.session.hostEpisodeBuy4 = true; // P4-C24: op22's native modal holds until the shared presenter resolves it.
        // [rop4-parity-saves] FS_LoadDataType(mode 0 = New Game @0x8fcf4): the resident Common record was
        // loaded at GameStart::Init (createRoP4Boot applied it) and is KEPT — except when no slot file
        // exists, where NewLoad re-initialised it (`FS_InitCommonDGameData @0xb9fb0`); `FS_InitDGameData`
        // latches the random event switch 0x320..0x322; `FS_LoadKGameData(slot) @0x8fd3c` carries the
        // slot's play time + all-clear byte over; `StartPlayTime` follows in drainOpening.
        if (preview !== null) {
          // The ending replay of the collection (CollectDetail comp 13): a GameFrame over the collection whose scene is `[_cGVar+2]`, the
          // resident GameData (Common lanes, equip / unlock / cash bytes) is the one the collection showed
          try {
            rop4Boot.session.installRoP4Common(rop4CollectServices.commonRecord());
            rop4Boot.applyStoredCostume(rop4StorageOf());
            rop4Boot.applyStoredCash(rop4StorageOf());
          } catch { /* a device without storage keeps the in-memory defaults */ }
          rop4Preview = { scene: preview, fxMark: rop4Boot.session.effects.length };
          canvas.dataset.rop4EndingReplay = String(preview);
        } else if (restore !== true && !Number.isInteger(restore)) {
          if (rop4NoSlotExists) rop4Boot.session.initRoP4Common();
          rop4Boot.session.initNewGame4(rop4MiniRand);
          rop4Boot.applyStoredKGame(rop4StorageOf(), rop4PlaySlot);
          // `FS_LoadCashData @0x8fd4c` (the buy bytes: fresh-install default = bit 0 of gd+0x1847, so scene 0
          // takes F1 -> 48), then `NL_UseSlot`'s `GameData::InsertBonusItemInInventory @0x91618` (the
          // collection-completion items 174..177) before the GameFrame starts.
          rop4Boot.applyStoredCostume(rop4StorageOf()); // FS_LoadCostumeData @0x8fd44 (the equip bank gd+0x2c)
          rop4Boot.applyStoredCash(rop4StorageOf());
          rop4Boot.insertBonusItemInInventory(rop4StorageOf());
        }
        // Pack-4 audio (RoP4 job only): cursor the effect log before the
        // funnel drain so the entry's own op108/op109 play below.
        rop4AudioCursor = rop4Boot.session.effects.length;
        // [p4-H3] the funnel drains with the player-owned waits held: the
        // entry dialogue parks on screen (BUSY terminus @0x86dd0), exactly
        // where the original holds it until the player's OK.
        let drain = preview !== null ? rop4Boot.drainScene(preview, rop4LiveDrain) : await rop4Boot.drainOpening(rop4LiveDrain);
        if (!gate.isCurrent(token)) return;
        rop4Boot.syncSceneFromVm();
        // [p4-H3] Continue pre-import settle: the funnel drain above is the
        // F0 entry SCAFFOLDING every boot rides (the saved banks replace
        // every cell it touches below), and the held drain now parks its
        // lines for a player who is not there yet — `importRoP4Checkpoint`
        // refuses a busy session (`room busy (wait=dialogue, queued=1)`).
        // The scripted eat-through is the harness exception boot.js names;
        // the RESTORED map's own entry replays after the import with the
        // player-owned holds (rop4LiveDrain redrain below) intact.
        if (restore === true || Number.isInteger(restore)) {
          drain = rop4Boot.runToIdle({});
          rop4Boot.syncSceneFromVm();
        }
        // Continue: the title contract already validated the handoff
        // ((2,12) then (1,2)); validate the stored banks against
        // `enterGameFromSave` (read-only, never edited) and import the
        // checkpoint — the seam re-runs the saved map's entry flow, then
        // the host re-anchors. Natively-excluded lanes (select/buy/context,
        // live route/goto) restore to fresh defaults by seam design.
        // [p4-H3] `restore` carries the PICKED SLOT (0..2 — the native trio
        // `isSaveAbleSlot @0xc84d8`); `true` keeps the legacy slot-0 view.
        if (restore === true || Number.isInteger(restore)) {
          const restoreSlot = Number.isInteger(restore) ? restore : 0;
          const peeked = peekRoP4Slot(rop4StorageOf(), { slot: restoreSlot });
          if (!peeked || !peeked.ok) {
            throw new Error(`rop4 saves: ${peeked?.reason ?? `slot ${restoreSlot} is empty`}`);
          }
          const stored = peeked.envelope.checkpoint;
          enterGameFromSave({
            paramBytes: stored.paramBytes4.map((v) => v & 0xff),
            eventBytes: stored.eventBytes.length > 0 ? stored.eventBytes : new Array(0xa3).fill(0),
            situBytes: stored.situBytes4.length > 0 ? stored.situBytes4 : new Array(8).fill(0),
            endingBytes: stored.endings,
          });
          const loaded = loadRoP4Slot(rop4StorageOf(), rop4Boot.session, {
            slot: restoreSlot, publish: rop4PublishSave,
          });
          if (loaded === null) throw new Error(`rop4 saves: slot ${restoreSlot} load refused`);
          // FS_LoadDataType(mode 1 = Continue @0x8fcf4): DGame, then the slot's K record (`@0x8fdac`),
          // Item, then the global Common record (`@0x8fdc0`) OVERLAYS the per-slot copies, and
          // `StartPlayTime` closes (`@0x8fddc`).
          try {
            rop4Boot.applyStoredKGame(rop4StorageOf(), restoreSlot, { keepEmbedded: true });
            rop4Boot.applyStoredCommon(rop4StorageOf());
            rop4Boot.applyStoredCash(rop4StorageOf()); // FS_LoadCashData @0x8fdc8
            rop4Boot.applyStoredCostume(rop4StorageOf()); // FS_LoadCostumeData @0x8fdd0
            rop4Boot.session.startPlayTime4();
            rop4Boot.insertBonusItemInInventory(rop4StorageOf()); // NL_UseSlot @0xba104
          } catch (error) {
            rop4PublishSave('rop4SaveError', String(error?.message ?? error).slice(0, 300));
          }
          rop4Boot.syncSceneFromVm();
          rop4PublishSave('rop4SaveLoadedSlot', String(restoreSlot));
          // The import re-runs the saved map's entry flow, so the session
          // parks mid-entry (here: the entry showTitle, a frame-clock wait
          // the timed loop below walks frame by frame [P4-C27]). Replay it
          // through the boot's OWN drain policy — the exact code path a fresh
          // boot uses — so Continue settles exactly where a fresh entry settles.
          // Deterministic replay on restored banks answers the same way;
          // a host-gated park or wall survives honestly and is published.
          const redrain = rop4Boot.runToIdle(rop4LiveDrain);
          rop4Boot.syncSceneFromVm();
          let drift = 'drift: none';
          try {
            drift = rop4Boot.driftLine(stored, rop4Boot.checkpoint());
          } catch { drift = 'drift: unknown'; }
          rop4PublishSave('rop4SaveLoaded', `full:${rop4Boot.session.mapId}`);
          rop4PublishSave('rop4Drift', drift);
          rop4PublishSave('rop4SaveError', null);
          const snap = rop4Boot.session.snapshot();
          drain = {
            ...drain,
            sceneId: rop4Boot.currentSceneId,
            mapId: rop4Boot.session.mapId,
            wait: snap.wait ?? null,
            wall: redrain.wall ?? (snap.error ? String(snap.error?.message ?? snap.error).slice(0, 300) : null),
            parked: redrain.parked ?? null,
            dialogue: redrain.dialogue ?? null,
            select: redrain.select ?? null,
            transitions: rop4Boot.session.effects
              .filter((e) => e?.type === 'transition')
              .map((e) => ({ targetMapId: e.targetMapId, via: e.via })),
          };
        }
        // [rop4-parity-room] the opening's frame-clock waits (the entry fades / delays / tone ramps) run in REAL TIME like every
        // other script (one TickEvent per applied FPS period, @0x9678c / @0x8a924), painting as they go; the room phase opens at the first
        // player-owned park. The old synchronous drain ate the whole intro before the first paint.
        const rop4OpeningTimed = () => {
          const w = rop4Boot.session.wait;
          return isTimedWait4(w) || ((w === null || w === undefined) && (rop4Boot.session.funcQueue?.length ?? 0) > 0);
        };
        installRoP4SurfacePointers();
        if (rop4OpeningTimed()) {
          drainRoP4Audio();
          let last = rop4EffectiveClockMs();
          for (let guard = 0; guard < 60000 && rop4OpeningTimed(); guard += 1) {
            await new Promise((r) => setTimeout(r, 12));
            if (!gate.isCurrent(token)) return;
            const now = rop4EffectiveClockMs();
            const period = rop4PumpPeriodNow();
            const due = Math.min(4, Math.floor((now - last) / period));
            if (due < 1) continue;
            last += due * period;
            for (let i = 0; i < due && rop4OpeningTimed(); i += 1) {
              rop4Boot.session.tick(now);
              drainRoP4Audio();
            }
            rop4Boot.syncSceneFromVm();
            try { await rop4PaintFrame({ caption: null }); } catch { /* the opening paint never blocks the intro */ }
          }
          const redrain = rop4Boot.runToIdle(rop4LiveDrain);
          rop4Boot.syncSceneFromVm();
          drain = {
            ...drain,
            idle: redrain.idle,
            sceneId: rop4Boot.currentSceneId,
            mapId: rop4Boot.session.mapId,
            wait: rop4Boot.session.snapshot().wait ?? null,
            wall: redrain.wall ?? drain.wall ?? null,
            parked: redrain.parked ?? null,
            dialogue: redrain.dialogue ?? null,
            select: redrain.select ?? null,
            transitions: rop4Boot.session.effects
              .filter((e) => e?.type === 'transition')
              .map((e) => ({ targetMapId: e.targetMapId, via: e.via })),
          };
        }
        let frame = null;
        let sceneError = null;
        try {
          frame = await rop4PaintFrame({ caption: drain.dialogue?.caption ?? null });
        } catch (error) {
          sceneError = String(error?.message ?? error);
        }
        if (!gate.isCurrent(token)) return;
        if (sceneError) {
          canvas.dataset.rop4SceneError = sceneError.slice(0, 300);
          notify('검은방 4 — 장면 화상을 그릴 수 없습니다.');
          paint(`신규 게임 → 장면 ${drain.sceneId} — 화상 미탑재 (${sceneError.slice(0, 80)})`, []);
          return;
        }
        delete canvas.dataset.rop4SceneError;
        canvas.dataset.rop4Phase = 'game';
        publishRoP4Drain(drain, frame);
        // Pack-4 audio (RoP4 job only): play the funnel/entry audio —
        // scene 163 F0 opens with stop then play 6 plus the op109 tail.
        drainRoP4Audio();
        // Per-session stepped cursor (cursor-build.md §4): created AFTER
        // the room bank syncs and the first frame paints — frame = LIVE
        // canvas halves, bg = the staged room dims (roomDims(), never
        // baked). The pointerdown/pointermove/pointerup/pointercancel split
        // feeds the three native Touch_Proc arms; pointercancel drops
        // outside the full frame (@0x94eec/@0x95020).
        try {
          rop4Cursor = makeCursor4({ frame: rop4CursorFrameLive(), bg: rop4Boot.roomDims(), world: rop4CursorWorld() });
          rop4Boot.session.cursorSession4 = rop4Cursor; // the scripted cursor ops (9..12) move THIS cursor
          rop4CursorSceneId = rop4Boot.currentSceneId;
          rop4CursorFxSeen = rop4Boot.session.effects.length;
          rop4WorldGesture = false;
        } catch (error) {
          rop4Cursor = null; // non-integer live halves: the world tap stays closed (honest, never a baked frame)
          canvas.dataset.rop4CursorError = String(error?.message ?? error).slice(0, 300);
        }
        const origin = restore === true ? '이어하기' : '신규 게임';
        // The host-owned 저장 control. The original has no such widget: it stands in for completing the side-bar quick-save ring,
        // so it opens the SAME QuickSave mode 0 (UI_OnSpriteEndFrame(16, 2) @0x97088-@0x970b8: [_cVar+0x10] := 0, ChangeFrame(2,
        // 0xd)) for the NOW-PLAY slot: the save counter, the busy / done popup and the whole FS_SaveDataType(0) cascade (first-save
        // marker, DGame + Item, K, Common, Costume), refused with 0x15 and no write while op36's save lock is set (QuickSave::Init
        // @0xc60c4-@0xc60f4). Like the ring it acts only in GameFrame state 3 (rop4ShellSaveRefusal: the refusal is published,
        // never a silent no-op); a press while the popup is up is ignored (the QuickSave frame owns the screen).
        const onRoP4Save = () => {
          if (!gate.isCurrent(token) || !rop4Boot) return;
          if (rop4QuickSave !== null) return;
          const refusal = rop4ShellSaveRefusal();
          const started = refusal === null && rop4DoSaveSlot(rop4PlaySlot, {
            mode: 0,
            onPerformed: (ok) => notify(ok ? '검은방 4 — 저장했습니다.' : '검은방 4 — 저장할 수 없습니다.'),
          });
          if (!started) {
            rop4PublishSave('rop4SaveError', refusal ?? 'shell save refused: no pack-4 save storage');
            notify('검은방 4 — 저장할 수 없습니다.');
          } else if (rop4QuickSaveRefused(0, rop4Boot.session.game?.menuByte4 ?? 0)) {
            notify('검은방 4 — 저장할 수 없습니다.'); // the 0x15 popup (QuickSave::Init @0xc60f4 -> @0xc61e8)
          }
        };
        paint(`${origin} → 장면 ${drain.sceneId} (방 ${drain.mapId}, ${frame.calls} calls)`, [
          { label: '저장', onClick: onRoP4Save },
        ]);
        // [U-B05-1] warm the QuickSave frame's sprite def (df2136_0): rop4QuickSaveBegin's await then settles in a microtask of the
        // ring's own HUD tick, so the QuickSave frame is up in the same task as its ChangeFrame(2, 13) and no lift falls in between
        void rop4QuickSaveFrames();
      } catch (error) {
        if (!gate.isCurrent(token)) return;
        canvas.dataset.rop4SceneError = String(error?.message ?? error).slice(0, 300);
        notify('검은방 4 — 장면 부트 실패.');
        paint(`신규 게임 → 장면 ${funnel.scene} (${funnel.chunk}) — 부트 실패`, []);
      }
    };
    // [p4-H3] `save-slot-trio-transport-orphaned`: the picker is PER-SLOT.
    // `rop4SlotKey`/`peekRoP4Slot`/`loadRoP4Slot` model the native trio
    // (`SelSaveSlotFrame::isSaveAbleSlot @0xc84d8`: slots 0..2 real, >2
    // rejected `@0xc84f4`); every slot now continues its OWN stored run and
    // the system-menu Save row's picker writes the slot it showed.
    const rop4SlotHasSave = (slot) => {
      const storage = rop4StorageOf();
      if (!storage) return false;
      try { return hasRoP4SlotSave(storage, { slot }); } catch { return false; }
    };
    // ---- pack-4 OPTIONS screen (options job): native `Option` frame (2,27)
    // (15_OPTION, ctor @0xbff30), opened by title row 2 (`@0xac150
    // ChangeFrame(2,27)`) and in-game menu case 1 (`@0x97204`). The byte row
    // persists through the boot.js adapter (`getOptions/setOptions/
    // saveOptionsProfile`) when a scene boot is live, else directly through
    // the profile lane (`loadRoP4Profile/saveRoP4Profile`, `roomofprey4.
    // profile`) — the native option file lane (`FS_SaveOptionData @0x8e398`),
    // never the run checkpoint. Taps run the ui-module arm model (selector =
    // byte index into `FS_Option_Setting @0x8cc94`; selector 0 is the proven
    // DEAD level byte — no volume path is invented).
    let rop4OptionsBytes = null;
    const rop4OptionsRead = () => {
      if (rop4OptionsBytes) return [...rop4OptionsBytes];
      if (rop4ResidentBoot()) {
        rop4OptionsBytes = rop4ResidentBoot().getOptions();
        return [...rop4OptionsBytes];
      }
      const storage = rop4StorageOf();
      if (!storage) {
        rop4OptionsBytes = [...ROP4_OPTION_DEFAULTS];
        return [...rop4OptionsBytes];
      }
      try {
        const prof = loadRoP4Profile(storage);
        rop4OptionsBytes = Array.isArray(prof?.options) && prof.options.length === 11
          ? [...prof.options] : [...ROP4_OPTION_DEFAULTS];
      } catch {
        rop4OptionsBytes = [...ROP4_OPTION_DEFAULTS];
      }
      return [...rop4OptionsBytes];
    };
    const rop4OptionsWrite = (next) => {
      rop4OptionsBytes = [...next];
      try {
        if (rop4Boot) {
          rop4Boot.setOptions(rop4OptionsBytes);
          rop4Boot.saveOptionsProfile(rop4StorageOf());
          return;
        }
        // the resident GameData of the title (menu boot / the game that quit to the title) keeps its option row current: its saveProfile
        // (FS_SaveCommonDGameData) writes that row next to the Common record; the lane below persists the record itself
        rop4ResidentBoot()?.setOptions(rop4OptionsBytes);
        const storage = rop4StorageOf();
        if (!storage) return;
        let endings = new Array(11).fill(0);
        try {
          const prof = loadRoP4Profile(storage);
          if (Array.isArray(prof?.endings) && prof.endings.length === 11) endings = [...prof.endings];
        } catch {
          /* fresh device: the native missing-file default bank */
        }
        saveRoP4Profile(storage, { endings, options: [...rop4OptionsBytes] });
      } catch (error) {
        rop4PublishSave('rop4OptionsError', String(error?.message ?? error).slice(0, 300));
      }
    };
    // ---- pack-4 FRONT END (title / main menu / game start / slot picker / options / help / save slots) ----
    // The shipped GameImpl frame manager running the ported native frames (src/ui/rop4/frames/*, replayed frame by
    // frame against the ARM code by tests/rop4-parity-ui-*.test.js) over the 400x240 canvas: the screens are PAINTED
    // by the native draw lists, not DOM buttons (the buttons left in the shell are the transparent accessibility /
    // automation mirror of the native collision rectangles, src/ui/rop4/frontmount.js). Server-linked pages stay
    // on the frame stack and receive local replies through the native result boundary.
    let rop4FrontPending = { mode: 0, slot: 0 };
    let rop4FrontTapped = false;
    // the baked MX bitmap font (EFont::LoadFont @0x7dbc4) is installed by the scene boot; the front end needs it first
    if (!getNativeMxFont()) {
      const fontMxJson = await fetchJson('font-mx.json').catch(() => null);
      if (fontMxJson) setNativeMxFont(createMxFont(fontMxJson));
    }
    const rop4FrontFont = getNativeMxFont();
    const rop4FrontDevice = createRoP4Device({
      storage: rop4StorageOf() ?? { getItem: () => null, setItem() {}, removeItem() {} },
      content,
      encode: createCp949Encoder(rop4FrontFont),
      // the DGame header the slot rows read: the room row of the saved map's scene (CSV 9)
      headerOfMap: (mapId) => {
        const row = (content.rooms ?? []).findIndex((r) => r?.sceneIdx === mapId);
        return { room: row < 0 ? 0 : row, level: 0 };
      },
      onLoadDataType: (mode, slot) => { rop4FrontPending = { mode, slot }; },
      residentGame: () => rop4ResidentBoot()?.session?.game ?? null,
      // C22: native GameData remains resident at the title and inside a playing session.
      buyBits: (n) => { const g = rop4ResidentBoot()?.session?.game ?? null; return g && isSaveAbleSlot4(g, n + 1) ? 1 : 0; },
    });
    // the collection / notebook frames (CharMenu, ProfileBase, CollectDetail, Keyword, ColEnd, Mission, Timeline, MiniMap, costume pages) run
    // in the same frame host; their device seams read and write the front-end device's Common lanes (src/ui/rop4/collect-device.js)
    const rop4CollectServices = createCollectServices({
      device: rop4FrontDevice,
      content,
      resident: rop4ResidentBoot, // the Common lanes, in-game banks, equip / unlock / cash bytes of the running (or last) game
      storage: rop4StorageOf,
      // cGVar+4 is the scene-header entry; RunEpBuyEvent @0x88f3c publishes the selected part into cGVar+6.
      room: () => {
        const entry = rop4Boot?.scenario?.byScene?.get(rop4Boot.currentSceneId)?.header?.entry;
        return rop4Boot && Number.isInteger(entry) ? { room: entry << 24 >> 24, flagB: rop4Boot.session.epBuyPart4 ?? 0 } : null;
      },
    });
    const rop4OfflineService = createRoP4OfflineService({ storage: rop4StorageOf(), policy: rop4PatchPolicy });
    rop4CollectServices.storage = rop4StorageOf;
    rop4CollectServices.offlineService = rop4OfflineService;
    rop4CollectServices.patchPolicy = rop4PatchPolicy;
    rop4CollectServices.pages = createPageHooks({
      fetchJson: path => fetchJson(String(path).replace(/^assets4\//, '')),
      root: 'assets4', font: rop4FrontFont, now: rop4EffectiveClockMs, content, patchPolicy: rop4PatchPolicy,
      storage: rop4StorageOf(), getGameData: () => rop4ResidentBoot()?.session?.game ?? null,
      recordMiniGame: record => rop4OfflineService.records.record('mini', record),
      openUrl: (url, kind) => {
        canvas.dataset.rop4ContactLink = kind;
        return window.open(url, '_blank', 'noopener,noreferrer');
      },
    });
    rop4CollectServices.loadDataFile = () => rop4FrontDevice.fs.loadCashData();
    // the title-time resident GameData: the collection / costume pages of the main menu read it before any game was started
    const rop4MenuBootEnsure = () => {
      if (rop4MenuBoot) return Promise.resolve(rop4MenuBoot);
      if (rop4MenuBootPromise === null) {
        rop4MenuBootPromise = createRoP4Boot({ fetchJson, base: siteBaseFromUrl(typeof location !== 'undefined' ? location.href : '/'), vibrate: rop4Vibrate, patchPolicy: rop4PatchPolicy, setStatus() {} }).then((b) => {
          rop4MenuBoot = b;
          rop4FrontDevice.fs.loadCashData();
          return b;
        }).catch(() => {
          rop4MenuBootPromise = null;
          return null;
        });
      }
      return rop4MenuBootPromise;
    };
    void rop4MenuBootEnsure();
    const rop4FrontSound = async (req) => {
      try {
        const host = await rop4UiAudioHostGet();
        const o = rop4OptionsRead();
        host?.setOptionBytes?.({ bgm: o[1] & 0xff, sfx: o[2] & 0xff });
        if (req.kind === 'PlaySound') {
          const bg = req.id - 0x63c;
          if (bg >= 0 && bg <= 0x15) {
            // SoundMgr::PlaySound @0xc9574: the BGM namespace (ids 0x63c..0x651; 0x652..0x692 are effects); the option gate already ran in the frame host
            const [d] = host ? host.consumeEffects([{ type: 'bgm', bgmId: bg }]) : [];
            if (d) { rop4AudioPlayer.playBgm(d); rop4PublishAudio('rop4AudioBgm', d.action === 'play' ? `play:${d.bgmId}` : String(d.action)); }
          } else {
            await rop4UiSfx(req.id, 'frontend');
          }
        } else if (req.kind === 'StopSound') {
          rop4AudioPlayer.stopAll();
          rop4PublishAudio('rop4AudioBgm', 'stop');
        } else if (req.kind === 'SM_Pause') {
          rop4AudioPlayer.suspend();
        } else if (req.kind === 'SM_Resume') {
          rop4AudioPlayer.resume({ bgm: (o[1] & 0xff) !== 0, sfx: (o[2] & 0xff) !== 0 });
        } else if (req.kind === 'PlayGameBgMusic') {
          // GameFrame::PlayGameBgMusic @0x945ec: replay [EventMgr+7] + 0x63c
          const [d] = (rop4Boot?.audioHost ?? host)?.consumeEffects([{ type: 'bgm', mode: 'lastRequested' }]) ?? [];
          if (d?.action === 'play') { rop4AudioPlayer.playBgm(d); rop4PublishAudio('rop4AudioBgm', `play:${d.bgmId}`); }
        }
      } catch { /* the front-end sound is best-effort */ }
    };
    /** QuickSave mode 4 (the costume page's state save) over the front end: the shipped state machine (quicksave.js) writes the equip bank of
     *  the resident GameData and its QuickQuit hands the screen back to the costume page (ReturnFrame). */
    let rop4CostumeQuickSaveBusy = false;
    const rop4CostumeQuickSave = async () => {
      if (rop4CostumeQuickSaveBusy || !gate.isCurrent(token)) return;
      rop4CostumeQuickSaveBusy = true;
      frontMount.suspend();
      const perform = () => {
        // ProcessSave mode 4 -> FS_SaveDataType(6) @0x8f068: FS_SaveCostumeData @0x8e0c0, then (cGVar[0xa] == 0, the menu) FS_SaveCommonDGameData
        // @0x8e26c - the Common mission bank carries mission 6 that CPL_ChangeCostume set
        try {
          const b = rop4ResidentBoot();
          const ok = b?.saveCostume(rop4StorageOf());
          if (!rop4Boot) b?.saveProfile(rop4StorageOf());
          canvas.dataset.rop4CostumeSaved = ok ? '1' : '0';
        } catch { canvas.dataset.rop4CostumeSaved = '0'; }
      };
      try {
        if (rop4Boot) { // a running game: the room's popup lane owns the frame like the slot save
          canvas.dataset.rop4Phase = 'game';
          const onQuit = async () => {
            rop4CostumeQuickSaveBusy = false;
            if (gate.isCurrent(token)) await frontMount.resume();
          };
          await rop4QuickSaveBegin({ mode: 4, perform, onQuit });
          if (!rop4QuickSave || rop4QuickSave.onQuit !== onQuit) {
            rop4CostumeQuickSaveBusy = false;
            if (gate.isCurrent(token) && !rop4QuickSave) await frontMount.resume();
          }
          return;
        }
        const frames = await rop4QuickSaveFrames();
        if (!gate.isCurrent(token)) {
          rop4CostumeQuickSaveBusy = false;
          return;
        }
        let optAnim = true;
        try { optAnim = rop4OptionsRead()[10] === 1; } catch { /* default option byte 1 */ }
        const machine = createRoP4QuickSave({ mode: 4, optAnim, maxFrames: frames, perform });
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          rop4CostumeQuickSaveBusy = false;
          clearInterval(timer);
          canvas.removeEventListener('pointerup', onUp);
          document.removeEventListener('keyup', onKey);
          delete canvas.dataset.rop4QuickSave;
          if (gate.isCurrent(token)) void frontMount.resume();
        };
        const onUp = () => { if (machine.touchRelease().quit) finish(); };
        const onKey = (e) => { if (['Enter', ' ', 'Escape', 'Backspace'].includes(e.key) && machine.keyRelease().quit) finish(); };
        canvas.dataset.rop4QuickSave = '4:open';
        canvas.addEventListener('pointerup', onUp);
        document.addEventListener('keyup', onKey);
        const timer = setInterval(() => {
          if (!gate.isCurrent(token)) { finish(); return; }
          if (rop4AppHidden) return;
          const m = machine.step();
          canvas.dataset.rop4QuickSave = `4:state${m.state}:mot${m.mot}:f${m.anim}:t${m.counter}:msg${m.msgId}`;
          if (m.quit) finish();
        }, rop4PumpPeriodNow());
      } catch (err) {
        rop4CostumeQuickSaveBusy = false;
        if (gate.isCurrent(token)) void frontMount.resume();
        throw err;
      }
    };
    const frontMount = createFrontMount({
      canvas, shell, fetchJson: (path) => fetchJson(String(path).replace(/^assets4\//, '')), font: rop4FrontFont,
      gesture: rop4Gesture,
      services: rop4CollectServices,
      gf: rop4HudGf,
      inv: rop4InvSeam,
      hooks: {
        isCurrent: () => gate.isCurrent(token),
        inputLive: rop4InputLive,
        sound: (req) => { void rop4FrontSound(req); },
        vibrate: rop4Vibrate,
        optionsRead: () => rop4OptionsRead(),
        optionsWrite: (bytes) => rop4OptionsWrite(bytes),
        periodChanged: () => rop4PumpRetime(),
        // MenuFrame quit popup "yes" (MC_knlExit @0xdb978 -> AndroidService::exitApp): return to the pack selector
        exit: () => {
          canvas.dataset.rop4Exit = '1';
          frontMount.stop();
          try { rop4AudioPlayer.stopAll(); } catch { /* expected: audio stop is best-effort during exit */ }
          if (rop4HudTimer !== null) {
            clearInterval(rop4HudTimer);
            rop4HudTimer = null;
          }
          if (rop4SurfaceTimer != null) {
            clearInterval(rop4SurfaceTimer);
            rop4SurfaceTimer = null;
          }
          navigateToPackSelector();
        },
        external: (id) => {
          canvas.dataset.rop4FrontExternal = String(id);
          if (id === ROP4_FRAME.GAME && frontMount.fe.host.cGVar.f0f) {
            // CollectDetail comp 13 of an ending (@0x54308-0x5431c: cGVar[2] = the ending's scene, cGVar[0xf] = 1, ChangeFrame(2, 2)): the
            // GameFrame over the collection replays scene [cGVar+2] with the context byte raised (boot.drainScene); it hands the screen back
            // with the ReturnFrame when the script ends (TickEvent @0x8948c, rop4PreviewCheck)
            const scene = frontMount.fe.host.cGVar.f2 & 0xffff;
            canvas.dataset.rop4FrontEndingPreview = String(scene);
            frontMount.suspend();
            canvas.dataset.rop4Phase = 'game';
            void showFunnel({ preview: scene });
            return;
          }
          if (id === ROP4_FRAME.GAME) {
            // GameImpl frame 2 = GameFrame: NewLoad's FS_LoadDataType(mode, slot) picked the slot (mode 1 = continue)
            const { mode, slot } = rop4FrontPending;
            const present = [0, 1, 2].map((n) => rop4SlotHasSave(n));
            rop4EnterMode = mode === 1 ? 'load' : 'new';
            rop4PlaySlot = slot; // FS_LoadDataType(mode, slot): `strb slot,[fs] @0x8fd5c/@0x8fd7c/@0x8fde0`
            rop4NoSlotExists = !present.some(Boolean); // NewLoad::onReleasedComponent @0xb9f7c-@0xb9fb0
            try { flow.newLoadSlot(slot, { occupied: mode === 1 && present[slot] }); } catch { /* shell record only */ }
            frontMount.suspend();
            canvas.dataset.rop4Phase = 'game';
            void showFunnel({ restore: mode === 1 ? slot : false });
            return;
          }
          if (id === ROP4_FRAME.QUICK_SAVE && frontMount.fe.host.cVar.f10 === 4) {
            // CostumePageList::CPL_ChangeCostume @0x5d2a4: cVar[0x10] = 4, ChangeFrame(2, 0xd): the costume state save (QuickSave mode 4:
            // ProcessSave FS_SaveDataType(6) -> FS_SaveCostumeData @0x8e0c0), QuickQuit @0xc5a28 = ChangeFrame(3, 0x11)
            void rop4CostumeQuickSave();
            return;
          }
          if (id === ROP4_FRAME.QUICK_SAVE && rop4Boot) {
            // SelSaveSlotFrame::DoSaveSlot @0xc8160: cVar[0x11] = slot, cVar[0x10] = 1, ChangeFrame(2, 13): the QuickSave popup
            // (mode 1) saves the slot, its quit is the ReturnFrame onto the picker
            const slot = frontMount.fe.host.cVar.slot;
            frontMount.suspend();
            canvas.dataset.rop4Phase = 'game';
            if (frontMount.fe.host.cVar.f10 === 0) {
              // GameFrame::UI_OnSpriteEndFrame @0x970b0 (the quick-save ring of the side bar, held 25 frames): cVar[0x10] = 0 =
              // QuickSave mode 0 = the PLAYING slot; its quit is the ReturnFrame onto the GameFrame
              rop4DoSaveSlot(rop4PlaySlot, { mode: 0, onQuit: async () => { await frontMount.resume(); } });
              return;
            }
            rop4DoSaveSlot(slot, {
              onQuit: async () => { canvas.dataset.rop4Phase = 'saveslot'; await frontMount.resume(); },
            });
            return;
          }
          // frames of other owners / retired services: hand control straight back (ReturnFrame)
          void frontMount.resume();
        },
        gameReturn: rop4HudReturn,
        episodeBuyReturn: () => {
          canvas.dataset.rop4Phase = 'game';
          void rop4SurfaceTail();
        },
        onFrame: (name) => {
          if (!gate.isCurrent(token)) return;
          canvas.dataset.rop4FrontFrame = name ?? ''; // the class of the frame the frame manager runs (CharMenu, Keyword, ColEnd, ...)
          if (name === 'MenuFrame' && canvas.dataset.rop4Phase === 'game') { // the system menu's Title row: ChangeFrame(1, 0) @0x97244
            rop4QuitToTitle('system-menu:title @0x97244', { menuUp: true });
          }
          const phase = FRONT_PHASE[name];
          if (phase !== undefined && name !== 'ExternalFrame') canvas.dataset.rop4Phase = phase;
          if (name === 'MenuFrame' && !rop4FrontTapped) {
            rop4FrontTapped = true;
            try { flow.tapTitle(); } catch { /* shell record only */ }
            canvas.dataset.rop4State = 'menu';
            notify('타이틀 — 검은방 4 메뉴');
          }
        },
        error: (error) => { canvas.dataset.rop4FrontError = String(error?.message ?? error).slice(0, 300); },
      },
    });
    shell._rop4Front = frontMount;
    rop4Frontend = frontMount;
    rop4HostBoundary = bindRoP4HostBoundary(bindPackHostInput, rop4Gesture, rop4InputLive, rop4CanvasPx, sessionAbort?.signal, (entry, event) => {
      if (frontMount.active) frontMount.deliverTouchUp(entry);
      else void onRoP4CanvasRelease(event, entry);
    });
    // the main menu again (hub / gallery close, quit to title): ReturnFrame when a page-owned screen sits on the menu,
    // else a fresh MenuFrame (ChangeFrame(1, 0) of the system menu's title row)
    const showMenu = () => {
      if (!gate.isCurrent(token)) return;
      const top = frontMount.fe?.frame;
      if (top && top.constructor.name === 'ExternalFrame' && top.prev) void frontMount.resume();
      else void frontMount.show(ROP4_FRAME.MENU);
    };
    canvas.dataset.rop4Phase = 'splash';
    void frontMount.show(ROP4_FRAME.TITLE);

    // Publish the connected adapters on the pack-4-owned shell handle
    // (headless oracle + debugging; the VM/session stays host-driven).
    // Tap/key classification (touchPhase4/classifyKey4) + evtIdx
    // resolution (resolveEvtIdx) ride inside rop4TapAt = tapAction4.
    canvas.dataset.rop4Textbanks = Array.isArray(textbanks?.banks) ? String(textbanks.banks.length) : '0';
    shell._rop4Host = Object.freeze({
      renderRoom: rop4RenderRoom,
      layoutDialogue: rop4LayoutDialogue,
      layoutSelect: rop4LayoutSelect,
      tapAt: rop4TapAt,
      keyKind: rop4KeyKind,
      touchPhase: rop4TouchPhase,
      resolveEvt: rop4ResolveEvt,
      launchForOp34: rop4LaunchForOp34, feedVerdict: rop4FeedVerdict, projectTouchPoint: projectRoP4TouchPoint,
      beginEnding: rop4BeginEnding,
      dispatchLog: rop4DispatchLog,
      deathEnding: isDeathEnding,
      galleryEnding: isGalleryEnding,
      creditsPairedId: ROP4_CREDITS_PAIRED_ID,
      // Options row seams: the persisted 11-byte option record (the Option frame writes it through FS_SaveOptionData).
      optionsRead: rop4OptionsRead,
      optionsWrite: rop4OptionsWrite,
      // Cursor read-out seam (host integration): the stepped cursor's cells
      // (headless oracle + debugging; null before the first room paints).
      cursor: () => (rop4Cursor
        ? Object.freeze({
          x: rop4Cursor.cursor.x, y: rop4Cursor.cursor.y,
          latched: rop4Cursor.latched,
          frame: { ...rop4Cursor.frame }, bg: { ...rop4Cursor.bg },
          // screen = world + (viewX - curX, viewY - curY) (DrawMap offX/offY)
          offset: (() => {
            const cam = rop4Boot?.session?.game?.cameraFx4;
            return cam ? { x: cam.viewX - cam.curX, y: cam.viewY - cam.curY } : { x: 0, y: 0 };
          })(),
        })
        : null),
      // [p4-H4] Surface seams (headless oracle + the audit test): read the
      // mounted surfaces and feed them through the SAME internal paths the
      // canvas branches use — never a second verdict path.
      surfaces: () => Object.freeze({
        mini: rop4Mini ? Object.freeze({ gameIdx: rop4Mini.mg.idx, bytes: Array.from(rop4Mini.mg.m.b) }) : null,
        qte: rop4Event?.presenter.qte?.active ? Object.freeze({ bytes: Array.from(rop4Event.presenter.qte.obj.m.b) }) : null,
        battle: rop4Event?.presenter.battle?.active
          ? Object.freeze({ busy: rop4Event.presenter.battle.busy, timer: rop4Event.presenter.battle.bt.m.s8(0x31b), op: rop4Event.presenter.em.op })
          : null,
        endingPrompt: canvas.dataset.rop4EndingPrompt ?? null,
        // [P4-C29] the event sprites the page drew last: { layer 'room' | 'event', draws [{ slot, sprite, def, action, frame, pos, x, y }],
        // ops, missing, unpainted, painted, ... } or null (tests/rop4-evtspr-host.test.js)
        evtSpr: rop4EvtSprLast,
        // [P4-C12/C13] the choice box of the event frame: EvtPopup state +0x1c (0 opening, 1 waiting, 2 answered, 3 closing), cursor +0
        // (-1 = nothing highlighted), the bar count, and each bar's collision rectangle (UICore, the component SetSelectSelMot @0x7f8b8 drives)
        select: rop4Event?.kind === 'select' && rop4Event.presenter.em?.select ? (() => {
          const em = rop4Event.presenter.em;
          const sel = em.select;
          const comp = selComponent(sel.op, sel.variant);
          const bars = [];
          for (let j = 0; j < sel.max; j += 1) {
            try { bars.push(Object.freeze({ ...em.frame.ui.collisionRect(comp, j) })); } catch { bars.push(null); }
          }
          // [P4-C14] the box's clock (EventMgr STimer: +0x734 limit, +0x73c run ms, +0x740 paused, +0x741 variant; DrawSTimer @0x85a3c),
          // null for an untimed box (DrawSelect @0x85f90-@0x85f98)
          const timer = sel.secs16 > 0
            ? Object.freeze({ limit: sel.limit >>> 0, acc: sel.acc >>> 0, paused: sel.paused, variant: sel.variant })
            : null;
          return Object.freeze({ op: sel.op, state: sel.state, cur: sel.cur, max: sel.max, bars: Object.freeze(bars), timer });
        })() : null,
        // [P4-C30] the event frame (headless oracle + tests/rop4-cutin-host.test.js): its kind, the EventMgr cells it holds, its view and
        // the fills / regions of the last frame it drew
        event: rop4Event !== null && rop4Event.presenter.em ? (() => {
          const em = rop4Event.presenter.em;
          return Object.freeze({
            kind: rop4Event.kind, released: rop4Event.released, op: em.op, lock: em.tb.lock, flag: em.f358, image: em.closeImg?.rec ?? null,
            view: Object.freeze({ ...em.view }),
            ops: Object.freeze(rop4Event.presenter.ops.filter((o) => o.op === 'fillA' || o.op === 'region').map((o) => Object.freeze({
              op: o.op, rec: o.rec ?? null, x: o.x, y: o.y, w: o.w, h: o.h, anchor: o.anchor ?? null, argb: o.argb ?? null,
            }))),
          });
        })() : null,
      }),
      // One native touch through the SAME pointer path the canvas uses (press, a frame, release, a frame); a verdict
      // the object reaches is committed by the pump step (rop4MiniStep).
      miniTap: async (x, y) => {
        if (!rop4Mini || !rop4Mini.ready) return { handled: false, reason: 'unmounted' };
        rop4MiniPointer('press', x, y);
        rop4MiniStep();
        if (!rop4Mini) return { handled: true, committed: true };
        rop4MiniPointer('release', x, y);
        rop4MiniStep();
        await new Promise((r) => setTimeout(r, 0));
        return { handled: true, committed: rop4Mini === null };
      },
      miniPump: async (n = 1) => {
        for (let i = 0; i < n && rop4Mini; i += 1) rop4MiniStep();
        await new Promise((r) => setTimeout(r, 0));
        return rop4Mini ? { gameIdx: rop4Mini.mg.idx } : null;
      },
      // The H1/timer4 contract, host-side shape: the scenario clock's
      // expiry arms call FinishMiniGame(false) on the PARKED session
      // (@0x928d4/@0x92924 — d9 dispatch, no Result latch needed), and the
      // mounted surface commits that latched transition through
      // resolveMinigame(false) exactly once. [P4-C05] The pump's own expiry
      // frame never comes here: tickTimer4 -> forceLosePendingMinigame drops
      // the park itself, and rop4SurfaceTick only unmounts the freed object
      // and publishes the VM's verdict.
      miniLoseToClock: async () => {
        if (!rop4Mini) return null;
        const vm = rop4Boot.session;
        let out = null;
        if (vm.wait === 'minigame' && vm.minigame && vm.minigame.dispatches.length === 0) {
          out = vm.minigame.finish(false);
        } else if (rop4Mini.vmSession.dispatches.length > 0) {
          out = rop4Mini.vmSession.dispatches[0];
        }
        if (!out) return null;
        const verdict = rop4MiniCommit(out);
        await rop4SurfaceTail();
        return { out, verdict };
      },
      // One native touch / frames on the event frame (the QTE rides it): press + release at (x, y), `n` pump frames.
      qteTap: async (x, y) => {
        if (rop4Event === null) return { accepted: false, reason: 'unmounted' };
        rop4Event.presenter.pointer('press', x, y);
        rop4EventStep();
        rop4Event?.presenter.pointer('release', x, y);
        rop4EventStep();
        await new Promise((r) => setTimeout(r, 0));
        return { accepted: true, active: Boolean(rop4Event?.presenter.qte?.active) };
      },
      qtePump: async (n = 1) => {
        for (let i = 0; i < n; i += 1) rop4EventStep();
        await new Promise((r) => setTimeout(r, 0));
        const o = rop4Event?.presenter.qte?.obj ?? null;
        return o ? { phase: o.m.s8(0x5d), kind: o.m.s8(0x54), key: o.m.s8(0x5a), win: o.m.u8(0x6e) } : null;
      },
      battlePump: async (n = 1) => {
        for (let i = 0; i < n; i += 1) rop4EventStep();
        await new Promise((r) => setTimeout(r, 0));
        const b = rop4Event?.presenter.battle ?? null;
        return { active: Boolean(b?.active), busy: b ? b.busy : null, wait: rop4Boot.session.wait };
      },
      battleTap: (x, y) => rop4EventPointer('release', x, y),
      endingTap: async (x, y) => {
        const cont = rop4EndingDismissTap(x, y);
        await rop4SurfaceTail();
        return cont;
      },
      // [rop4-parity-saves] QuickSave frame (2,13) seams (headless oracle + the parity tests): step the
      // machine through the SAME frame path the pump uses (`QuickSave::Process` + `PostRender`).
      quickSavePump: async (n = 1) => {
        for (let i = 0; i < n; i += 1) rop4QuickSaveFrame();
        await new Promise((r) => setTimeout(r, 0));
        return rop4QuickSave ? rop4QuickSave.machine.snapshot() : null;
      },
      quickSaveOpen: () => (rop4QuickSave ? { mode: rop4QuickSave.mode, ...rop4QuickSave.machine.snapshot() } : null),
      syncSurfaces: (drain) => { rop4SyncSurfaces(drain ?? null); return canvas.dataset.rop4EndingStore ?? null; },
      // [p4-H5] Clock and pump host-unit seams
      clock: () => rop4EffectiveClockMs(),
      setClockSource: (fn) => { rop4ClockSource = fn; },
      surfaceTick: (frames = 1) => rop4SurfaceTick(frames),
      surfaceActive: () => rop4SurfaceActive(),
      onHide: () => rop4OnAppHide(),
      onShow: () => rop4OnAppShow(),
      dispose: () => {
        if (rop4SurfaceTimer != null) { clearInterval(rop4SurfaceTimer); rop4SurfaceTimer = null; }
        if (rop4HudTimer !== null) { clearInterval(rop4HudTimer); rop4HudTimer = null; }
        try { sessionAbort?.abort(); } catch { /* expected: abort is best-effort */ }
        try { rop4HostBoundary?.dispose?.(); } catch { /* expected: boundary dispose is best-effort */ }
        try { rop4AudioPlayer.stopAll(); } catch { /* expected: audio stop is best-effort */ }
        try { rop4RasterCanvases.clear(); } catch { /* expected: cache clear is best-effort */ }
        try { rop4CursorCanvases.clear(); } catch { /* expected: cache clear is best-effort */ }
        try { rop4ChildCache.clear(); } catch { /* expected: cache clear is best-effort */ }
        try { rop4Boot?.dispose?.(); } catch { /* expected: boot dispose is best-effort */ }
        releaseRoP4PatchPolicy(rop4PatchCtx);
        rop4EventSnap = null;
      },
    });
    return shell._rop4Host;
  } catch (error) {
    releaseRoP4PatchPolicy(rop4PatchCtx);
    try { sessionAbort?.abort(); } catch { /* expected: abort is best-effort */ }
    if (startBtn) startBtn.disabled = true;
    reportError(error, token);
    return null;
  }
}

export async function bootPack4(options = {}) {
  const host = options.shell ?? createHostShell({
    pack: ROP4_PACK,
    setDataPack: true,
    search: options.search ?? (typeof location !== 'undefined' ? location.search : ''),
  });
  if (host && options && typeof options === 'object') ROP4_BOOT_OPTIONS.set(host, options);
  return startRoP4(host);
}

export const ROP4_PLUGIN = createPackPlugin({
  descriptor: ROP4_DESCRIPTOR,
  create(ports, options = {}) {
    let hostHandle = null;
    let disposed = false;
    return {
      async boot() {
        if (disposed) return;
        hostHandle = await bootPack4(options);
      },
      step() {
        if (!disposed && hostHandle?.surfaceTick) hostHandle.surfaceTick(1);
      },
      paint() {},
      handleInput() {},
      onLifecycle(kind) {
        if (disposed || !hostHandle) return;
        if (kind === 'hidden' || kind === 'pagehide') hostHandle.onHide?.();
        else if (kind === 'visible') hostHandle.onShow?.();
      },
      getSnapshot() {
        return {
          pack: ROP4_DESCRIPTOR.id,
          state: disposed ? 'disposed' : (hostHandle ? 'mounted' : 'idle'),
          ports: Boolean(ports),
        };
      },
      dispose() {
        disposed = true;
        try { hostHandle?.dispose?.(); } catch { /* best-effort */ }
        hostHandle = null;
      },
    };
  },
});

export default ROP4_PLUGIN;
