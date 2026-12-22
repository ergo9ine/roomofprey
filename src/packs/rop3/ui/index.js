/** RoP3 HOST ADAPTER LAYER — uniform entry point (integration owner).
 *
 * Shape of src/ui/rop2/host/index.js: turns the committed RoP3 pure modules
 * (src/render/rop3/*, src/ui/rop3/{frames,menu,popup}.js, the td/ touch
 * bank, the t/ text banks) into mountable browser-surface adapters so the
 * final src/app.js wiring is a handful of calls. The shared contract
 * (`makePublisher` / `callSeam` / `jsonCap` / `clientPointer` / the uniform
 * lifecycle) is IMPORTED from src/ui/rop2/host/contract.js — it is
 * pack-neutral and must not be forked.
 *
 * Isolation guarantees (RoP2's rules, kept for pack 3):
 *  - ./audio.js — the ONLY file in the pack that touches Web Audio /
 *    HTMLAudioElement; ./saves.js — the ONLY file that touches localStorage.
 *  - EVERY session-facing call goes through ONE documented `ctx.session`
 *    seam per adapter (`callSeam`). The app's `rop3VmFn`-shaped guard throws
 *    a greppable `rop3 host seam MISSING` error when a method the refactor
 *    has not exposed is asked for — adapters never poke session fields.
 *  - the RoP3 world input module (`src/game/rop3/cursor3.js`) is owned by a
 *    sibling job; when absent the world tap seam throws the greppable
 *    `rop3 world input MISSING: …` error instead of faking a cursor.
 *
 * ctx contract: same as contract.js plus `ctx.touchLayouts` / `ctx.touch()`
 * (decoded td/ banks the shell surfaces hit-test from — main menu is a
 * documented exception computing its own rows), `ctx.content()` (t/ banks)
 * and `ctx.assets()` (resolved RoP3 art bundle: banks / spriteCells / font).
 *
 * Dataset keys: rop3TitlePhase/…, rop3GameOver…, rop3Credits…, rop3Hud…,
 * rop3Menu…, rop3Collection…, rop3Audio…, rop3Save… (each adapter's header).
 */
import { createRoP3AudioAdapter } from '../core/audio-policy.js';
import { isRoP3PatchEnabled, fireRoP3Patch, applyRoP3Patch } from '../core/patches/policy.js';
import { createRoP3SavesAdapter } from './saves.js';
import { DEFAULT_TICK_MS as ROP2_HOST_TICK_MS } from '../../../platform/primitives/frame-clock.js';
import { makePublisher, callSeam, clientPointer, jsonCap, SURFACE_ADAPTER_LIFECYCLE as ROP2_ADAPTER_LIFECYCLE } from '../../../platform/shell/surface-contract.js';
import {
  ROP3_KEYS, isOkKey, isCancelKey, cursorTapOutcome,
} from './frames.js';
import {
  createYesNo, tapYesNo, keyYesNo,
  createMessagePopup, keyPressPopupMsg, ROP3_POPUP_MSG,
  describeRoP3PopupMsgDraw, paintRoP3PopupMsg, CONFIRM_PAGE, confirmActFromPage,
} from './popup.js';
import {
  createRoP3QuickSaveMachine, SAVE_STEP,
} from './quicksave.js';
import {
  ROP3_TITLE_MOT, describeRoP3TitleDraw, stepTitleCells,
} from '../render/title.js';
import {
  ROP3_MAINMENU_ROWS, createMainMenu, mainMenuCheckTouch,
  mainMenuKeyPressed, mainMenuActivate, describeRoP3MainMenuDraw,
  paintRoP3MainMenuNative,
} from '../render/mainmenu.js';
import { describeRoP3QuickSaveBand } from '../render/menu.js';
import {
  ROP3_STARTMENU_ROWS, createStartMenu, startMenuCheckTouch,
  startMenuKeyPressed, startMenuActivate, resolveConfirm as resolveStartConfirm,
  describeRoP3StartMenuDraw,
} from '../render/startmenu.js';
import {
  createRoP3GameOverState, advanceRoP3GameOver, roP3GameOverDismiss,
  roP3GameOverRenderFrame, paintRoP3GameOverPlan,
  ROP3_GAMEOVER_STATE, ROP3_GAMEOVER_LCD,
} from '../render/gameover.js';
import {
  createRoP3CreditsState, stepRoP3Credits, roP3CreditsKeyPress,
  describeRoP3CreditsDraw, paintRoP3CreditsPlan, rope3LineCount,
} from '../render/credits.js';
import { hudTapKey } from '../core/hud-input.js';
import { charTapOutcome, charInfoTapOutcome, charDscTapOutcome } from '../render/secondary.js';
import {
  ROP3_COLLMAIN, ROP3_COLLMAIN_ROUTES, ROP3_ENDING_MENU,
  collMainTapOutcome, endingTapOutcome, endDscTapOutcome,
} from '../render/collection.js';
import { keywordDscTapOutcome } from './keyword.js';
import { layoutRoP3Text, drawRoP3Page } from '../render/text.js';
import { rop3Cells, rop3DrawWalk, rop3DrawGlyph, rop3DrawOutlineGlyphs } from '../render/textbox.js';
import { rop3Css565, dmFillRectBlendingRGB3 } from '../render/prim565.js';
import { blitRop3Image } from '../render/index.js';
import { createRoP3SelectAdapter } from './select.js';
import { describeRoP3StartConfirmDraw, describeRoP3QuitMenuDraw } from '../render/startconfirm.js';
import {
  createRoP3NetGlobals, rop3NetInitGlobal, rop3SetRankType, rop3SetServerType,
  rop3SetSmsAccept, rop3SetMyData, rop3SendRank, rop3SendCommon,
  rop3NetLibCB, rop3MtxResult, rop3InsertItem, ROP3_CASH_PRICE,
} from '../core/net-packet-codec.js';
import { createRoP3OfflineService } from './offline-service.js';
import { rop3NetErrorOutcome } from '../core/net-errors.js';
import {
  ROP3_INQUERY, createInqueryMenu, openInqueryMenu, inqueryMenuKeyPressed,
  inqueryMenuCheckTouchByAct, describeRoP3Inquery, rop3InqueryInputOpen,
  createCommMenu, openCommMenu, commMenuKeyPressed, commMenuCheckTouch, describeRoP3Comm, rop3CommInputOpen,
  createCashMain, openCashMain, cashMainKeyPressed, cashMainCheckTouchByAct, describeRoP3Cash, rop3CashInputOpen,
  createRankMain, openRankMain, rankMainKeyPressed, rankMainCheckTouch, describeRoP3Rank, rop3RankInputOpen,
  createSurveyMain, openSurveyMain, surveyMainKeyPressed, surveyMainCheckTouchByAct, describeRoP3Survey, rop3SurveyInputOpen,
  createSurveyQ, openSurveyQ, surveyQKeyPressed, surveyQCheckTouchByAct, surveyQIds, describeRoP3SurveyQ, rop3SurveyQInputOpen,
} from '../render/frontmenu.js';
import {
  createNetMenu, rop3NetChangeState, rop3NetKey, rop3NetTouch,
  rop3NetCheckConnTime, rop3NetConnectBegin, rop3NetHideNotify,
} from '../render/netmenu.js';
import { describeRoP3NetMenuCalls } from '../render/netmenu-draw.js';
import {
  nbCmEffState, nbChangeCmEff, nbSetMenu, nbKeyUpDownRow, nbKeyLeftRight,
} from '../render/notebook.js';

const s8 = (v) => (v << 24) >> 24;
const s16 = (v) => (v << 16) >> 16;
const u8 = (v) => v & 0xff;

export { createRoP3AudioAdapter, createRoP3SavesAdapter };
export { createRoP3SelectAdapter } from './select.js';
export { createRoP3OfflineService } from './offline-service.js';
export * as rop3NetPackets from '../core/net-packet-codec.js';
export const ROP3_ADAPTER_LIFECYCLE = ROP2_ADAPTER_LIFECYCLE;
export const ROP3_HOST_TICK_MS = ROP2_HOST_TICK_MS;

/** Host key name -> RoP3 native key code (frames.js ROP3_KEYS). */
export function roP3KeyCode(name) {
  switch (name) {
    case 'OK': return ROP3_KEYS.OK;
    case 'CLR': return ROP3_KEYS.CANCEL;
    case 'up': return ROP3_KEYS.UP;
    case 'down': return ROP3_KEYS.DOWN;
    case 'left': return ROP3_KEYS.LEFT;
    case 'right': return ROP3_KEYS.RIGHT;
    default: return null;
  }
}

/* ------------------------------- paint ---------------------------------- */
/** Lightweight replay for the RoP3 shell plans whose committed module ships a
 *  describe() but no canvas painter (title / main menu / start menu). It draws
 *  ONLY ops it can prove from the supplied art bundle and returns an audit;
 *  a missing REQUIRED asset throws (fail closed), never a silently blank
 *  frame. `assets` = { banks:{recordName:image|image[]}, spriteCells:{KEY:image[]},
 *  spriteImages:{KEY:image[]}, sprites:{KEY:record}, font:{font,layout,drawPage} }. */
export function paintRoP3Plan(ctx, plan, assets = {}) {
  if (!plan || !Array.isArray(plan.draws)) throw new Error('rop3 paint: not a shell plan');
  const audit = { kind: plan.kind, ops: 0 };
  const font = assets.font ?? null;
  const drawText = (text, x, y, color, mode) => {
    if (!font?.font || typeof font.layout !== 'function') return false;
    const laid = font.layout(String(text), { font: font.font, width: 240, maxLines: 999, defaultColor: color });
    const line = laid.pages[0]?.lines?.[0];
    if (!line) return false;
    const off = mode === 'center' ? (line.width >= 240 ? 0 : (240 - line.width) >> 1) : 0;
    font.drawPage(ctx, font.font, { lines: [{ ...line, lineIndex: 0 }] }, mode === 'center' ? (x - 120) + off : x, y, {});
    return true;
  };
  // [P3-C25] HF_DrawTextAnchorH2 @0x67d78 — the confirm / result-card bodies: MainMenu_drawYesNoPop
  // @0x6f25c and MainMenu_drawOkPop @0x6f330 pass the WHOLE bank body with wrap W<=0xf0 ? W-0x14 : 0xdc
  // (@0x6f1ec-@0x6f204) and anchor 1 (@0x6f248 / @0x6f2f8): ';' breaks (@0x67f48), the wrap width
  // breaks, every line is centred on x by its own HF_GetWidth2, rows 16 px apart (@0x6810c).
  // [TS-05] MainMenu_drawSubTitle @0x6eb4c is HF_DrawTextAnchorH anchor 0 (@0x6eba0 / @0x6ebb8) ->
  // HF_DrawText3 width 0x3e8 (@0x68b54): the pen starts AT x. Both are the rop3DrawWalk +
  // rop3DrawGlyph pair, pixel-identical to the original (Unicorn; tests/rop3-parity-lifecycle).
  const drawWalk = (text, x, y, color, anchor, width) => {
    const bitmap = font?.font;
    if (!bitmap || typeof bitmap.glyphForChar !== 'function') return 0;
    const walk = rop3DrawWalk(rop3Cells(String(text ?? '')), { width, anchor, x, y, baseColor: color });
    for (const g of walk.glyphs) rop3DrawGlyph(ctx, bitmap, g.char, g.x, g.y, g.color);
    (audit.textLines ??= []).push(walk.lines);
    return walk.lines;
  };
  const shell = { ctx, audit, font, assets, drawText, drawWalk };
  for (const d of plan.draws) {
    if (paintShellBgOp(shell, d)) {
      audit.ops += 1;
    } else if (d.kind === 'mm-row' || d.kind === 'sm-row') {
      ctx.globalAlpha = 1;
      if (d.selected) { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(d.x, d.y, d.w, d.h); }
      if (d.label) drawText(d.label, d.x + (d.w >> 1), d.y + 5, '#e8e8e8', 'center');
      audit.ops += 1;
    } else if (paintShellTextOutlineOp(shell, d)) {
      audit.ops += 1;
    } else if (d.kind === 'rect') {
      // DM_DrawRectRGB outline (start-menu read-data frame).
      ctx.globalAlpha = 1;
      ctx.strokeStyle = d.color ?? '#fff';
      ctx.strokeRect(d.x + 0.5, d.y + 0.5, d.w - 1, d.h - 1);
      audit.ops += 1;
    } else if (d.kind === 'marker') {
      // Native art this replay cannot prove from the bundle (MenuFrame_drawCMEff
      // cursor, _cMMImage title): recorded in the audit, never invented.
      audit.markers = (audit.markers ?? 0) + 1;
    } else if (d.kind === 'popup-msg') {
      // The t/T_SYS notice word (MenuFrame_setPopupMsg bank lookup).
      drawText(d.text, d.x, d.y, d.color ?? '#ffffff', d.mode === 'center' ? 'center' : 'left');
      audit.ops += 1;
    } else if (paintShellImageOp(shell, d)) {
      audit.ops += 1;
    } else {
      throw new Error(`rop3 paint: unknown shell op "${d.kind}" (fail closed)`);
    }
  }
  return audit;
}

function firstImage(value) {
  if (!value) return null;
  return Array.isArray(value) ? value.find(Boolean) ?? null : value;
}

/** Background-fill shell ops (clear/fill/menu-bg, overlay, popup-frame). */
function paintShellBgOp(shell, d) {
  const { ctx } = shell;
  if (d.kind === 'clear' || d.kind === 'fill' || d.kind === 'menu-bg') {
    ctx.globalAlpha = 1;
    ctx.fillStyle = d.color ?? '#000';
    ctx.fillRect(d.x ?? 0, d.y ?? 0, d.w ?? 240, d.h ?? 400);
    return true;
  }
  if (d.kind === 'overlay') {
    if (d.blend === 3) {
      dmFillRectBlendingRGB3(ctx, d.x, d.y, d.w, d.h, 3, d.color ?? '#dfdfdf');
    } else {
      ctx.globalAlpha = Math.max(0, Math.min(1, (d.alphaPct ?? 100) / 100));
      ctx.fillStyle = d.color ?? '#000';
      ctx.fillRect(d.x, d.y, d.w, d.h);
      ctx.globalAlpha = 1;
    }
    return true;
  }
  if (d.kind === 'popup-frame') {
    // MenuFrame_drawPopupFrame style 1 (the message-notice body).
    ctx.globalAlpha = Math.max(0, Math.min(1, (d.alphaPct ?? 100) / 100));
    ctx.fillStyle = '#000';
    ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.globalAlpha = 1;
    return true;
  }
  return false;
}

/** text-outline shell op: HF_DrawTextOutline / anchored walk / centered text. */
function paintShellTextOutlineOp(shell, d) {
  if (d.kind !== 'text-outline') return false;
  const { ctx, font, drawText, drawWalk } = shell;
  if (Number.isInteger(d.outline)) {
    // ORIGINAL-BUG P3-S09-11: MainMenu_drawYesNo / drawOkPop draw the
    // SELECTED label through HF_DrawTextOutline @0x662dc, one glyph's
    // outline + fill at a time. The yes/no outline word is the label's
    // Text_getTextSize @0x8f448 byte length (black for the shipped
    // labels); the result-card OK uses the explicit 0x37322a.
    const bitmap = font?.font;
    if (bitmap && typeof bitmap.glyphForChar === 'function') {
      const width = Number.isInteger(d.wrap) ? d.wrap : 0x3e8;
      const walk = rop3DrawWalk(rop3Cells(String(d.text ?? '')), { width, anchor: d.mode === 1 ? 1 : 0, x: d.x, y: d.y, baseColor: d.fill ?? '#fff' });
      rop3DrawOutlineGlyphs(ctx, bitmap, walk.glyphs, rop3Css565(d.outline), rop3Css565);
    }
  } else if (Number.isInteger(d.wrap)) drawWalk(d.text, d.x, d.y, d.fill ?? '#fff', d.mode === 1 ? 1 : 0, d.wrap);
  else if (d.mode !== 1) drawWalk(d.text, d.x, d.y, d.fill ?? '#fff', 0, 0x3e8); // HF_DrawTextAnchorH anchor 0
  else drawText(d.text, d.x, d.y, d.fill ?? '#fff', 'center');
  return true;
}

/** gm-image / sprite shell ops, blitted through the fb-aware helper. */
function paintShellImageOp(shell, d) {
  if (d.kind === 'gm-image') {
    const name = d.bank === 'EA' ? 'i/IMG_EA' : d.bank === 'GRADE' ? 'i/IMG_GRADE_12' : 'i/IMG_TITLE_GRA';
    const img = firstImage(shell.assets.banks?.[name]);
    if (!img) throw new Error(`rop3 paint: gm-image ${name} missing (fail closed)`);
    blitRop3Image(shell.ctx, img, d.x, d.y);
    return true;
  }
  if (d.kind === 'sprite') {
    const cells = shell.assets.spriteCells?.[d.sprite] ?? shell.assets.banks?.[d.sprite];
    const img = Array.isArray(cells) ? cells[d.cell | 0] ?? cells[0] : cells;
    if (!img) throw new Error(`rop3 paint: sprite ${d.sprite} missing (fail closed)`);
    blitRop3Image(shell.ctx, img, d.x, d.y);
    return true;
  }
  return false;
}

/** Compose a text-bank lookup for shell labels (t/ banks, no placeholder). */
function bankText(content, bankName, id) {
  const bank = content?.textBanks?.[bankName] ?? content?.t?.[bankName];
  const entries = bank?.entries ?? bank;
  const v = entries?.[id];
  return typeof v === 'string' && v.length > 0 ? v : null;
}

