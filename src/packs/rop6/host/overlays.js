/**
 * Pack-6 in-scene overlays: the CommonPop/SaveLoad confirm, UI sounds, talk /
 * narration / banner / ItemPop / SkipUI / Backlog lanes, mission-hint helpers,
 * the per-frame overlay driver, the option-intent dispatcher, the fullview
 * switch and the Escape overlay resolver.
 *
 * State lives in the shared host state (`hostState.overlays`, plus the ingame
 * menu/inven slots); the factory receives explicit getters for the mutable
 * play/mode/tick refs so the host layer keeps one canonical owner per value.
 * Each installer below stays under the readability ceilings; the context
 * object carries the cross-installer verbs.
 */

import { getRoP6Text, getRoP6Cell } from '../core/tables.js';
import { setRoP6Volumes, rop6LinkedUiSounds } from '../core/audio.js';
import { mountRoP6Popup, showRoP6Popup, stepRoP6Popup, tapRoP6Popup, closeRoP6Popup, hitsRoP6Popup, visibleRoP6PopupCells } from '../ui/popup.js';
import {
  mountRoP6TalkextrasForm, createRoP6SkipAuto, createRoP6Mono, createRoP6MapBanner,
  createRoP6ItemPop, roP6TalkTap, roP6TalkAutoToggle, roP6NarrTap, roP6ItemPopTap,
  roP6OnlySkipTap, roP6TalkextrasCell,
} from '../ui/talk-extras.js';
import { createRop6SmallGoals } from '../ui/small-goals.js';
import { mountRoP6BacklogOverlay } from '../ui/screens.js';
import { planRoP6Backlog, paintRoP6Backlog } from '../render/backlog-paint.js';
import { itemPopOps as roP6ItemPopOps, bannerOps as roP6BannerOps } from '../render/talk-extras-painter.js';
import { popupPaintOps } from '../render/popup-paint.js';
import { paintRop6SmallGoals } from '../render/small-goals.js';
import { rop6ItemIconRef, rop6PaintCommonPopArt, rop6PaintTalkExtraOverlay } from '../render/ui-art-host.js';
import { paintRop6MonoBackdrop, rop6SyncVibFromOptionIntent, rop6HandleOverlayPopupClose, rop6OpenSaveLoadConfirm, rop6PaintTalkExtraOverlayGuarded } from '../render/play-overlay.js';
import * as rop6PlayOverlay from '../render/play-overlay.js';
import { roP6MonoPlace, roP6TxtLineCount } from '../render/text-painter.js';
import { roP6DeviceBlockHeight, layoutRoP6DeviceText } from '../render/text.js';
import { ROP6_COLLECTION_SHEETS } from '../ui/collection.js';
import { rop6MeasureContainerSurface, rop6DismissOverlayPopupForEscape, syncRop6FormStack } from './state.js';
import { hasRop6EntryModal } from './entry-modal.js';

const ROP6_FORM_STACK_SPECS = Object.freeze({
  popup: Object.freeze({ formId: 3, modal: true, blocksBack: false }),
  itempop: Object.freeze({ formId: 15, modal: true }),
  backlog: Object.freeze({ formId: 29, modal: true }),
  banner: Object.freeze({ formId: 6, modal: false }),
  mono: Object.freeze({ formId: 16, modal: false }),
  skipui: Object.freeze({ formId: 40, modal: false }),
  console: Object.freeze({ modal: true, focusTrap: true }),
  recommend: Object.freeze({ modal: true, focusTrap: true }),
});

