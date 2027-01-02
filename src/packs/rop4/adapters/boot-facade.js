// @ts-check
/** Pack-4 boot facade: assembles the public controller object `boot.js`
 *  returns from the shared boot context. */

import { releaseDrawable } from '../../../platform/adapters/resource-scope.js';
import { touchPhase4, classifyKey4 } from '../application/input.js';
import { evalScene0Entry, toggleRoP4SoundOption } from '../application/title-flow.js';
import {
  saveRoP4Run, loadRoP4Run, hasRoP4RunSave, clearRoP4Run, saveRoP4Profile, loadRoP4Profile,
  saveRoP4Cash, saveRoP4Costume, peekRoP4Run, driftLineFor, ROP4_OPTION_DEFAULTS,
} from '../application/save.js';
import { storageOf, applyStoredCommon, applyStoredCash, applyStoredCostume, applyStoredKGame } from './boot-save.js';
import { applyOptionRow, applyStoredOptionsToAudio } from './boot-init.js';

/** @param {any} ctx @returns {any} */
function buildCoreFacade(ctx) {
  const session = ctx.session;
  const api = ctx.api;
  return {
    ready: true,
    format: ctx.format,
    logical: { ...ctx.logical },
    scenario: ctx.scenario,
    mapsByFile: ctx.mapsByFile,
    session,
    funnel: evalScene0Entry({ buy1: session.game.buyItems?.[0] === 1, buy2: session.game.buyItems?.[1] === 1 }),
    snapshot: () => session.snapshot(),
    tick: /** @param {any} nowMs @returns {any} */ (nowMs) => { const out = session.tick(nowMs); api.syncSceneFromVm(); return out; },
    enterScene: api.enterScene,
    syncSceneFromVm: api.syncSceneFromVm,
    runToIdle: api.runToIdle,
    resolveGameover: api.resolveGameover,
    resolveCredits: api.resolveCredits,
    dismissEndingQuicksave: api.dismissEndingQuicksave,
    beginEnding: api.beginEnding,
    get endingScreen() { return ctx.endingScreen; },
    drainOpening: api.drainOpening,
    drainScene: api.drainScene,
    renderRoom: api.renderRoom,
    paintSceneFrame: api.paintSceneFrame,
    evtSprPrepare: api.evtSprPrepare,
    evtSprUnit: api.evtSprUnit,
    roomAnimated: api.roomAnimated,
    cursorLive: api.cursorLive,
    cursorProcFrame: api.cursorProcFrame,
    cgPixels: api.cgPixels,
    layoutDialogueHex: api.layoutDialogueHex,
    layoutSelectGroup: api.layoutSelectGroup,
    captionForHex: api.captionForHex,
    tapAt: api.tapAt,
    cursorTapAt: api.cursorTapAt,
    cursorConfirm: api.cursorConfirm,
    objectCheckCtx: api.objectCheckCtx,
    roomDims: api.roomDims,
    tapPhase: touchPhase4,
    keyKind: classifyKey4,
    resolveEvt: api.resolveEvt,
    audioManifest: ctx.audioJson,
    audioTracks: ctx.stagedAudioTracks,
    audioSrc: ctx.audioSrcForTrack,
    audioFirstSrc: ctx.audioFirstSrc,
    audioHost: ctx.audioHost,
    textbankCount: Array.isArray(ctx.textbanksJson?.banks) ? ctx.textbanksJson.banks.length : null,
    content: ctx.contentJson,
    describeState: api.describeState,
    get currentSceneId() { return ctx.currentSceneId; },
  };
}