/* ------------------------- front of house: title ------------------------ */
/** Native title + main menu + start menu + Yes/No confirm (Title_goNextState
 *  @0x3fedc ALWAYS hands off to LoadFrame_setLoadWhat(5) = MAIN MENU).
 *
 * ctx.session SEAM (all guarded via callSeam):
 *  titleActivate(target)  'start' | 'new-game' | 'collection' | 'help' | 'optmain' |
 *                         'confirm:<restart|gameinit>:save' (GameData_loadDataType(2|3) at the 예 answer, before the result card) |
 *                         'confirm:<restart|continue|gameinit>:<yes|no>'
 *  titleHasSave()         start-menu save branch (StartMenu_select @0x8ed88)
 *  titleOnPhase(phase)    observer ('title'|'menu'|'start'|'start-cancel'|'confirm'|'exit')
 *  titleTouchSfx(id)      row MOVE by touch on MainMenu / StartMenu -> SM_PlayEff(id, 0)
 *
 * Dataset keys: rop3TitlePhase, rop3TitleSel, rop3TitleTarget,
 * rop3TitleEvent, rop3TitlePaint, rop3TitleError, rop3TitleRefusal.
 */
export function createRoP3TitleAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const state = {
    mounted: false,
    phase: 'title',
    motion: ROP3_TITLE_MOT.IDLE,
    cell: 0,
    menu: createMainMenu(),
    startMenu: createStartMenu(),
    confirmKind: null,
    yesno: null,
    quit: null, // MainMenu QuitMenu (@0x6f764): _isYesNoLSel, 0 = 아니오
    popup: null, // excluded-row refusal (message popup, bank 0)
    seamBlocked: false,
    inFlightPaint: null,
    touch: null, // MainFrame_setTouchPoint @0x6e0f4: ONE pending point, consumed by the Render tail
    actCode: -1, // stuOnEvent @0x8fc5c / stuInitActCode @0x8fe18
  };
  let titlePoint = null;
  let titlePointEpoch = 0;
  function clearTitlePoint() {
    titlePoint = null;
    titlePointEpoch += 1;
    state.touch = null; // MainFrame_initTouchPoint @0x6e1d8
    state.actCode = -1; // stuInitActCode @0x8fe18
  }
  // Native title owner (boot.paintTitle / boot.titleKey): Title_Render
  // @0x3ff88 paints AND steps one frame per game tick; Title_KeyPressed
  // @0x3ff44 switches on the motion byte, never the key. When supplied, the
  // 'title' phase is driven ONLY through it (the legacy one-tap shortcut and
  // container blit below are the seam-less fallback for unit doubles).
  const titleNative = ctx.titleNative && typeof ctx.titleNative.paint === 'function'
    && typeof ctx.titleNative.key === 'function' ? ctx.titleNative : null;
  // MainMenu_Render @0x70c4c owner (boot.paintMainMenu), one frame per tick.
  const nativeMenu = () => !!titleNative && typeof titleNative.paintMenu === 'function';
  // StartMenu_Render @0x8ebb8 owner (boot.paintStartMenu); input only on the
  // settled paper (StartMenu_KeyPressed @0x8ee40 / Render gate @0x8ebd8).
  const nativeStart = () => !!titleNative && typeof titleNative.paintStart === 'function';
  // StartMenu_RenderCommon @0x8e9e0 / RestartQ_Render @0x8e590 /
  // RestartSaved_Render @0x8e42c / InitComp_Render @0x8e384 owner
  // (boot.paintStartConfirm): a native confirmation frame per tick.
  const nativeConfirm = () => !!titleNative && typeof titleNative.paintConfirm === 'function';
  // QuitMenu_Render @0x6f8fc owner (boot.paintQuitMenu).
  const nativeQuit = () => !!titleNative && typeof titleNative.paintQuit === 'function';
  const startLabels = () => ROP3_STARTMENU_ROWS.map((r) => bankText(ctx.content?.() ?? null, 't/T_MAINM', r.textId) ?? '');
  const startBlocked = () => nativeStart() && typeof titleNative.startReady === 'function' && !titleNative.startReady();
  function nativeTitleKey(code) {
    let r = 'title';
    try { r = titleNative.key(code); } catch (error) { publish('rop3TitleError', String(error?.message ?? error)); }
    if (r === 'menu') { toMenu({ deferAudio: true }); return 'title-to-menu'; }
    raise('title-key');
    return r === 'loader' ? 'loader' : 'title-key';
  }

  function raise(event) { publish('rop3TitleEvent', event ?? ''); }

  function toMenu(opts = false) {
    const full = typeof opts === 'boolean' ? opts : opts?.full === true;
    const deferAudio = typeof opts === 'object' && opts?.deferAudio === true;
    // MainMenu_OnMsgOpen(0) from the start menu (@0x8eebc) skips initVal: the
    // main-menu cursor survives; only the title entry (OnMsgOpen(1)) resets.
    // MainMenu_OnMsgOpen @0x71368 -> stuSetPage(3) @0x90154 -> ElementPointXY @0x6e298.
    clearTitlePoint();
    const fromStart = state.phase === 'start';
    state.phase = 'menu';
    if (!fromStart || full) state.menu = createMainMenu();
    if (titleNative && typeof titleNative.resetMenu === 'function') titleNative.resetMenu(full || !fromStart);
    publish('rop3TitlePhase', 'menu');
    raise('to-menu');
    callSeam(ctx.session, 'titleOnPhase', 'menu', { deferAudio });
  }
  /** [P3-C49] StartMenu_KeyPressed -16 @0x8ee64-@0x8eebc: restore the LOADED BGM latch from the top
   *  (@0x8ee9c-@0x8eeb0), then MainMenu_OnMsgOpen(0) (no audio of its own). */
  function cancelStartToMenu() {
    callSeam(ctx.session, 'titleOnPhase', 'start-cancel');
    toMenu();
  }
  function toStart() {
    // StartMenu_OnMsgOpen @0x8f04c -> stuSetPage(4) @0x90154 -> ElementPointXY @0x6e298.
    clearTitlePoint();
    state.phase = 'start';
    state.startMenu = createStartMenu();
    state.startMenu.menu.curSel = callSeam(ctx.session, 'titleHasSave') ? 1 : 0;
    if (nativeStart()) { titleNative.openStart(); publish('rop3StartReady', '0'); }
    // [rop3-parity-lifecycle] StartMenu_initVal @0x8ef54-@0x8efb0: with a run
    // saved, loadDGameData(0) + loadKGameData land in RAM (the collection and
    // the read-data panel read them) and _iMnMapFloor/_chTime are computed.
    callSeam(ctx.session, 'titleStartMenuInit');
    publish('rop3TitlePhase', 'start');
    callSeam(ctx.session, 'titleOnPhase', 'start');
  }
  /** MainMenu_KeyPressed -16 @0x71128 -> QuitMenu_OnMsgOpen @0x6f764: paper
   *  0x11 (@0x6f768), CMEff(0,1) (@0x6f77c), _isYesNoLSel := 0 (@0x6f7c0,
   *  아니오), the QuitMenu element handlers (@0x6f7d0) and stuSetPage(0x1b)
   *  (@0x6f7d4) = td/T_D_MM page 27. */
  function openQuitMenu() {
    clearTitlePoint();
    state.phase = 'quitmenu';
    state.quit = createYesNo({ isYesNoLSel: 0 });
    if (nativeQuit() && typeof titleNative.openQuit === 'function') titleNative.openQuit();
    publish('rop3TitlePhase', 'quitmenu');
    raise('quit-menu');
    callSeam(ctx.session, 'titleOnPhase', 'quitmenu');
  }
  /** QuitMenu_KeyPressed 0x71448 / checkTouchPoint 0x6f640 cancel arms and
   *  아니오: MainMenu_OnMsgOpen(0) @0x712e0 — no initVal, cursor survives;
   *  the menu BGM was never stopped by QuitMenu_OnMsgOpen. */
  function quitMenuToMenu() {
    clearTitlePoint();
    state.quit = null;
    state.phase = 'menu';
    if (titleNative && typeof titleNative.resetMenu === 'function') titleNative.resetMenu();
    publish('rop3TitlePhase', 'menu');
    raise('quit-to-menu');
    callSeam(ctx.session, 'titleOnPhase', 'menu', { silent: true });
  }
  function quitMenuAnswer(choice) {
    if (choice === 0) { // QuitMenu_KeyPressed @0x71488: MC_knlExit(0x1b)
      seamActivate('exit');
      quitMenuToMenu();
      return 'quit-yes';
    }
    quitMenuToMenu(); // @0x714a0 -> MainMenu_OnMsgOpen(0)
    return 'quit-no';
  }
  function quitMenuKey(key) {
    if (key === 'CLR') { quitMenuToMenu(); return 'quit-no'; } // @0x71494..@0x714a0
    const r = keyYesNo(state.quit, roP3KeyCode(key));
    if (!r.consumed) return 'none';
    state.quit = r.state;
    if (!r.answered) {
      if (nativeQuit() && typeof titleNative.quitMoved === 'function') titleNative.quitMoved();
      raise('quit-move');
      return 'quit-move';
    }
    return quitMenuAnswer(r.choice === 'cancel' ? 1 : r.choice);
  }
  function quitMenuTap(lx, ly, presetAct = undefined) {
    const page = touchPage('td/T_D_MM')?.pages?.[27] ?? null;
    if (!page) { publish('rop3TitleError', 'rop3 title: td/T_D_MM page 27 missing (QuitMenu hit test unavailable)'); return 'none'; }
    const act = presetAct !== undefined ? presetAct : zoneAct(page, lx, ly);
    if (act === 15000) { quitMenuToMenu(); raise('quit-cancel'); return 'cancel'; } // @0x6f6e8 (-16)
    const side = act === 15001 ? 0 : act === 15002 ? 1 : -1; // 예 / 아니오 zones
    if (side < 0) return 'none';
    const r = tapYesNo(state.quit, side); // @0x6f6d0 / @0x6f698: move first
    state.quit = r.answered ? state.quit : r;
    if (r.outcome === 'move') {
      if (nativeQuit() && typeof titleNative.quitMoved === 'function') titleNative.quitMoved();
      raise(`quit-move:${side}`);
      return 'move';
    }
    if (r.answered) return quitMenuAnswer(r.choice);
    return 'none';
  }
  function toConfirm(kind) {
    // RestartMenu 0x8c5f0, RestartQ 0x8c558, ContinueMenu 0x8c4c0, GameInit 0x8c428
    // all tail to stuSetPage 0x90154 -> MainFrame_ElementPointXY 0x6e298 ->
    // MainFrame_initTouchPoint 0x6e1d8 + stuClear 0x8fe3c.
    clearTitlePoint();
    state.phase = 'confirm';
    state.confirmKind = kind;
    // [rop3-parity-lifecycle] ContinueMenu_OnMsgOpen @0x8c458 stores
    // _isYesNoLSel = 1; RestartMenu (@0x8c588), RestartQ (@0x8c4f0) and
    // GameInit (@0x8c3c0) store 0 — the cursor opens on 아니오.
    state.yesno = createYesNo({ isYesNoLSel: kind === 'continue' ? 1 : 0 });
    // Every confirm OnMsgOpen: MenuFrame_changeCMCursorEff(0, 1) @0x77258.
    if (nativeConfirm() && typeof titleNative.openConfirm === 'function') titleNative.openConfirm(kind);
    publish('rop3TitlePhase', 'confirm');
    callSeam(ctx.session, 'titleOnPhase', 'confirm');
  }
  function backToStart() {
    // StartMenu_OnMsgOpen(0) @0x8efe8..0x8f04c -> stuSetPage(4) @0x90154: no initVal, paper straight to 0x11.
    clearTitlePoint();
    if (nativeStart()) { titleNative.openStart(false); publish('rop3StartReady', '0'); }
    state.phase = 'start';
    state.confirmKind = null;
    state.yesno = null;
    publish('rop3TitlePhase', 'start');
    callSeam(ctx.session, 'titleOnPhase', 'start');
  }

  function showRefusal(text) {
    state.popup = createMessagePopup({ bank: 0, msgId: ROP3_POPUP_MSG.NO_SAVE_SPECIAL, width: 0x50, text });
    publish('rop3TitleRefusal', text);
  }

  /** The ONLY way a title action reaches the host; an absent seam is
   *  published as a greppable refusal, never swallowed. */
  function seamActivate(target) {
    const session = ctx.session;
    if (typeof session?.titleActivate !== 'function') {
      state.seamBlocked = true;
      publish('rop3TitleError', `rop3 host title: seam REFUSED "${target}" — session.titleActivate is missing`);
      return false;
    }
    try {
      session.titleActivate(target);
    } catch (error) {
      state.seamBlocked = true;
      publish('rop3TitleError', `rop3 host title: seam REFUSED "${target}" — ${String(error?.message ?? error)}`);
      return false;
    }
    clearTitlePoint();
    state.seamBlocked = false;
    publish('rop3TitleError', '');
    return true;
  }

  function activateStart() {
    const hasSave = callSeam(ctx.session, 'titleHasSave') === true;
    const act = startMenuActivate(state.startMenu, { hasSave });
    publish('rop3TitleTarget', act.op === 'refuse' ? act.target : (act.confirm ?? act.target ?? act.op));
    if (act.op === 'new-game-direct') return seamActivate('new-game') ? 'activate:new-game' : 'activate:new-game:seam-refused';
    if (act.op === 'confirm') { toConfirm(act.confirm); return `confirm:${act.confirm}`; }
    if (act.op === 'open') { seamActivate(act.target); return `activate:${act.target}`; }
    if (act.op === 'refuse') { showRefusal(act.notice?.text ?? ''); return `refuse:${act.target}`; }
    return 'none';
  }

  function activateMain() {
    const act = mainMenuActivate(state.menu);
    publish('rop3TitleTarget', act.target ?? '');
    if (act.op === 'open' && act.target === 'start') { toStart(); return 'activate-start-menu'; }
    if (act.op === 'open') { seamActivate(act.target); return `activate:${act.target}`; }
    if (act.op === 'refuse') { showRefusal(act.notice?.text ?? ''); return `refuse:${act.target}`; }
    return 'none';
  }

  function resolveConfirm(choice) {
    const kind = state.confirmKind;
    const out = resolveStartConfirm(kind, choice);
    state.confirmKind = null;
    state.yesno = null;
    raise(`confirm-${kind}-${choice === 0 ? 'yes' : 'no'}`);
    if (out.verdict === 'back') { backToStart(); return 'confirm-back'; }
    // [rop3-parity-lifecycle] RestartMenu_KeyPressed @0x8f35c: 예 opens
    // RestartQ_OnMsgOpen(1) @0x8f364 (the 'first map is auto-saved' body
    // 0xb); only RestartQ's 예 runs GameData_loadDataType(2) @0x8f2e0.
    if (kind === 'restart') { toConfirm('restartQ'); return 'confirm:restartQ'; }
    // [P3-C26] RestartQ 예 @0x8f2dc/@0x8f2e0 runs GameData_loadDataType(2) and only then opens
    // RestartSaved (@0x8f2e8); GameInit 예 @0x8f1d8/@0x8f1dc runs loadDataType(3) before InitComp
    // (@0x8f1e4). The reset and every write land NOW; the card's key / any-tap (@0x8e380/@0x8e348,
    // ElementAnyPointOK) is LoadFrame lw3 only.
    if (kind === 'restartQ' || kind === 'gameinit') {
      if (!seamActivate(kind === 'restartQ' ? 'confirm:restart:save' : 'confirm:gameinit:save')) {
        backToStart();
        return 'confirm-seam-refused';
      }
      clearTitlePoint();
      state.phase = 'message';
      state.messageKind = kind === 'restartQ' ? 'restartSaved' : 'initComp';
      // RestartSaved_OnMsgOpen @0x8e2a8 / InitComp_OnMsgOpen @0x8e21c both call
      // MenuFrame_changeCMCursorEff(0, 1) @0x77258.
      if (nativeConfirm() && typeof titleNative.openConfirm === 'function') titleNative.openConfirm(state.messageKind);
      publish('rop3TitlePhase', 'message');
      callSeam(ctx.session, 'titleOnPhase', 'message');
      return `message:${state.messageKind}`;
    }
    const target = kind === 'restartQ'
      ? `confirm:restart:${choice === 0 ? 'yes' : 'no'}`
      : `confirm:${kind}:${choice === 0 ? 'yes' : 'no'}`;
    // Continue/restart answers are the run-start triggers; the host owns the
    // saves.loadRun order (createRoP3RunDriver).
    const ok = seamActivate(target);
    if (kind === 'continue' || kind === 'restartQ') {
      const label = kind === 'restartQ' ? 'restart' : kind;
      backToStart();
      return ok ? `confirm-${label}-yes` : 'confirm-seam-refused';
    }
    backToStart();
    return ok ? `confirm-${kind}` : 'confirm-seam-refused';
  }

  function resolveMessage() {
    const kind = state.messageKind;
    state.messageKind = null;
    const target = kind === 'restartSaved' ? 'confirm:restart:yes' : 'confirm:gameinit:yes';
    const ok = seamActivate(target);
    backToStart();
    return ok ? (kind === 'restartSaved' ? 'confirm-restart-yes' : 'confirm-gameinit') : 'confirm-seam-refused';
  }

  function touchPage(pageName) {
    const layouts = typeof ctx.touch === 'function' ? ctx.touch() : ctx.touchLayouts;
    return layouts?.[pageName] ?? null;
  }

  // Half-open zone lookup (the start-menu path's rule).
  const zoneAct = (page, lx, ly) => {
    const z = page.zones.find((zn) => lx - (page.originX ?? 0) >= zn.x1 && lx - (page.originX ?? 0) < zn.x2
      && ly - (page.originY ?? 0) >= zn.y1 && ly - (page.originY ?? 0) < zn.y2);
    return z ? z.act : -1;
  };

  /** A raw native key on the main menu (the page-3 softkey's 0x23 and the
   *  keyboard '#'): only the survey open is new here; everything else is
   *  the handleKey path's business. */
  function nativeMenuKey(code) {
    if (state.phase === 'title' && !state.popup) {
      if (titleNative) return nativeTitleKey(code);
      toMenu({ deferAudio: true }); return 'title-to-menu';
    }
    if (state.phase !== 'menu' || state.popup) return 'none';
    const r = mainMenuKeyPressed(state.menu, code);
    publish('rop3TitleSel', String(state.menu.menu.curSel));
    if (r.verdict === 'open' && r.target === 'surveymain') { seamActivate('surveymain'); return 'activate:surveymain'; }
    return 'none';
  }

  // MainFrame_setTouchPoint 0x6e0f4 keeps the first positive X (0x6e11c).
  // stuOnEvent overwrites the act on every DOWN. stuSetPage 0x90154 ->
  // MainFrame_ElementPointXY 0x6e298 -> MainFrame_initTouchPoint 0x6e1d8
  // clears XY and act on each page/element installation. MainMenu_Render
  // 0x70c4c, StartMenu_Render 0x8ebb8, StartMenu_RenderCommon 0x8e9e0 and
  // QuitMenu_Render 0x6f8fc consume that point at the render tail.
  function retainTitlePoint(lx, ly, act) {
    if (
      titlePoint
      && titlePoint.epoch === titlePointEpoch
      && titlePoint.phase === state.phase
      && titlePoint.confirmKind === state.confirmKind
      && titlePoint.x > 0
    ) {
      titlePoint.act = act;
      return 'touch-dropped';
    }
    titlePoint = {
      x: lx,
      y: ly,
      act,
      phase: state.phase,
      confirmKind: state.confirmKind,
      epoch: titlePointEpoch,
    };
    return 'touch-pending';
  }
  function claimTitlePoint(expectedEpoch = titlePointEpoch) {
    if (!state.mounted || expectedEpoch !== titlePointEpoch) return null;
    const point = titlePoint;
    if (
      !point
      || point.epoch !== titlePointEpoch
      || point.phase !== state.phase
      || point.confirmKind !== state.confirmKind
    ) {
      titlePoint = null;
      return null;
    }
    // StartMenu_Render 0x8ebd8 / RenderCommon 0x8ea00 return while paperMot != 0x11
    // and do not clear the point. QuitMenu_Render 0x6f944 does the same.
    if ((state.phase === 'start' || state.phase === 'confirm') && startBlocked()) return null;
    if (state.phase === 'quitmenu' && typeof titleNative?.quitReady === 'function' && !titleNative.quitReady()) return null;
    titlePoint = null;
    return point;
  }
  function finishMenuPointer(lx, ly, act) {
    const r = mainMenuCheckTouch(state.menu, lx, ly, act);
    publish('rop3TitleSel', String(state.menu.menu.curSel));
    if (r.outcome === 'survey') return nativeMenuKey(r.key); // MainMenu_checkTouchPoint @0x70b18 -> MainFrame_KeyPressed(0x23) @0x70c28
    if (r.outcome === 'move') {
      const eff = state.menu.playEff; state.menu.playEff = null; // MainMenu_checkTouchPoint @0x70b70-@0x70b78
      if (eff) callSeam(ctx.session, 'titleTouchSfx', eff.id);
      if (nativeMenu() && typeof titleNative.menuMoved === 'function') titleNative.menuMoved(r.row);
      raise(`move:${r.row}`); return 'move';
    }
    if (r.outcome === 'activate') return activateMain();
    return 'none';
  }
  function finishStartPointer(act) {
    const r = startMenuCheckTouch(state.startMenu, act);
    publish('rop3TitleSel', String(state.startMenu.menu.curSel));
    if (r.outcome === 'cancel') { cancelStartToMenu(); raise('start-back'); return 'cancel-to-menu'; }
    if (r.outcome === 'move') {
      const eff = state.startMenu.playEff; state.startMenu.playEff = null;
      if (eff) callSeam(ctx.session, 'titleTouchSfx', eff.id);
      if (nativeStart()) titleNative.startMoved();
      raise(`start-move:${r.row}`); return 'move';
    }
    if (r.outcome === 'activate') return activateStart();
    return 'none';
  }
  function finishConfirmPointer(act) {
    const hit = confirmActFromPage(act);
    if (!hit) return 'none';
    if (hit.cancel) { backToStart(); raise('confirm-cancel'); return 'cancel-to-start'; }
    const r = tapYesNo(state.yesno, hit.side);
    state.yesno = r.answered ? state.yesno : r;
    if (r.outcome === 'move') {
      if (titleNative && typeof titleNative.startMoved === 'function') titleNative.startMoved();
      raise(`confirm-move:${hit.side}`); return 'move';
    }
    if (r.answered) return resolveConfirm(r.choice);
    return 'none';
  }
  function consumeTitlePoint(expectedEpoch = titlePointEpoch) {
    const point = claimTitlePoint(expectedEpoch);
    if (!point) return null;
    if (state.phase === 'menu') return finishMenuPointer(point.x, point.y, point.act);
    if (state.phase === 'start') return finishStartPointer(point.act);
    if (state.phase === 'confirm') return finishConfirmPointer(point.act);
    if (state.phase === 'quitmenu') return quitMenuTap(point.x, point.y, point.act);
    return null;
  }
  function startActAt(lx, ly) {
    const page4 = touchPage('td/T_D_MM')?.pages?.[4] ?? touchPage('td/T_D_MM')?.page4 ?? null;
    if (!page4) return { missing: true, act: -1 };
    const z = page4.zones.find((zn) => lx - page4.originX >= zn.x1 && lx - page4.originX < zn.x2
      && ly - page4.originY >= zn.y1 && ly - page4.originY < zn.y2);
    return { missing: false, act: z ? z.act : -1 };
  }

  function handlePointer(lx, ly) {
    if (!state.mounted || !Number.isFinite(lx) || !Number.isFinite(ly)) return null;
    if (state.popup) { return 'refusal-popup'; } // message popup swallows taps
    if (state.phase === 'title') {
      if (titleNative) return nativeTitleKey(ROP3_KEYS.OK); // MainFrame_PressAnyPointOK @0x6dc64: key -5
      toMenu({ deferAudio: true }); return 'title-to-menu';
    }
    if (state.phase === 'quitmenu') {
      const page = touchPage('td/T_D_MM')?.pages?.[27] ?? null;
      if (!page) return quitMenuTap(lx, ly);
      return retainTitlePoint(lx, ly, zoneAct(page, lx, ly));
    }
    if (state.phase === 'menu') {
      const page3 = touchPage('td/T_D_MM')?.pages?.[3] ?? null;
      const act = page3 ? zoneAct(page3, lx, ly) : -1;
      return retainTitlePoint(lx, ly, act);
    }
    if (state.phase === 'start') {
      const hit = startActAt(lx, ly);
      if (hit.missing) {
        if (startBlocked()) return 'paper-moving';
        publish('rop3TitleError', 'rop3 title: td/T_D_MM page 4 missing (start-menu hit test unavailable)');
        return 'none';
      }
      return retainTitlePoint(lx, ly, hit.act);
    }
    if (state.phase === 'message') return resolveMessage(); // MainFrame_ElementAnyPointOK
    if (state.phase === 'confirm') {
      // [S15-02] StartMenu_RenderCommon calls StartMenuCommon_checkTouchPoint
      // @0x8c268 on the page the confirm's OnMsgOpen attached (CONFIRM_PAGE:
      // restart 5 @0x8c5f0, restartQ 6 @0x8c558, continue/gameinit 8
      // @0x8c4c0/@0x8c428). act 15000 -> -16 (back to StartMenu), 15001/15002
      // -> the 예/아니오 cursor rule. Page 0 is the survey prompt's page.
      const pageIdx = CONFIRM_PAGE[state.confirmKind] ?? null;
      if (pageIdx === null) { publish('rop3TitleError', `rop3 title: no confirm page for "${String(state.confirmKind)}"`); return 'none'; }
      const td = touchPage('td/T_D_MM');
      const page = td?.pages?.[pageIdx] ?? td?.[`page${pageIdx}`] ?? null;
      if (!page) { publish('rop3TitleError', `rop3 title: td/T_D_MM page ${pageIdx} missing (confirm hit test unavailable)`); return 'none'; }
      const act = zoneAct(page, lx, ly);
      return retainTitlePoint(lx, ly, act);
    }
    return null;
  }

  function handleKey(key) {
    if (!state.mounted) return null;
    if (state.phase === 'title' && titleNative && !state.popup) return nativeTitleKey(roP3KeyCode(key) ?? 0);
    if (state.phase === 'quitmenu' && !state.popup) return quitMenuKey(key);
    // [TS-21] StartMenu_KeyPressed @0x8ee40-@0x8ee50: GameMenu_isMovingPaperMot returns BEFORE the -16 test
    // (@0x8ee64) — CLR is dropped while the start paper moves, like every other key.
    if (key === 'CLR' && state.phase === 'start' && !state.popup && startBlocked()) return 'paper-moving';
    // MainMenu_KeyPressed -16 @0x71128 -> QuitMenu_OnMsgOpen @0x6f764.
    if (key === 'CLR' && state.phase === 'menu' && !state.popup) { openQuitMenu(); return 'quit-menu'; }
    if (key === 'CLR') return dismiss() ? 'dismiss' : 'none';
    if (state.popup) {
      const r = keyPressPopupMsg(state.popup, roP3KeyCode(key) ?? (key === 'OK' ? ROP3_KEYS.OK : 0));
      if (r.closed) { state.popup = null; publish('rop3TitleRefusal', ''); return 'refusal-close'; }
      return 'refusal-swallow';
    }
    const code = roP3KeyCode(key);
    if (state.phase === 'title') { if (key === 'OK') { toMenu({ deferAudio: true }); return 'title-to-menu'; } return 'none'; }
    if (state.phase === 'menu') {
      if (key === 'OK' || key === 'up' || key === 'down') {
        const r = mainMenuKeyPressed(state.menu, code);
        publish('rop3TitleSel', String(state.menu.menu.curSel));
        if (r.verdict === 'move') {
          if (nativeMenu() && typeof titleNative.menuMoved === 'function') titleNative.menuMoved(state.menu.menu.curSel);
          return 'move';
        }
        if (r.verdict === 'open' && r.target === 'start') { toStart(); return 'activate-start-menu'; }
        if (r.verdict === 'open') { seamActivate(r.target); return `activate:${r.target}`; }
        if (r.verdict === 'refuse') { showRefusal(r.notice?.text ?? ''); return `refuse:${r.target ?? 'survey'}`; }
      }
      return 'none';
    }
    if (state.phase === 'start') {
      if (startBlocked()) return 'paper-moving';
      if (key === 'OK' || key === 'up' || key === 'down') {
        const before = state.startMenu.menu.curSel;
        const r = startMenuKeyPressed(state.startMenu, code, { hasSave: callSeam(ctx.session, 'titleHasSave') === true });
        publish('rop3TitleSel', String(state.startMenu.menu.curSel));
        if (r.verdict === 'move') { if (nativeStart() && state.startMenu.menu.curSel !== before) titleNative.startMoved(); return 'move'; }
        if (r.verdict === 'activate') return activateStart();
        if (r.verdict === 'refuse') { showRefusal(r.notice?.text ?? ''); return `refuse:${r.target}`; }
        if (r.verdict === 'cancel') { cancelStartToMenu(); return 'cancel-to-menu'; }
      }
      return 'none';
    }
    if (state.phase === 'message') {
      // InitComp/RestartSaved_KeyPressed: -16, 0x35 or -5 -> lw3; others inert.
      if (code === ROP3_KEYS.OK || code === ROP3_KEYS.CANCEL || code === 0x35) return resolveMessage();
      return 'none';
    }
    if (state.phase === 'confirm') {
      const r = keyYesNo(state.yesno, code);
      state.yesno = r.state;
      if (!r.consumed) return 'none';
      if (r.answered) return resolveConfirm(r.choice === 'cancel' ? 1 : r.choice);
      // MainMenu_KeyYesNoLR @0x6f4ec: MenuFrame_changeCMCursorEff(0, 0).
      if (titleNative && typeof titleNative.startMoved === 'function') titleNative.startMoved();
      return 'move';
    }
    return null;
  }

  function dismiss() {
    if (!state.mounted) return false;
    if (state.popup) { state.popup = null; publish('rop3TitleRefusal', ''); return true; }
    if (state.phase === 'message') { resolveMessage(); return true; } // -16 is a lw3 key here too
    if (state.phase === 'confirm') { backToStart(); raise('dismiss-confirm'); return true; }
    if (state.phase === 'start') { cancelStartToMenu(); raise('dismiss-start'); return true; }
    if (state.phase === 'quitmenu') { quitMenuToMenu(); raise('dismiss-quit'); return true; }
    if (state.phase === 'menu') { clearTitlePoint(); state.phase = 'title'; publish('rop3TitlePhase', 'title'); raise('dismiss-menu'); return true; }
    return false;
  }

  function currentPlan() {
    const content = ctx.content?.() ?? null;
    if (state.phase === 'title') return describeRoP3TitleDraw({ titleCell: state.cell, pressCell: state.cell, titleMotion: state.motion, pressMotion: state.motion });
    if (state.phase === 'quitmenu') {
      return describeRoP3QuitMenuDraw({
        yesNoSel: state.quit?.isYesNoLSel ?? 0,
        yesText: bankText(content, 't/T_SYS', 0) ?? '예',
        noText: bankText(content, 't/T_SYS', 1) ?? '아니오',
      });
    }
    if (state.phase === 'menu') {
      const labels = ROP3_MAINMENU_ROWS.map((r, i) => bankText(content, 't/T_MAINM', 0x1d + i) ?? r.target);
      return describeRoP3MainMenuDraw(state.menu, { labels });
    }
    if (state.phase === 'start') {
      const page4 = touchPage('td/T_D_MM')?.pages?.[4] ?? touchPage('td/T_D_MM')?.page4 ?? null;
      if (!page4) return null;
      const labels = ROP3_STARTMENU_ROWS.map((r) => bankText(content, 't/T_MAINM', r.textId) ?? r.target);
      return describeRoP3StartMenuDraw(page4, { labels, sel: state.startMenu.menu.curSel });
    }
    if (state.phase === 'confirm' || state.phase === 'message') {
      const texts = (bank, id) => bankText(content, bank === 5 ? 't/T_MAINM' : 't/T_SYS', id);
      const kind = state.phase === 'message' ? state.messageKind : state.confirmKind;
      return describeRoP3StartConfirmDraw({
        kind,
        yesNoSel: state.yesno?.isYesNoLSel ?? 0,
        texts,
        readData: callSeam(ctx.session, 'titleReadData'),
        policy: ctx.policy ?? null,
      });
    }
    return null;
  }

  function paint() {
    if (!state.mounted) return null;
    if (!ctx.ctx) {
      consumeTitlePoint();
      return null;
    }
    // The native title paints inside its own frame step (tick); the canvas
    // keeps that frame between ticks.
    if (state.phase === 'title' && titleNative && !state.popup) return { kind: 'rop3-title-native' };
    if (state.phase === 'menu' && nativeMenu() && !state.popup) return { kind: 'rop3-main-menu-native' };
    if (state.phase === 'start' && nativeStart() && !state.popup) return { kind: 'rop3-start-menu-native' };
    if ((state.phase === 'confirm' || state.phase === 'message') && nativeConfirm() && !state.popup) {
      // The native confirmation paints inside its own frame step (tick).
      return { kind: 'rop3-start-confirm-native' };
    }
    if (state.phase === 'quitmenu' && nativeQuit() && !state.popup) return { kind: 'rop3-quit-menu-native' };
    if (state.popup) {
      // MenuFrame_drawPopupMsg @0x7883c: the native i/MGR_GUI child-0x16 frame.
      const art = ctx.assets?.() ?? null;
      const gui = art?.banks?.['i/MGR_GUI'] ?? null;
      const img = Array.isArray(gui) ? gui[0x16] : null;
      if (!img) { publish('rop3TitleError', 'rop3 popup: i/MGR_GUI child 0x16 missing (fail closed)'); return null; }
      const W = ctx.ctx.canvas?.width ?? 240; const H = ctx.ctx.canvas?.height ?? 400;
      const plan = describeRoP3PopupMsgDraw({ CX: W >> 1, lcdH: H, gbmW: img.width, gbmH: img.height, text: state.popup.text });
      try { paintRoP3PopupMsg(ctx.ctx, plan, { gui, font: art?.font ?? null }); } catch (error) { publish('rop3TitleError', String(error?.message ?? error)); }
      publish('rop3TitlePaint', jsonCap({ kind: 'rop3-title-popup', msg: state.popup.text, y: plan.y }, 400));
      return { kind: 'rop3-title-popup' };
    }
    const plan = currentPlan();
    if (!plan) { consumeTitlePoint(); return null; }
    const assets = ctx.assets?.() ?? null;
    if (!assets) { publish('rop3TitleArt', 'pending'); consumeTitlePoint(); return null; }
    try {
      const audit = paintRoP3Plan(ctx.ctx, plan, assets);
      publish('rop3TitlePaint', jsonCap(audit, 900));
      if (!state.seamBlocked) publish('rop3TitleError', '');
      consumeTitlePoint();
      return audit;
    } catch (error) {
      publish('rop3TitleError', String(error?.message ?? error));
      consumeTitlePoint();
      return null;
    }
  }

  return Object.freeze({
    surface: 'title',
    mount() {
      clearTitlePoint();
      state.mounted = true;
      publish('rop3TitlePhase', state.phase);
      callSeam(ctx.session, 'titleOnPhase', state.phase);
      return true;
    },
    tick() {
      if (!state.mounted) return 0;
      const epoch = titlePointEpoch;
      if (state.phase === 'title' && titleNative) {
        if (state.inFlightPaint) return state.inFlightPaint;
        const p = Promise.resolve()
          .then(() => titleNative.paint())
          .then((r) => {
            publish('rop3TitlePaint', 'native');
            if (r === 'menu' && state.phase === 'title') {
              const canPaintMenu = nativeMenu() && !state.popup;
              toMenu({ deferAudio: canPaintMenu });
              if (canPaintMenu) {
                const menuEpoch = titlePointEpoch;
                return titleNative.paintMenu(state.menu.menu.curSel).then((audit) => {
                  publish('rop3TitlePaint', jsonCap(audit, 900));
                  consumeTitlePoint(menuEpoch);
                  return 1;
                });
              }
            }
            return 1;
          })
          .catch((error) => { publish('rop3TitleError', String(error?.message ?? error)); return 1; })
          .finally(() => { state.inFlightPaint = null; });
        state.inFlightPaint = p;
        return p;
      }
      if (state.phase === 'start' && nativeStart() && !state.popup) {
        if (state.inFlightPaint) return state.inFlightPaint;
        const p = Promise.resolve()
          .then(() => titleNative.paintStart(state.startMenu.menu.curSel, state.menu.menu.curSel, startLabels()))
          .then((audit) => {
            publish('rop3TitlePaint', jsonCap(audit, 900));
            publish('rop3StartReady', startBlocked() ? '0' : '1'); // paper settled at 0x11
            consumeTitlePoint(epoch); // StartMenu_Render tail 0x8ed54
            return 1;
          })
          .catch((error) => { publish('rop3TitleError', String(error?.message ?? error)); return 1; })
          .finally(() => { state.inFlightPaint = null; });
        state.inFlightPaint = p;
        return p;
      }
      if (state.phase === 'menu' && nativeMenu() && !state.popup) {
        if (state.inFlightPaint) return state.inFlightPaint;
        const p = Promise.resolve()
          .then(() => titleNative.paintMenu(state.menu.menu.curSel))
          .then((audit) => {
            publish('rop3TitlePaint', jsonCap(audit, 900));
            consumeTitlePoint(epoch); // MainMenu_Render tail 0x70edc
            return 1;
          })
          .catch((error) => { publish('rop3TitleError', String(error?.message ?? error)); return 1; })
          .finally(() => { state.inFlightPaint = null; });
        state.inFlightPaint = p;
        return p;
      }
      if ((state.phase === 'confirm' || state.phase === 'message') && nativeConfirm() && !state.popup) {
        // MainFrame_Render @0x6e654: the owner Render (@0x6e66c) completes
        // before the MissionData_drawPop tail (@0x6e674). The host awaits
        // this tick before compositing the notice, so the in-flight owner
        // paint is returned, like the title/start/menu arms above.
        if (state.inFlightPaint) return state.inFlightPaint;
        const content = ctx.content?.() ?? null;
        const texts = (bank, id) => bankText(content, bank === 5 ? 't/T_MAINM' : 't/T_SYS', id);
        const kind = state.phase === 'message' ? state.messageKind : state.confirmKind;
        const p = Promise.resolve()
          .then(() => titleNative.paintConfirm({
            kind,
            yesNoSel: state.yesno?.isYesNoLSel ?? 0,
            mainSel: state.menu.menu.curSel,
            texts,
            readData: callSeam(ctx.session, 'titleReadData'),
          }))
          .then((audit) => {
            publish('rop3TitlePaint', jsonCap(audit, 900));
            // Message cards are AnyPointOK and never queued. Confirm consumes
            // at RenderCommon's tail (0x8eae8) once paperMot is 0x11.
            if (state.phase === 'confirm') consumeTitlePoint(epoch);
            return 1;
          })
          .catch((error) => { publish('rop3TitleError', String(error?.message ?? error)); return 1; })
          .finally(() => { state.inFlightPaint = null; });
        state.inFlightPaint = p;
        return p;
      }
      if (state.phase === 'quitmenu' && nativeQuit() && !state.popup) {
        // MainFrame_Render @0x6e654: QuitMenu_Render @0x6f8fc is the owner
        // Render (@0x6e66c) of this frame; the returned paint promise keeps
        // the MissionData_drawPop tail (@0x6e674) above it.
        if (state.inFlightPaint) return state.inFlightPaint;
        const content = ctx.content?.() ?? null;
        const p = Promise.resolve()
          .then(() => titleNative.paintQuit(
            state.quit?.isYesNoLSel ?? 0,
            bankText(content, 't/T_SYS', 0) ?? '예',
            bankText(content, 't/T_SYS', 1) ?? '아니오',
          ))
          .then((audit) => {
            publish('rop3TitlePaint', jsonCap(audit, 900));
            consumeTitlePoint(epoch); // QuitMenu_Render tail 0x6fad8
            return 1;
          })
          .catch((error) => { publish('rop3TitleError', String(error?.message ?? error)); return 1; })
          .finally(() => { state.inFlightPaint = null; });
        state.inFlightPaint = p;
        return p;
      }
      if (state.phase === 'title') {
        const stepped = stepTitleCells({ titleCell: state.cell, pressCell: state.cell });
        state.cell = stepped.titleCell;
      }
      if (!titleNative && state.phase !== 'message') consumeTitlePoint();
      return 1;
    },
    paint,
    handlePointer,
    handleClientPointer: clientPointer(ctx, handlePointer),
    handleKey,
    dismiss,
    unmount() { clearTitlePoint(); state.mounted = false; publish('rop3TitlePhase', 'unmounted'); return true; },
    /** [rop3-parity-lifecycle] LoadFrame lw5 (op28 script tail @0x4bfb8,
     *  QuitGame @0x59438): the run hands the frame to the MAIN MENU. */
    openMainMenu({ full = true } = {}) {
      state.popup = null;
      state.confirmKind = null;
      state.yesno = null;
      state.quit = null;
      state.mounted = true;
      toMenu(full);
      return true;
    },
    nativeKey: nativeMenuKey,
    /** [SB-19] MainMenu_OnMsgOpen(r0) @0x712e0 from a front surface:
     *  full re-runs initVal (cursor reset); no SM_PlayBg either arm. */
    returnToMainMenu({ full = 0 } = {}) {
      // ORIGINAL-BUG P3-S07-24: MainMenu_OnMsgOpen from data management leaves main menu BGM silent
      clearTitlePoint();
      state.popup = null;
      state.confirmKind = null;
      state.yesno = null;
      state.quit = null;
      state.mounted = true;
      state.phase = 'menu';
      if (full) state.menu = createMainMenu(); // initVal @0x712fc
      if (titleNative && typeof titleNative.resetMenu === 'function') titleNative.resetMenu(!!full); // setSelMot @0x7131c
      publish('rop3TitlePhase', 'menu');
      raise(full ? 'front-to-menu:1' : 'front-to-menu:0');
      const restoreBgm = isRoP3PatchEnabled('ROP3-B22', ctx.policy);
      if (restoreBgm) fireRoP3Patch('ROP3-B22', 'title.returnToMainMenu', { full }, ctx.policy);
      callSeam(ctx.session, 'titleOnPhase', 'menu', { silent: !restoreBgm });
      return true;
    },
    /** [SB-19] StartMenu_OnMsgOpen(0) @0x8efd4 r0=0 arm (CashMain cancel). */
    returnToStartMenu() { backToStart(); return true; },
    status() {
      return {
        mounted: state.mounted, phase: state.phase,
        menuSel: state.menu.menu.curSel, startSel: state.startMenu.menu.curSel,
        confirmKind: state.confirmKind, quitSel: state.quit ? state.quit.isYesNoLSel : null,
        seamBlocked: state.seamBlocked, refusal: !!state.popup,
      };
    },
    plan: currentPlan,
  });
}