/** [P0-09] design-point rect test for overlay tap legs. */
function rop6PointInRect(rect, x, y) {
  return Boolean(rect) && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

/** [P0-09] The narration window's `_sgSkipBut` rect (form-16 mount), or null. */
function rop6MonoSkipRect(mount) {
  const cell = roP6TalkextrasCell(mount, '_sgSkipBut');
  if (cell && cell.rect) return cell.rect;
  const el = mount?.byName?.get?.('_sgSkipBut');
  return el?.rect ?? null;
}

/** [P0-09] One dismiss lane for the narration window: clear the mono
 *  slots, drop the wrapper + pending show, and release the loop park —
 *  the next scene step then clears `sceneFx.mono` off the released wait,
 *  so both owners leave together (the motion-park 'mono' gate). */
function rop6MonoDismissHost(ov, h) {
  const mo = ov.mono?.mono;
  try { if (mo && typeof mo.skipClear === 'function') mo.skipClear(); } catch { /* expected: a dead mono still dismisses */ }
  ov.mono = null;
  ov.monoPending = null;
  try { if (h.play && typeof h.play.resolveMono === 'function') h.play.resolveMono(); } catch { /* expected: a refused release still drops the wrapper */ }
  return { done: true };
}

/**
 * Win0 release leg for the narration window.
 * A real typed win0 consumes the tap through tapMonoTyping.
 * Phase 0 reveals typing while hold and outro consume without resolving.
 * A null typed verdict keeps the legacy reveal then dismiss latch for mock hosts and invalid state.
 * @param {any} ov
 * @param {any} h
 * @param {any} mo
 * @returns {any} the win0 tap verdict
 */
function rop6MonoTypingRelease(ov, h, mo) {
  let typedTap = null;
  try { typedTap = typeof h.play?.tapMonoTyping === 'function' ? h.play.tapMonoTyping() : null; } catch { typedTap = null; }
  if (typedTap && typeof typedTap === 'object') {
    return { k: 'mono-tap', done: false, reveal: typedTap.reveal === true };
  }
  if (ov.mono.revealed || rop6MonoTypingComplete(h.play)) {
    rop6MonoDismissHost(ov, h);
    return { k: 'mono-tap', done: true };
  }
  ov.mono.revealed = true;
  try { if (h.play && typeof h.play.keyProcPrint === 'function') h.play.keyProcPrint(); } catch { /* expected: the reveal lane never throws into a tap */ }
  try { if (h.play && typeof h.play.stepTypingFrame === 'function') h.play.stepTypingFrame({ pause: false }); } catch { /* expected: the reveal lane never throws into a tap */ }
  if (mo && typeof mo.tap === 'function') {
    let r = null;
    try { r = mo.tap(); } catch { r = null; }
    if (r && r.done) { rop6MonoDismissHost(ov, h); return { k: 'mono-tap', done: true }; }
  }
  return { k: 'mono-tap', done: false, reveal: true };
}

/** [P0-09] Release leg of the narration window where `_sgSkipBut` dismisses at
 *  once and win0 plus other windows keep their own tap lanes. */
function rop6MonoReleaseTap(ov, h, dx, dy) {
  const skipRect = rop6MonoSkipRect(ov.mono.mount);
  if (rop6PointInRect(skipRect, dx, dy)) {
    rop6MonoDismissHost(ov, h);
    return { k: 'mono-skip', done: true, skipped: true };
  }
  const mo = ov.mono.mono;
  if (mo && mo.win === 0) return rop6MonoTypingRelease(ov, h, mo);
  const timedTapMono = mo.win === 1 || mo.win === 2 ? { tap: () => h.play?.tapMonoFade?.() ?? mo.tap() } : mo;
  const out = roP6NarrTap(ov.mono.mount, timedTapMono, dx, dy, 'release');
  if (out.done && h.play) { h.play.resolveMono(); ov.mono = null; ov.monoPending = null; }
  return out;
}

/** [P0-09] Live-lane legs of `rop6OverlayTap` (mono window + skipui hold),
 *  factored out so the modal router stays under the complexity cap. */
function rop6OverlayLiveTap(c, ov, dx, dy) {
  if (ov.mono) {
    if (typeof c.rop6NarrTap === 'function') c.rop6NarrTap(dx, dy, 'release');
    return true;
  }
  if (ov.skipui) {
    const wasHeld = Boolean(ov.skipuiHeld);
    const out = typeof c.rop6SkipUiTap === 'function' ? c.rop6SkipUiTap(dx, dy, 'release') : null;
    if (wasHeld || (out && out.k === 'skipui-staff')) return true;
  }
  return false;
}

/**
 * Modal capture verdict for a release taken on pointer down.
 * A goal capture always consumes the release.
 * A stale ItemPop capture consumes before any lane behind the removed pop.
 * A tagged cash help capture routes a live owner onward to cashshop.
 * A stale or covered cash help capture consumes the release instead.
 * @param {any} downOwner - the focusDown value recorded for the released pointer
 * @param {any} ov - the overlay state carrying the live popup and itempop lanes
 * @param {any} hostState - the shared host state carrying the live hub screen
 * @returns {boolean|null} true to consume and false to route onward and null when uncaptured
 */
function rop6ModalRelease(downOwner, ov, hostState) {
  if (downOwner === 'goal') return true;
  if (downOwner?.pop && (ov?.popup || downOwner !== ov?.itempop)) return true;
  if (downOwner?.cashHelp) return Boolean(ov?.popup)
    || downOwner.cashHelp !== hostState.hub?.screen?.cashHelp;
  return null;
}

/**
 * Take and clear the focusDown capture for the releasing pointer.
 * @param {any} ov - the overlay state carrying the focusDown map
 * @returns {any} the pointer id and captured owner for this release
 */
function rop6TakeFocusDownOwner(ov) {
  const pid = ov.upPointerId;
  ov.upPointerId = null;
  const downOwner = pid !== null
    ? ov.focusDown.get(pid)
    : (!ov.popup && ov.focusDown.size === 1 ? [...ov.focusDown.values()][0] : null);
  if (pid !== null) ov.focusDown.delete(pid);
  else if (!ov.popup && downOwner && downOwner !== 'talent') ov.focusDown.clear();
  return { pid, downOwner };
}

/** [P0-09] Typing completion for the win-0 mono window. True only on a
 *  positive snapshot verdict; unknown snapshots stay false so the first
 *  tap takes the reveal leg (the wrapper latch then dismisses tap two). */
function rop6MonoTypingComplete(play) {
  let ts = null;
  try { ts = typeof play?.typingState === 'function' ? play.typingState() : null; } catch { ts = null; }
  if (!ts || typeof ts !== 'object') return false;
  const font = ts.font;
  if (font && typeof font === 'object') {
    if (font.complete === true || font.budget === 0) return true;
    if (Number.isFinite(font.total) && font.total > 0 && Number.isFinite(font.curLine) && font.curLine >= font.total) return true;
    return false;
  }
  return ts.awaitingReveal === false || ts.typing === false;
}

/**
 * Real typing snapshot for a timed win0 draw.
 * @param {any} play - the play loop facade or a partial mock host
 * @param {number} win - the mono window kind
 * @returns {any} the snapshot object or null when no snapshot is available
 */
function rop6MonoTypingSnapshot(play, win) {
  if (win !== 0 || !play || typeof play.typingState !== 'function') return null;
  let snapshot = null;
  try { snapshot = play.typingState(); } catch { snapshot = null; }
  return snapshot && typeof snapshot === 'object' ? snapshot : null;
}

/** [P6 mono fade] A named mode other than play never activates narration. */
function rop6MonoModeBlocked(h) {
  return Boolean(h && h.mode && h.mode !== 'play');
}

/** [P6 mono fade] Read the authoritative timed state from play without advancing it. */
function rop6MonoFadeRead(play) {
  let state = null;
  try { state = play?.monoFadeState?.() ?? null; } catch { state = null; }
  if (!state || typeof state !== 'object' || !Array.isArray(state.lines)) return null;
  const tracks = state.fade?.tracks;
  if (!Array.isArray(tracks) || tracks.length < 1 || tracks.length > 2) return null;
  if (state.lines.length !== tracks.length) return null;
  for (const track of tracks) {
    if (!track || typeof track !== 'object' || ![-1, 0, 1, 2].includes(track.phase)) return null;
  }
  return state;
}

/** [P6 mono fade] Publish read phases onto the visible mono slots padded to two entries. */
function rop6MonoFadeSync(mo, play) {
  const state = rop6MonoFadeRead(play);
  if (!state) return null;
  const slots = state.fade.tracks.map((track) => track.phase);
  while (slots.length < 2) slots.push(-1);
  mo.slots = slots.slice(0, 2);
  return state;
}

/** [P6 mono fade] Clamp a track alpha to the telemetry percent domain. */
function rop6MonoTrackAlpha(track) {
  const rawAlpha = Number(track.alpha);
  return Number.isFinite(rawAlpha) ? Math.max(0, Math.min(100, Math.round(rawAlpha))) : 0;
}

/** [P6 mono fade] Merge drawn result boxes into one union box. */
function rop6MonoBoxUnion(drawn) {
  let box = null;
  for (const entry of drawn) {
    const next = entry.result.box;
    if (!next || !Number.isFinite(next.x) || !Number.isFinite(next.y) || !Number.isFinite(next.w) || !Number.isFinite(next.h)) continue;
    if (!box) {
      box = { x: next.x, y: next.y, w: next.w, h: next.h };
      continue;
    }
    const x0 = Math.min(box.x, next.x);
    const y0 = Math.min(box.y, next.y);
    const x1 = Math.max(box.x + box.w, next.x + next.w);
    const y1 = Math.max(box.y + box.h, next.y + next.h);
    box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  return box;
}

/** [P6 mono fade] Publish one composite payload from actually drawn timed lines. */
function rop6PublishTimedMono(c, drawn, alphas) {
  const { rop6DsSet, rop6TxtFontReady } = c;
  if (!drawn.length) {
    const pending = typeof rop6TxtFontReady === 'function' && !rop6TxtFontReady();
    rop6DsSet('rop6TxtMono', pending ? 'pending:font' : '');
    return;
  }
  let glyphs = 0;
  let lines = 0;
  let oob = 0;
  const colors = [];
  for (const entry of drawn) {
    const result = entry.result;
    glyphs += Number.isFinite(Number(result.glyphs)) ? Number(result.glyphs) : 0;
    lines += Number.isFinite(Number(result.lines)) ? Number(result.lines) : 0;
    oob += Number(result.oob) || 0;
    if (Array.isArray(result.colors)) colors.push(...result.colors);
  }
  const payload = {
    g: glyphs,
    l: lines,
    box: rop6MonoBoxUnion(drawn),
    panel: { x: 0, y: 0, w: 1280, h: 768 },
    s: drawn.map((entry) => entry.text).join('\n').slice(0, 64),
    c: [...new Set(colors)],
    oob,
    slot: 0,
    alphas,
  };
  rop6DsSet('rop6TxtMono', JSON.stringify(payload));
}

/** [P6 mono fade] Paint every nonhidden timed line at its reserved position. */
function rop6PaintTimedMono(c, mo, fadeState) {
  const { h, rop6Txt, rop6TxtDraw, rop6UiArtHost, rop6DsSet } = c;
  const tracks = fadeState.fade.tracks;
  if (!rop6Txt || typeof rop6TxtDraw !== 'function' || !tracks.some((track) => track.phase !== -1)) {
    rop6DsSet('rop6TxtMono', '');
    return;
  }
  paintRop6MonoBackdrop(rop6UiArtHost(), mo, h.tkRun);
  const counts = fadeState.lines.map((text) => roP6TxtLineCount(rop6Txt, text, 0, 1280));
  const heights = counts.map((count) => roP6DeviceBlockHeight(count, 0));
  const sumHeights = heights.reduce((sum, height) => sum + height, 0);
  const alphas = tracks.map((track) => (track.phase === -1 ? -1 : rop6MonoTrackAlpha(track)));
  const panel = { x: 0, y: 0, w: 1280, h: 768 };
  const typing = rop6MonoTypingSnapshot(h.play, mo.win);
  const drawn = [];
  let y = 384 - (sumHeights >> 1);
  for (let i = 0; i < tracks.length; i += 1) {
    const lineY = y;
    y += heights[i];
    if (tracks[i].phase === -1) continue;
    const place = roP6MonoPlace(counts[i]);
    const result = rop6TxtDraw(null, { text: fadeState.lines[i], ...place, y: lineY, alpha: alphas[i], ...(typing ? { typing } : {}) }, panel);
    if (result && typeof result === 'object') {
      drawn.push({ result, text: typeof result.text === 'string' ? result.text : String(fadeState.lines[i] ?? '') });
    }
  }
  rop6PublishTimedMono(c, drawn, alphas);
}

/**
 * @param {any} h
 * @returns {any}
 */
function createRop6OverlayContext(h) {
  const hostState = h.hostState;
  return {
    h,
    hostState,
    ov: hostState.overlays,
    canvas: h.canvas,
    surface: h.surface,
    boot: h.boot,
    assetsHost: h.assetsHost,
    patchPolicy: h.patchPolicy,
    titleHosts: h.titleHosts,
    ROP6_DESIGN: h.design,
    rop6DpCss: h.rop6DpCss,
    rop6DpMount: h.rop6DpMount,
    rop6FetchForm: h.rop6FetchForm,
    rop6FormBlobs: h.rop6FormBlobs,
    rop6Txt: h.rop6Txt,
    rop6TxtDraw: h.rop6TxtDraw,
    rop6TxtFontReady: h.rop6TxtFontReady,
    rop6UiArtHost: h.rop6UiArtHost,
    rop6DsSet: h.rop6DsSet,
    rop6CeMissionLocationText: h.rop6CeMissionLocationText,
    rop6PpInvenOpen: h.invenOpen,
    exitToHubFromOption: h.exitToHubFromOption,
    hubEnsure: h.hubEnsure,
    hubBack: h.hubBack,
    hubIntent: h.hubIntent,
    onShopPopupAnswer: h.onShopPopupAnswer,
    onShopPopupCancel: h.onShopPopupCancel,
    preloadRecord: h.preloadRecord,
    warmOwedArt: h.warmOwedArt,
    deferEntryFire: h.deferEntryFire,
    flushPauseOptions: h.flushPauseOptions,
    ppMenuModeClose: h.ppMenuModeClose,
    drainPendingHubOpen: h.drainPendingHubOpen,
    toolsHost: h.toolsHost,
    theaterHost: h.theaterHost,
    consoleDismissDom: h.consoleDismissDom,
    recommendClose: h.recommendClose,
    thmHideInput: h.thmHideInput,
    dismissTutorialTap: h.dismissTutorialTap,
    fullViewFrame: h.fullViewFrame,
  };
}

/**
 * @param {any} c
 */
function installOverlayCore(c) {
  const { ov, h, hostState, canvas, ROP6_DESIGN, rop6DpCss, rop6DsSet } = c;
c.rop6ToDesign = (p) => ({
    // [p6-DP] PH-15: canvasPoint yields CSS px, so divide by the CSS size the backing
    // maps (rop6DpCss) — the backing is now k x larger (was canvas.width/height).
    x: Math.floor((p.x * ROP6_DESIGN.w) / Math.max(1, rop6DpCss.w || canvas.width)),
    y: Math.floor((p.y * ROP6_DESIGN.h) / Math.max(1, rop6DpCss.h || canvas.height)),
  });
  // Overlay state (one live instance per lane — the engine keeps ONE live
  // owner per kind: the CommonPop form, one mono window, one banner, one
  // ItemPop, one talk-cell set). Pending opens wait for their blobs.
  // [P6-UI-06] one-shot play events that arrived while their form/info blob
  // was still fetching (op251 / Banner / ItemPop). Drained per surfaces
  // frame in arrival order; never dropped on a cold first frame.
  // [P6-UI-04] the option-result dispatcher (assigned once rop6ApplyOptionIntent
  // exists): every overlay option answer goes through it so exitMain tears the
  // play lane down, not just the popup.
  // [P6-C05] THE TALENT CANCEL PAUSE, host side (P6-B017; the model and loop gates are P6-B015's).
  // Talent::ActionCancelBut @0x1ad750 runs PauseTextAndVoice(1) (bl @0x1ad756: strb 1,[gClEFont,#0x3b] @0x1abbb8 +
  // StopVoice -> ChStopSound(2,0) @0x1abb8e) and CommonPop::ShowPopup_Restart (bl @0x1ad776: form 3, mode 2,
  // ShowForm<CommonPop> -> SetFocusedForm @0x1e1296). While that form is alive GameUtilUtil::IsInGameEventPause
  // @0x1e6038 answers 1 (tst #0x1800000 @0x1e6068, cmp #3 @0x1e6072, movs r0,#1 @0x1e6080), so every guest tick runs
  // play.tick({eventPaused:true}). The form dies at the END of its close motion: PressButton -> SetState(2)
  // (bl @0x1e058c) puts _sgPopBack on state 2 (ChangeState bl @0x1e0194: set 12 data 2, 10 cuts of duration 0) and
  // re-arms the fade at 100 (@0x1e0166-@0x1e0168); cGameSprite::NextCut returns 1 on the 10th ProcessTick
  // (@0x24dcc2-@0x24dcc6) and _sgPopBack__OnSpriteEnd @0x1e0250 (state-2 leg @0x1e0266) runs PopCloseCB
  // (blx @0x1e0278 -> strb 0,[gClEFont,#0x3b] @0x1ab09e) then SetDead (bl @0x1e029c). So this popup is not drained
  // at the press: it closes through its 10 stepRoP6Popup steps and play.talentPopClose() runs on the step that
  // reaches 'closed' (the 10th paused tick after the press).

  c.rop6IngTalentPaused = () => ov.ingTalentPop !== null && ov.popup === ov.ingTalentPop;
  /** [P6-C05] The host event pause predicate (GameUtilUtil::IsInGameEventPause @0x1e6038).
   *  Talent restart CommonPop plus active tutorials plus the entry guide. */

  c.rop6EventPaused = () => {
    if (c.rop6IngTalentPaused()) return true;
    if (hasRop6EntryModal(hostState)) return true;
    const tut = h.play?.tutorialState?.();
    return Boolean(tut && (tut.paused !== undefined ? tut.paused : tut.shown));
  };
  /** [P6-C05] the talent popup is gone: PopCloseCB (play.talentPopClose clears the font latch only, no voice
   *  restart) and the drop. why 'close' = the close-motion end; 'mode' = play left with the popup up (no device
   *  path; the latch is never stranded). */

  c.rop6IngTalentPopEnd = (why) => {
    const pop = ov.ingTalentPop;
    if (!pop) return false;
    ov.ingTalentPop = null;
    if (ov.popup === pop) ov.popup = null;
    let status = 'no-play';
    let st = -1;
    try { if (h.play && typeof h.play.talentPopClose === 'function') status = h.play.talentPopClose().status; } catch { status = 'refused'; }
    try { const v = h.play && h.play.talentView ? h.play.talentView() : null; st = v && v.alive ? v.state : -1; } catch { st = -1; }
    ov.ingTalentStamp = `${ov.ingTalentStamp}|end:${h.tkRun + 1}:${why}:${status}:st${st}`;
    rop6DsSet('rop6TalentPop', ov.ingTalentStamp);
    canvas.dataset.rop6TalentTap = `restart:resumed:${pop.confirm === true ? 1 : 0}`;
    return true;
  };
  // [p6-ING] the ING sound oracle counter (the EP tab-tap `<n>:<op>:<name>[:<id>]` shape).
}

/**
 * @param {any} c
 */
function installOverlayPopup(c) {
  const { ov, h, boot, assetsHost, titleHosts, rop6FetchForm, rop6FormBlobs, rop6DsSet } = c;
  c.rop6PopupMountReady = () => {
    if (ov.popupMount) return true;
    const f = rop6FetchForm(2); // form 3 = CommonPop
    if (f.st !== 'ready' || !assetsHost.infoBytes) return false;
    try {
      ov.popupMount = mountRoP6Popup(f.form, f.bytes, assetsHost.infoBytes);
      return true;
    } catch { return false; }
  };
  // G1 open (H-CA1 origin policy: modes 0/1/2/4 centre (640,384), mode 3
  // screen-absolute (0,0) — CA §8; the dim paints screen-fixed by the host).
  // [P6-UI-07] Every non-3 open is rebased at (640,384) HERE, whatever the
  // caller passed or omitted: the Form-3 tree is (0,0)-centred, so a missing
  // origin put the whole cluster (and Load's `예`) offscreen.

  c.rop6RebasePopupOrigin = (pop) => {
    if (!pop) return pop;
    pop.origin = pop.short === 3 ? { x: 0, y: 0 } : { x: 640, y: 384 };
    try {
      pop.hits = hitsRoP6Popup(pop);
      pop.visible = visibleRoP6PopupCells(pop);
    } catch { /* expected: a dead popup keeps its previous hit list until close */ }
    return pop;
  };

  c.rop6PopupOpen = (opts = {}) => {
    if (!c.rop6PopupMountReady()) { ov.popupPending = opts; return { opened: false, why: 'blobs-pending' }; }
    if (ov.popup) { ov.popupPending = opts; return { opened: false, why: 'popup-busy' }; }
    const origin = opts.short === 3 ? { x: 0, y: 0 } : { x: 640, y: 384 };
    ov.popup = showRoP6Popup({ ...opts, mount: ov.popupMount, origin });
    c.rop6RebasePopupOrigin(ov.popup);
    // [p6-AUA] CommonPop::SetPopupValue ends in PlayUISoundFx("popup_center_show") (tail @T 0x1e0366): SET_03 row 2 = id -1,
    // slot 3 — silent, but its ChSetVol(1,100,3) lands on VOICE slot 0's cells (audio.js playUISound) like the device.
    // [p6-AUA] O-11: ExtraPop opens (AddExtraPop @T 0x18fd10) do NOT go through CommonPop — they play
    // popup_up_show (ExtraPopManager::SetState @T 0x1e0cd6; row 1, id 449). opts.extra selects that manager.
    c.rop6UiSound(opts && opts.extra ? 'popup_up_show' : 'popup_center_show');
    ov.popupPending = null;
    return { opened: true, kind: ov.popup.kind, short: ov.popup.short };
  };

  c.rop6PopupStep = () => {
    const pop = ov.popup;
    if (pop && pop.phase !== 'closed') stepRoP6Popup(pop);
    // [P6-C05] the talent popup's 10th close step = _sgPopBack__OnSpriteEnd state 2 (@0x1e0266): PopCloseCB + SetDead.
    if (c.rop6IngTalentPaused() && ov.popup.phase === 'closed') c.rop6IngTalentPopEnd('close');
    // Deferred close end for the shop confirm and the medal and point rewards.
    // The owner clears before any shop callback so a reentrant step cannot fire twice.
    if (pop && pop.deferredClose && ov.popup === pop && pop.phase === 'closed') {
      const deferredShop = pop.deferredShopClose === true;
      pop.deferredClose = false;
      pop.deferredShopClose = false;
      ov.popup = null;
      if (deferredShop && ov.popupShop === true) {
        rop6HandleOverlayPopupClose({ close: closeRoP6Popup(pop).intent, ov, onShopPopupAnswer: (confirm) => c.onShopPopupAnswer?.(confirm) });
      }
    }
    if (!ov.popup && ov.popupPending && c.rop6PopupMountReady()) c.rop6PopupOpen(ov.popupPending);
  };
  // [P6-UI-07/32] Pause -> Load always opens the Form-3 confirm: the host
  // owns the open so a cold popupMount can only QUEUE, never fall through to
  // play-overlay's load:direct (the destructive bypass the audit captured).

  c.rop6ShowSaveResultPopup = (res) => {
    const row = res?.popup?.row ?? (res?.saved ? 184 : 185);
    const short = res?.popup?.short ?? 0;
    let text = '';
    try { text = getRoP6Text(boot?.tables, getRoP6Cell(boot?.tables, 7, row, 0)); } catch { text = ''; }
    if (!text) text = row === 184 ? '게임 저장이 완료되었습니다.' : '게임 저장에 실패했습니다.\n다시 시도해 주십시오.';
    ov.popupSaveResult = true;
    return c.rop6PopupOpen({ kind: 'only', text, title: null, short, hideCancel: true });
  };

  c.rop6RequestSaveLoadConfirm = () => {
    if (!h.play) return false;
    if (!c.rop6PopupMountReady()) {
      ov.pendingSaveLoadConfirm = true;
      rop6FetchForm(2);
      rop6DsSet('rop6SaveLoad', 'confirm-pending');
      return false;
    }
    if (ov.popup) { ov.pendingSaveLoadConfirm = true; return false; }
    const opened = rop6OpenSaveLoadConfirm({ ov, tables: boot?.tables, play: h.play, onDataset: rop6DsSet });
    if (!opened) return false;
    c.rop6RebasePopupOrigin(ov.popup);
    c.rop6UiSound('popup_center_show');
    return true;
  };

  c.rop6DrainSaveLoadConfirm = () => (ov.pendingSaveLoadConfirm && h.play ? c.rop6RequestSaveLoadConfirm() : false);
  // A canvas/design tap on the live popup: press-equivalent intent, then
  // drain the close fade synchronously (the fade is cosmetic; the close
  // pair is the load-bearing event) and hand the pair to the caller; the talent restart popup is the exception: it
  // closes through its own motion ([P6-C05] rop6PopupStep).
  // [p6-AU] UI sounds (SET_03 names via PlayUISoundFx T @0x18e774): every model that already returns a name plays it here.

  c.rop6UiSound = (name) => { if (name && titleHosts && titleHosts.audio) { try { titleHosts.audio.playUISound(name); } catch { /* expected: a refusal never throws into a tap */ } } };

  c.ROP6_POPUP_PRESS_SOUND = Object.freeze({ 0: 'popup_center_press_yes', 1: 'popup_center_press_no', 2: 'popup_center_press_cancel', 3: 'popup_center_press_yes', 4: 'popup_center_press_yes' }); // H-CF4 (CF §R10.6): TBB @0x18eb08
  // [p6-AUA] (THEATER CommonPop::PressButton T @0x1e0574: tbb @T 0x1e05a0 -> yes 0/3/4 @T 0x1e05de, no 1 @T 0x1e05cc,
  // cancel 2 @T 0x1e05ba — the table above holds for every mode but 2: PressButton tests [0x15a]==2 first (ldrsh
  // @T 0x1e0590, cmp/beq @T 0x1e0596-0x1e059a) and a mode-2 popup plays only talent_popup_cancel, rop6PopupTap.) The GENERIC button sound: a twin's release-inside plays the SET_03
  // name of the sprite group that links it (cflUiElement::__ChangeLinkedSpriteGroupState_byInput T @0x246ed0 ->
  // ChangeState(5) -> PlayUISoundFx @T 0x246d06); the per-form table is read from the staged form + string pool
  // (audio.js rop6LinkedUiSounds). formIndex = gameui set (form id - 1); a form not resident yet has no live twin.

  c.rop6UiLinkSounds = new Map();

  c.rop6UiSoundLinked = (formIndex, elName) => {
    if (!elName) return;
    let m = c.rop6UiLinkSounds.get(formIndex);
    if (!m) {
      const rec = rop6FormBlobs.get(formIndex);
      if (!rec || rec.st !== 'ready' || !rec.form || !rec.bytes || !assetsHost.infoBytes) return;
      try { m = rop6LinkedUiSounds(rec.form, rec.bytes, assetsHost.infoBytes); } catch { return; }
      c.rop6UiLinkSounds.set(formIndex, m);
    }
    c.rop6UiSound(m.get(elName));
  };
}

/**
 * @param {any} c
 */
function installOverlayTalkLane(c) {
  const { ov, h, canvas, assetsHost, patchPolicy, titleHosts, rop6FetchForm, rop6DsSet } = c;
  c.rop6PopupTap = (dx, dy) => {
    const pop = ov.popup;
    if (!pop) return { intent: null };
    const t = tapRoP6Popup(pop, dx, dy);
    if (!t.intent) return t;
    if (t.intent.type === 'rop6-popup') {
      // [P6-C05] PressButton @0x1e0574 asks the mode first (ldrsh [0x15a] @0x1e0590; cmp #2 / beq @0x1e0596-@0x1e059a):
      // mode 2 plays only 'talent_popup_cancel' (@0x1e05e2-@0x1e05f0, literal @0x1e0608 -> 0x85aee4), never the
      // per-button name of the tbb @0x1e05a0.
      const name = pop.short === 2 ? 'talent_popup_cancel' : c.ROP6_POPUP_PRESS_SOUND[t.intent.pressed];
      let rs = null;
      try { rs = titleHosts && titleHosts.audio ? titleHosts.audio.playUISound(name) : null; } catch { rs = null; /* expected: a refused popup press sound stays silent */ }
      if (pop === ov.ingTalentPop) { ov.ingSounds += 1; canvas.dataset.rop6TalentSound = rs ? `${ov.ingSounds}:${rs.op}:${name}` : 'refused'; }
    }
    if (pop === ov.ingTalentPop && pop.phase === 'closing') {
      // [P6-C05] SetState(2) re-arms the fade at 100 (@0x1e0166-@0x1e0168) and restarts the 10-cut _sgPopBack motion
      // (ChangeState @0x1e0194) even when the press lands during the opening; rop6PopupStep ends it. No drain here.
      pop.fade = 100;
      ov.ingTalentStamp = `${ov.ingTalentStamp}|closing:${h.tkRun}:${t.intent.confirm === true ? 1 : 0}`;
      rop6DsSet('rop6TalentPop', ov.ingTalentStamp);
      return { intent: t.intent, close: null, talent: true };
    }
    // Deferred host timing for the shop confirm and the medal and point rewards.
    // The fade restarts at 100 even on an early tap and the owner stays in place until rop6PopupStep ends the motion.
    if (pop.phase === 'closing' && ((ov.popupShop === true && pop.kind === 'only') || pop.kind === 'medal' || pop.kind === 'point')) {
      pop.fade = 100;
      pop.hits = [];
      pop.deferredClose = true;
      pop.deferredShopClose = ov.popupShop === true && pop.kind === 'only';
      return { intent: t.intent, close: null };
    }
    const closed = closeRoP6Popup(pop); // -> {intent:{type:'rop6-popup-close',confirm,pressed}}
    ov.popup = null;
    return { intent: t.intent, close: closed.intent ?? null };
  };

  c.rop6TalkMountReady = () => {
    if (ov.talk) return true;
    const f = rop6FetchForm(1); // form 2 = talk cells
    if (f.st !== 'ready' || !assetsHost.infoBytes) return false;
    const mount = mountRoP6TalkextrasForm(f.bytes, assetsHost.infoBytes, 2);
    if (mount.refusal) return false;
    ov.talk = { mount, sa: createRoP6SkipAuto({ patchPolicy }) };
    return true;
  };

  c.rop6TalkTap = (dx, dy, phase = 'release') => {
    if (!c.rop6TalkMountReady()) return { refusal: 'rop6-talk-blobs-pending' };
    const out = roP6TalkTap(ov.talk.mount, ov.talk.sa, dx, dy, phase);
    if (out && out.sound) c.rop6UiSound(out.sound); // [p6-AU] event_press_backlog_btn / event_press_auto_btn
    if (!h.play) return out;
    if (out.k === 'talk-skip') {
      h.play.setSkip(1);
      if (ov.mono) { ov.mono.mono.skipClear(); h.play.resolveMono(); ov.mono = null; } // ProcMonoFade skip leg @0x160fb0-0xd2
    }
    if (out.k === 'talk-backlog') { h.play.openBacklog(); c.rop6BacklogOpenFromTalk(); } // [p6-AX step 15] AV3b fix: mount form 29 (StartBacklog @0x15f624 -> Create @0x15df30)
    // talk-auto arms sprite 3/5 only; the state-5 sprite-end toggles (below).
    return out;
  };

  c.rop6TalkAutoToggle = () => {
    if (!c.rop6TalkMountReady()) return { refusal: 'rop6-talk-blobs-pending' };
    const out = roP6TalkAutoToggle(ov.talk.sa);
    if (out && out.sound) c.rop6UiSound(out.sound); // [p6-AU] event_press_auto_btn
    if (h.play) h.play.changeAutoMode(1); // ALWAYS toggles (eor @0x15f5a0); arg = sound only
    return out;
  };

  c.rop6NarrEnsure = (text, params, win) => {
    if (rop6MonoModeBlocked(h)) return false;
    rop6FetchForm(6); // [P1-22] Form 7 EventCommon (skip-only wrapper) warm with narration
    const f = rop6FetchForm(15); // form 16 = narration
    if (f.st !== 'ready' || !assetsHost.infoBytes) { ov.monoPending = { text, params, win }; return false; }
    const mount = mountRoP6TalkextrasForm(f.bytes, assetsHost.infoBytes, 16);
    if (mount.refusal) return false;
    const mono = createRoP6Mono();
    mono.show(text, params, win);
    ov.mono = { mount, mono };
    ov.monoPending = null;
    return true;
  };

  c.rop6MonoDismiss = () => rop6MonoDismissHost(ov, h);

  c.rop6NarrTap = (dx, dy, phase = 'release') => {
    if (!ov.mono) return { refusal: 'rop6-mono-none' };
    if (phase !== 'release') return roP6NarrTap(ov.mono.mount, ov.mono.mono, dx, dy, phase);
    return rop6MonoReleaseTap(ov, h, dx, dy);
  };

  c.rop6BannerEnsure = (goalIdx, flag) => {
    const f = rop6FetchForm(5); // form 6 = map-mission banner
    if (f.st !== 'ready' || !assetsHost.infoBytes) return false;
    const mount = mountRoP6TalkextrasForm(f.bytes, assetsHost.infoBytes, 6);
    if (mount.refusal) return false;
    const banner = createRoP6MapBanner();
    const shownBanner = banner.show(goalIdx, flag);
    c.rop6UiSound(shownBanner && shownBanner.sound); // [p6-AUA] StartMapMission: flag 0 "mission_show_normal" T @0x1b60c6, else "mission_show_complete" @0x1b60d8
    ov.banner = { mount, banner };
    return true;
  };

  // One measured tick per surfaces frame. The banner model owns every
  // state transition and the host only retires it at the terminal state.
  c.rop6BannerStep = () => {
    const b = ov.banner;
    if (!b || !b.banner) return;
    if (typeof b.banner.tick === 'function') b.banner.tick();
    if (b.banner.state === 3) ov.banner = null;
  };

  c.rop6ItemPopEnsure = (itemIdx, back) => {
    const f = rop6FetchForm(14); // form 15 = item-get popup
    if (f.st !== 'ready' || !assetsHost.infoBytes) return false;
    const mount = mountRoP6TalkextrasForm(f.bytes, assetsHost.infoBytes, 15);
    if (mount.refusal) return false;
    const pop = createRoP6ItemPop();
    const shownPop = pop.show(itemIdx, back);
    c.rop6UiSound(shownPop && shownPop.sound); // [p6-AUA] ItemPop::StartPop -> PlayUISoundFx("popup_item_show") T @0x1e0a06
    ov.itempop = { mount, pop };
    return true;
  };
  // [P6-UI-06] Drain the cold-event queue in arrival order with one live
  // owner per lane. A loading form keeps its head queued for the next
  // frame while a refused or unmountable ready form drops the head.
}

/**
 * Drop a queued overlay head whose form can never mount after a failed ensure.
 * @param {Array<any>} queue - the pending lane queue mutated in place
 * @param {any} fetched - the form fetch record after the failed ensure
 * @returns {boolean} true when the head was dropped
 */
function rop6DropDeadOverlayHead(queue, fetched) {
  const dead = fetched && (fetched.st === 'refused' || fetched.st === 'ready');
  if (!dead) return false;
  queue.shift();
  return true;
}

/**
 * @param {any} c
 */
function installOverlayQueues(c) {
  const { hostState, ov, h, canvas, assetsHost, rop6FetchForm, rop6PpInvenOpen, rop6DsSet } = c;
  c.rop6DrainOverlayQueues = () => {
    if (ov.queue.inven.length && !hostState.ingame.inven) {
      if (rop6PpInvenOpen(ov.queue.inven[0])) ov.queue.inven.shift();
    }
    if (ov.queue.banner.length && !ov.banner) {
      const [goalIdx, flag] = ov.queue.banner[0];
      if (c.rop6BannerEnsure(goalIdx, flag)) ov.queue.banner.shift();
      else rop6DropDeadOverlayHead(ov.queue.banner, rop6FetchForm(5));
    }
    if (ov.queue.itempop.length && !ov.itempop) {
      const [itemIdx, back] = ov.queue.itempop[0];
      if (c.rop6ItemPopEnsure(itemIdx, back)) ov.queue.itempop.shift();
      else rop6DropDeadOverlayHead(ov.queue.itempop, rop6FetchForm(14));
    }
  };

  c.rop6QueueOverlay = (lane, value) => {
    const q = ov.queue[lane];
    if (q.length >= 16) q.shift();
    q.push(value);
  };

  c.rop6LeaveInvenOnFire = (fired) => {
    if (!hostState.ingame.inven) return;
    hostState.ingame.inven = null;
    hostState.ingame.invenPref.selected = -1; // [p6-HT] SetDead @0x248c74; re-open starts at SetState(2) clearing [0x47a]
    canvas.dataset.rop6Inven = `fired:${fired}`;
  };

  // The touch dispatcher stays the sole hit gate. A release only asks the
  // pop model to begin its timed close and never runs a play callback here.
  c.rop6ItemPopTap = (dx, dy, phase = 'release') => {
    if (!ov.itempop) return { refusal: 'rop6-itempop-none' };
    return roP6ItemPopTap(ov.itempop.mount, ov.itempop.pop, dx, dy, phase);
  };

  /**
   * Step the pop model once and close the play wait at its terminal state.
   * The owner and its published hit state clear before the callback runs so
   * a reentrant step or drain cannot fire the same grant a second time.
   * The inventory branch keeps the pending merge script semantics where a
   * fired script runs through startBlock after the inventory slot leaves.
   */
  c.rop6ItemPopStep = () => {
    const ip = ov.itempop;
    if (!ip || !ip.pop) return;
    const pop = ip.pop;
    if (typeof pop.tick === 'function') pop.tick();
    if (pop.state !== 3) return;
    ov.itempop = null;
    canvas.dataset.rop6ItemPopHits = 'none';
    rop6DsSet('rop6ItemPop', '');
    rop6DsSet('rop6ItemPopLeft', '');
    rop6DsSet('rop6ItemPopClosing', '');
    if (!h.play) return;
    if (pop.fromInven) {
      // Merge-pop close by touch on _pnlTAll @0x1e0992 with [0xd4]!=0 reaches
      // CheckMergePop @0x1a9610 then ItemPop SetState(2) @0x1a9678 and the
      // PopBack end at form 14 runs InvenGame SetState(5) @0x1e0a6e-70.
      const pr = typeof h.play.invenMergePopClose === 'function' ? h.play.invenMergePopClose() : null;
      if (pr && Number.isInteger(pr.fired)) {
        c.rop6LeaveInvenOnFire(pr.fired);
        if (typeof h.play.startBlock === 'function') h.play.startBlock(pr.fired);
        canvas.dataset.rop6InvenTap = `mergefired:${pr.fired}`;
      } else {
        canvas.dataset.rop6InvenTap = 'mergepop-empty';
      }
      return;
    }
    if (typeof h.play.closePopup === 'function') h.play.closePopup();
  };

  c.rop6SkipUiEnsure = () => {
    if (ov.skipui) return true;
    const f = rop6FetchForm(39); // form 40 = credits skip UI
    if (f.st !== 'ready' || !assetsHost.infoBytes) return false;
    const mount = mountRoP6TalkextrasForm(f.bytes, assetsHost.infoBytes, 40);
    if (mount.refusal) return false;
    ov.skipui = { mount };
    return true;
  };

  // [P0-09] credits-skip hold: press on `_pnlTTalk` holds 2x staff speed
  // (`setStaffWord(10)`), release/cancel restores 1x (`setStaffWord(5)`).
  // A release after a held press restores even off-panel (the finger left
  // the fullscreen panel mid-hold); a plain tap on the panel also lands 5.
  c.rop6SkipUiTap = (dx, dy, phase = 'release') => {
    if (!ov.skipui?.mount && !c.rop6SkipUiEnsure()) return { refusal: 'rop6-skipui-blobs-pending' };
    const mount = ov.skipui?.mount;
    if (!mount) return { refusal: 'rop6-skipui-blobs-pending' };
    if (phase === 'cancel') {
      const held = Boolean(ov.skipuiHeld);
      ov.skipuiHeld = false;
      if (held && h.play && typeof h.play.setStaffWord === 'function') h.play.setStaffWord(5);
      return held ? { k: 'skipui-staff', value: 5 } : { refusal: 'rop6-skipui-not-held' };
    }
    const out = roP6OnlySkipTap(mount, dx, dy, phase);
    if (phase === 'press' && out.k === 'skipui-staff') {
      ov.skipuiHeld = true;
      if (h.play && typeof h.play.setStaffWord === 'function') h.play.setStaffWord(out.value);
    } else if (phase === 'release' && (ov.skipuiHeld || out.k === 'skipui-staff')) {
      ov.skipuiHeld = false;
      if (h.play && typeof h.play.setStaffWord === 'function') h.play.setStaffWord(out.k === 'skipui-staff' ? out.value : 5);
    }
    return out;
  };
  // [p6-AX step 15] AV3b fix: the backlog overlay (form 29) mount. Before
  // this step the talk-backlog tap flipped session state and NOTHING
  // mounted (mountRoP6BacklogOverlay had zero callers). Device rule:
  // `_sgBacklogBut__OnAction @0x15f65c` -> `StartBacklog @0x15f624`
  // (guarded auto-off: `ldrb [auto+4]; cbz` @0x15f62e-30, ChangeAutoMode(0)
  // @0x15f634 only when on — the eor @0x15f5a0 always toggles, so the net
  // is auto OFF — then `BackLogMenu::Create @0x15df30` @0x15f638; in `@T`
  // `event_press_backlog_btn` is live in SET_03 row 11 id 450 and played at
  // open by the talk-cell handler above). Voice = ChStopSound(2,0) @0x13dad0 (@0x15da40)
  // + ChPlaySound(2,voice,0,1) @0x13dc94 (@0x15da52), with the null-data
  // (`cbz @0x15da2a`) and voice<0 (`cmp/blt @0x15da30-32`) no-ops. Close =
  // Disappear @0x15d7cc (ChangeState(2) choreography, no session writes)
  // -> CheckClose @0x15d84c ([0x1a]==4 + [0x84]==2 gates) -> SetDead(1)
  // @0x1be43c; talk resumes because the VM never left its text wait.
}

/**
 * @param {any} c
 */
function installOverlayBacklog(c) {
  const { ov, h, canvas, boot, titleHosts, rop6Txt } = c;
  c.rop6BacklogNullCtx = { setFill() {}, fillRect() {}, text() {}, drawImage() {} };

  c.rop6BacklogOpenFromTalk = () => {
    if (!h.play || !boot.tables) return { opened: false, refusal: 'rop6-backlog-no-play' };
    // The loop's REAL lines (logged @0x163dc6 -> AddLog @0x15d160; the
    // session seam publishes them at vm.js:3197). The play getter is a
    // loop hunk (see §15 HANDOFFS); without it the mount REFUSES by name
    // (an empty mount would fake a blank overlay).
    const lines = (typeof h.play.backlogLines === 'function') ? h.play.backlogLines() : null;
    if (!Array.isArray(lines)) {
      canvas.dataset.rop6Backlog = 'refused:handoff-backlogLines';
      return { opened: false, refusal: 'rop6-backlog-lines-handoff' };
    }
    // [P2 #13] the lead character id (EventChar+0x32c = GS headSlot) picks
    // the SAME-name colour rule (`cbnz @0x161432` needs a real id, not -1).
    const gs = typeof h.play.gameSwitch === 'function' ? h.play.gameSwitch() : (h.play.gameSwitch ?? h.play.gs ?? null);
    try {
      ov.backlog.screen = mountRoP6BacklogOverlay({
        tables: boot.tables,
        lines,
        leadId: gs?.headSlot ?? -1,
        measure: null, // layout uses the module default advance; the host paints with its own font
        advance: rop6Txt ? rop6Txt.advance(0) : null, // [p6-TXT] RC2-06: device line counts (slot 0 over w 1120)
      });
      ov.backlog.plan = planRoP6Backlog(ov.backlog.screen);
      h.vpfOpenedAt.backlog = h.tkRun; // [p6-VPF] VPF3: the backlog loops open fresh (cut 0)
      const counts = paintRoP6Backlog(c.rop6BacklogNullCtx, ov.backlog.plan);
      canvas.dataset.rop6Backlog = `open:${counts.texts}t/${counts.fills}f/${counts.voices}v/${counts.rules}r`;
      return { opened: true, lines: lines.length, counts };
    } catch (err) {
      ov.backlog.screen = null;
      ov.backlog.plan = null;
      canvas.dataset.rop6Backlog = `refused:${String((err && err.message) || err).slice(0, 80)}`;
      return { opened: false, refusal: 'rop6-backlog-mount-threw' };
    }
  };

  c.rop6BacklogVoice = (voice) => {
    // The replay pair, in device order: ChStopSound(2,0) then
    // ChPlaySound(2,voice,0,1) (slot 0, loop 1). The controller's
    // execute() always runs a volume leg first; the device runs none, so
    // target 100 = the engine default (a no-op unless an op98 moved voice-0
    // vol — handoff to CE for a no-fade replayVoice verb; see §15). An
    // unresolvable id refuses SILENTLY like ChPlaySound's guards
    // (@0x13dc98-@0x13dcd8) — never throws.
    const verbs = [];
    try {
      titleHosts.audio.stopChannel(2, 0);
      verbs.push('stop:2:0');
    } catch (err) {
      verbs.push(`refused:stop:${String((err && err.message) || err).slice(0, 40)}`);
    }
    try {
      // [p6-AUA] BackLogMenu::OnAction_LogDataVoiceBtn T @0x1ae88c runs NO volume leg: ChStopSound(2,0) @T 0x1ae8b4 then
      // ChPlaySound(2, id, 0, 1) @T 0x1ae8c8, which programs the STORED voice vol (ChSetVol @T 0x18e3c6).
      titleHosts.audio.chPlaySound(2, 0, voice, 1);
      verbs.push(`play:2:0:${voice}`);
    } catch (err) {
      verbs.push(`refused:play:${String((err && err.message) || err).slice(0, 40)}`);
    }
    canvas.dataset.rop6BacklogVoice = verbs.join('+');
    return verbs;
  };
  // H-CD4: the mission indent (host-measured once per open through the
  // frozen loader — maxW > 0 ? maxW + 8 : maxW, cmp/ble @0x16f7ee-@0x16f7f4;
  // shipped 27,27 -> 35) + the location string ('' until
  // rop6-mission-location-source resolves) + the router's deps builder.
}

/**
 * @param {any} c
 */
function installOverlayMission(c) {
  const { ov, h, canvas, boot, rop6CeMissionLocationText } = c;
  c.rop6MissionIndent = () => {
    if (ov.missionIndent !== null) return ov.missionIndent;
    ov.missionIndent = { st: 'loading', indent: null };
    const loads = [0, 1].map((img) => boot.assets.loadImage(138, img).catch(() => null));
    Promise.all(loads).then(([a, b]) => {
      const ws = [a, b].map((im) => (im && Number.isInteger(im.w ?? im.width) ? (im.w ?? im.width) : 0));
      const maxW = Math.max(...ws);
      ov.missionIndent = { st: 'ready', indent: maxW > 0 ? maxW + 8 : maxW, widths: ws };
      canvas.dataset.rop6MissionIndent = String(ov.missionIndent.indent);
    }).catch(() => { ov.missionIndent = { st: 'refused', indent: null }; });
    return ov.missionIndent;
  };

  c.rop6MissionDeps = () => {
    if (!h.play) return { refusal: 'rop6-mission-no-play' };
    return {
      tables: boot.tables, epi: h.play.epiNum(), bigGoalIdxOf: (e) => h.play.bigGoalIdx(e),
      smallSlots: h.play.smallGoalSlots(), goalStateOf: (i) => h.play.getGoalState(i),
      hintSlots: h.play.hintSlots(), hintStateOf: (i) => h.play.getHintStateByGetIdx(i),
      hintNewOf: (i) => h.play.getHintNewByGetIdx(i),
      locationText: rop6CeMissionLocationText() || (h.play.missionDeps ? h.play.missionDeps().locationText : null) || '', // [p6-CE] the slm-desc feed (H-CE10); '' until it lands
    };
  };
  // H-CD4: an op224/SetHintShow shown row renders its ExtraPop kind-2
  // notice (AddExtraPop(mgr, 2, hintId, ...) @0x18fd10) through the G1
  // popup lane (text = the SET_17 row title, u32@+4).

  c.rop6HintTitle = (hintId) => {
    try {
      const s17 = boot.tables?.sheets?.SET_17;
      if (!s17 || !Number.isInteger(hintId) || hintId < 0 || hintId >= s17.count) return '';
      const dv = new DataView(s17.rows.buffer, s17.rows.byteOffset + hintId * s17.stride, s17.stride);
      return getRoP6Text(boot.tables, dv.getUint32(4, true));
    } catch { return ''; }
  };
  // [P6-UI-24] the challenge toast's real title: SET_19 row+nameAt is the
  // same cell the trophy list reads (Draw @0x167b00 [r2]); the old toast
  // printed the raw row id ("도전 과제 0").

  c.rop6ChallengeTitle = (id) => {
    try {
      const s19 = boot.tables?.sheets?.SET_19;
      const layout = ROP6_COLLECTION_SHEETS[19];
      if (!s19 || !layout || !Number.isInteger(id) || id < 0 || id >= s19.count) return '';
      const v = new DataView(s19.rows.buffer, s19.rows.byteOffset, s19.rows.byteLength);
      return getRoP6Text(boot.tables, v.getUint32(id * layout.stride + layout.nameAt, true)) || '';
    } catch { return ''; }
  };

  c.rop6HintNotice = (shown) => {
    const rows = Array.isArray(shown) ? shown : [];
    ov.hintShown = rows.map((r) => (r && Number.isInteger(r.hintId) ? r.hintId : -1));
    canvas.dataset.rop6Hint = ov.hintShown.join(',');
    if (!rows.length) return;
    const first = ov.hintShown[0];
    c.rop6PopupOpen({ kind: 'only', text: c.rop6HintTitle(first), title: null, short: 0, hideCancel: false, origin: { x: 640, y: 384 }, extra: true }); // [p6-AUA] O-11: ExtraPop kind-2 -> popup_up_show, not the center sound
  };
  // Modal tap router (design coords): the tap-wait overlays eat taps
  // (G1 popup for the printpopup TAP wait, ItemPop for the itempop TAP
  // wait) — the loop holds those for a player verb. [P0-09] the narration
  // window (`mono`) and the credits-skip hold (`skipui`) also eat the
  // release on canvas: mono runs its skip-button/two-tap rules and the
  // skipui hold restores 1x speed, instead of the tap leaking to the
  // text/frontier lanes underneath. The banner stays display-only (its
  // hold-swallow `@0x16322c` is honoured inside the banner mount).
}

/**
 * @param {any} c
 */
function installOverlayInput(c) {
  const { hostState, ov, h, canvas } = c;
  c.rop6OverlayTap = (dx, dy) => {
    const { pid, downOwner } = rop6TakeFocusDownOwner(ov);
    // Captured modal owners settle here before the popup lane
    // Uncaptured releases fall through to the lanes below
    const captured = rop6ModalRelease(downOwner, ov, hostState);
    if (captured !== null) return captured;
    if (ov.popup) {
      // [p6-PP] H8: the modal finger reads the button rects (new key —
      // published on every overlay tap so the driver strikes the OK,
      // never dead space).
      try {
        canvas.dataset.rop6PopupHits = (Array.isArray(ov.popup.hits) ? ov.popup.hits.slice(0, 12) : []).map((hit) => `${hit.name || hit.role || '?'}:${hit.x},${hit.y},${hit.w},${hit.h}`).join(';') || 'none';
      } catch { canvas.dataset.rop6PopupHits = 'none'; }
      const r = c.rop6PopupTap(dx, dy);
      if (r.talent) {
        // [P6-C05] the talent restart popup (mode 2): the press starts its 10-tick close motion; PopCloseCB runs at
        // the motion's end (rop6PopupStep -> rop6IngTalentPopEnd). No printpopup/option answer: no such wait can hold
        // under the modal (the script does not run, RunOneTickImpl @0x19842e).
        canvas.dataset.rop6TalentTap = `restart:closing:${r.intent && r.intent.confirm === true ? 1 : 0}`;
      } else if (r.close) {
        rop6HandleOverlayPopupClose({
          close: r.close,
          play: h.play,
          ov: ov,
          applyOptionIntent: (it, scr) => (c.rop6OptionIntentRouter ? c.rop6OptionIntentRouter(it, scr) : c.rop6ApplyOptionIntent(it, scr)),
          onShopPopupAnswer: (confirm) => c.onShopPopupAnswer?.(confirm),
          voiceAsk: Boolean(hostState.hub.voiceAsk),
          onVoiceAskAnswer: (confirm) => {
            const m = c.hubEnsure ? c.hubEnsure() : null;
            hostState.hub.voiceAsk = null;
            if (m && !m.refusal) {
              const intents = m.hub.answerVoiceAsk(confirm);
              for (const it of intents || []) c.hubIntent?.(it);
            }
            canvas.dataset.rop6MainmenuScreen = '';
          },
          onSaveLoadLoaded: (ok, ld) => {
            if (ok) {
              hostState.ingame.menu = null;
              hostState.ingame.menuMode = null;
              canvas.dataset.rop6MenuScreen = 'closed';
              canvas.dataset.rop6SaveLoad = 'load:ok';
              if (ld?.firstScript?.pending === true) {
                c.preloadRecord?.(ld.firstScript.map);
                c.warmOwedArt?.();
                c.deferEntryFire?.('manual-load', ld.firstScript.map, (fr) => { canvas.dataset.rop6Block = String(fr.fired ?? ''); });
              }
            } else if (ld) {
              canvas.dataset.rop6SaveLoad = `load:fail:${ld.refusal || 'failed'}`;
            } else {
              canvas.dataset.rop6SaveLoad = 'load:cancelled';
            }
          },
        });
      }
      return true;
    }
    // A still-live ItemPop owner falls through to the pressId check and tap below
    if (downOwner && downOwner !== 'talent' && downOwner !== ov.itempop) return true; // [P6-C05] DOWN occurred on CommonPop (or lost capture to SetFocusedForm @0x23e08e); UP after SetDead (@0x23de90, [cflUi+0x1c]==0) never hit-tests Talent
    // [P0-09] narration window + credits-skip hold eat the release (the
    // factored live-lane helper runs their skip/two-tap and 1x rules).
    if (rop6OverlayLiveTap(c, ov, dx, dy)) return true;
    if (ov.itempop) {
      if (pid !== null) {
        if (ov.itempop.pressId !== pid) return true;
        ov.itempop.pressId = null;
      }
      c.rop6ItemPopTap(dx, dy);
      return true;
    }
    return false;
  };
}

/**
 * @param {any} c
 */
function installOverlayFullView(c) {
  const { canvas, surface, boot, rop6DpMount, rop6DsSet, fullViewFrame } = c;
  // H-CE2: the option intent driver (app.js half — the screen mount is the
  // router's H-CE1). ctx: audio = the title-hosts controller, inGame = the
  // play-mode setRoP6Volumes leg, rate = the countdown above, saveOpt =
  // the loop's Opt-lane persist, popup = the G1 modal. Returns an action
  // for the router ({closed} / {exitMain}) on the close legs, else null.

  c.rop6OptRate = { countdown: 0, fullview: 1, dirty: false };

  c.rop6TickOptRateCountdown = () => {
    if (c.rop6OptRate.countdown > 0 && --c.rop6OptRate.countdown === 0) {
      c.rop6OptRate.fullview ^= 1;
      c.rop6ApplyFullView(c.rop6OptRate.fullview);
      c.rop6OptRate.dirty = true;
    }
  };

  c.rop6ApplyFullView = (fullview) => {
    c.rop6OptRate.fullview = fullview ? 1 : 0;
    const syncSurface = (sw, sh) => {
      try { surface.width = sw; surface.height = sh; } catch { /* expected: surface shape may be frozen */ }
      try { if (boot && boot.surface) { boot.surface.width = sw; boot.surface.height = sh; } } catch { /* expected: boot surface may be hostless/frozen */ }
    };
    // [Wave-4E MOVE-BACK] Publish the mode BEFORE measuring: the [P6-UI-25]
    // landscape fill (mode 1) / its disengagement (mode 0) must already govern
    // the rect/container below, or the frame comes from the stale pre-switch
    // box (650x390 on 844x390) while the canvas presents at the full viewport.
    rop6DsSet('rop6OptFullview', String(c.rop6OptRate.fullview));
    if (c.rop6OptRate.fullview === 0) {
      const box = rop6MeasureContainerSurface(canvas);
      if (box.w > 0 && box.h > 0) syncSurface(box.w, box.h);
    } else {
      if (canvas.style) {
        canvas.style.width = '';
        canvas.style.height = '';
        canvas.style.left = '';
        canvas.style.top = '';
        canvas.style.marginLeft = '';
        canvas.style.marginTop = '';
        canvas.style.marginRight = '';
        canvas.style.marginBottom = '';
      }
      let rectW = 0;
      let rectH = 0;
      if (typeof canvas.getBoundingClientRect === 'function') {
        const rect = canvas.getBoundingClientRect();
        rectW = Math.floor(rect?.width);
        rectH = Math.floor(rect?.height);
      }
      if (!(rectW > 0 && rectH > 0)) {
        try {
          const box = rop6MeasureContainerSurface(canvas);
          rectW = box.w;
          rectH = box.h;
        } catch { /* expected: a hostless/mock canvas keeps its current surface */ }
      }
      if (rectW > 0 && rectH > 0) syncSurface(rectW, rectH);
    }
    // [p6-AS step 10] H-CF2b: the render consumer. The device applies
    // SetFullView @0x152fd8 at once (manager mode 2 for type 0 / 1
    // otherwise, ite eq @0x152ffa-ffe) with NO framebuffer or zoom
    // change (both boot-frozen: sole callers bl CreateGraphics
    // @0x13edf0 / bl InitOnStartUp @0x13f0c6); the ONLY runtime
    // channel is the present. The port presents the same rect:
    // letterbox = the 5:3 frame 1:1 centred (backing fw×fh + CSS
    // box + margins), fullview = the full surface (backing +
    // stylesheet box). Paint paths read the live backing (uniform
    // k/256 on the 5:3 box) and taps map through the live rect —
    // no paint-site edits. Bars = the black page behind (the
    // engine clears opaque black, IngameMain::Draw @0x176340).
    // Backing writes are guarded: an equal-size write still clears.
    const fr = fullViewFrame(surface.width, surface.height, c.rop6OptRate.fullview);
    if (!fr) {
      canvas.dataset.rop6OptFullview = String(c.rop6OptRate.fullview);
      canvas.dataset.rop6OptFrame = 'refused:rop6-fullview-surface-unknown';
      return;
    }
    rop6DpMount(fr.w, fr.h); // [p6-DP] PH-15: the frame is CSS px; the backing carries k (was canvas.width/height = fr.w/h)
    if (fr.mode === 0) {
      canvas.style.width = `${fr.w}px`;
      canvas.style.height = `${fr.h}px`;
      canvas.style.marginLeft = `${fr.x}px`;
      canvas.style.marginTop = `${fr.y}px`;
      canvas.style.marginRight = '0';
      canvas.style.marginBottom = '0';
    } else {
      canvas.style.width = '';
      canvas.style.height = '';
      canvas.style.marginLeft = '';
      canvas.style.marginTop = '';
      canvas.style.marginBottom = '';
      canvas.style.marginRight = '';
    }
    rop6DsSet('rop6OptFullview', String(c.rop6OptRate.fullview));
    rop6DsSet('rop6Surface', `${surface.width}x${surface.height}`);
    rop6DsSet('rop6OptFrame', `${fr.x},${fr.y},${fr.w},${fr.h},${fr.zoom},${fr.mgr}`);
  };
}

/**
 * @param {any} c
 */
function installOverlayPaints(c) {
  const { hostState, ov, h, boot, rop6Txt, rop6TxtDraw, rop6UiArtHost, rop6DsSet, rop6CeMissionLocationText } = c;
  c.rop6PopupPaint = (pop) => {
    let ops = [];
    try { ops = popupPaintOps(pop); } catch { ops = []; }
    const out = rop6PaintCommonPopArt(rop6UiArtHost(), { pop, ops, tick: h.tkRun });
    rop6DsSet('rop6TxtPopup', JSON.stringify(out));
  };

  c.rop6PaintOverlayItemPop = (ip, cellsOf) => {
    if (!ip || !ip.pop || ip.pop.state === -1 || ip.pop.state === 3 || ip.pop.age === 0) { rop6DsSet('rop6TxtItemPop', ''); return; }
    const idx = ip.pop.itemIdx | 0;
    let name = '';
    let desc = '';
    try { name = getRoP6Text(boot.tables, getRoP6Cell(boot.tables, 11, idx, 0)); desc = getRoP6Text(boot.tables, getRoP6Cell(boot.tables, 11, idx, 1)); } catch { /* expected: missing text row */ }
    const iconRef = rop6ItemIconRef(boot.tables, idx);
    try {
      const cells = cellsOf(ip.mount, ['_sgPopBack0', '_sgPopBack1', '_pnlItemName', '_pnlItemDsc', '_pnlItemIcon']);
      const ops = roP6ItemPopOps(ip.pop, cells, { name, desc, ...(iconRef || {}) });
      const out = rop6PaintTalkExtraOverlay(rop6UiArtHost(), {
        formIdx: 14, ops, tick: ip.pop.age, exitTick: ip.pop.exitTick,
        extraSprites: [{ name: '_sgItemBack' }, { name: '_sgUpStr' }, { name: '_sgNew' }],
      });
      rop6DsSet('rop6TxtItemPop', JSON.stringify(out));
    } catch { rop6DsSet('rop6TxtItemPop', 'refused'); }
  };

  c.rop6PaintOverlayBanner = (bn, cellsOf) => {
    if (!bn || !bn.banner || bn.banner.state === -1 || bn.banner.state === 3 || bn.banner.age === 0) { rop6DsSet('rop6TxtBanner', ''); return; }
    let label = '';
    try { label = getRoP6Text(boot.tables, getRoP6Cell(boot.tables, 16, bn.banner.goalIdx | 0, 0)); } catch { label = ''; }
    let mapName = '';
    try { mapName = rop6CeMissionLocationText() || ''; } catch { mapName = ''; }
    try {
      const cells = cellsOf(bn.mount, ['_sgMissionBack', '_pnlMissionName', '_pnlMapName', '_sprMissionComp']);
      const ops = roP6BannerOps(bn.banner, cells, { label, mapName });
      const out = rop6PaintTalkExtraOverlayGuarded(rop6UiArtHost(), {
        menuOpen: Boolean(hostState.ingame.menu), formIdx: 5, ops,
        tick: bn.banner.age, exitTick: bn.banner.exitTick,
      }); // [P6-UI-32] the Pause menu suppresses Banner 6
      rop6DsSet('rop6TxtBanner', JSON.stringify(out));
    } catch { rop6DsSet('rop6TxtBanner', 'refused'); }
  };

  // [P1-22] Credits-skip panel paint: delegate to the render lane's
  // Form-40 painter when it lands; until then the talk-extra painter draws
  // the skip sprite from the cached form 40 art. No-op while inactive.
  c.rop6PaintSkipUiOverlay = () => {
    if (!ov.skipui) { rop6DsSet('rop6TxtSkipUi', ''); return 0; }
    if (!ov.skipui.mount && typeof c.rop6SkipUiEnsure === 'function') c.rop6SkipUiEnsure();
    const paintRop6SkipUiOverlay = rop6PlayOverlay.paintRop6SkipUiOverlay;
    let out = 0;
    if (typeof paintRop6SkipUiOverlay === 'function') out = paintRop6SkipUiOverlay(rop6UiArtHost(), h.tkRun);
    else out = rop6PaintTalkExtraOverlay(rop6UiArtHost(), { formIdx: 39, ops: [], tick: h.tkRun, extraSprites: [{ name: '_sgSkipBut' }] });
    rop6DsSet('rop6TxtSkipUi', JSON.stringify(out ?? 0));
    return out;
  };

  c.rop6TxtOverlays = () => {
    if (!h.play) return;
    if (!(h.play.published && h.play.published.choice && h.play.published.choice.open)) rop6DsSet('rop6TxtChoice', '');
    const pop = ov.popup;
    if (pop && pop !== ov.ingTalentPop) c.rop6PopupPaint(pop);
    else if (!pop) rop6DsSet('rop6TxtPopup', '');
    const mo = ov.mono && ov.mono.mono;
    const monoBlocked = rop6MonoModeBlocked(h);
    const fadeState = mo && !monoBlocked ? rop6MonoFadeSync(mo, h.play) : null;
    if (mo && fadeState) {
      rop6PaintTimedMono(c, mo, fadeState);
    } else if (!monoBlocked && mo && mo.win !== -1 && mo.text && mo.slots.some((s6) => s6 !== -1) && rop6Txt) {
      paintRop6MonoBackdrop(rop6UiArtHost(), mo, h.tkRun);
      const place = roP6MonoPlace(roP6TxtLineCount(rop6Txt, mo.text, 0, 1280));
      const typing = mo.win === 0 && typeof h.play.typingState === 'function' ? h.play.typingState() : null;
      rop6TxtDraw('rop6TxtMono', { text: mo.text, typing, ...place }, { x: 0, y: 0, w: 1280, h: 768 });
    } else rop6DsSet('rop6TxtMono', '');
    const cellsOf = (mount, names) => {
      const out = {};
      for (const nm of names) { const cell = roP6TalkextrasCell(mount, nm); if (cell && cell.rect) out[nm] = cell.rect; }
      return out;
    };
    if (ov.smallGoals && ov.smallGoals.rows) {
      const rows = ov.smallGoals.rows;
      paintRop6SmallGoals(rop6UiArtHost(), rows);
    }
    c.rop6PaintOverlayItemPop(ov.itempop, cellsOf);
    c.rop6PaintOverlayBanner(ov.banner, cellsOf);
  };
}

/**
 * Measure a small-goal label in slot 1 for its full background width.
 * @param {any} c - the overlay context with the slot measurer
 * @param {string} text - the SET_16 label text
 * @returns {number|null} the truncated first line width or null when unmeasurable
 */
function rop6SmallGoalWidth(c, text) {
  if (!text || !c.rop6Txt) return null;
  if (typeof c.rop6Txt.advance !== 'function') return null;
  if (typeof c.rop6Txt.space !== 'function') return null;
  try {
    const options = {
      slot: 1, maxWidth: 1280, advance: c.rop6Txt.advance(1),
      space: c.rop6Txt.space(1), patchPolicy: c.patchPolicy,
    };
    const plan = layoutRoP6DeviceText(new globalThis.TextEncoder().encode(text), options);
    const width = plan?.lines?.[0]?.width;
    return Number.isFinite(width) ? Math.trunc(width) : null;
  } catch { return null; }
}

/**
 * Enqueue one changed nonzero goal into the lazy small-goal lane.
 * @param {any} c - the overlay context with tables and the slot measurer
 * @param {any} ov - the shared overlay state
 * @param {any} goal - the save legs carried by the goal event
 * @returns {boolean} true when the goal was enqueued
 */
function rop6EnqueueSmallGoal(c, ov, goal) {
  if (!c.boot?.tables) return false;
  let text = '';
  try { text = getRoP6Text(c.boot.tables, getRoP6Cell(c.boot.tables, 16, goal.idx, 0)); } catch { return false; }
  const width = rop6SmallGoalWidth(c, text);
  if (!text || width === null) return false;
  if (!ov.smallGoals) ov.smallGoals = { model: createRop6SmallGoals(), rows: [] };
  ov.smallGoals.model.enqueue({ idx: goal.idx, text, width, complete: goal.state === 2 });
  return true;
}

/**
 * Tick the lazy small-goal lane once and publish its visible goal indexes.
 * @param {any} ov - the shared overlay state
 * @param {any} rop6DsSet - the dataset publisher
 * @returns {Array<object>} the rows shown this frame
 */
function rop6SurfacesSmallGoalTick(ov, rop6DsSet) {
  if (!ov.smallGoals) {
    rop6DsSet('rop6SmallGoals', '');
    return [];
  }
  const rows = ov.smallGoals.model.tick();
  ov.smallGoals.rows = rows;
  if (!rows.length) ov.smallGoals = null;
  rop6DsSet('rop6SmallGoals', rows.map((row) => row.idx).join(','));
  return rows;
}

/**
 * @param {any} c
 */
function installOverlayGoalEvents(c) {
  const { ov } = c;
  c.rop6SurfacesBannerEvent = (e6) => {
    // A goal event mounts Form 6 only from a changed type-zero goal bit.
    // Op221 mounts through map-mission alone because goal-show only notifies.
    if (e6.k === 'goal' && e6.goal?.goalBit === true
      && Number.isInteger(e6.goal?.type) && e6.goal?.type !== 0) {
      rop6EnqueueSmallGoal(c, ov, e6.goal);
      return;
    }
    const isGoalLeg = e6.goal?.goalBit === true && e6.goal?.type === 0;
    if (e6.k === 'goal' && !isGoalLeg) return;
    let idx = 0;
    if (Number.isInteger(e6.goalIdx)) idx = e6.goalIdx;
    else if (Number.isInteger(e6.idx)) idx = e6.idx;
    else if (Number.isInteger(e6.args?.[0])) idx = e6.args[0];
    const flag = e6.op === 223 ? 1 : 0;
    if (!c.rop6BannerEnsure(idx, flag)) c.rop6QueueOverlay('banner', [idx, flag]);
  };
}

/**
 * @param {any} c
 */
function installOverlayFrames(c) {
  const { ov, h, rop6DsSet, rop6PpInvenOpen, drainPendingHubOpen } = c;
  c.rop6SurfacesStepBasics = () => {
    c.rop6PopupStep();
    c.rop6BannerStep();
    c.rop6ItemPopStep();
    c.rop6DrainOverlayQueues();
    if (ov.monoPending) {
      const pending = ov.monoPending;
      const waitsNow = typeof h.play?.waits === 'function' ? h.play.waits() : null;
      if (Array.isArray(waitsNow) && !waitsNow.includes('mono')) ov.monoPending = null;
      else c.rop6NarrEnsure(pending.text, pending.params, pending.win);
    }
  };

  c.rop6SurfacesItemEvent = (e6) => {
    const back = e6.op === 107 ? 1 : 0;
    if (!c.rop6ItemPopEnsure(e6.idx | 0, back)) c.rop6QueueOverlay('itempop', [e6.idx | 0, back]);
  };

  c.rop6SurfacesInvenEvent = (e6) => {
    if ((e6.v !== 2 && e6.v !== 3) || h.mode !== 'play') return;
    const invenType = e6.v === 2 ? 1 : 0;
    if (!rop6PpInvenOpen(invenType)) c.rop6QueueOverlay('inven', invenType);
  };

  c.ROP6_SURFACE_EVENT_HANDLERS = Object.freeze({
    'print-popup': (e6) => c.rop6PopupOpen({ kind: 'only', text: e6.text ?? '', title: null, short: 0, hideCancel: false }),
    // [P1-14] op71 carries BOTH mono strings in `lines` — join them into
    // the two-line window text instead of losing the second line.
    'mono-show': (e6) => c.rop6NarrEnsure(Array.isArray(e6.lines) && e6.lines.length ? e6.lines.join('\n') : (e6.text ?? ''), Array.isArray(e6.params) ? e6.params : [], e6.win | 0),
    goal: (e6) => c.rop6SurfacesBannerEvent(e6),
    'map-mission': (e6) => c.rop6SurfacesBannerEvent(e6),
    item: (e6) => { if (e6.popup === true) c.rop6SurfacesItemEvent(e6); },
    'hint-show': (e6) => c.rop6HintNotice(e6.shown),
    'staff-start': () => c.rop6SkipUiEnsure(),
    'ingame-state': (e6) => c.rop6SurfacesInvenEvent(e6),
  });

  c.rop6SurfacesApplyEvent = (e6) => {
    const handler = c.ROP6_SURFACE_EVENT_HANDLERS[e6.k];
    if (handler) handler(e6);
  };

  c.rop6SurfacesPublishPopup = () => {
    const pop = ov.popup;
    rop6DsSet('rop6Popup', pop ? `${pop.kind}:${pop.phase}:${pop.fade}` : (ov.popupPending ? 'pending' : ''));
    if (!pop) {
      rop6DsSet('rop6PopupOps', ov.popupPending ? 'pending' : '');
      return;
    }
    try {
      const ops = popupPaintOps(pop);
      rop6DsSet('rop6PopupOps', `${ops.length}:${ops.filter((o) => o.t === 'text').length}`);
    } catch {
      rop6DsSet('rop6PopupOps', 'refused');
    }
  };

  c.rop6SurfacesPublish = () => {
    c.rop6SurfacesPublishPopup();
    if (ov.mono?.mono && !rop6MonoModeBlocked(h)) rop6MonoFadeSync(ov.mono.mono, h.play);
    rop6DsSet('rop6Mono', ov.mono ? `${ov.mono.mono.win}:${ov.mono.mono.slots.join(',')}` : (ov.monoPending ? 'pending' : ''));
    rop6DsSet('rop6Banner', ov.banner ? `${ov.banner.banner.state}:${ov.banner.banner.alpha}` : '');
    rop6DsSet('rop6ItemPop', ov.itempop?.pop ? `${ov.itempop.pop.state ?? 0}` : '');
    const livePop = ov.itempop?.pop;
    const remainingItems = livePop?.remainingItems;
    rop6DsSet('rop6ItemPopLeft', livePop ? String(1 + (Array.isArray(remainingItems) ? remainingItems.length : 0)) : '');
    rop6DsSet('rop6ItemPopClosing', livePop?.state === 2 ? '1' : '');
    rop6DsSet('rop6Talk', ov.talk ? `${ov.talk.sa.skip},${ov.talk.sa.auto},${ov.talk.sa.autoFrames}` : '');
    rop6DsSet('rop6Opt', `${c.rop6OptRate.countdown}:${c.rop6OptRate.fullview}:${c.rop6OptRate.dirty ? 1 : 0}`);
  };

  c.rop6SurfacesFrame = () => {
    if (!h.play) return;
    c.rop6SurfacesStepBasics();
    const frameEvents = h.play.events();
    const frameKinds = new Set(frameEvents.map((e6) => e6.k));
    const frameWaits = h.play.waits();
    if (!frameKinds.has('mono-show') && !frameWaits.includes('mono')) {
      ov.mono = null;
      ov.monoPending = null;
    }
    if (ov.skipui && !frameKinds.has('staff-start') && !frameWaits.includes('staff')) {
      const wasHeld = Boolean(ov.skipuiHeld);
      ov.skipui = null;
      if (wasHeld) {
        ov.skipuiHeld = false;
        if (h.play && typeof h.play.setStaffWord === 'function') h.play.setStaffWord(5);
      }
    }
    for (const e6 of frameEvents) c.rop6SurfacesApplyEvent(e6);
    rop6SurfacesSmallGoalTick(ov, rop6DsSet);
    c.rop6TickOptRateCountdown();
    c.rop6SurfacesPublish();
    c.syncOverlayFormStack();
  };

  c.rop6ModalPass = () => {
    if (!h.play || h.mode === 'title' || h.mode === 'screenrate') return;
    if (h.mode !== 'play') {
      try {
        c.rop6PopupStep();
        if (typeof c.rop6SurfacesPublishPopup === 'function') c.rop6SurfacesPublishPopup();
      } catch { /* expected: a dead popup never breaks the hub */ }
      drainPendingHubOpen();
    }
    c.rop6DrainSaveLoadConfirm();
    if (h.mode === 'play') c.rop6DrainOverlayQueues();
    try { c.rop6TxtOverlays(); } catch { /* expected: overlay text never breaks the scene */ }
    c.syncOverlayFormStack();
  };
}

/**
 * @param {any} c
 */
function installOverlayOptions(c) {
  const { ov, h, canvas, titleHosts, rop6FetchForm, exitToHubFromOption } = c;
  c.ROP6_OPTION_INTENT_HANDLERS = Object.freeze({
    'option-volumes': (it) => {
      const audio = titleHosts ? titleHosts.audio : null;
      if (audio) setRoP6Volumes(audio, it, { inGame: h.mode === 'play' });
      return null;
    },
    'option-sample': (it) => {
      const audio = titleHosts ? titleHosts.audio : null;
      if (audio) audio.playOptionSample(it.bus, it.name);
      return null;
    },
    'option-tab': () => {
      const audio = titleHosts ? titleHosts.audio : null;
      if (audio) audio.playUISound('option_menu_tab_btn');
      return null;
    },
    'option-screen-rate': () => {
      c.rop6OptRate.countdown = 10;
      return null;
    },
    'option-fullview': (it) => {
      c.rop6ApplyFullView(it.fullview);
      return null;
    },
    'screenrate-select': (it) => {
      c.rop6ApplyFullView(it.fullview);
      if (it.sound) c.rop6UiSound(it.sound);
      return null;
    },
    'option-push-report': () => null,
    'option-popup-open': (it, screen) => {
      if (!screen || typeof screen.answerPopup !== 'function') return null;
      ov.popupOpt = { screen, kind: it.kind };
      c.rop6UiSoundLinked(21, it.kind === 'exit-main' ? 'm_pnlTouch_MainMenuBtn' : 'm_pnlTouch_DefaultBtn');
      c.rop6PopupOpen({ kind: 'only', text: it.text ?? '', title: null, short: 1, hideCancel: false });
      return null;
    },
    'option-close': (it, screen) => {
      if (it.dirty && screen && h.play) h.play.saveOpt(screen.bytes());
      c.rop6UiSoundLinked(21, 'm_pnlTouch_CancelBtn');
      return { closed: true };
    },
    'option-exit-main': (it, screen) => {
      if (it.dirty && screen && h.play) h.play.saveOpt(screen.bytes());
      return { exitMain: true };
    },
    'option-copy': (it) => {
      canvas.dataset.rop6OptCopy = String(it.field ?? '');
      c.rop6UiSoundLinked(21, it.field === 'account-id' ? 'm_pnlTouch_Account_ID_CopyBtn' : 'm_pnlTouchUserID_CopyBtn');
      return null;
    },
    'option-row': (it) => {
      if (it.tab === 'game' && Number.isInteger(it.row) && it.row >= 0 && it.row <= 2) {
        c.rop6UiSoundLinked(21, `m_pnlTouch_GameOp_List${it.row}_${it.dir === 'L' ? 'L' : 'R'}Btn`);
      }
      return null;
    },
    'option-refused': (it) => {
      if (it.name === 'option-cs-webview') c.rop6UiSoundLinked(21, 'm_pnlTouch_NetworkOp_CSBtn');
      else if (it.name === 'option-withdraw-form') c.rop6UiSoundLinked(21, 'm_pnlTouch_NetworkOp_WithdrawBtn');
      else if (it.name === 'option-account-server' && it.blob === 6584) c.rop6UiSoundLinked(21, 'm_pnlTouch_Account_SetBtn');
      else if (it.name === 'option-collabo-url') c.rop6UiSoundLinked(21, 'm_pnlTouch_CollaboBtn');
      return null;
    },
    'option-vib': (it) => {
      rop6SyncVibFromOptionIntent(titleHosts?.audio, it, h.play);
      return null;
    },
    'option-default-applied': (it) => {
      rop6SyncVibFromOptionIntent(titleHosts?.audio, it, h.play);
      return null;
    },
    'option-push': () => null,
    'option-popup-dismissed': () => null,
  });

  c.rop6ApplyOptionIntent = (it, screen = null) => {
    rop6FetchForm(21);
    const handler = c.ROP6_OPTION_INTENT_HANDLERS[it.type];
    return handler ? handler(it, screen) : null;
  };

  c.rop6OptionIntentRouter = (it, screen) => {
    if (it && (it.intent === 'exitMain' || it.type === 'exitMain')) {
      exitToHubFromOption();
      return { exitMain: true };
    }
    const r = c.rop6ApplyOptionIntent(it, screen);
    if (r && r.exitMain) exitToHubFromOption();
    return r;
  };
}

/**
 * @param {any} c
 */
function installOverlayEscape(c) {
  const { hostState, ov, h, canvas, rop6DsSet, hubEnsure, hubBack, ppMenuModeClose, toolsHost, theaterHost, consoleDismissDom, recommendClose, thmHideInput, dismissTutorialTap } = c;
  c.rop6ToolOverlayEscapeKind = () => {
    const tools = toolsHost();
    if (tools.consoleScreen && tools.consoleScreen.view.showing) return 'console';
    if (tools.couponScreen && tools.couponScreen.kind === 'recommend') return 'recommend';
    return null;
  };

  c.rop6StackHas = (key) => hostState.formStack.has((entry) => entry.key === key);

  c.rop6PlayOverlayEscapeKind = () => {
    if (theaterHost().hasPendingInput()) return 'theater-input';
    if (hostState.hub.voiceAsk) return 'voice-ask';
    const pl = h.play;
    if (pl && typeof pl.tutorialState === 'function' && pl.tutorialState()?.shown) return 'tutorial';
    if (ov.popup || ov.popupPending || c.rop6StackHas('popup')) return 'popup';
    if (ov.itempop || c.rop6StackHas('itempop')) return 'itempop';
    if (hostState.ingame.inven) return 'inven';
    if (ov.backlog.screen || c.rop6StackHas('backlog')) return 'backlog';
    if (hostState.ingame.menuMode) return 'pause-mode';
    if (hostState.ingame.menu) return 'pause-menu';
    return null;
  };

  c.rop6ActiveOverlayEscapeKind = () => c.rop6ToolOverlayEscapeKind() ?? c.rop6PlayOverlayEscapeKind();

  c.rop6CloseToolOverlayForEscape = (kind) => {
    if (kind === 'console') { consoleDismissDom(); return true; }
    if (kind === 'recommend') { recommendClose('escape'); return true; }
    return false;
  };

  c.rop6CloseTheaterOrTutorialForEscape = (kind) => {
    if (kind === 'theater-input') { thmHideInput(); return true; }
    if (kind === 'tutorial') { dismissTutorialTap(h.play); return true; }
    return false;
  };

  c.rop6CloseBacklogForEscape = () => {
    try {
      if (h.play && typeof h.play.closeBacklog === 'function') h.play.closeBacklog();
    } catch { /* expected: a hostless log never blocks Escape */ }
    ov.backlog.screen = null;
    ov.backlog.plan = null;
    canvas.dataset.rop6Backlog = 'closed:escape';
  };

  c.rop6CloseVoiceAskForEscape = () => {
    const m = typeof hubEnsure === 'function' ? hubEnsure() : null;
    if (m && !m.refusal && m.hub && typeof m.hub.answerVoiceAsk === 'function') m.hub.answerVoiceAsk(false);
    hostState.hub.voiceAsk = null;
    if (ov.popup) { closeRoP6Popup(ov.popup); ov.popup = null; }
  };

  c.rop6ClosePopupForEscape = () => {
    const r = rop6DismissOverlayPopupForEscape({
      ov,
      play: h.play,
      applyOptionIntent: (it, scr) => (c.rop6OptionIntentRouter ? c.rop6OptionIntentRouter(it, scr) : c.rop6ApplyOptionIntent(it, scr)),
      closePopup: closeRoP6Popup,
      onDataset: rop6DsSet,
      onShopPopupAnswer: (confirm) => c.onShopPopupAnswer?.(confirm),
      onShopPopupCancel: typeof c.onShopPopupCancel === 'function' ? () => c.onShopPopupCancel() : null,
    });
    canvas.dataset.rop6MainmenuScreen = hostState.hub.screen ? String(hostState.hub.screen.kind ?? '') : '';
    canvas.dataset.rop6PopupEscape = `answered:${r.answered ? 1 : 0}:closed:${r.closed ? 1 : 0}`;
  };

  // Escape asks for the same timed close as a touch release. The terminal
  // step owns retiring the pop and running its play callback exactly once.
  c.rop6CloseItemPopForEscape = () => {
    const pop = ov.itempop?.pop;
    if (pop && typeof pop.tap === 'function') pop.tap();
  };

  c.rop6CloseInvenForEscape = () => {
    try {
      if (h.play && typeof h.play.invenClose === 'function') h.play.invenClose();
    } catch { /* expected: a dead inven refuses its close */ }
    hostState.ingame.inven = null;
  };

  c.rop6ClosePauseMenuForEscape = (kind) => {
    if (kind === 'pause-mode') { ppMenuModeClose(); return true; }
    if (kind !== 'pause-menu') return false;
    const b = hostState.ingame.menu?.screen?.menu?.backKey?.();
    if (b?.delegate === 'collection' && hostState.ingame.menuMode?.screen?.back) { hostState.ingame.menuMode.screen.back(); return true; }
    try {
      if (h.play && typeof h.play.closeIngameMenu === 'function') h.play.closeIngameMenu();
    } catch { /* expected: a dead menu refuses its close */ }
    c.flushPauseOptions?.();
    hostState.ingame.menuMode = null;
    hostState.ingame.menu = null;
    canvas.dataset.rop6MenuScreen = 'closed';
    canvas.dataset.rop6MenuRow = '';
    canvas.dataset.rop6MenuMode = '';
    canvas.dataset.rop6MenuModeTap = '';
    canvas.dataset.rop6MenuModeRefused = '';
    return true;
  };

  c.rop6ClosePlayOverlayForEscape = (kind) => {
    if (kind === 'backlog') { c.rop6CloseBacklogForEscape(); return true; }
    if (kind === 'voice-ask') { c.rop6CloseVoiceAskForEscape(); return true; }
    if (kind === 'popup' || kind === 'popup-pending') { c.rop6ClosePopupForEscape(); return true; }
    if (kind === 'itempop') { c.rop6CloseItemPopForEscape(); return true; }
    if (kind === 'inven') { c.rop6CloseInvenForEscape(); return true; }
    return false;
  };

  c.rop6CloseOverlayForEscape = (kind) => {
    // Device back (procBackButtonNative) sounds `backbtn_common` on the
    // in-game back lanes (pause menu/mode, inventory, backlog) before the
    // form's own back leg runs; popup/itempop backs keep their own cancel
    // sounds inside their close legs.
    if (kind === 'pause-menu' || kind === 'pause-mode' || kind === 'inven' || kind === 'backlog') {
      try { c.rop6UiSound?.('backbtn_common'); } catch { /* expected: a refused back sound never blocks the close */ }
    }
    if (c.rop6CloseToolOverlayForEscape(kind)) { c.syncOverlayFormStack(); return; }
    if (c.rop6CloseTheaterOrTutorialForEscape(kind)) { c.syncOverlayFormStack(); return; }
    if (c.rop6ClosePauseMenuForEscape(kind)) { c.syncOverlayFormStack(); return; }
    c.rop6ClosePlayOverlayForEscape(kind);
    c.syncOverlayFormStack();
  };

  c.syncOverlayFormStack = () => {
    const tools = toolsHost();
    const fs = hostState.formStack;
    syncRop6FormStack(fs, 'popup', Boolean(ov.popup || ov.popupPending), ROP6_FORM_STACK_SPECS.popup);
    syncRop6FormStack(fs, 'itempop', Boolean(ov.itempop), ROP6_FORM_STACK_SPECS.itempop);
    syncRop6FormStack(fs, 'backlog', Boolean(ov.backlog.screen), ROP6_FORM_STACK_SPECS.backlog);
    syncRop6FormStack(fs, 'banner', Boolean(ov.banner), ROP6_FORM_STACK_SPECS.banner);
    syncRop6FormStack(fs, 'mono', Boolean(ov.mono), ROP6_FORM_STACK_SPECS.mono);
    syncRop6FormStack(fs, 'skipui', Boolean(ov.skipui), ROP6_FORM_STACK_SPECS.skipui);
    syncRop6FormStack(fs, 'console', Boolean(tools && tools.consoleScreen && tools.consoleScreen.view.showing), ROP6_FORM_STACK_SPECS.console);
    syncRop6FormStack(fs, 'recommend', Boolean(tools && tools.couponScreen && tools.couponScreen.kind === 'recommend'), ROP6_FORM_STACK_SPECS.recommend);
  };
}

/**
 * Build the Pack-6 overlay host over the shared host state.
 * @param {any} h
 * @returns {any}
 */
export function createRop6OverlaysHost(h) {
  const c = createRop6OverlayContext(h);
  installOverlayCore(c);
  installOverlayPopup(c);
  installOverlayTalkLane(c);
  installOverlayQueues(c);
  installOverlayBacklog(c);
  installOverlayMission(c);
  installOverlayInput(c);
  installOverlayFullView(c);
  installOverlayPaints(c);
  installOverlayGoalEvents(c);
  installOverlayFrames(c);
  installOverlayOptions(c);
  installOverlayEscape(c);
  return Object.freeze({
    toDesign: c.rop6ToDesign,
    popupMountReady: c.rop6PopupMountReady,
    rebasePopupOrigin: c.rop6RebasePopupOrigin,
    popupOpen: c.rop6PopupOpen,
    popupStep: c.rop6PopupStep,
    requestSaveLoadConfirm: c.rop6RequestSaveLoadConfirm,
    showSaveResultPopup: c.rop6ShowSaveResultPopup,
    drainSaveLoadConfirm: c.rop6DrainSaveLoadConfirm,
    popupTap: c.rop6PopupTap,
    popupPaint: c.rop6PopupPaint,
    uiSound: c.rop6UiSound,
    uiSoundLinked: c.rop6UiSoundLinked,
    talkMountReady: c.rop6TalkMountReady,
    talkTap: c.rop6TalkTap,
    talkAutoToggle: c.rop6TalkAutoToggle,
    narrEnsure: c.rop6NarrEnsure,
    narrTap: c.rop6NarrTap,
    bannerEnsure: c.rop6BannerEnsure,
    bannerStep: c.rop6BannerStep,
    itemPopEnsure: c.rop6ItemPopEnsure,
    drainOverlayQueues: c.rop6DrainOverlayQueues,
    queueOverlay: c.rop6QueueOverlay,
    leaveInvenOnFire: c.rop6LeaveInvenOnFire,
    itemPopTap: c.rop6ItemPopTap,
    itemPopStep: c.rop6ItemPopStep,
    skipUiEnsure: c.rop6SkipUiEnsure,
    skipUiTap: c.rop6SkipUiTap,
    monoDismiss: c.rop6MonoDismiss,
    backlogOpenFromTalk: c.rop6BacklogOpenFromTalk,
    backlogVoice: c.rop6BacklogVoice,
    paintOverlayItemPop: c.rop6PaintOverlayItemPop,
    paintOverlayBanner: c.rop6PaintOverlayBanner,
    paintSkipUiOverlay: c.rop6PaintSkipUiOverlay,
    txtOverlays: c.rop6TxtOverlays,
    missionIndent: c.rop6MissionIndent,
    missionDeps: c.rop6MissionDeps,
    hintTitle: c.rop6HintTitle,
    challengeTitle: c.rop6ChallengeTitle,
    hintNotice: c.rop6HintNotice,
    surfacesFrame: c.rop6SurfacesFrame,
    overlayTap: c.rop6OverlayTap,
    modalPass: c.rop6ModalPass,
    optRate: c.rop6OptRate,
    tickOptRateCountdown: c.rop6TickOptRateCountdown,
    applyFullView: c.rop6ApplyFullView,
    applyOptionIntent: c.rop6ApplyOptionIntent,
    activeOverlayEscapeKind: c.rop6ActiveOverlayEscapeKind,
    closeOverlayForEscape: c.rop6CloseOverlayForEscape,
    ingTalentPaused: c.rop6IngTalentPaused,
    eventPaused: c.rop6EventPaused,
    ingTalentPopEnd: c.rop6IngTalentPopEnd,
    syncOverlayFormStack: c.syncOverlayFormStack,
  });
}
