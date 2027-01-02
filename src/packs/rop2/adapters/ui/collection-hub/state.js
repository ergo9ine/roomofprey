// @ts-check
/* Rop2 collection-hub adapter — state module (split from collection-hub.js; the collection-hub.js facade is the public entrypoint). */
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../../../presentation/render/menu.js';
import { collectionProcTick } from '../../../application/collection.js';
import { callSeam } from '../../../../../platform/shell/surface-contract.js';
import { getRoP2FrameSliceMs } from '../../../domain/cadence.js';
import { ROP2_SAVE_POPUP } from '../../../presentation/render/secondary.js';
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { hubBankText, FALLBACK } from './shared.js';

/**
 * @typedef {any} Rop2CollectionHubRuntime
 */

/**
 * @param {Rop2CollectionHubRuntime} h
 * @param {number} dtMs
 * @returns {void}
 */
export function advanceHubFrameClock(h, dtMs) {
  const { ctx, frames, state, exactGlobalFrame, currentGlobalFrame } = h;
  let livePeriod = getRoP2FrameSliceMs();
  if (typeof ctx.gameplayCadence === 'function') livePeriod = ctx.gameplayCadence();
  else if (Number.isFinite(ctx.gameTickMs) && ctx.gameTickMs > 0 && ctx.gameTickMs !== 50) livePeriod = ctx.gameTickMs;
  const customCadence = livePeriod !== 50;
  const prevTickMs = frames.tickMs;
  if (customCadence) frames.tickMs = livePeriod;
  try {
    frames.advance(dtMs, /** @param {number} frameIndex */ (frameIndex) => {
      const live = callSeam(ctx.session, 'collectionMainFrame');
      if (Number.isInteger(live)) state.mainFrame = live | 0;
      else if (ctx.frameClock || ctx.frames) state.mainFrame = frameIndex;
      else if (exactGlobalFrame() !== null) state.mainFrame = currentGlobalFrame();
      else state.mainFrame = (state.mainFrame | 0) + 1;
      state.pendingTouchX = -1; // MainFrame_initTouchPoint @0x5be94
      state.pendingTouchY = -1;
      rop2DrawBackStep(ROP2_DRAW_BACK, undefined, state.mainFrame);
    });
  } finally {
    if (customCadence) frames.tickMs = prevTickMs;
  }
}

/**
 * @param {any} open
 * @param {any} subtitleState
 * @returns {any}
 */
export function createCollectionHubState(open, subtitleState) {
  return {
    mounted: false,
    view: 'closed', // main | endmenu | char | profile | keyword | detail | closed
    stateByte: open.state, // native S (0/1/2/3/4/5 on main; 7/8/9 on children)
    cursor: 0, // main-view cursor (section index 0..2)
    sel: 0, // list/grid cursor (global entry index; doubles as the detail entry)
    cat: 0, // keyword tab 0..3
    gridFocus: true, // keyword list (true) vs tab-strip (false) focus
    charSel: 0, keyOpenCnt: 0, kwSel: 0, kwList: null, // roster index + native KeywordMenu state
    detailKind: null, // 'end' | 'keyword' | 'profile' (detail view only)
    detailPage: 0, // dsc page (initPageText re-inits to 0 on every entry step)
    popup: '', // Text(4,14) list-state message (setPopupMsg(4,14,80) at open)
    reward: null, // { iconIdx, name, line } while S=1/2/3
    popupText: '', // Text(0,14/15) while S=4/5
    saveRequested: false, // Proc S=4 edge asked for SaveGame; clears once the wired saveRun seam confirms it
    lastGrant: null,
    kwImg: null, // _isKeyImgShow+1: the shown ic/IMG_CU_%02d index (KeywordDsc '0')
    kwImgPending: null, // in-flight KeywordDscMenu_loadKeywordImg @0x593b8 before _isKeyImgShow=1 @0x5aff4
    kwImgQueued: [], // input delivered by the GL FIFO after the synchronous load @0x593f4 returns
    kwImgLoadGen: 0,
    get subCell() { return subtitleState.cell; },
    set subCell(val) { subtitleState.cell = val % 16; },
    mainFrame: 0, // the live MainFrame word the backdrop/dn-arrow phase reads (GameMenu_drawBack @0x4801c / EventMgr_drawDnArrow @0x39ed4)
    pendingTouchX: -1,
    pendingTouchY: -1,
  };
}

/**
 * @param {Rop2CollectionHubRuntime} h
 * @param {any} policy
 * @returns {void}
 */
export function stepHubMainProc(h, policy) {
  const { state, runProcGrant, persistRewardSave, content } = h;
  if (state.view !== 'main') return;
  if (state.stateByte === 0) { runProcGrant(); return; }
  if (state.stateByte !== 4) return;
  const step = collectionProcTick(4);
  state.stateByte = step.state;
  state.saveRequested = state.saveRequested || step.saved;
  // Approved ROP2-B02: capture persistRewardSave() and swap popup text on failure
  const saveOk = step.saved ? persistRewardSave() : true;
  if (step.saved && saveOk) state.saveRequested = false;
  if (step.state === 5) {
    const showFailure = !saveOk
      && applyRoP2Patch(policy, 'ROP2-B02', 'Collection_Proc:save-write-failure', { state: step.state, saved: step.saved });
    state.popupText = showFailure
      ? ROP2_SAVE_POPUP.failTexts.normal
      : (hubBankText(content(), 't/T_SYS', 15) ?? FALLBACK.saved);
  }
}