/* --------------------------- terminal: gameover ------------------------- */
function createGameOverModal(ctx, state, publish) {
  /** Resolve a t/T_SYS notice word (MenuFrame_setPopupMsg reads the bank). */
  function modalText(id) {
    return bankText(ctx.content?.() ?? null, 't/T_SYS', id) ?? '';
  }

  /** Native `GameData_saveType(3) @0x4f170` -> `saveKGameData`: the collection
   *  modal writes the 202-byte kg_h bank ONLY (compPercent recomputed). */
  function collectionSave() {
    const ok = callSeam(ctx.session, 'gameoverCollectionSave');
    return ok !== false; // a host without the seam still lets the modal finish
  }

  function publishModal() {
    const popup = state.quickSave?.popup ?? null;
    publish('rop3GameOverModal', popup?.text ?? '');
    publish('rop3GameOverModalMsg', popup ? String(popup.msgId) : '');
    publish('rop3GameOverModalWidth', popup ? String(popup.width) : '');
  }

  function openSaveModal() {
    if (state.quickSave) return;
    state.quickSave = createRoP3QuickSaveMachine({
      saves: { saveRun: () => collectionSave() },
      session: ctx.session,
      publish,
      textFor: (id) => modalText(id),
      doneWidth: () => ctx.lcdWidth?.() ?? ctx.canvas?.width,
      policy: ctx.policy ?? null,
    });
    // D3: the modal is now open and NOT done -> em+0x503 stays 3 (the wait).
    state.run.saveDone = false;
    // [S15-05] The render that opens the modal (EventMgr_drawGameOver state 3
    // entry @0x44510-@0x4452c) still shows the final game-over fade; the
    // QuickSave band is first drawn by the NEXT QuickSave_Render.
    state.modalPaint = false;
    state.quickSave.requestQuickSave({ mode: 1, msg: ROP3_POPUP_MSG.COLLECTING });
    publishModal();
  }

  /** One modal render: SysMenu_ProcessSave @0x531e8 runs 3 -> 2 (busy stays
   *  0x12) on the first render after the open, then 2 -> 1 (the write +
   *  done 0x13) on the second. The notice is drawn after ProcessSave. */
  function stepSaveModal(dtMs) {
    if (!state.quickSave) return;
    state.quickSave.tick(dtMs);
    state.modalPaint = true;
    if (state.quickSave.saveStep === SAVE_STEP.DONE) state.run.saveDone = true;
    publishModal();
    publish('rop3GameOverSaveStep', String(state.quickSave.saveStep));
  }

  function handleKey(key) {
    if (!state.mounted || !state.run) return null;
    // While the collection modal is up it OWNS input (QuickSave_KeyPressed):
    // steps 3/2 swallow; step 1 + OK writes em+0x503 = 4 -> dismiss.
    if (state.run.state === ROP3_GAMEOVER_STATE.SAVE_WAIT && state.quickSave) {
      const r = state.quickSave.handleKey(key);
      if (r && r.consumed) {
        if (r.closed === true) {
          const d = roP3GameOverDismiss(state.run);
          state.run = d.state;
          publish('rop3GameOverWait', d.accepted ? 'accepted' : 'inert');
          return d.accepted ? 'accepted' : 'inert';
        }
        publish('rop3GameOverWait', 'inert');
        return 'inert';
      }
    }
    const r = roP3GameOverDismiss(state.run);
    state.run = r.state;
    publish('rop3GameOverWait', r.accepted ? 'accepted' : 'inert');
    return r.accepted ? 'accepted' : 'inert';
  }
  return { openSaveModal, stepSaveModal, handleKey };
}