/** @param {any} ctx @returns {any} */
function buildSaveFacade(ctx) {
  const session = ctx.session;
  const api = ctx.api;
  return {
    checkpoint: () => session.exportRoP4Checkpoint(),
    restoreCheckpoint: /** @param {any} data @returns {any} */ (data) => {
      const out = session.importRoP4Checkpoint(data);
      api.syncSceneFromVm();
      return out;
    },
    driftLine: /** @param {any} a @param {any} b @returns {any} */ (a, b) => driftLineFor(a, b),
    saveRun: (store = null) => {
      const st = storageOf(store);
      return st ? saveRoP4Run(st, session) : null;
    },
    loadRun: (store = null) => {
      const st = storageOf(store);
      if (!st) return null;
      const checkpoint = loadRoP4Run(st, session);
      if (checkpoint !== null) api.syncSceneFromVm();
      return checkpoint;
    },
    hasRunSave: (store = null) => {
      const st = storageOf(store);
      if (!st) return false;
      try {
        return hasRoP4RunSave(st);
      } catch { return false; }
    },
    peekRun: (store = null) => {
      const st = storageOf(store);
      return st ? peekRoP4Run(st) : null;
    },
    clearRun: (store = null) => {
      const st = storageOf(store);
      return st ? clearRoP4Run(st) : false;
    },
    saveProfile: (store = null) => {
      const st = storageOf(store);
      return st ? saveRoP4Profile(st, { ...session.exportRoP4Profile(), options: [...ctx.optionBytes] }) : false;
    },
    applyStoredCommon: (store = null) => applyStoredCommon(ctx, storageOf(store)),
    applyStoredCash: (store = null) => applyStoredCash(ctx, storageOf(store)),
    saveCash: (store = null) => {
      const st = storageOf(store);
      if (!st) return false;
      try { return saveRoP4Cash(st, session.cashBytes4(), { have: session.cashHave4() }); } catch { return false; }
    },
    applyStoredCostume: (store = null) => applyStoredCostume(ctx, storageOf(store)),
    saveCostume: (store = null) => {
      const st = storageOf(store);
      if (!st) return false;
      try { return saveRoP4Costume(st, session.costumeBytes4()); } catch { return false; }
    },
    insertBonusItemInInventory: (store = null) => {
      const st = storageOf(store);
      return session.insertBonusItemInInventory4(/** @param {any} bytes @returns {any} */ (bytes) => {
        if (st) { try { saveRoP4Cash(st, bytes, { have: session.cashHave4() }); } catch { /* expected: unwritable device — the flag stays in memory */ } }
      });
    },
    checkCollectBonus: () => session.checkCollectBonus4(),
    applyStoredKGame: /** @param {any} store @param {any} slot @param {any} opts @returns {any} */ (store, slot, opts = {}) => applyStoredKGame(ctx, storageOf(store), slot, opts),
    loadProfile: (store = null) => {
      const st = storageOf(store);
      return st
        ? loadRoP4Profile(st)
        : { options: [...ROP4_OPTION_DEFAULTS], endings: new Array(11).fill(0), common: null, via: 'default' };
    },
  };
}

/** @param {any} ctx @returns {any} */
function buildOptionFacade(ctx) {
  return {
    getOptions: () => [...ctx.optionBytes],
    get optionsVia() { return ctx.optionsVia; },
    get audioOptions() { return { bgm: ctx.audioHost.bgmOption, sfx: ctx.audioHost.sfxOption }; },
    setOptions: /** @param {any} next @returns {any} */ (next) => applyOptionRow(ctx, next, 'host'),
    toggleSoundOption: /** @param {any} which @returns {any} */ (which) => applyOptionRow(ctx, toggleRoP4SoundOption(ctx.optionBytes, which), 'host'),
    applyStoredOptions: (store = null) => applyStoredOptionsToAudio(ctx, storageOf(store)),
    saveOptionsProfile: (store = null) => {
      const st = storageOf(store);
      if (!st) return false;
      let endings = new Array(11).fill(0);
      try { endings = loadRoP4Profile(st).endings; } catch { /* expected: fresh device — the all-zero bank */ }
      return saveRoP4Profile(st, { endings, options: [...ctx.optionBytes] });
    },
    dispose() {
      ctx.evtSprDefs.clear();
      ctx.evtSprDocs.clear();
      ctx.evtSprImages.clear();
      ctx.objectDefs.clear();
      ctx.objectContainers.clear();
      ctx.objectImageCache.clear();
      ctx.cursorImageCache.clear();
      ctx.showTitleResCache = null;
      ctx.coverResCache = null;
      ctx.cursorRes = null;
      ctx.cursorResBusy = null;
      ctx.pixelCache = { sceneId: null, group: null, pixels: null };
      ctx.cgCache = { group: null, pixels: null };
      releaseDrawable(ctx.parRoom?.raster);
      ctx.parRoom = { sceneId: null, loads: -1, po: null, calls: [], raster: null, mapFile: 0, nextAt: null, periodMs: null };
    },
  };
}

/** @param {any} ctx @returns {any} */
export function buildBootFacade(ctx) {
  const facade = {};
  for (const part of [buildCoreFacade(ctx), buildSaveFacade(ctx), buildOptionFacade(ctx)]) {
    Object.defineProperties(facade, Object.getOwnPropertyDescriptors(part));
  }
  return facade;
}