function createGameOverFrames(ctx, state, publish, modal) {
  const { openSaveModal, stepSaveModal } = modal;
  function releaseWait() {
    // The native free (EventMgr_freeGameOver @0x43548) is the ONLY release:
    // if the host supplied a wait object, ask it; otherwise the VM's own
    // resolveGameOver is the release half.
    const wait = callSeam(ctx.session, 'gameoverWait');
    if (wait && typeof wait.release === 'function') return wait.release();
    return true;
  }
  return {
    tick(dtMs) {
      if (!state.mounted || !state.run) return 0;
      const due = Number.isFinite(dtMs) && dtMs >= ROP3_HOST_TICK_MS ? 1 : 0;
      if (!due) return 0;
      if (state.pendingRelease) {
        state.pendingRelease = false;
        state.freed = true;
        if (!state.cleanupOnly) {
          releaseWait();
          callSeam(ctx.session, 'gameoverFlushEndings');
          callSeam(ctx.session, 'gameoverResolve');
        }
        publish('rop3GameOver', 'done');
        return 1;
      }
      // Native EventMgr_drawGameOver @0x442a8 renders the frame BEFORE the
      // counter/cell increments and state transition (0x44368-0x443a0 s0,
      // 0x444a4 s1, 0x44510-0x4452c s2 -> QuickSave_OnMsgOpen @0x4452c).
      state.drawSnapshot = { ...state.run };
      const stepped = advanceRoP3GameOver(state.run, { policy: ctx.policy ?? null });
      state.run = stepped.state;
      const opened = stepped.events.includes('modal-open');
      if (opened) openSaveModal(); // frame 81: QuickSave_OnMsgOpen(1) @0x4452c
      // The OPENING render is EventMgr_drawGameOver's own frame (no band); the
      // NEXT render is the first QuickSave_Render and runs 3 -> 2.
      if (state.quickSave && !opened) stepSaveModal(dtMs);
      if (stepped.events.includes('teardown')) {
        // Native EventMgr_drawGameOver @0x442a8: state 4 renders the final black/free
        // frame while tickMovie(op18) keeps the interpreter parked. Continuation
        // resumes on the next admitted EventMgr frame.
        state.pendingRelease = true;
      }
      return 1;
    },
    paint() {
      if (!state.mounted || !ctx.ctx || !state.run) return null;
      const drawState = state.drawSnapshot ?? state.run;
      publish('rop3GameOverFrame', String(drawState.frame));
      const assets = ctx.assets?.() ?? null;
      if (!assets) { publish('rop3GameOverArt', 'pending'); return null; }
      try {
        const plan = roP3GameOverRenderFrame(drawState);
        publish('rop3GameOverPhase', plan.phase);
        const audit = paintRoP3GameOverPlan(ctx.ctx, plan, assets);
        publish('rop3GameOverPaint', jsonCap(audit, 900));
        // [S15-04] QuickSave_Render @0x532c8 owns the gameover frame once the
        // modal opens: DM_FillRectBlendingRGB(CX-0x70, CY-0x17, 0xe1, 0x28,
        // mode 3, 0x6e685c) @0x53338 + MenuFrame_drawPopupOnlyMsgY(0xdbd6cf,
        // outline 0x494949, y=CY-3-HEIGHT_HAN/2) @0x53364, over the current
        // state-3 black frame. Both the busy (0x12) and done (0x13) notices use
        // the same band, never a sized popup frame.
        if (state.quickSave?.popup && state.modalPaint) {
          try {
            const modalAudit = paintRoP3MainMenuNative(ctx.ctx, {
              kind: 'rop3-quicksave',
              draws: describeRoP3QuickSaveBand({ text: state.quickSave.popup.text ?? '', lcd: ROP3_GAMEOVER_LCD }),
            }, assets);
            publish('rop3GameOverModalPaint', jsonCap(modalAudit, 900));
          } catch {
            publish('rop3GameOverModalPaint', JSON.stringify({ kind: 'rop3-quicksave', fallback: true }));
          }
        }
        publish('rop3GameOverError', '');
        return audit;
      } catch (error) {
        publish('rop3GameOverError', String(error?.message ?? error));
        return null;
      }
    },
  };
}

/** RoP3 GAMEOVER (op18 wait). Steps the committed 5-state machine per tick and
 *  paints with `paintRoP3GameOverPlan`. On entry to state 3 (frame 81) it
 *  mounts the SAME collection QuikSave modal the menu save uses
 *  (`QuickSave_OnMsgOpen(1) @0x4452c` -> `SysMenu_ProcessSave @0x531e8`):
 *  busy `t/T_SYS` 0x12 at width 80 -> step-2 `saveType(3)` kg_h write ->
 *  done 0x13 at width 240. Input during the modal is swallowed; the step-1
 *  acknowledgement is the ONLY key that writes em+0x503 = 4
 *  (`QuickSave_KeyPressed @0x53020`), i.e. `roP3GameOverDismiss`.
 *
 * ctx.session SEAM: gameoverId() -> integer | null; gameoverResolve();
 *  gameoverFlushEndings(); gameoverCollectionSave() -> boolean (kg_h-only
 *  `saveType(3)`); gameoverWait() -> { kind:'gameover', busy, release }.
 *
 * Dataset keys: rop3GameOver, rop3GameOverId, rop3GameOverPhase,
 * rop3GameOverFrame, rop3GameOverWait, rop3GameOverPaint, rop3GameOverError,
 * rop3GameOverModal, rop3GameOverModalMsg, rop3GameOverModalWidth. */
export function createRoP3GameOverAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const state = {
    mounted: false,
    run: null,
    drawSnapshot: null,
    endingId: null,
    quickSave: null,
    modalPaint: false,
    pendingRelease: false,
    freed: false,
    inputRetired: false,
    cleanupOnly: false,
  };

  const modal = createGameOverModal(ctx, state, publish);
  const { handleKey } = modal;

  return Object.freeze({
    surface: 'gameover',
    mount(options = {}) {
      const id = Number.isInteger(options.endingId) ? options.endingId : callSeam(ctx.session, 'gameoverId');
      if (!Number.isInteger(id)) {
        publish('rop3GameOverError', `rop3 gameover adapter: bad ending id ${String(id)}`);
        return false;
      }
      state.mounted = true;
      state.endingId = id;
      state.run = createRoP3GameOverState(id, { policy: ctx.policy ?? null });
      state.drawSnapshot = { ...state.run };
      state.quickSave = null;
      state.modalPaint = false;
      state.pendingRelease = false;
      state.freed = false;
      state.inputRetired = false;
      state.cleanupOnly = false;
      publish('rop3GameOver', 'active');
      publish('rop3GameOverId', String(id));
      return true;
    },
    // Native EventMgr_drawGameOver state-4 arm @0x4435c tail-calls
    // EventMgr_freeGameOver @0x4453c, whose 0xff write @0x43568 completes
    // DURING the black cleanup draw: from that painted frame on the EventMgr
    // owns input (KeyPressed @0x49670 admits) even though opcode 18 stays
    // held until the next frame's tickMovie release (@0x49f70) + tick
    // (@0x4bf6c). The host calls this at the end of the black cleanup slice;
    // the run keeps state 4 (still black-paintable) and the next tick
    // commits the teardown (release + resolve) exactly as before.
    retireInputOnCleanup() {
      if (!state.mounted || !state.run) return false;
      if (state.run.state !== ROP3_GAMEOVER_STATE.FREE) return false;
      state.inputRetired = true;
      // The black cleanup draw IS the state-4 free frame: its 0xff write
      // @0x43568 already ran, so the next admitted frame only needs to
      // release tickMovie + resolve (the port's deferred teardown leg).
      state.pendingRelease = true;
      publish('rop3GameOverInput', 'retired');
      return true;
    },
    mountCleanup() {
      // ORIGINAL-BUG P3-S17-R2-03: QuickSave_KeyPressed @0x530a8 unconditionally writes 4 to em+0x503 on step 1 dismissal, drawing one black gameover cleanup frame even for non-death saves.
      if (applyRoP3Patch(ctx.policy ?? null, 'ROP3-B29', 'gameover:skipNonDeathCleanup', {})) {
        state.mounted = false;
        state.endingId = null;
        state.run = null;
        state.drawSnapshot = null;
        state.quickSave = null;
        state.modalPaint = false;
        state.pendingRelease = false;
        state.freed = true;
        state.inputRetired = false;
        state.cleanupOnly = false;
        publish('rop3GameOverPhase', 'skip-cleanup');
        return false;
      }
      state.mounted = true;
      state.endingId = null;
      state.run = createRoP3GameOverState(0);
      state.run.state = ROP3_GAMEOVER_STATE.FREE;
      state.drawSnapshot = { ...state.run };
      state.quickSave = null;
      state.modalPaint = false;
      state.pendingRelease = false;
      state.freed = false;
      state.inputRetired = false;
      state.cleanupOnly = true;
      publish('rop3GameOver', 'active');
      publish('rop3GameOverPhase', 'dismiss');
      return true;
    },
    ...createGameOverFrames(ctx, state, publish, modal),
    handlePointer() { return handleKey('OK'); }, // a touch resolves like the OK softkey
    handleClientPointer: clientPointer(ctx, () => handleKey('OK')),
    handleKey,
    dismiss() { return handleKey('OK') === 'accepted'; },
    unmount() {
      state.mounted = false;
      state.run = null;
      state.drawSnapshot = null;
      state.quickSave = null;
      state.pendingRelease = false;
      state.freed = false;
      state.inputRetired = false;
      state.cleanupOnly = false;
      publish('rop3GameOver', 'unmounted');
      return true;
    },
    status() {
      return {
        mounted: state.mounted, endingId: state.endingId, running: !!state.run && !state.freed,
        state: state.run?.state ?? null, frame: state.run?.frame ?? null,
        drawState: state.drawSnapshot?.state ?? null,
        drawFrame: state.drawSnapshot?.frame ?? null,
        freed: state.freed,
        // Pack-2 vocabulary (rop2/host/gameover.js status().inputRetired):
        // true once the black cleanup frame retired terminal input, while
        // the op18 wait still holds for the next event frame.
        inputRetired: state.inputRetired === true,
        saveDone: state.run?.saveDone ?? null,
        saveStep: state.quickSave?.saveStep ?? 0,
        modalMsgId: state.quickSave?.popup?.msgId ?? null,
        modalWidth: state.quickSave?.popup?.width ?? null,
      };
    },
  });
}

/* ---------------------------- terminal: credits ------------------------- */
/** RoP3 STAFF ROLL (op30 wait). `mount()` needs the exact t/T_S entry 0 text
 *  (EventMgr_loadStaff @0x4637c) — supplied via options.text, ctx.content or
 *  the session seam `creditsText()`. The roll BLOCKS the interpreter (slot 30)
 *  until `stepRoP3Credits` frees it; the adapter then releases the wait.
 *
  * ctx.session SEAM: creditsText() -> string; creditsWait() -> {release,busy};
  *  creditsResolve() (EventMgr_freeStaff: frees the VM's op30 park so the
  *  interpreter resumes the staff-roll chunk tail); creditsFinished().
 *
 * Dataset keys: rop3Credits, rop3CreditsFrame, rop3CreditsPhase,
 * rop3CreditsPaint, rop3CreditsError. */
export function createRoP3CreditsAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const state = { mounted: false, run: null, pendingRelease: false, freed: false };

  function textOf(options) {
    if (typeof options.text === 'string' && options.text.length) return options.text;
    const fromSession = callSeam(ctx.session, 'creditsText');
    if (typeof fromSession === 'string' && fromSession.length) return fromSession;
    const content = ctx.content?.() ?? null;
    const direct = bankText(content, 't/T_S', 0);
    return direct;
  }

  function releaseWait() {
    const wait = callSeam(ctx.session, 'creditsWait');
    if (wait && typeof wait.release === 'function') return wait.release();
    return true; // the freeStaff byte is otherwise the VM's own credits release
  }

  return Object.freeze({
    surface: 'credits',
    mount(options = {}) {
      const text = textOf(options);
      if (!text) { publish('rop3CreditsError', 'rop3 credits adapter: no t/T_S entry 0 text (fail closed)'); return false; }
      state.mounted = true;
      state.pendingRelease = false;
      state.freed = false;
      state.run = createRoP3CreditsState({ text, lineCount: rope3LineCount(text, 240) });
      publish('rop3Credits', 'active');
      publish('rop3CreditsFrame', '0');
      return true;
    },
    tick(dtMs) {
      if (!state.mounted || !state.run) return 0;
      if (!(Number.isFinite(dtMs) && dtMs >= ROP3_HOST_TICK_MS)) return 0;
      if (state.pendingRelease) {
        state.pendingRelease = false;
        state.freed = true;
        releaseWait();
        callSeam(ctx.session, 'creditsResolve');
        callSeam(ctx.session, 'creditsFinished');
        publish('rop3Credits', 'done');
        return 1;
      }
      const stepped = stepRoP3Credits(state.run);
      state.run = stepped.state;
      if (stepped.events.includes('free')) {
        // Native EventMgr_drawStaff @0x46150 draws the threshold frame (899) and calls
        // freeStaff @0x4633c at the end of drawing; tickMovie resumes bytecode on next tick.
        state.pendingRelease = true;
      }
      publish('rop3CreditsFrame', String(state.run.frame));
      return 1;
    },
    paint() {
      if (!state.mounted || !ctx.ctx || !state.run) return null;
      const assets = ctx.assets?.() ?? null;
      if (!assets) { publish('rop3CreditsArt', 'pending'); return null; }
      try {
        const plan = describeRoP3CreditsDraw(state.run, { policy: ctx.policy ?? null });
        const audit = paintRoP3CreditsPlan(ctx.ctx, plan, assets);
        publish('rop3CreditsPaint', jsonCap(audit, 900));
        publish('rop3CreditsError', '');
        return audit;
      } catch (error) {
        publish('rop3CreditsError', String(error?.message ?? error));
        return null;
      }
    },
    handlePointer() {
      if (!state.mounted || !state.run) return null;
      const r = roP3CreditsKeyPress(state.run);
      state.run = r.state;
      return r.accepted ? 'fast' : 'inert';
    },
    handleClientPointer: clientPointer(ctx, () => {
      if (!state.mounted || !state.run) return null;
      const r = roP3CreditsKeyPress(state.run);
      state.run = r.state;
      return r.accepted ? 'fast' : 'inert';
    }),
    handleKey() {
      if (!state.mounted || !state.run) return null;
      const r = roP3CreditsKeyPress(state.run);
      state.run = r.state;
      return r.accepted ? 'fast' : 'inert';
    },
    dismiss() { return false; },
    unmount() {
      state.mounted = false;
      state.run = null;
      state.pendingRelease = false;
      state.freed = false;
      publish('rop3Credits', 'unmounted');
      return true;
    },
    status() {
      return {
        mounted: state.mounted,
        running: !!state.run && !state.freed,
        frame: state.run?.frame ?? null,
        done: !!state.run?.done,
        freed: state.freed,
      };
    },
  });
}

/* ------------------------------- in-game HUD ---------------------------- */
/** RoP3 HUD band touch layer (GameFrame_checkTouchPoint family): maps the
 *  decoded touch zones to the HUD synthetic keys and routes them through the
 *  single `ctx.session.hudKey(key)` seam. The band PAINT is the boot/in-game
 *  renderer's; this adapter owns input + dataset.
 *
 * Dataset keys: rop3HudTap, rop3HudKey, rop3HudError. */
export function createRoP3HudAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const state = { mounted: false };

  function decodedTouch() {
    return (typeof ctx.hudTouch === 'function' ? ctx.hudTouch() : ctx.hudTouch) ?? null;
  }

  function tap(lx, ly) {
    if (!state.mounted) return null;
    const decoded = decodedTouch();
    if (!decoded) { publish('rop3HudError', 'rop3 hud: decoded touch bank missing (tap seam unavailable)'); return 'no-touch-bank'; }
    const r = hudTapKey(decoded, lx, ly);
    publish('rop3HudTap', `${lx},${ly}`);
    if (!r.hit) return r.act === -1 ? 'miss-cursor' : 'inert-act';
    publish('rop3HudKey', String(r.key));
    // ORIGINAL-BUG P3-S05-R2-01: HUD taps enter stuOnEvent/MainFrame_setTouchPoint desync instead of the keyboard latch
    // ORIGINAL-BUG P3-S22-R2-05: (140,380) then (175,380) keeps the first XY and the last act 15003, so checkTouchPoint injects key 57
    callSeam(ctx.session, 'hudKey', r.key, { x: lx, y: ly });
    return `key:${r.key}`;
  }

  return Object.freeze({
    surface: 'hud',
    mount() { state.mounted = true; publish('rop3Hud', 'mounted'); return true; },
    tick() { return 0; },
    paint() { return null; },
    handlePointer: tap,
    handleClientPointer: clientPointer(ctx, tap),
    handleKey() { return null; },
    dismiss() { return false; },
    unmount() { state.mounted = false; publish('rop3Hud', 'unmounted'); return true; },
    status() { return { mounted: state.mounted, hasTouchBank: !!decodedTouch() }; },
  });
}

/* --------------------------- in-game menu / quicksave ------------------- */
/** RoP3 in-game GameMenu + the QuickSave message popup (MenuFrame_setPopupMsg
 *  @0x7750c; op95's QuickSave_OnMsgOpen(1) tail). Input is routed through the
 *  single `ctx.session.menuKey/menuTap` seam; the frame paint is the in-game
 *  shell renderer's (src/render/rop3/menu.js). A missing seam throws the
 *  greppable `rop3 host seam MISSING` — never a silent no-op.
 *
 * Dataset keys: rop3Menu, rop3MenuPopup, rop3MenuKey, rop3MenuError. */
export function createRoP3MenuAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const state = { mounted: false, popup: null };

  function showQuickSavePopup(msgId, text) {
    state.popup = createMessagePopup({ bank: 0, msgId, width: 0x50, text: text ?? '' });
    publish('rop3MenuPopup', 'open');
  }

  return Object.freeze({
    surface: 'menu',
    mount() { state.mounted = true; publish('rop3Menu', 'mounted'); return true; },
    /** op95/op37 hook: open the QuickSave/collect message popup. */
    openQuickSave(options = {}) {
      showQuickSavePopup(options.msgId ?? ROP3_POPUP_MSG.SAVING, options.text);
      return true;
    },
    tick() { return 0; },
    paint() { return null; },
    handlePointer(lx, ly) {
      if (!state.mounted) return null;
      if (state.popup) return 'popup-swallow';
      // The tap point is published BEFORE the seam so the seam's specific
      // act code (tab:N, tab:N:leaf:kind, leaf:...) survives in rop3MenuKey;
      // publishing after the seam clobbered it with the generic tap:lx,ly.
      publish('rop3MenuKey', `tap:${lx},${ly}`);
      const r = callSeam(ctx.session, 'menuTap', lx, ly);
      if (r === null) {
        publish('rop3MenuError', 'rop3 host seam MISSING: session.menuTap (the in-game GameMenu owner has not exposed its tap seam)');
        return 'seam-missing';
      }
      return r;
    },
    handleClientPointer: clientPointer(ctx, (lx, ly) => {
      if (!state.mounted) return null;
      if (state.popup) return 'popup-swallow';
      publish('rop3MenuKey', `tap:${lx},${ly}`);
      const r = callSeam(ctx.session, 'menuTap', lx, ly);
      if (r === null) return 'seam-missing';
      return r;
    }),
    handleKey(key) {
      if (!state.mounted) return null;
      if (state.popup) {
        const r = keyPressPopupMsg(state.popup, roP3KeyCode(key) ?? 0);
        if (r.closed) { state.popup = null; publish('rop3MenuPopup', 'closed'); return 'popup-close'; }
        return 'popup-swallow';
      }
      // Pre-seam publish (same order as handlePointer): the generic key
      // label goes first so the seam's specific code survives.
      publish('rop3MenuKey', `key:${key}`);
      const r = callSeam(ctx.session, 'menuKey', key);
      if (r === null) {
        publish('rop3MenuError', 'rop3 host seam MISSING: session.menuKey (the in-game GameMenu owner has not exposed its key seam)');
        return 'seam-missing';
      }
      return r;
    },
    dismiss() { if (state.popup) { state.popup = null; publish('rop3MenuPopup', 'closed'); return true; } return false; },
    unmount() { state.mounted = false; publish('rop3Menu', 'unmounted'); return true; },
    status() { return { mounted: state.mounted, popup: !!state.popup }; },
  });
}

/* ------------------------------- collection ----------------------------- */
/** RoP3 collection hub (CollMain) + ending gallery cursor taps. The surface
 *  plan is src/render/rop3/collection.js; the adapter forwards activations to
 *  `ctx.session.collectionActivate(act, ctx2)`.
 *
 * Dataset keys: rop3Collection, rop3CollectionAct, rop3CollectionError. */
export function createRoP3CollectionAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const state = { mounted: false, cursor: 0 };

  return Object.freeze({
    surface: 'collection',
    mount() { state.mounted = true; publish('rop3Collection', 'mounted'); return true; },
    tick() { return 0; },
    paint() { return null; },
    handlePointer(act) {
      if (!state.mounted) return null;
      const r = collMainTapOutcome(act, { cursor: state.cursor });
      if (r.kind === 'move-cursor') { state.cursor = r.to; publish('rop3CollectionAct', `move:${act}`); return 'move'; }
      if (r.kind === 'key') {
        publish('rop3CollectionAct', `key:${r.key}:${act}`);
        callSeam(ctx.session, 'collectionActivate', act, { cursor: state.cursor, key: r.key, route: r.route ?? null });
        return r.key === -5 ? 'activate' : `key:${r.key}`;
      }
      return 'none';
    },
    // The hub is ACT-CODE driven (the host resolves the td/ act before the
    // call): a raw client point has no meaning here, so this leg is inert.
    handleClientPointer() { return null; },
    handleKey() { return null; },
    dismiss() { return false; },
    unmount() { state.mounted = false; publish('rop3Collection', 'unmounted'); return true; },
    status() { return { mounted: state.mounted, cursor: state.cursor, routes: ROP3_COLLMAIN_ROUTES.length }; },
    /** Detail arms of the collection leaves — CharInfoMenu (@0x323ec),
     *  CharDscMenu (@0x31ebc), EndDscMenu (@0x8bbec) and KeywordDscMenu
     *  (@0x6ab08) act tables. Only listed acts answer; every other act is
     *  the jump-table DEFAULT (initTouchPoint tail). -16 returns to the parent
     *  (`collectionActivate` seam below carries {key, detail}). */
    dscTap(kind, act, opts = {}) {
      if (kind === 'charInfo') return charInfoTapOutcome(act, opts);
      if (kind === 'charDsc') return charDscTapOutcome(act, opts);
      if (kind === 'endDsc') return endDscTapOutcome(act, opts);
      if (kind === 'keywordDsc') return keywordDscTapOutcome(act, opts);
      throw new RangeError(`rop3 collection: unknown detail ${String(kind)} (charInfo/charDsc/endDsc/keywordDsc only)`);
    },
    dscHandlePointer(kind, act, opts = {}) {
      if (!state.mounted) return null;
      const out = this.dscTap(kind, act, opts);
      publish('rop3CollectionAct', `dsc:${kind}:${out.kind}${out.key === undefined ? `:${out.to ?? ''}` : `:${out.key}`}`);
      // Every ANSWERING outcome reaches the host: any key (-16/-5/-3/-4/-1/-2/
      // 0x30) rides collectionActivate with its key, a CharInfo slot select
      // rides it with the new selection. 'none'/'ignored' (the jump-table
      // DEFAULT -> initTouchPoint tail) stay silent, never a dismissal.
      if (out.kind === 'key') {
        callSeam(ctx.session, 'collectionActivate', act,
          out.setPage === null || out.setPage === undefined
            ? { key: out.key, detail: kind }
            : { key: out.key, detail: kind, setPage: out.setPage });
      } else if (out.kind === 'select') {
        callSeam(ctx.session, 'collectionActivate', act, { detail: kind, select: out.to });
      }
      return out;
    },
    // Pure mirrors so the harness can assert the hub model without paint.
    hub: ROP3_COLLMAIN,
    endingMenu: ROP3_ENDING_MENU,
    endingTap: endingTapOutcome,
    charTap: charTapOutcome,
    charInfoTap: charInfoTapOutcome,
    charDscTap: charDscTapOutcome,
    endDscTap: endDscTapOutcome,
    mainTap: collMainTapOutcome,
  });
}

/* ------------------------------ net adapter ----------------------------- */
// An unavailable inventory must fail the transaction. A missing snapshot on
// an otherwise readable device preserves the saved item record.
function purchaseItemSlots(s, saves) {
  if (s && typeof s.netPurchaseBank === 'function') {
    const bank = s.netPurchaseBank();
    if (bank?.readFailed) return undefined;
    if (bank && Array.isArray(bank.itemSlots)) return [...bank.itemSlots];
  }
  if (s && typeof s.saveGameState === 'function') {
    const bundle = s.saveGameState();
    const slots = bundle?.item?.itemSlots ?? bundle?.game?.itemSlots;
    if (Array.isArray(slots)) return [...slots];
  }
  if (saves && typeof saves.peekStoredRun === 'function') {
    const saved = saves.peekStoredRun();
    if (saved?.readFailed) return undefined;
    const item = saved?.item;
    if (item && Array.isArray(item.itemSlots)) return [...item.itemSlots];
  }
  return null;
}

function commitPurchase(saves, slots, draft, res) {
  // Native order: setCashSwitch inserts the collection items
  // into the LIVE bag (Item_insertItem 166/167) and only then
  // does saveType(1) serialize that bag. A missing snapshot
  // (null) preserves the stored it_e instead of emptying it.
  // The 16-slot guard mirrors rop3InsertItem (full bag keeps nothing).
  if (slots) for (const id of res.inserts || []) {
    if (slots.length >= 16) break;
    rop3InsertItem(slots, id);
  }
  return saves.saveCashPurchase({
    itemSlots: slots,
    cash: [...draft.cash],
    collItem: [...draft.collItem],
  });
}

/** Server-packet host adapter (PB-N3; surface 'net') — mounted by the
 *  composition root (createRoP3HostAdapters); the NetMenu/CashMain/
 *  RankMain surfaces that call it are SB-19. It owns the Network
 *  globals, builds the native frames (netpackets.js), asks the LOCAL
 *  offline service (user decision D1) on a deferred tick, and applies
 *  each answer through the original's own receive path:
 *   - rank: local played-only rows land in the record array; the state
 *     is Rank_onReceiveData's (rankType+3, or 8 for the survey board).
 *   - purchase: the MTX success result runs setCashSwitch(sel,1) on the
 *     cash bank seeded from saves.loadCashData(), inserts the granted
 *     collection items into the live bag (Item_insertItem 166/167),
 *     then persists via saves.saveCashPurchase (saveType(1)) state 12.
 *   - SMS / survey: the answer packet runs through Common_onReceiveData.
 *  `deps.saves` is the saves adapter; `deps.service` overrides the
 *  offline service (tests). */
export function createRoP3NetAdapter(ctx = {}, deps = {}) {
  const publish = makePublisher(ctx);
  const saves = deps.saves || null;
  const service = deps.service || createRoP3OfflineService({ storage: deps.storage ?? ctx.storage });
  const g = createRoP3NetGlobals();
  const state = { mounted: false, lastOutcome: null, sink: null, accept: null };
  const accepting = () => typeof state.accept !== 'function' || state.accept() === true;
  const liveItemSlots = () => purchaseItemSlots(ctx.session, saves);

  const applyOutcome = (res) => {
    state.lastOutcome = res;
    if (res && Number.isInteger(res.to)) publish('rop3NetState', String(res.to));
    state.sink?.(res);
    return res;
  };

  const localServiceEnabled = (serverType) =>
    applyRoP3Patch(ctx.policy, 'ROP3-D1', 'net:offline', { serverType });
  const failRequest = (serverType, frame) => {
    // Retired servers are never contacted, including in strict-original.
    queueMicrotask(() => {
      if (serverType === 1 || accepting()) applyOutcome(rop3NetErrorOutcome(serverType));
      else publish('rop3NetDropped', String(serverType));
    });
    return frame;
  };

  const adapter = Object.freeze({
    surface: 'net',
    globals: g,
    service,
    mount() { state.mounted = true; rop3NetInitGlobal(g); publish('rop3NetState', '0'); return true; },
    tick() { return 0; },
    paint() { return null; },
    handlePointer() { return null; },
    handleClientPointer() { return null; },
    handleKey() { return null; },
    dismiss() { return false; },
    unmount() { state.mounted = false; return true; },
    status() { return { mounted: state.mounted, serverType: g.serverType, rankType: g.rankType }; },
    /** Feed one raw server packet through netLibCB event 0xa. */
    deliver(bytes) {
      return applyOutcome(rop3NetLibCB(g, 0x0a, bytes ? bytes.length : 0, bytes, { itemSlots: liveItemSlots(), policy: ctx.policy ?? null }));
    },
    /** The front adapter's outcome consumer + accept gate (kinds 0/4/5
     *  only; a kind-1 purchase is always delivered, like MTX_Result_CB). */
    setOutcomeSink(sink, { accept = null } = {}) { state.sink = sink; state.accept = accept; },
    /** serverType 0: submit myData and show the local played-only board
     *  (D1: one entry per board — this browser's latest submission with
     *  played evidence; the answer fills the slots Network_decoding
     *  fills on success: records[0].rankNum = this handset's place,
     *  rankCount = board length, records[1] = the entry). */
    requestRank(rankType, live = {}) {
      rop3SetServerType(g, 0);
      rop3SetRankType(g, rankType);
      if (!localServiceEnabled(0)) return failRequest(0, null);
      const survey = s8(live.connType ?? 0) === 8;
      const previous = survey ? saves?.loadCashData?.() : null;
      if (previous?.readFailed) return failRequest(0, null);
      if (previous?.svAnswers) g.svAnswers = [...previous.svAnswers];
      const oldAnswers = survey ? [...g.svAnswers] : null;
      rop3SetMyData(g, live, ctx.policy ?? null); // writes _cRankData[0] (§3.3)
      if (survey && saves?.saveCashData?.({ svAnswers: [...g.svAnswers] }) === false) { // GameData_saveCashData @0x7fc80
        g.svAnswers = oldAnswers;
        return failRequest(0, null);
      }
      const frame = rop3SendRank(g);
      const mine = g.records[0];
      const played = rankType === 1 ? (mine.timer | 0) !== 0x258 : ((g.percent | 0) > 0 || (g.clearCnt | 0) > 0);
      if (service.rankingStore && rankType !== 2 && played) {
        service.rankingStore.record(rankType, { rankNum: 1, playTime: mine.playTime, percent: u8(mine.percent), clearCnt: u8(mine.clearCnt), phone: '', timer: mine.timer });
      }
      service.request(0, { rankType }, (answer) => {
        if (!accepting()) { publish('rop3NetDropped', '0'); return; }
        if (rankType === 2) { applyOutcome({ kind: 'state', to: 8, calls: [['NetMenu_changeNetState', 0, 8], ['Network_Close']] }); return; } // Rank_onReceiveData rankType 2
        const rows = (answer.rows || []).slice(0, 9); // _iRankCnt is a 1-char ATOI (decoding counter 6)
        g.rankCount = rows.length;
        g.records[0] = { ...g.records[0], rankNum: played ? 1 : 0 }; // counter-5 field: this handset's place on the local board
        for (let i = 1; i < g.records.length; i += 1) {
          const r = rows[i - 1];
          g.records[i] = r ? { rankNum: 1, playTime: r.playTime | 0, percent: r.percent | 0, clearCnt: r.clearCnt | 0, phone: '', timer: r.timer | 0 } : { rankNum: 0, playTime: 0, percent: 0, clearCnt: 0, phone: '', timer: 0 };
        }
        publish('rop3NetRank', `${rankType}:${rows.length}`);
        applyOutcome({ kind: 'state', to: rankType + 3, calls: [['NetMenu_changeNetState', 0, rankType + 3], ['Network_Close']] });
      });
      return frame;
    },
    /** serverType 1: buy the selected cash item (offline success). */
    requestPurchase(selIdx) {
      rop3SetServerType(g, 1);
      g.selIdx = selIdx | 0;
      if (!localServiceEnabled(1)) return failRequest(1, null);
      if (saves && typeof saves.loadCashData === 'function') {
        const bank = saves.loadCashData();
        if (bank.readFailed) return failRequest(1, null);
        g.cash = [...bank.cash];
        g.collItem = [...bank.collItem];
      }
      const frame = rop3SendCommon(g, ctx.handset || {});
      service.request(1, { selIdx }, (answer) => {
        const slots = liveItemSlots();
        if (slots === undefined) return applyOutcome(rop3NetErrorOutcome(1));
        const draft = { ...g, cash: [...g.cash], collItem: [...g.collItem] };
        const res = rop3MtxResult(draft, answer.result, answer.selIdx, { itemSlots: slots, policy: ctx.policy ?? null });
        if (res.to === 12 && saves && typeof saves.saveCashPurchase === 'function') {
          const saved = commitPurchase(saves, slots, draft, res);
          if (saved === false) return applyOutcome(rop3NetErrorOutcome(1));
        }
        g.cash = draft.cash;
        g.collItem = draft.collItem;
        if (res.popups) publish('rop3NetPurchasePopups', res.popups.join(','));
        applyOutcome(res);
      });
      return frame;
    },
    /** serverType 4 (SMS consent) / 5 (survey): frame + local answer. */
    requestCommon(serverType) {
      rop3SetServerType(g, serverType);
      if (!localServiceEnabled(serverType)) return failRequest(serverType, null);
      if (serverType === 4) rop3SetSmsAccept(g, ctx.smsAccept ? 1 : 0);
      const frame = rop3SendCommon(g, ctx.handset || {});
      service.request(serverType, {}, (answer) => {
        if (!accepting()) { publish('rop3NetDropped', String(serverType)); return; }
        if (answer.packet) applyOutcome(rop3NetLibCB(g, 0x0a, answer.packet.length, answer.packet, { itemSlots: liveItemSlots(), policy: ctx.policy ?? null }));
      });
      return frame;
    },
  });
  return adapter;
}

/* ------------------------- front surfaces + NetMenu ---------------------- */
/** [SB-19] The six front surfaces (InqueryMenu/CommMenu/CashMain/RankMain/
 *  SurveyMain/SurveyQ) plus the NetMenu element: native element state,
 *  key/touch execution, the connect/timer/answer machine and exits. Pure
 *  (no DOM): the host paints through frame()'s describe callback (boot
 *  paintFrontFrame) and executes exits through ctx.session seams
 *  (frontPaper/frontAudio/frontExit/frontCashBank/frontRankLoad/
 *  frontRankLive/frontKgExists/frontMainSel/frontResetMainFrame).
 *  Server answers come from the net adapter (D1 local service). */
export function createRoP3FrontAdapter(ctx = {}, deps = {}) {
  const publish = makePublisher(ctx);
  const state = {
    mounted: false, surface: null, // 'inquiry'|'comm'|'cash'|'rankmain'|'surveymain'|'surveyq'|'net'|null
    inq: null, comm: null, cash: null, rank: null, survey: null, surveyq: null, // frontmenu states (native globals: persistent)
    net: createNetMenu(), netCm: nbCmEffState(), connRect: 0, page: -1,
    touch: null, // MainFrame_setTouchPoint @0x6e0f4: ONE pending point, consumed by the Render tail
    actCode: -1, // stuOnEvent @0x8fd84-@0x8fda4 / stuInitActCode @0x8fe18
    conn: { armedAt: null, pending: false, serverType: 0, flag: 0 },
    rankType: 0, rankLive: null, bank: { cash: [0, 0, 0, 0, 0], collItem: [0, 0, 0, 0], itemSlots: [] },
  };
  const paper = () => callSeam(ctx.session, 'frontPaper');
  const audio = (kind) => callSeam(ctx.session, 'frontAudio', kind);
  // [P3-S23-01] CollMain_loadRes @0x8dc98 finishes before the element is
  // installed (@0x6fc8c). A delivered key that changes the frame's state,
  // an applying answer, or a surface change retires a front paint that has
  // already built its call list. NetMenu_KeyPressed @0x82e1c returns with no
  // calls or state write for keys its state ignores (state 12 ArrowUp ->
  // @0x82f04); the shipped ARM64 bridge serializes frame (@0x1a888c) and key
  // (@0x1a8a54) on the same mutex, so such a no-op can never cancel a paint.
  // applyNetCalls does not bump: NetMenu_Render applies the connect timeout
  // (@0x81b7c) inside the frame whose calls were already built.
  let paintGen = 0;
  function bumpFrame() { paintGen += 1; }
  /** The state a front frame's describe reads, without the paper animation
   *  (drawPaper advances it during the frame itself; open/exit bump instead).
   *  handleKey compares this around its dispatch: only a key that actually
   *  changes the frame retires the in-flight call list. */
  function paintStateKey() {
    const out = [];
    const seen = new Set();
    const walk = (v) => {
      if (v === null) { out.push('null'); return; }
      const t = typeof v;
      if (t === 'number' || t === 'boolean') { out.push(String(v)); return; }
      if (t === 'string') { out.push(JSON.stringify(v)); return; }
      if (t !== 'object') return; // functions/undefined are not frame state
      if (seen.has(v)) { out.push('@'); return; }
      seen.add(v);
      if (Array.isArray(v)) {
        out.push('[');
        for (const x of v) { walk(x); out.push(','); }
        out.push(']');
        return;
      }
      out.push('{');
      for (const k of Object.keys(v).sort()) {
        if (k === 'paper') continue; // render-animated; see the comment above
        const x = v[k];
        if (typeof x === 'function') continue;
        out.push(k, ':');
        walk(x);
        out.push(',');
      }
      out.push('}');
    };
    walk({
      surface: state.surface, page: state.page, touch: state.touch, act: state.actCode,
      paperMot: paper()?.paperMot ?? null, // the render gate; paperCell animates per frame
      inq: state.inq, comm: state.comm, cash: state.cash, rank: state.rank,
      survey: state.survey, surveyq: state.surveyq, net: state.net, netCm: state.netCm,
      connRect: state.connRect, conn: state.conn, bank: state.bank,
    });
    return out.join('');
  }
  function frameToken() {
    if (!state.mounted || !state.surface) return null;
    return paintGen | 0;
  }
  const now = () => (typeof ctx.now === 'function' ? ctx.now() : Date.now());
  const mainSel = () => callSeam(ctx.session, 'frontMainSel') ?? 0;
  const arm = () => { state.conn.armedAt = now(); };
  const disarm = () => { state.conn.armedAt = null; };
  const loadBank = () => ({ cash: [0, 0, 0, 0, 0], collItem: [0, 0, 0, 0], itemSlots: [], ...(callSeam(ctx.session, 'frontCashBank') ?? {}) });
  const T = (bank, id) => bankText(ctx.content?.() ?? null, bank, id) ?? '';

  function initTouchPoint() {
    state.touch = null; // MainFrame_initTouchPoint @0x6e1d8: pointX = -1, pointY = -1
    state.actCode = -1; // stuInitActCode @0x8fe18: _stuActCode = -1
  }

  function exit(to, arg) {
    bumpFrame();
    state.surface = null;
    initTouchPoint(); // MainFrame_initTouchPoint @0x6e1d8
    publish('rop3Front', 'closed');
    callSeam(ctx.session, 'frontExit', to, arg);
    return `exit:${to}`;
  }

  function open(target, full = 1) {
    if (!state.mounted) throw new Error('rop3 front: open before mount');
    bumpFrame();
    initTouchPoint(); // stuSetPage @0x9017c -> MainFrame_ElementPointXY @0x6e298 -> initTouchPoint
    if (target === 'inquiry') {
      state.inq ??= createInqueryMenu(); state.inq.paper = paper();
      openInqueryMenu(state.inq, full); state.page = ROP3_INQUERY.page;
    } else if (target === 'comm') {
      state.comm ??= createCommMenu(); state.comm.paper = paper();
      openCommMenu(state.comm, full); audio('release'); state.page = 0x2c; // SM_ReleaseBgSnd @0x701c0
    } else if (target === 'cash') {
      state.bank = loadBank(); // both arms reload @0x6fbf4-@0x6fbfc
      state.cash ??= createCashMain(); state.cash.paper = paper();
      openCashMain(state.cash, full); state.page = 0x20;
    } else if (target === 'rankmain') {
      if (full) callSeam(ctx.session, 'frontRankLoad');
      state.rank ??= createRankMain(paper()); state.rank.paper = paper();
      openRankMain(state.rank, full); state.page = 0x2c; // no paper call
    } else if (target === 'surveymain') {
      state.survey ??= createSurveyMain(); state.survey.paper = paper();
      openSurveyMain(state.survey, full); audio('release'); state.page = 0x25;
    } else if (target === 'surveyq') {
      state.surveyq ??= createSurveyQ();
      openSurveyQ(state.surveyq, full);
      state.surveyq.surveySel = s16(state.net.surveyRow); state.page = 0x27;
    } else {
      throw new Error(`rop3 front: unknown surface "${target}"`);
    }
    state.surface = target;
    publish('rop3Front', target);
    return target;
  }

  function execFront(v) {
    if (!v) return 'none';
    if (v.verdict === 'open') {
      if (v.target === 'mainmenu') return exit('mainmenu', v.full | 0);
      if (v.target === 'startmenu') return exit('startmenu', 0);
      return open(v.target, v.full ?? 0);
    }
    if (v.verdict === 'net') {
      netEnter(v.conn ?? null, v.state?.[0] ?? 0, v.state?.[1] ?? 0, v.connect ?? null);
      return 'net';
    }
    return v.verdict ?? 'none'; // 'answer' | 'move' | 'unhandled'
  }

  function applyChange(desc) {
    applyNetCalls(desc.calls);
    if (desc.page !== null) state.page = desc.page;
    publish('rop3NetPage', String(state.page));
    publish('rop3NetState', String(s8(state.net.state))); // every changeNetState, not only the net adapter's answers
  }
  function applyNetCalls(calls) {
    for (const [name, a, b] of calls) {
      if (name === 'NetMenu_changeNetState') applyChange(rop3NetChangeState(state.net, b, { init: a !== 0 }));
      else if (name === 'GameMenu_changePaperState') paper()?.changePaperState(a);
      else if (name === 'MenuFrame_changeCMCursorEff') nbChangeCmEff(state.netCm, a, b);
      else if (name === 'stuSetPage') { state.page = a; initTouchPoint(); } // @0x9017c -> ElementPointXY -> initTouchPoint
      else if (name === 'MainFrame_ElementPointXY' || name === 'MainFrame_initTouchPoint') initTouchPoint(); // @0x6e298 / @0x6e1d8
      else if (name === 'MainFrame_GetZero') callSeam(ctx.session, 'frontResetMainFrame');
      else if (name === 'NetMenu_ClearConnWord') state.connRect = 0; // _iConnRect @0x82714
      else if (name === 'NetMenu_SetElementFunc') { audio('release'); initTouchPoint(); } // SM_ReleaseBgSnd @0x80d1c, MainFrame_ElementPointXY @0x80d64
      else if (name === 'SM_PlayBg') audio('restore'); // the BGM_RELOAD triple ends here
      else if (name === 'NetMenu_setConnType') state.net.connType = s8(a);
      else if (name === 'Network_setRankType') state.rankType = s8(a);
      else if (name === 'Network_Connect') netConnect(a);
      else if (name === 'DSP_Connect') { disarm(); arm(); } // @0x37830 DSP_Close then strd now @0x3784c
      else if (name === 'DSP_Close' || name === 'Network_Close') { disarm(); state.conn.pending = false; state.conn.flag = 0; }
      else if (name === 'NetMenu_setSurveyMenu') { state.net.surveyRow = 0; state.net.surveyAnswer = s8(deps.net?.globals?.surveyAnswer ?? 5); }
      // no-ops (documented): Text_loadText, GM_LoadImage, MainFrame_ElementPointXY, NetMenu_freeRes, SM_getPlayBgIdx,
      // SM_loadBgSoundClip, MyTimer_setFrameRateMenu, GameData_setCashSwitch / GameData_saveType(1) (the net adapter
      // already granted + persisted), DSP_setType, DSP_Download, Network_setSmsAccept, GameMenu_setPaperClrState,
      // NetMenu_goMainMenu (a marker; the outcome's target executes it), MainFrame_initTouchPoint, and the
      // Network_setMyData/setServerType/memset_phoneBuf/setMyPhoneNum/CashMain_getSelIdx/setCashValue/
      // NetMenu_ArmConnTimer tuples (the net adapter owns the packet globals; the arm is the state.conn line).
    }
  }
  function execNet(o) {
    if (!o || o.kind === 'ignore' || o.kind === 'touch-init') return o?.kind ?? 'none';
    if (o.kind === 'goto') { applyNetCalls(o.calls); return gotoTarget(o.target, o.arg); }
    if (o.kind === 'rowmove') { const m = nbSetMenu(2, 3, 6, s16(state.net.surveyRow)); if (!nbKeyUpDownRow(m, o.key)) nbKeyLeftRight(m, o.key); state.net.surveyRow = s16(m.cur); return 'rowmove'; }
    if (o.kind === 'rowtail') {
      const calls = o.calls ?? [];
      applyNetCalls(calls);
      const goMain = calls.find((c) => c[0] === 'NetMenu_goMainMenu');
      const q = calls.find((c) => c[0] === 'SurveyQ_OnMsgOpen');
      if (goMain) return exit('mainmenu', goMain[1] | 0);
      if (q) { open('surveyq', q[1] | 0); return 'surveyq'; }
      return 'rowtail';
    }
    if (o.kind === 'exit') return exit('exit', o.code); // MC_knlExit(0x1b), states 35/40 (DSP only)
    applyNetCalls(o.calls ?? []); // 'state' | 'yesno' | 'connect' | 'dsp-connect' | 'dsp-download'
    return o.kind;
  }
  function gotoTarget(target, arg) {
    if (target === 'RankMain') { open('rankmain', arg); return 'rankmain'; }
    if (target === 'CashMain') { open('cash', arg); return 'cash'; }
    if (target === 'CommMenu') { open('comm', arg); return 'comm'; }
    if (target === 'MainMenu') return exit('mainmenu', arg | 0);
    if (target === 'StartMenu') return exit('startmenu', 0);
    if (target === 'OptMainMenu') return exit('optmain', 0);
    // 'LoadFrame_setLoadWhat' needs _isTitleToMenu != 0, never true off a menu (§1.1): fail loudly by name.
    throw new Error(`rop3 front: NetMenu goto ${target} is unreachable from a menu (_isTitleToMenu = 0)`);
  }
  function netEnter(conn, init, s, connect) {
    if (!state.mounted) throw new Error('rop3 front: open before mount');
    bumpFrame();
    state.surface = 'net'; publish('rop3Front', 'net');
    if (connect !== null && connect !== undefined) { // SurveyMain @0x71404-@0x71418: changeNetState, setConnType, Connect
      applyChange(rop3NetChangeState(state.net, s, { init: !!init }));
      if (conn !== null && conn !== undefined) state.net.connType = s8(conn);
      netConnect(connect);
    } else { // RankMain_select / CashMain / CommMenu rows: setConnType then changeNetState
      if (conn !== null && conn !== undefined) state.net.connType = s8(conn);
      applyChange(rop3NetChangeState(state.net, s, { init: !!init }));
    }
  }
  function netConnect(serverType) { // Network_Connect @0x7fe1c
    const selIdx = s8(state.cash?.menu?.curSel ?? 0);
    const begin = rop3NetConnectBegin(state.net, serverType, { flag: state.conn.flag, selIdx, cashTable: ROP3_CASH_PRICE });
    applyNetCalls(begin.calls.filter((c) => c[0] !== 'Network_Close')); // closeFirst only matters with an open socket
    publish('rop3NetState', String(s8(state.net.state))); // changeNetState(0,1) @0x7fe64 ran inside the descriptor
    state.conn = { armedAt: now(), pending: true, serverType, flag: 1 }; // MC_knlCurrentTime @0x7fe78, flag=1 @0x7fe90, strd now @0x7fe94
    const n = deps.net;
    if (!n) throw new Error('rop3 front: Network_Connect without the net adapter');
    if (serverType === 0) {
      state.rankLive = callSeam(ctx.session, 'frontRankLive') ?? {}; // RAM after RankMain(1)'s loadKGameData; GameFrame+0x4a for drawRankDetail
      let surveyLive = null;
      if (s8(state.net.connType) === 8 && state.surveyq) {
        const surveySel = s8(state.surveyq.surveySel ?? 0);
        const surveyQIdx = applyRoP3Patch(ctx.policy ?? null, 'ROP3-B29', 'ui:surveyQIdx', { surveySel }) ? surveySel * 2 : surveySel * 3;
        surveyLive = {
          surveyQIdx,
          selectAnswer0: state.surveyq.menus?.[0]?.curSel ?? 0,
          selectAnswer1: state.surveyq.menus?.[1]?.curSel ?? 0,
        };
      }
      n.requestRank(state.rankType, { ...state.rankLive, connType: state.net.connType, ...(surveyLive ?? {}) });
    } else if (serverType === 1) n.requestPurchase(selIdx);
    else n.requestCommon(serverType);
  }
  function onAnswer(res) { // the net adapter's deferred outcome (kinds 0/4/5: accept gate passed;
    // kind 1: always delivered, MTX_Result_CB has no guard [R#15])
    if (state.surface === null) { // front closed: the net adapter already granted + persisted
      publish('rop3NetLate', String(res.to ?? res.kind)); // deviation (§11): natively changeNetState(0,0xc) would
      return; // install the NetMenu element over whatever runs
    }
    bumpFrame();
    if (state.surface !== 'net') { state.surface = 'net'; publish('rop3Front', 'net'); } // MTX_Result_CB -> changeNetState(0,0xc):
    // SetElementFunc @0x80d1c re-installs the NetMenu element
    applyNetCalls(res.calls ?? []); // changeNetState(0,to) + Network_Close / the Error triple
    if (res.tailClose) { disarm(); state.conn.pending = false; state.conn.flag = 0; }
  }
  deps.net?.setOutcomeSink((res) => onAnswer(res), { accept: () => state.conn.pending && state.surface === 'net' && s8(state.net.state) === 1 });

  /** MainFrame_HideNotify @0x6e5f4 (the unconditional onPauseApp target
   *  @0x84e18) calls the ACTIVE element's installed hide callback before it
   *  stops the menu timer. NetMenu_SetElementFunc @0x80d10 installs
   *  NetMenu_HideNotify @0x80ccc for the NetMenu element: connType 4/5 return
   *  (@0x80ce0-@0x80ce8), the live _isConnect byte 0 returns (@0x80cf0-
   *  @0x80cfc), otherwise it tails Network_Error @0x7f740 — state 2
   *  (23 for serverType 4) then Network_Close @0x7f6c8 (disarm + flag 0).
   *  A cancelled request therefore fails the accept gate and the deferred
   *  local answer is dropped, exactly like a real socket closed on pause. */
  function hideNotify() {
    if (!state.mounted || state.surface !== 'net') return 'none'; // no other front element installs a notify
    const out = rop3NetHideNotify(state.net, state.conn.flag, { serverType: deps.net?.globals?.serverType ?? 0 });
    if (!out.error) return 'none';
    bumpFrame();
    applyNetCalls(out.errorOutcome.calls); // Network_Error triple: changeNetState(0,2|0x17), rate, Close
    publish('rop3NetHide', String(out.errorOutcome.to));
    return 'net-error';
  }

  function handleKey(code) {
    if (!state.mounted || !state.surface) return 'none';
    // NetMenu_KeyPressed @0x82e1c ignores several keys without calls or state
    // writes (state 12 ArrowUp -> the return at @0x82f04), and the native
    // frame/key mutex (bridge 0x1a888c/0x1a8a54) means such a key cannot
    // retire a paint. Open/exit/netEnter/onAnswer still bump explicitly.
    const before = paintStateKey();
    let result;
    switch (state.surface) {
      case 'inquiry': result = execFront(inqueryMenuKeyPressed(state.inq, code)); break;
      case 'comm': {
        const v = commMenuKeyPressed(state.comm, code);
        if (code === -16) audio('restore'); // @0x71524 before MainMenu_OnMsgOpen(0)
        result = execFront(v);
        break;
      }
      case 'cash': result = execFront(cashMainKeyPressed(state.cash, code, state.bank.cash, mainSel())); break;
      case 'rankmain': result = execFront(rankMainKeyPressed(state.rank, code)); break;
      case 'surveymain': {
        const v = surveyMainKeyPressed(state.survey, code);
        if (v.verdict === 'open' && v.target === 'mainmenu') audio('restore'); // @0x713d4/@0x7141c
        result = execFront(v);
        break;
      }
      case 'surveyq': result = execFront(surveyQKeyPressed(state.surveyq, code)); break;
      case 'net': result = execNet(rop3NetKey(state.net, code, { selIdx: s8(state.cash?.menu?.curSel ?? 0), kgExists: callSeam(ctx.session, 'frontKgExists') === true, policy: ctx.policy ?? null })); break;
      default: return 'none';
    }
    if (paintStateKey() !== before) bumpFrame(); // a changed frame retires its in-flight call list
    return result;
  }

  function actAt(lx, ly) {
    const layouts = typeof ctx.touch === 'function' ? ctx.touch() : ctx.touchLayouts;
    const pages = layouts?.['td/T_D_MM']?.pages ?? [];
    const ids = state.surface === 'surveyq' ? [state.page, 0x28] : [state.page];
    for (const id of ids) {
      const page = pages[id];
      if (!page) continue;
      const z = page.zones.find((zn) => lx - (page.originX ?? 0) >= zn.x1 && lx - (page.originX ?? 0) < zn.x2
        && ly - (page.originY ?? 0) >= zn.y1 && ly - (page.originY ?? 0) < zn.y2);
      if (z) return z.act;
    }
    return -1;
  }

  /** The render-time paper gate of the active surface: FALSE means the frame
   *  returns before checkTouchPoint and the pending point survives.
   *   InqueryMenu_Render @0x70a20 / CommMenu_Render @0x70848 /
   *   CashMain_Render @0x6ff64 / SurveyMain_Render @0x6fd38 compare the
   *   paper motion with 0x11; NetMenu_Render @0x81828 accepts 0x11-0x12;
   *   RankMain_Render @0x705a4 and SurveyQ_Render @0x82978 have no gate. */
  function touchInputOpen(surface, mot) {
    switch (surface) {
      case 'inquiry': return rop3InqueryInputOpen(mot);
      case 'comm': return rop3CommInputOpen(mot);
      case 'cash': return rop3CashInputOpen(mot);
      case 'surveymain': return rop3SurveyInputOpen(mot);
      case 'rankmain': return rop3RankInputOpen(mot);
      case 'surveyq': return rop3SurveyQInputOpen(mot);
      case 'net': return (((u8(mot ?? -1) - 0x11) & 0xff) <= 1); // @0x81828: (mot-0x11)<=1
      default: return true;
    }
  }

  /** Import-code touch-down: MainFrame_PointPress @0x6e464 calls stuOnEvent
   *  @0x8fc5c before MainFrame_setTouchPoint @0x6e0f4. stuOnEvent updates
   *  act on every DOWN (@0x8fd84-@0x8fda4). MainFrame_setTouchPoint keeps
   *  the pending point while x > 0 (@0x6e118-@0x6e124 cmp ip,#0 / bxgt); a
   *  pending point with x <= 0 (e.g. 0) is replaced. The element's Render
   *  tail consumes both. No element acts on the point here — see consumeTouch. */
  function handlePointer(lx, ly) {
    if (!state.mounted || !state.surface || !Number.isFinite(lx) || !Number.isFinite(ly)) return 'none';
    state.actCode = actAt(lx, ly); // stuOnEvent updates act on every DOWN
    const retained = state.touch !== null && state.touch.lx > 0; // @0x6e118-@0x6e124
    if (!retained) {
      state.touch = { lx, ly };
    }
    const gated = !touchInputOpen(state.surface, paper()?.paperMot);
    return gated ? 'paper-moving' : (retained ? 'touch-dropped' : 'touch-pending');
  }

  /** The Render tail: CommMenu_Render @0x70920-@0x70934 / InqueryMenu_Render
   *  @0x70ac4-@0x70ae0 / SurveyMain_Render @0x6fdd0-@0x6fde0 /
   *  NetMenu_Render @0x81a6c-@0x81a88 / CashMain_Render @0x6ff74 run
   *  stuExistActCode (+ MainFrame_isTouchState @0x6e198 on all but
   *  SurveyMain) AFTER the frame's draws, then checkTouchPoint, whose every
   *  arm ends in MainFrame_initTouchPoint @0x6e1d8 + stuInitActCode @0x8fe18.
   *  The mutation therefore belongs to the frame being painted: the
   *  selection/screen it changes is visible from the NEXT paint. */
  function consumeTouch(bound = state.surface) {
    const t = state.touch;
    const act = state.actCode;
    if (!t && act === -1) return 'none';
    const surface = bound;
    if (!surface) { initTouchPoint(); return 'none'; }
    if (!touchInputOpen(surface, paper()?.paperMot)) return 'none'; // Render returned early; point and act survive
    initTouchPoint(); // MainFrame_initTouchPoint @0x6e1d8 + stuInitActCode @0x8fe18
    switch (surface) {
      case 'inquiry': { // InqueryMenu_checkTouchPoint @0x6f474
        const v = inqueryMenuCheckTouchByAct(state.inq, act);
        return v.outcome === 'cancel' ? handleKey(v.key) : v.outcome;
      }
      case 'comm': { // CommMenu_checkTouchPoint @0x7049c
        const v = commMenuCheckTouch(state.comm, t ? t.lx : -1, t ? t.ly : -1, act);
        if (v.outcome === 'cancel') return handleKey(-16);
        if (v.outcome === 'activate') return handleKey(-5);
        return v.outcome;
      }
      case 'cash': { // CashMain_checkTouchPoint @0x6f4f8
        const v = cashMainCheckTouchByAct(state.cash, act);
        if (v.outcome === 'cancel') return handleKey(-16);
        if (v.outcome === 'activate') return handleKey(-5);
        return v.outcome;
      }
      case 'rankmain': { // RankMain_checkTouchPoint @0x70394
        const v = rankMainCheckTouch(state.rank, t ? t.lx : -1, t ? t.ly : -1, act);
        if (v.outcome === 'cancel') return handleKey(-16);
        if (v.outcome === 'activate') return handleKey(-5);
        return v.outcome;
      }
      case 'surveymain': { // SurveyMain_checkTouchPoint @0x6f59c: a miss is NOT consumed (stuExistActCode==0 returns before the scan)
        if (act === -1) { state.touch = t; return 'none'; }
        const v = surveyMainCheckTouchByAct(state.survey, act);
        if (v.outcome === 'cancel') return handleKey(-16);
        if (v.outcome === 'activate') return handleKey(-5);
        return v.outcome;
      }
      case 'surveyq': { // SurveyQ_checkTouchPoint @0x80158
        const v = surveyQCheckTouchByAct(state.surveyq, act);
        if (v.outcome === 'cancel') return handleKey(-16);
        if (v.outcome === 'activate') return handleKey(-5);
        return v.outcome;
      }
      case 'net': { // NetMenu_checkTouchPoint @0x80aa4
        const v = rop3NetTouch(state.net, act < 0 ? 0xffff : act);
        if (v.kind === 'key') return handleKey(v.key);
        if (v.kind === 'yesno') { applyNetCalls(v.calls); return 'yesno'; }
        return v.kind;
      }
      default: return 'none';
    }
  }

  function describeFront(env) {
    const surface = state.surface;
    const st = { inquiry: state.inq, comm: state.comm, cash: state.cash, rankmain: state.rank, surveymain: state.survey, surveyq: state.surveyq }[surface];
    st.paper = env.paper; st.bgCell = env.bgCell; st.frame = env.frameNo;
    const ms = mainSel();
    let plan;
    if (surface === 'inquiry') plan = describeRoP3Inquery(st, { mainSel: ms, notice: T('t/T_MAINM', 0) }, env.maxFrame, env.lcd);
    else if (surface === 'comm') plan = describeRoP3Comm(st, { mainSel: ms, labels: [T('t/T_SKL', 0), T('t/T_SKL', 1)] }, env.maxFrame, env.lcd);
    else if (surface === 'cash') plan = describeRoP3Cash(st, { mainSel: ms, title: T('t/T_SKL', 1), labels: [0, 1, 2, 3, 4].map((i) => T('t/T_CASH', i)), descs: [5, 6, 7, 8, 9].map((i) => T('t/T_CASH', i)), switches: state.bank.cash, won: T('t/T_CASH', 21), purchased: [10, 11, 12].map((i) => T('t/T_CASH', i)) }, env.maxFrame, env.lcd);
    else if (surface === 'rankmain') plan = describeRoP3Rank(st, { mainSel: ms, title: T('t/T_SKL', 0), labels: [T('t/T_MAINM', 25), T('t/T_MAINM', 26)], descs: [T('t/T_MAINM', 27), T('t/T_MAINM', 28)] }, env.maxFrame, env.lcd);
    else if (surface === 'surveymain') plan = describeRoP3Survey(st, { body: T('t/T_MAINM', 40), yes: T('t/T_SYS', 0), no: T('t/T_SYS', 1) }, env.maxFrame, env.lcd);
    else {
      const { qid, aids } = surveyQIds(st, ctx.policy ?? null);
      plan = describeRoP3SurveyQ(st, { quest: T('t/T_SURVEY', qid), answers: aids.map((id) => T('t/T_SURVEY', id)) }, env.maxFrame, env.lcd, { policy: ctx.policy ?? null });
    }
    if (plan.next?.cm) st.cm = plan.next.cm;
    if (surface === 'surveyq' && plan.next) {
      st.cursorCell = plan.next.cursorCell; st.state = plan.next.state; st.frm = plan.next.frm;
      st.num = plan.next.num; st.okCell = plan.next.okCell; st.menus = plan.next.menus;
    }
    if (plan.event) execFront(plan.event); // SurveyQ finish -> changeNetState(0,6)
    return plan;
  }

  function frame() {
    if (!state.mounted || !state.surface) return null;
    if (state.surface === 'net') {
      const g = deps.net?.globals ?? {};
      return {
        surface: 'net',
        mode: 'calls',
        consume: () => consumeTouch('net'),
        describe: (env) => {
          // [mfix A-02] bound to the surface that started the frame: if it
          // closed/changed during the host's awaited art load, drop the frame.
          if (state.surface !== 'net') return null;
          const fx = { cm: state.netCm, connRect: state.connRect };
          // NetMenu_Render @0x81808 state 34 enters 0x81b78 and calls
          // Network_checkConnTime there (0x81b7c), then still draws the
          // connecting graphic + seven progress cells (0x81b80..0x81c60) even
          // when the check installed state 43. The timeout's state/callback
          // changes therefore land AFTER this frame's calls were built; the
          // failure notice (T_SKL16) is drawn by the NEXT render.
          const calls = describeRoP3NetMenuCalls(state.net, {
            records: g.records ?? [], rankCount: g.rankCount ?? 0, rankFlag: state.rankLive?.rankFlag ?? 0,
            cashSel: state.cash?.menu?.curSel ?? 0, isTouchPhone: 1, year: g.surveyA ?? 0, month: g.surveyB ?? 0, textOf: env.text, policy: ctx.policy ?? null,
          }, fx, env);
          state.connRect = fx.connRect;
          // Network_checkConnTime @0x7fca0 samples MC_knlCurrentTime at
          // 0x7fcc0 INSIDE Render (state 1/34 at 0x81b7c, state 36 at
          // 0x81c64), after the background/paper gating and after this
          // frame's calls were built. Sample late here rather than at
          // frame() time, which the host may await through the art load.
          const liveState = s8(state.net.state);
          if ((liveState === 1 || liveState === 34 || liveState === 36) && state.conn.armedAt !== null) {
            const check = rop3NetCheckConnTime(state.net, {
              startHi: 0, startLo: 0, elapsedMs: now() - state.conn.armedAt, serverType: deps.net?.globals?.serverType ?? 0,
            });
            if (check.kind === 'error' || check.timeout) {
              state.conn.pending = false;
              applyNetCalls(check.calls);
            }
          }
          calls.consume = () => consumeTouch('net');
          if (!env?.deferConsume) {
            consumeTouch('net'); // NetMenu_Render tail @0x81a6c, after every draw
          }
          return calls;
        },
      };
    }
    const boundSurface = state.surface; // [mfix A-02] frame binding (see the net branch)
    return {
      surface: boundSurface, mode: 'ops',
      consume: () => consumeTouch(boundSurface),
      describe: (env) => {
        if (state.surface !== boundSurface) return { dropped: true, draws: [], next: { bgCell: env.bgCell } };
        const plan = describeFront(env);
        consumeTouch(boundSurface); // CommMenu_Render tail @0x70920 / InqueryMenu_Render @0x70ac4 / ...
        return plan;
      },
    };
  }

  return Object.freeze({
    surface: 'front',
    mount() { state.mounted = true; initTouchPoint(); publish('rop3Front', 'closed'); return true; },
    tick() { return 0; },
    paint() { return null; },
    handlePointer,
    handleClientPointer: clientPointer(ctx, handlePointer),
    handleKey,
    dismiss() { return handleKey(-16) !== 'none'; },
    unmount() { state.mounted = false; state.surface = null; initTouchPoint(); publish('rop3Front', 'closed'); return true; },
    status() {
      return {
        mounted: state.mounted, surface: state.surface, netState: s8(state.net.state),
        connType: s8(state.net.connType), page: state.page, pending: state.conn.pending,
        armed: state.conn.armedAt !== null, menuSel: state.net.menuSel,
      };
    },
    open,
    enterNet: ({ conn, init, state: s, connect = null }) => netEnter(conn, init, s, connect),
    hideNotify,
    frame,
    frameToken,
    cashBag: () => state.bank.itemSlots,
  });
}

/** Wire the persisted pack-3 cash lane into the VM's map-load cursor reset.
 *
 *  GameData_setCashSwitch @0x4f1a4 writes switch 0 = 1 for the event-notice
 *  purchase (slot 0 @0x4f264 -> @0x4f318) and for the full bundle (slot 4
 *  @0x4f284-@0x4f294); Cursor_initValue @0x372d8-@0x372fc reads
 *  GameData_getCashSwitch(0) @0x4cf68 and stores signed-byte==1 into
 *  _isCursorAllert (Cursor_drawCursor @0x35f10-@0x35f24 then selects the
 *  ordinary cursor motion+4 over a checkpoint). The VM cannot reach saves, so
 *  the host installs `world3Hooks.cashSwitch0` (read on every Map_loadMap,
 *  see RoP3GameSession._world3LoadMap); the hook reads the ext=1 c_d lane.
 *  Returns false when no saves adapter is available (the VM then keeps the
 *  fresh-bank 0, exactly the calloc'd native switch). */
export function wireRoP3CashCursor(session, saves) {
  if (!session || !saves || typeof saves.loadCashData !== 'function') return false;
  if (!session.world3Hooks) session.world3Hooks = {};
  session.world3Hooks.cashSwitch0 = () => {
    try { return (saves.loadCashData()?.cash?.[0] ?? 0) | 0; } catch { return 0; }
  };
  return true;
}

/* ------------------------------- composition ---------------------------- */
/** One-call mount of the whole layer (shape of createRoP2HostAdapters). */
export function createRoP3HostAdapters(ctx = {}, { only = null, autoMount = false } = {}) {
  const factories = {
    audio: createRoP3AudioAdapter,
    saves: createRoP3SavesAdapter,
    title: createRoP3TitleAdapter,
    menu: createRoP3MenuAdapter,
    // [p3-G3] select-surface-never-mounted: the op87..90 SELECT popup now
    // mounts through the composition root (the host wires ctx.session's
    // selectState/selectShift/selectConfirm/selectBack seams + the live
    // deviceSize/deviceCenter/selectM/selectFrameNo/paintAssets inputs).
    select: createRoP3SelectAdapter,
    gameover: createRoP3GameOverAdapter,
    credits: createRoP3CreditsAdapter,
    hud: createRoP3HudAdapter,
    collection: createRoP3CollectionAdapter,
  };
  const adapters = {};
  for (const [name, factory] of Object.entries(factories)) {
    if (only && !only.includes(name)) continue;
    const adapter = factory(ctx);
    if (autoMount) adapter.mount();
    adapters[name] = adapter;
  }
  // [PB-N3 audit fix] 'net' joins the composition like 'select' did:
  // the app composes every surface from this root, so the packet
  // adapter must exist from mount time. It is built after 'saves'
  // because purchase completion persists through that adapter; the
  // NetMenu/CashMain/RankMain surfaces that call it are SB-19.
  if (!only || only.includes('net')) {
    adapters.net = createRoP3NetAdapter(ctx, { saves: adapters.saves || null });
    if (autoMount) adapters.net.mount();
  }
  // [SB-19] the front surfaces + NetMenu element, fed by the net adapter.
  if (!only || only.includes('front')) {
    adapters.front = createRoP3FrontAdapter(ctx, { net: adapters.net || null });
    if (autoMount) adapters.front.mount();
  }
  return adapters;
}

/** Frame pump helper: tick+paint the given adapters in one call. */
export function pumpRoP3Adapters(adapters, dtMs) {
  const report = {};
  for (const [name, adapter] of Object.entries(adapters)) {
    const ran = adapter.tick(dtMs);
    const audit = adapter.paint();
    report[name] = { frames: ran, painted: !!audit };
  }
  return report;
}

/* --------------------------- run-start driver --------------------------- */
// loadDataType's legs are synchronous: the result card opens on the persisted state.
function requireSyncLoad(name, value) {
  if (value && typeof value.then === 'function') {
    throw new Error(`rop3 run driver: ${name} must be synchronous (loadDataType persists before the result card opens)`);
  }
  return value;
}

/** The ONE place the run-start order is defined (the app's startRoP3Run
 *  calls this). Native `GameData_loadDataType @0x4e920` + `LoadFrame lw3`:
 *   - new / gameinit (modes 0 / 3, @0x4e980): `resetRun({ wipeMeta:true })`
 *       (initDGameData + initKGameData), then `saves.freshRunBag()` →
 *       `session.installFreshRunBag(bag)` (loadItemData @0x4e99c + initItemData
 *       @0x4e9a0: the stored coll items 166..169 open the run; no record → empty),
 *       then the FRESH trio `saveDGameData`/`saveKGameData`/`saveItemData`
 *       (@0x4e9a4-@0x4e9b0) through `saves.writeFreshRun({ withKg:true })`,
 *       then lw3: the map-0 opening (`newGame()`).
 *   - continue (mode 1): `saves.loadRun({ full: true })` (every record) and
 *       the adapter's installRunSave map handoff. With NO save the native
 *       probe falls back to mode 0 (@0x4e9b8 isLoadGDExist -> r4 = 0): the
 *       new-game path above.
 *   - restart (mode 2, @0x4e950): `dgReinit()` FIRST (initDGameData), then
 *       `loadRun({ full: false })` (kg_h carry-over + coll-item bag), the
 *       `saveItemData` + `saveDGameData` writes (@0x4e960/@0x4e968, kg_h kept
 *       as stored: `writeFreshRun({ withKg:false })`) and lw3 = the map-0
 *       opening (`newGame()`): `_mapToLoad`/`_curMapNum` are 0 after
 *       initDGameData (@0x4d8dc/@0x4d8ec), never the saved map.
 * Every leg goes through the ctx.session seam; a missing one throws. The
 * optional `resetRun` / `saves.writeFreshRun` / `saves.hasRunSave` hooks
 * are skipped when absent (unit harnesses).
 * [P3-C26] `prepare('restart'|'gameinit')` runs `loadDataType(2|3)` synchronously
 * at the 예 answer BEFORE the result card opens; the following `start(mode)` on
 * the card's key is `LoadFrame_setLoadWhat(3)` only. */
export function createRoP3RunDriver({ session, saves, newGame = null, dgReinit = null, audio = null, title = null, resetRun = null, onSaveError = null } = {}) {
  let busy = false;
  let prepared = null; // [P3-C26] { mode, decoded } — loadDataType(2|3) already ran at the 예 answer
  const order = [];
  function rejectSave(message = '저장된 게임을 읽을 수 없습니다.', cause = undefined) {
    onSaveError?.(message);
    throw new Error(message, { cause });
  }
  /** GameData_loadDataType modes 0/3 @0x4e980-@0x4e9b0 (no lw3). */
  function loadDataFresh() {
    let bag;
    try { bag = saves?.freshRunBag?.({ requireReadable: true }); }
    catch (error) { rejectSave(undefined, error); }
    if (typeof resetRun === 'function') { order.push('reset:wipe-meta'); requireSyncLoad('resetRun', resetRun({ wipeMeta: true })); }
    // [P3-C35] loadItemData + initItemData @0x4e99c-@0x4e9a0 before the fresh trio
    if (typeof saves?.freshRunBag === 'function') { order.push('seed:coll-bag'); callSeam(session, 'installFreshRunBag', bag); }
    if (typeof saves?.writeFreshRun === 'function') {
      order.push('write:kg+dg+it');
      if (saves.writeFreshRun({ withKg: true }) === false) rejectSave('새 게임을 저장하지 못했습니다.');
    }
  }
  /** GameData_loadDataType mode 2 @0x4e950-@0x4e968 (no lw3); the keep-meta record or null. */
  function loadDataRestart() {
    if (typeof dgReinit !== 'function') {
      throw new Error('rop3 host seam MISSING: dgReinit (mode-2 initDGameData must run BEFORE loadRun({full:false}))');
    }
    order.push('dg-reinit');
    requireSyncLoad('dgReinit', dgReinit());
    order.push('loadRun:restart');
    const decoded = saves.loadRun({ full: false });
    if (!decoded && saves.canStartWithoutSave?.() === false) rejectSave();
    if (decoded && typeof saves.writeFreshRun === 'function') {
      order.push('write:dg+it');
      if (saves.writeFreshRun({ withKg: false }) === false) rejectSave('다시 시작할 위치를 저장하지 못했습니다.');
    }
    return decoded;
  }
  function continueRun(mode) {
    if (typeof saves.hasRunSave === 'function' && saves.hasRunSave() !== true) {
      if (saves.canStartWithoutSave?.() === false) rejectSave();
      order.push('continue:no-save->mode0');
      return freshRun('new');
    }
    order.push('loadRun:full');
    // [P3-S21-10] ContinueMenu_KeyPressed @0x8f258..@0x8f268: the record
    // restoration (loadDataType(1) @0x4e96c) is synchronous, then
    // LoadFrame_setLoadWhat(3) @0x6d750 only installs the loader. The
    // adapter's installRunSave stages the lw3 map load/Render for the
    // next host frame; the app awaits that staged transaction before
    // PlaytimeStart and the run hand-off (startRoP3Run).
    const decoded = saves.loadRun({ full: true, handoff: false });
    if (!decoded && saves.canStartWithoutSave?.() === false) rejectSave();
    if (decoded && typeof saves.installRunSave === 'function') {
      saves.installRunSave(decoded, { full: true });
    }
    return { mode, decoded };
  }
  async function freshRun(mode) {
    if (typeof newGame !== 'function') throw new Error('rop3 run driver: new-game handler required');
    loadDataFresh();
    order.push('new');
    const opened = await newGame();
    return { mode, decoded: null, opened };
  }
  return {
    busy: () => busy,
    order: () => order.slice(),
    prepared: () => (prepared ? prepared.mode : null),
    /** [P3-C26] RestartQ_KeyPressed 예 @0x8f2dc/@0x8f2e0 = loadDataType(2) and GameInit_KeyPressed 예
     *  @0x8f1d8/@0x8f1dc = loadDataType(3) — every write included — run BEFORE RestartSaved_OnMsgOpen
     *  @0x8f2e8 / InitComp_OnMsgOpen @0x8f1e4 open the result card. Synchronous. Mode 2 with no
     *  stored run throws before any write. The next start(mode) is LoadFrame lw3 only.
     *  [S19-05] 'new' is StartMenu_select's fresh branch @0x8ee1c-@0x8ee28: GameData_loadDataType(0)
     *  and nothing else — the opening itself is the NEXT start('new') (LoadFrame_Process). */
    prepare(mode) {
      // never let a card open on an unwritten store: a busy driver refuses loudly
      if (busy) throw new Error('rop3 run driver: busy (a run start is in flight)');
      if (mode !== 'restart' && mode !== 'gameinit' && mode !== 'new') {
        throw new Error(`rop3 run driver: prepare("${String(mode)}") — only new/restart/gameinit prepare a run`);
      }
      if (typeof saves?.loadRun !== 'function') throw new Error('rop3 run driver: saves adapter with loadRun() required');
      if ((mode === 'gameinit' || mode === 'new') && typeof newGame !== 'function') throw new Error('rop3 run driver: new-game handler required');
      busy = true;
      try {
        order.length = 0;
        prepared = null;
        if (mode === 'gameinit' || mode === 'new') {
          loadDataFresh();
          prepared = { mode, decoded: null };
          return prepared;
        }
        const decoded = loadDataRestart();
        if (!decoded) throw new Error('rop3 run driver: restart found no stored run (loadDataType(2) reads kg_h/dg_u/it_e)');
        prepared = { mode, decoded };
        return prepared;
      } finally {
        busy = false;
      }
    },
    async start(mode) {
      if (busy) return null;
      if (typeof saves?.loadRun !== 'function') {
        throw new Error('rop3 run driver: saves adapter with loadRun() required');
      }
      busy = true;
      const pre = prepared && prepared.mode === mode ? prepared : null;
      prepared = null;
      try {
        if (!pre) order.length = 0;
        callSeam(session, 'titleOnPhase', 'exit');
        order.push('title-exit');
        try { audio?.handle?.({ type: 'title', phase: 'exit' }); } catch { /* reducer-owned */ }
        title?.unmount?.();
        if (pre) {
          // [P3-C26] InitComp / RestartSaved key (@0x8e340-@0x8e348 / @0x8e378-@0x8e380):
          // LoadFrame_setLoadWhat(3) only — loadDataType ran in prepare(), before the card.
          let opened = null;
          if (typeof newGame === 'function') { order.push('new'); opened = await newGame(); }
          return { mode, decoded: pre.decoded, opened };
        }
        if (mode === 'new' || mode === 'gameinit') return await freshRun(mode);
        if (mode === 'continue') return await continueRun(mode);
        if (mode === 'restart') {
          const decoded = loadDataRestart();
          if (!decoded) return { mode, decoded };
          let opened = null;
          if (typeof newGame === 'function') { order.push('new'); opened = await newGame(); }
          return { mode, decoded, opened };
        }
        throw new Error(`rop3 run driver: unknown mode "${String(mode)}"`);
      } finally {
        busy = false;
      }
    },
  };
}

export {
  layoutRoP3Text, drawRoP3Page,
  cursorTapOutcome, isOkKey, isCancelKey,
};
