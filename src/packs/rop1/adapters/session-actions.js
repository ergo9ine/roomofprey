// @ts-check
/**
 * Pack-1 (`검은방`) Wave 4 Option-A lane: native notebook owner creation and
 * the session-action seams between the Stage 4B-1 lanes.
 *
 * Extracted program slices (former `src/app.js`):
 * - L2997-L3025   `createNativeMenu` host wiring + `ensureNativeMenuLayer`
 * - L11808-L12115 choice answer, popup dismissal, item detail, use/transfer
 *                 arming, character use, room edge probe, combine/disassemble
 * - L12931-L12955 menu paint identity readback stamping
 * - L13277-L13330 session acquisition overlay paint/commit gate
 * - L14230-L14346 manual save entry and the shared session swap
 *
 * Contract:
 * - `installRop1SessionActionsLane(c)` creates the one native notebook owner
 *   for the host context (`c.ports.nativeMenu` + `c.api.nativeMenu`) and binds
 *   every extracted seam onto `c.api` under its original app.js name.
 * - Cross-lane work (paint gating, chrome sync, menu close, title close,
 *   minigame teardown, timers, audio owners, quicksave) is reached through
 *   `c.api.<fnName>(...)` with optional chaining so a partially installed lane
 *   set stays inert instead of throwing.
 * - State lives in the Stage-4A buckets: `c.state.menu` owns the notebook
 *   layer/arming/paint identity, `c.state.session` owns the live session and
 *   popup generation, `c.state.screen` owns frame/dialogue counters.
 * - PatchPolicy gates at extraction time: `ROP1-B166` (transfer tuple restore)
 *   and `ROP1-B234` (flashlight phase reset). Default `'patched'` mode behaves
 *   exactly like `src/app.js`; `'strict-original'` runs the native ARM32 branch
 *   and emits zero `patchFired` events.
 */

import {
  describePopup,
  describeTransfer,
} from '../presentation/ui/panels.js';
import {
  QUICK_SLOT,
  canSaveAt,
  saveGame,
} from '../application/saves.js';
import {
  acquisitionIdentityOf,
  popupAckStillValid,
} from '../presentation/ui/native-acquisition.js';
import {
  acquisitionFramePhase,
  paintAcquisition,
} from '../presentation/render/native-acquisition.js';
import { acquisitionToDrawList } from '../presentation/render/index.js';
import { createNativeMenu } from '../presentation/ui/native-menu.js';
import { selectedControlId } from '../presentation/ui/native-title-menu.js';
import { getProfileName } from '../../../resources/catalogs.js';
import { groupChildren } from '../../../resources/assets.js';
import { trackNativeNotebookColor } from '../domain/native-notebook-color.js';
import {
  answerChoice,
  combineItems,
  disassembleItem,
  discardPopupArmedTuple,
  dismissAcquisition,
  inspectItem,
  isRoomIdle,
  pickUseSlot,
  restorePopupArmedTuple,
  selectUseCharacter,
  transferItemTo,
  tryRoomEdge,
  unlockedCharacters,
} from '../application/player-actions.js';
import {
  KEYWORD_HEADING,
  createRop1HostState,
  isInspectMode,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PolicyOf,
} from './state.js';

/** Manual save RAM cap (`GameData_SaveGame` 0x3bfb4). */
const PACK1_PLAYTIME_SAVE_CAP_MS = 359999000;

/**
 * Resolve the owner document from the host context, then the page global.
 * @param {any} c
 * @returns {any}
 */
function docOf(c) {
  return c?.doc ?? c?.document ?? c?.runtime?.document
    ?? (typeof document !== 'undefined' ? document : null);
}

/**
 * Lane instance: shared host context plus the exact inspect-mode bit the app
 * captured at boot (real browser location only).
 * @param {any} c
 * @returns {{ c: any, inspect: boolean }}
 */
function createSessionActionsHost(c) {
  const onBrowser = typeof location !== 'undefined' && location !== null
    && typeof location.search === 'string';
  return { c, inspect: onBrowser ? isInspectMode(location.search) : false };
}

/** @param {any} h */
function stateOf(h) {
  return h.c.state;
}

/** @param {any} h */
function screenState(h) {
  return stateOf(h).screen;
}

/** @param {any} h */
function menuState(h) {
  return stateOf(h).menu;
}

/** @param {any} h */
function sessionState(h) {
  return stateOf(h).session;
}

/** @param {any} h */
function sessionOf(h) {
  return sessionState(h).session;
}

/** @param {any} h */
function lastSnapOf(h) {
  return sessionState(h).lastSnap;
}

/** @param {any} h */
function requestOf(h) {
  return sessionState(h).request;
}

/** @param {any} h */
function catalogsOf(h) {
  return stateOf(h).assets.catalogs;
}

/** @param {any} h */
function inspectMode(h) {
  return h.inspect === true;
}

/**
 * Invoke an optional cross-lane seam by name (≤2 args; inert when absent).
 * @param {any} c
 * @param {string} name
 * @param {any} [argA]
 * @param {any} [argB]
 * @returns {any}
 */
function callApi(c, name, argA, argB) {
  const fn = c?.api?.[name];
  if (typeof fn !== 'function') return undefined;
  return fn(argA, argB);
}

/**
 * True when the notebook or minimap modal owns input.
 * @param {any} c
 * @returns {boolean}
 */
function menuOrMinimapOpen(c) {
  return nativeMenuIsOpen(c) || minimapOf(c)?.isOpen?.() === true;
}

/**
 * Canonical host status notice.
 * @param {any} h
 * @param {string} message
 * @returns {void}
 */
function notifyLane(h, message) {
  const notify = h.c.api?.notify ?? h.c.api?.showNotice;
  if (typeof notify === 'function') notify.call(h.c.api, message);
}

/** @param {any} h */
function syncChromeLane(h) {
  if (typeof h.c.api?.syncChrome === 'function') h.c.api.syncChrome();
}

/**
 * @param {any} h
 * @param {number} token
 */
function renderGameLane(h, token) {
  if (typeof h.c.api?.renderGame === 'function') h.c.api.renderGame(token);
}

/** @param {any} h */
function buildInspectorLane(h) {
  if (inspectMode(h) && typeof h.c.api?.buildInspector === 'function') h.c.api.buildInspector();
}

/**
 * @param {any} h
 * @param {number} token
 */
function consumeEntryEffectsLane(h, token) {
  if (typeof h.c.api?.consumeEntryEffects === 'function') h.c.api.consumeEntryEffects(token);
}

/**
 * @param {any} h
 * @param {any} snap
 */
function syncPlacedBankLane(h, snap) {
  if (typeof h.c.api?.syncPlacedBank === 'function') h.c.api.syncPlacedBank(snap);
}

/**
 * @param {any} h
 * @param {any} key
 * @param {number} token
 */
function ensureTrackLane(h, key, token) {
  if (typeof h.c.api?.ensureTrack === 'function') h.c.api.ensureTrack(key, token);
}

/**
 * Resolve the paint owner (api accessor, runtime handle, or port).
 * @param {any} c
 * @returns {any}
 */
function paintOwnerOf(c) {
  const raw = c?.api?.paintOwner ?? c?.paintOwner ?? c?.runtime?.paintOwner ?? c?.ports?.paintOwner ?? null;
  return typeof raw === 'function' ? raw() : raw;
}

/**
 * True while the paint gate serializes a visible frame.
 * @param {any} c
 * @returns {boolean}
 */
function paintBusy(c) {
  return paintOwnerOf(c)?.busy?.() === true;
}

/**
 * Resolve a shared host handle from the lane API, runtime, or ports.
 * @param {any} c
 * @param {string} key
 * @returns {any}
 */
function hostHandleOf(c, key) {
  const fromApi = c?.api?.[key];
  if (typeof fromApi === 'function') {
    try {
      return fromApi();
    } catch {
      /* expected: a detached owner accessor may reject before mount */
      return null;
    }
  }
  if (fromApi) return fromApi;
  const raw = c?.[key] ?? c?.runtime?.[key] ?? c?.ports?.[key] ?? null;
  return typeof raw === 'function' ? raw() : raw;
}

/** @param {any} c */
function minimapOf(c) {
  return hostHandleOf(c, 'minimapController');
}

/** @param {any} c */
function audioOwnerOf(c) {
  const getter = c?.api?.getAudioOwner;
  if (typeof getter === 'function') return getter();
  const raw = c?.api?.audioOwner ?? c?.audioOwner ?? c?.runtime?.audioOwner ?? c?.ports?.audioOwner ?? null;
  return typeof raw === 'function' ? raw() : raw;
}

/**
 * Audio-track key for a GameSession snapshot ({id,enabled,selected}).
 * @param {any} snap
 * @returns {string | null}
 */
function trackKeyForSnapshot(snap) {
  const bgm = snap?.bgm;
  if (!bgm) return null;
  if (bgm.enabled === 0 || bgm.stopped) return 'stop';
  if (bgm.id === null || bgm.id === undefined) return null;
  return `bgm:${bgm.id}`;
}

/**
 * Textbox identity for portrait resets (pure app.js copy).
 * @param {any} snap
 * @returns {string | null}
 */
function dialogueKeyOfSnapshot(snap) {
  const dialogue = snap?.dialogue;
  if (!dialogue) return null;
  const face = dialogue.face;
  return `${snap.mapId}:${dialogue.mode}:${dialogue.profileId}:${dialogue.textId}:` +
    (face ? `${face.a}:${face.faceId}:${face.motion}` : 'noface');
}

/**
 * @param {any} h
 * @param {any} snap
 * @returns {any}
 */
function dialogueKeyFor(h, snap) {
  const api = h.c.api?.dialogueKeyOf;
  return typeof api === 'function' ? api(snap) : dialogueKeyOfSnapshot(snap);
}

/**
 * @param {any} h
 * @param {any} snap
 * @returns {any}
 */
function trackKeyForLane(h, snap) {
  const api = h.c.api?.trackKeyFor;
  return typeof api === 'function' ? api(snap) : trackKeyForSnapshot(snap);
}

/* ===== Native notebook owner + layer ===== */

/**
 * Latest snapshot read by the native notebook owner (live unless halted).
 * @param {any} c
 * @returns {any}
 */
function menuSnapshotFor(c) {
  const state = c.state;
  return state.session.session && !state.session.halt
    ? state.session.session.snapshot()
    : state.session.lastSnap;
}

/** @param {any} c */
function menuPack1(c) {
  return c.state.session.session?.gamePack?.id === 1;
}

/**
 * Transfer recipients for the native notebook owner (empty on halt).
 * @param {any} c
 * @returns {any}
 */
function menuRecipientsOf(c) {
  try {
    const snap = menuSnapshotFor(c);
    const catalogs = c.state.assets.catalogs;
    if (!snap || !catalogs) return [];
    return unlockedCharacters(snap, catalogs);
  } catch {
    /* expected: a halting snapshot has no transfer recipients */
    return [];
  }
}

/**
 * A menu open/close/change invalidates the cached status panel signature.
 * @param {any} c
 * @returns {void}
 */
function markMenuUiDirty(c) {
  c.state.chrome.lastPanelSig = null;
  if (typeof c.api?.syncChrome === 'function') c.api.syncChrome();
}

/**
 * Live PatchPolicy facade for the native notebook owner. The menu keeps the
 * facade for its lifetime, so notebook gating follows the host policy exactly
 * like `rop1PatchEnabled` / `rop1FirePatch` at the other lane seams.
 * @param {any} c
 * @returns {any}
 */
function menuPolicyOf(c) {
  return {
    get mode() {
      return rop1PolicyOf(c)?.mode ?? 'patched';
    },
    isEnabled: /** @param {any} id @returns {boolean} */ (id) => rop1PolicyOf(c)?.isEnabled?.(id) === true,
    patchFired: /** @param {any} detail @returns {void} */ (detail) => {
      const policy = rop1PolicyOf(c);
      if (policy && typeof policy.patchFired === 'function') policy.patchFired(detail);
    },
  };
}

/**
 * Create the one native notebook owner for this host context and publish it on
 * `c.ports.nativeMenu` (the writer state for other lanes).
 * @param {any} c
 * @returns {any}
 */
function ensureNativeMenu(c) {
  const existing = c?.ports?.nativeMenu;
  if (existing && typeof existing.isOpen === 'function' && typeof existing.snapshot === 'function') {
    return existing;
  }
  const menu = createNativeMenu({
    getSnapshot: () => menuSnapshotFor(c),
    isPack1: () => menuPack1(c),
    allowIngredientReselect: () => menuPack1(c),
    getCatalogs: () => c.state.assets.catalogs,
    getTransferRecipients: () => menuRecipientsOf(c),
    transferDraft: () => c.state.menu.transferDraft,
    onItemInitTemp: () => {
      c.state.menu.armedCombineSlot = null;
    },
    onOpen: () => markMenuUiDirty(c),
    onClose: () => markMenuUiDirty(c),
    onChange: () => markMenuUiDirty(c),
    patchPolicy: menuPolicyOf(c),
  });
  if (!c.ports || typeof c.ports !== 'object') c.ports = {};
  c.ports.nativeMenu = menu;
  return menu;
}

/** @param {any} c */
function nativeMenuOf(c) {
  return ensureNativeMenu(c);
}

/** @param {any} c */
function nativeMenuIsOpen(c) {
  return nativeMenuOf(c).isOpen() === true;
}

/** @param {any} c */
function nativeMenuSnapshotOf(c) {
  return nativeMenuOf(c).snapshot();
}

/** @param {any} c */
function ensureNativeMenuLayer(c) {
  const state = c.state.menu;
  if (state.nativeMenuLayer) return state.nativeMenuLayer;
  const frameWrap = c.dom?.frameWrap ?? c.state.dom?.frameWrap ?? null;
  const doc = docOf(c);
  if (!doc || !frameWrap) return null;
  const layer = doc.createElement('div');
  layer.id = 'native-menu-layer';
  layer.hidden = true;
  frameWrap.append(layer);
  state.nativeMenuLayer = layer;
  return layer;
}

/* ===== Choice / popup / item session actions ===== */

/**
 * Blocking choice answer with the original option index.
 * @param {any} h
 * @param {number} index
 */
function chooseOptionAction(h, index) {
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('choice', /** @param {any} token */ (token) => {
    answerChoice(sessionOf(h), index);
    // S06-sweep: EventMgr_KeyPressed select branch (0x37944..0x37988 ->
    // 0x3b830 + keyPressedInTextBox 0x35450) shows no post-answer text;
    // pack 1 writes no #status sentence, packs 2-6 keep it.
    h.c.api?.afterResume?.(token, sessionOf(h)?.gamePack?.id === 1 ? null : '선택을 반영했습니다.');
  });
}

/** @param {any} session */
function packOneOrTwo(session) {
  return session?.gamePack?.id === 1 || session?.gamePack?.id === 2;
}

/**
 * Dismiss the waiting acquisition popup of the matching type.
 * @param {any} h
 * @param {number} type
 */
function dismissPopupOfTypeAction(h, type) {
  // Capture the genuine popup identity (type + id) and the popup sequence at
  // input time. The queued thunk revalidates both against the live session
  // before touching VM state: a captured stale control callback or a delayed
  // paint-gate thunk drops silently instead of dismissing a later popup.
  const capturedSession = sessionOf(h);
  const capturedRequest = capturedSession?.gamePack?.id === 1 ? requestOf(h) : null;
  const capturedPopup = capturedSession?.popup;
  let capturedIdentity = null;
  try {
    capturedIdentity = capturedSession ? acquisitionIdentityOf(capturedSession.snapshot().popup) : null;
  } catch {
    /* expected: a halting popup snapshot has no acquisition identity */
    capturedIdentity = null;
  }
  const capturedSeq = sessionState(h).sessionPopupSeq;
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('popup', /** @param {any} token */ (token) => {
    dismissPopupForCaptured(h, {
      type,
      token,
      capturedSession,
      capturedRequest,
      capturedPopup,
      capturedIdentity,
      capturedSeq,
    });
  });
}

/**
 * @param {any} h
 * @param {{ type: number, token: number, capturedSession: any, capturedRequest: any,
 *   capturedPopup: any, capturedIdentity: any, capturedSeq: number }} ctx
 */
function dismissPopupForCaptured(h, ctx) {
  const state = h.c.state;
  const session = state.session.session;
  if (session !== ctx.capturedSession) return;
  if (packOneOrTwo(session) && session.hasPendingNativeWaitAck()) return;
  if (packOneOrTwo(session) && (state.session.request !== ctx.capturedRequest
    || ctx.token !== ctx.capturedRequest
    || h.c.gate?.isCurrent?.(ctx.token) !== true
    || session.popup !== ctx.capturedPopup)) return;
  if (ctx.capturedIdentity) {
    let liveIdentity = null;
    try {
      liveIdentity = acquisitionIdentityOf(session.snapshot().popup);
    } catch {
      /* expected: a halting popup snapshot has no acquisition identity */
      return;
    }
    if (!popupAckStillValid(ctx.capturedIdentity, liveIdentity, ctx.capturedSeq, state.session.sessionPopupSeq)) return;
  }
  const nativeOwner = packOneOrTwo(session)
    ? () => state.session.session === ctx.capturedSession && state.session.request === ctx.token
      && h.c.gate?.isCurrent?.(ctx.token) === true
    : null;
  const detail = dismissAcquisition(session, state.assets.catalogs, ctx.type, /** @type {any} */ ({ nativeOwner }));
  state.session.sessionPopupSeq += 1;
  if (nativeOwner !== null) {
    // Descriptor closes now; script and framebuffer remain with the event
    // until its next real tick. No phase reset, pump, or asynchronous paint.
    state.session.lastSnap = session.snapshot();
    // S06-V03: EventMgr_KeyPressed 0x378fc -> EventMgr_closeEvtPopup 0x354dc
    // (leaf, 3 byte stores) shows no post-dismiss text; pack 1 writes no
    // #status sentence, pack 2 keeps it.
    if (session.gamePack?.id !== 1) notifyLane(h, `${detail.heading}: ${detail.subject}`);
    state.chrome.lastPanelSig = null;
    syncChromeLane(h);
    return;
  }
  state.screen.pageIndex = 0;
  state.screen.revealShown = 0;
  state.session.lastSnap = session.snapshot();
  state.screen.lastDialogueKey = dialogueKeyFor(h, state.session.lastSnap);
  state.screen.gameFrame = 0;
  resetFlashlightPhase(h, 'dismissPopup:flashlight-phase');
  hostHandleOf(h.c, 'portraits')?.reset?.();
  // Dismissal pumps the queue synchronously and may enter a room (same-map
  // included): consume its mapEnter before painting.
  consumeEntryEffectsLane(h, ctx.token);
  syncPlacedBankLane(h, state.session.lastSnap);
  ensureTrackLane(h, trackKeyForLane(h, state.session.lastSnap), ctx.token);
  notifyLane(h, `${detail.heading}: ${detail.subject}`);
  state.chrome.lastPanelSig = null;
  syncChromeLane(h);
  if (!paintBusy(h.c)) renderGameLane(h, ctx.token);
}

/**
 * Approved ROP1-B234 (S18-V03): Pack 1 keeps a separate 0..3 flashlight phase
 * that resets with the global frame counter. Under `strict-original` the APK
 * derives the phase straight from the counter (zero after a reset), so no
 * telemetry is emitted.
 * @param {any} h
 * @param {string} site
 */
function resetFlashlightPhase(h, site) {
  const screen = screenState(h);
  if (rop1PatchEnabled(h.c, 'ROP1-B234')) {
    if (typeof screen.flashlightPhase === 'number') screen.flashlightPhase = 0; // Approved ROP1-B234 (S18-V03): reset with the counter.
    rop1FirePatch(h.c, 'ROP1-B234', site, { frame: 0, phase: 0 });
    return;
  }
  // Native reset: the counter restarts at zero, so the derived phase is zero.
  if (typeof screen.gameFrame === 'number') screen.flashlightPhase = Math.abs(screen.gameFrame | 0) % 4;
}

/**
 * @param {any} h
 * @param {number} slot
 */
function showItemDetailAction(h, slot) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  try {
    const detail = inspectItem(session, slot, catalogs);
    notifyLane(h, `${detail.name}: ${detail.dsc}`);
    const liveEl = h.c.dom?.live ?? stateOf(h).dom?.live ?? null;
    if (liveEl) liveEl.textContent = `${detail.name}: ${detail.dsc}`;
  } catch (error) {
    notifyLane(h, `아이템을 볼 수 없습니다: ${(/** @type {any} */ (error)).message}`);
  }
}

/**
 * Normal item 使用 entry (native ItemPopupList_select 0x4b79c..804):
 * ALWAYS initUseData then set the chosen owned slot with actor 0.
 * @param {any} h
 * @param {number} slot
 */
function armUseSlotAction(h, slot) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('use-select', () => {
    pickUseSlot(session, slot);
    menuState(h).armedUseSlot = slot;
    menuState(h).armedCombineSlot = null;
    menuState(h).transferDraft = null;
    menuState(h).useCursorArmed = true;
    const detail = inspectItem(session, slot, catalogs);
    notifyLane(h, `${detail.name} 사용 선택: 조사 지점을 터치하세요.`);
    stateOf(h).chrome.lastPanelSig = null;
    syncChromeLane(h);
  });
}

/**
 * Open the 전달 recipient menu for an owned item (no VM effects yet).
 * @param {any} h
 * @param {number} slot
 */
function startTransferAction(h, slot) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  if (minimapOf(h.c)?.isOpen?.() === true) {
    notifyLane(h, '미니맵을 먼저 닫으세요.');
    return;
  }
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    notifyLane(h, '지금은 전달을 시작할 수 없습니다.');
    return;
  }
  try {
    inspectItem(session, slot, catalogs);
  } catch (error) {
    notifyLane(h, `전달할 수 없습니다: ${(/** @type {any} */ (error)).message}`);
    return;
  }
  menuState(h).transferDraft = { slot };
  menuState(h).armedCombineSlot = null;
  stateOf(h).chrome.lastPanelSig = null;
  syncChromeLane(h);
  const model = describeTransfer(session.snapshot(), catalogs, menuState(h).transferDraft);
  notifyLane(h, model ? `${model.name}: 전달할 인물을 고르세요.` : '전달할 인물을 고르세요.');
}

/**
 * Confirm 전달 (native 0x4b808 + CharSelMenu): clear the tuple, apply the
 * owned slot/type plus the chosen transferable row's mapped profile.
 * @param {any} h
 * @param {number} row
 */
function confirmTransferAction(h, row) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  const draft = menuState(h).transferDraft;
  if (!draft) return;
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('transfer', () => {
    const applied = transferItemTo(session, session.snapshot(), catalogs, draft.slot, row);
    if (rop1PatchEnabled(h.c, 'ROP1-B166')) {
      // Approved ROP1-B166 (S12-02): a chosen recipient keeps the native
      // [type,slot,profile] result; the picker snapshot is not rolled back.
      if (typeof discardPopupArmedTuple === 'function') discardPopupArmedTuple(session);
      rop1FirePatch(h.c, 'ROP1-B166', 'confirmTransfer:discard-armed-tuple', {
        slot: applied.slot,
        profile: applied.profile,
      });
    }
    menuState(h).armedUseSlot = applied.slot;
    menuState(h).armedCombineSlot = null;
    menuState(h).transferDraft = null;
    menuState(h).useCursorArmed = true;
    const detail = inspectItem(session, applied.slot, catalogs);
    const recipient = getProfileName(catalogs, applied.profile);
    notifyLane(h, `선택: ${detail.name} + ${recipient} — 조사 지점을 터치하세요.`);
    stateOf(h).chrome.lastPanelSig = null;
    syncChromeLane(h);
    if (typeof h.c.api?.focusCanvas === 'function') h.c.api.focusCanvas();
  });
}

/**
 * Leave the 전달 recipient picker without a recipient. Approved ROP1-B166
 * restores the pre-전달 tuple; the APK leaves its stale [type,slot,-1].
 * @param {any} h
 */
function cancelTransferAction(h) {
  if (!menuState(h).transferDraft) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  const session = sessionOf(h);
  if (session?.gamePack?.id === 1 && rop1PatchEnabled(h.c, 'ROP1-B166')) {
    // Approved ROP1-B166 (S12-02): leaving the picker transfers nothing, so
    // restore the item tuple/flags the room had before 전달 was selected.
    if (typeof restorePopupArmedTuple === 'function') {
      const restored = restorePopupArmedTuple(session);
      if (restored) {
        menuState(h).armedUseSlot = restored.armedUseSlot;
        menuState(h).useCursorArmed = restored.useCursorArmed;
      }
    }
    rop1FirePatch(h.c, 'ROP1-B166', 'cancelTransfer:restore-armed-tuple');
  }
  menuState(h).transferDraft = null;
  stateOf(h).chrome.lastPanelSig = null;
  // S06-sweep: CharSelMenu_KeyPressed 0x2fbb8..0x2fbd4 cancel shows no text;
  // pack 1 writes no #status sentence, packs 2-6 keep it.
  if (session?.gamePack?.id !== 1) notifyLane(h, '전달을 취소했습니다.');
  syncChromeLane(h);
}

/**
 * Clear local arming without touching VM busy waits (Escape path).
 * @param {any} h
 */
function clearLocalArmingAction(h) {
  const menu = menuState(h);
  let changed = false;
  if (menu.transferDraft) {
    const session = sessionOf(h);
    if (session?.gamePack?.id === 1 && rop1PatchEnabled(h.c, 'ROP1-B166')) {
      // Approved ROP1-B166 (S12-02): a draft cancel rolls the item state back.
      if (typeof restorePopupArmedTuple === 'function') {
        const restored = restorePopupArmedTuple(session);
        if (restored) {
          menu.armedUseSlot = restored.armedUseSlot;
          menu.useCursorArmed = restored.useCursorArmed;
        }
      }
      rop1FirePatch(h.c, 'ROP1-B166', 'clearLocalArming:restore-armed-tuple');
    }
    menu.transferDraft = null;
    changed = true;
  }
  if (menu.armedUseSlot !== null) { menu.armedUseSlot = null; changed = true; }
  if (menu.armedCombineSlot !== null) { menu.armedCombineSlot = null; changed = true; }
  if (menu.useCursorArmed) { menu.useCursorArmed = false; changed = true; }
  if (changed) {
    stateOf(h).chrome.lastPanelSig = null;
    notifyLane(h, '선택을 해제했습니다.');
    syncChromeLane(h);
  }
}

/**
 * Pick an unlocked character row for use (useData[2] holds the profile).
 * @param {any} h
 * @param {number} row
 */
function selectCharUseAction(h, row) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('char-select', () => {
    selectUseCharacter(session, lastSnapOf(h), catalogs, row);
    notifyLane(h, '인물을 선택했습니다. 조사 지점을 터치하세요.');
    stateOf(h).chrome.lastPanelSig = null;
    syncChromeLane(h);
  });
}

/**
 * Confirm the native eligible edge at the session cursor, if any.
 * @param {any} h
 */
function probeRoomEdgeAction(h) {
  const session = sessionOf(h);
  if (!session) return;
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('edge', /** @param {any} token */ (token) => {
    const result = tryRoomEdge(session, session.snapshot());
    if (!result.dispatched) {
      notifyLane(h, '그 쪽으로는 갈 수 없습니다.');
      return;
    }
    h.c.api?.afterResume?.(token);
  });
}

/**
 * @param {any} h
 * @param {number} slot
 */
function combineStepAction(h, slot) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  const menu = menuState(h);
  if (menu.armedCombineSlot === null || menu.armedCombineSlot === slot) {
    menu.armedCombineSlot = slot;
    menu.armedUseSlot = null;
    menu.transferDraft = null;
    menu.useCursorArmed = false;
    notifyLane(h, '조합할 다른 아이템을 선택하세요.');
    stateOf(h).chrome.lastPanelSig = null;
    syncChromeLane(h);
    return;
  }
  const first = menu.armedCombineSlot;
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('combine', /** @param {any} token */ (token) => {
    const result = combineItems(session, catalogs, first, slot);
    // Native keyPressed_SelectMerger @0x4b61c: same/empty-slot confirm is
    // a silent no-op — the merge stays armed, no notice.
    if (result && result.noop === true) return;
    menu.armedCombineSlot = null;
    menu.armedUseSlot = null;
    menu.transferDraft = null;
    menu.useCursorArmed = false;
    sessionState(h).lastSnap = session.snapshot();
    syncPlacedBankLane(h, sessionState(h).lastSnap);
    notifyLane(h, `${result.heading}: ${result.resultName}`);
    stateOf(h).chrome.lastPanelSig = null;
    syncChromeLane(h);
    if (!paintBusy(h.c)) renderGameLane(h, token);
  });
}

/**
 * @param {any} h
 * @param {number} slot
 */
function disassembleSlotAction(h, slot) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('disassemble', /** @param {any} token */ (token) => {
    const result = disassembleItem(session, catalogs, slot);
    menuState(h).armedUseSlot = null;
    menuState(h).armedCombineSlot = null;
    menuState(h).transferDraft = null;
    menuState(h).useCursorArmed = false;
    sessionState(h).lastSnap = session.snapshot();
    syncPlacedBankLane(h, sessionState(h).lastSnap);
    notifyLane(h, `${result.heading}: ${result.outputs.map((o) => o.name).join(', ')}`);
    stateOf(h).chrome.lastPanelSig = null;
    syncChromeLane(h);
    if (!paintBusy(h.c)) renderGameLane(h, token);
  });
}

/* ===== Menu paint identity / acquisition overlay ===== */

/**
 * Stamp the last successfully committed notebook paint identity.
 * @param {any} h
 */
function stampMenuPaintIdentityAction(h) {
  try {
    const layer = menuState(h).nativeMenuLayer;
    if (!layer) return;
    const identity = menuState(h).menuPaintIdentity;
    layer.setAttribute('data-paint-epoch', String(identity.epoch));
    layer.setAttribute('data-paint-rev', String(identity.rev));
    layer.setAttribute('data-paint-seq', String(identity.seq));
  } catch {
    /* expected: readback stamping is best-effort */
  }
}

/**
 * Resolve one manifest child group ({url, format} view).
 * @param {any} c
 * @param {string} name
 * @returns {Array<{ url: string, format: any }>}
 */
function childItemsOf(c, name) {
  const manifest = c.state.assets.manifest;
  if (!manifest) throw new Error(`native acquisition art unavailable: manifest (${name})`);
  return groupChildren(manifest, name).map(/** @param {any} image */ (image) => ({ url: image.src, format: image.format }));
}

/**
 * Resolve the two original art pieces for one acquisition frame.
 * @param {any} h
 * @param {any} model
 * @returns {Promise<any>}
 */
async function resolveAcquisitionArt(h, model) {
  if (!model || model.kind !== 'native-acquisition') {
    throw new Error('획득 알림 원본 자료가 없습니다: 모델이 없습니다.');
  }
  const need = model.type === 1
    ? { group: 'p/_IMG_G_UI', child: 0, label: 'p/_IMG_G_UI' }
    : model.type === 2
      ? { group: 'p/RMKW', child: 0, label: 'p/RMKW' }
      : { group: 'p/RMI', child: model.itemId, label: 'p/RMI' };
  let iconItems = null;
  let rmgcItems = null;
  try {
    iconItems = childItemsOf(h.c, need.group);
    rmgcItems = childItemsOf(h.c, 'p/RMGC');
  } catch (error) {
    throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`, { cause: error });
  }
  const iconItem = Array.isArray(iconItems) ? iconItems[need.child] ?? null : null;
  const arrowItem = Array.isArray(rmgcItems) ? rmgcItems[4] ?? null : null;
  if (!iconItem || !arrowItem) throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`);
  const renderer = h.c.renderer;
  const [icon, arrow] = await Promise.all([
    renderer.loadImage(iconItem.url, iconItem.format),
    renderer.loadImage(arrowItem.url, arrowItem.format),
  ]);
  if (icon === null || icon === undefined || arrow === null || arrow === undefined) {
    throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`);
  }
  const rmgc = [];
  rmgc[4] = arrow;
  if (model.type === 1) {
    const gameUi = [];
    gameUi[0] = icon;
    return { gameUi, rmgc };
  }
  if (model.type === 2) {
    const rmkw = [];
    rmkw[0] = icon;
    return { rmkw, rmgc };
  }
  const rmi = [];
  rmi[model.itemId] = icon;
  return { rmi, rmgc };
}

/**
 * Canvas popup notice for a session popup (exact catalog text).
 * @param {any} h
 * @param {any} popup
 * @param {any} snap
 */
function popupForSnapshotOf(h, popup, snap) {
  const catalogs = catalogsOf(h);
  if (catalogs && snap) {
    try {
      const model = describePopup(snap, catalogs);
      if (model) return { heading: model.heading, subject: model.subject };
    } catch {
      /* expected: unreadable catalog rows fall through to the label fallback */
    }
  }
  const keywordId = popup?.keywordId;
  const keywordSubject = h.c.api?.keywordSubject;
  return {
    keywordId,
    heading: KEYWORD_HEADING,
    subject: typeof keywordSubject === 'function' ? keywordSubject(keywordId) : null,
  };
}

/**
 * Paint the acquisition overlay through the fb565 Draw-List IR when the
 * renderer supports it, else the legacy canvas painter.
 * @param {any} renderer
 * @param {any} model
 * @param {any} assets
 * @param {any} framePhase
 */
function paintAcquireSurface(renderer, model, assets, framePhase) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeUiDrawList === 'function') {
    renderer.executeUiDrawList(acquisitionToDrawList(model, assets, framePhase, renderer.font));
  } else {
    paintAcquisition(renderer, model, assets, framePhase);
  }
}

/**
 * Paint the genuine session acquisition frame (types 0/1/2) over the
 * committed room frame (native EventMgr_drawEvtPopup overlay order).
 * @param {any} h
 * @param {number} token
 * @returns {Promise<'painted' | 'stale' | 'failed' | 'skipped'>}
 */
async function paintSessionAcquisitionOverlayAction(h, token) {
  const modelOf = h.c.api?.sessionAcquireModel;
  const model = typeof modelOf === 'function' ? modelOf() : null;
  if (!model) return 'skipped';
  if (h.c.gate?.isCurrent?.(token) !== true) return 'stale';
  const capturedSeq = sessionState(h).sessionPopupSeq;
  const capturedIdentity = acquisitionIdentityOf(model);
  try {
    const assets = await resolveAcquisitionArt(h, model);
    if (h.c.gate?.isCurrent?.(token) !== true) return 'stale';
    if (capturedSeq !== sessionState(h).sessionPopupSeq) return 'stale';
    const freshModelOf = h.c.api?.sessionAcquireModel;
    const fresh = typeof freshModelOf === 'function' ? freshModelOf() : null;
    if (!fresh || !popupAckStillValid(
      capturedIdentity,
      acquisitionIdentityOf(fresh),
      capturedSeq,
      sessionState(h).sessionPopupSeq,
    )) return 'stale';
    paintAcquireSurface(h.c.renderer, model, assets, acquisitionFramePhase(screenState(h).gameFrame));
  } catch (error) {
    try {
      const fallback = popupForSnapshotOf(h, lastSnapOf(h)?.popup, lastSnapOf(h));
      if (fallback && typeof h.c.renderer?.paintPopup === 'function') h.c.renderer.paintPopup(fallback);
    } catch {
      /* expected: provisional fallback is best-effort */
    }
    notifyLane(h, `획득 팝업 자료가 부족합니다: ${(/** @type {any} */ (error)).message}`);
    return 'failed';
  }
  return 'painted';
}

/* ===== Manual save + session swap ===== */

/**
 * Storage seam (browser localStorage in production).
 * @param {any} c
 */
function storageOf(c) {
  return c?.storage ?? c?.ports?.storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
}

/** @param {any} c */
function terminalOwnsCanvasNow(c) {
  const fn = c?.api?.terminalOwnsCanvas;
  return typeof fn === 'function' && fn() === true;
}

/** @param {any} c */
function terminalBlocksReplacement(c) {
  const fn = c?.api?.terminalBlocksSessionReplacement;
  return typeof fn === 'function' && fn() === true;
}

/**
 * Manual/quick save of one run checkpoint (stable room idle only).
 * @param {any} h
 * @param {any} slot
 * @param {{ keyboard?: boolean }} [options]
 * @param {any} [keyEvent]
 */
function saveToSlotAction(h, slot, options = {}, keyEvent = null) {
  const state = stateOf(h);
  const { keyboard = false } = options ?? {};
  if (terminalOwnsCanvasNow(h.c)) {
    notifyLane(h, '지금은 저장할 수 없습니다.');
    return;
  }
  if (slot === QUICK_SLOT) {
    const quickSave = h.c.api?.requestQuickSave;
    if (typeof quickSave !== 'function') return;
    const task = quickSave({ keyboard }, keyEvent);
    if (task && typeof task.catch === 'function') {
      task.catch(/** @param {any} error */ (error) => {
        h.c.api?.reportError?.(error, state.session.request);
      });
    }
    return;
  }
  const session = state.session.session;
  if (state.screen.screen !== 'game' || !session || state.session.halt || state.minigame.mg) {
    notifyLane(h, '지금은 저장할 수 없습니다.');
    return;
  }
  // Native save entry lives in ordinary room / the quit tab: never from
  // inside the open bag/popup/chooser (it pauses its own timer instead).
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴를 먼저 닫으세요.');
    return;
  }
  const saveGate = canSaveAt(session.snapshot());
  if (!saveGate.ok) {
    notifyLane(h, `지금은 저장할 수 없습니다: ${saveGate.reason}`);
    return;
  }
  // Native entry pauses timer and playtime before writing the checkpoint.
  callApi(h.c, 'pauseTimer');
  if (session.gamePack?.id === 1) {
    state.timers.playtimeMs = Math.min(state.timers.playtimeMs, PACK1_PLAYTIME_SAVE_CAP_MS);
  }
  const pausedPlaytime = state.timers.playtimeMs;
  try {
    try {
      saveGame(storageOf(h.c), slot, session, /** @type {any} */ ({
        fingerprint: state.assets.fingerprint,
        timerRemainingMs: callApi(h.c, 'timerRemainingMs') ?? 0,
        playtimeMs: pausedPlaytime,
        mapTitle: callApi(h.c, 'mapTitleText', session.snapshot().mapId) ?? null,
      }));
    } finally {
      state.title.titlePreviewCacheDirty = true;
      state.title.titlePreviewCache = null;
    }
    notifyLane(h, '저장완료.');
  } catch (error) {
    notifyLane(h, `저장 실패: ${(/** @type {any} */ (error)).message}`);
  }
  // Post-save resume must not restart the clock inside an open menu.
  if (!menuOrMinimapOpen(h.c)) callApi(h.c, 'resumeTimer');
  state.chrome.lastPanelSig = null;
  syncChromeLane(h);
}

/**
 * Shared session swap: fresh generation plus full ownership reset.
 * @param {any} h
 * @param {any} next
 * @param {{ keepTimer?: boolean, deferPaint?: boolean }} [options]
 * @returns {any}
 */
function swapSessionAction(h, next, options = {}) {
  const state = stateOf(h);
  const { keepTimer = false, deferPaint = false } = options ?? {};
  if (terminalBlocksReplacement(h.c)) {
    notifyLane(h, '원작 게임오버 연출이 자동으로 진행됩니다.');
    return state.session.lastSnap;
  }
  state.session.request = h.c.gate?.issue?.() ?? state.session.request + 1;
  const token = state.session.request;
  state.timers.pendingCheckpointPlaytimeResume = null;
  state.quicksave.quickSaveGen += 1;
  state.quicksave.pendingNativeQuitSave = null;
  state.quicksave.quitSaveGen += 1;
  state.quicksave.quickSaveState = null;
  callApi(h.c, 'destroyMinigame');
  callApi(h.c, 'closeNativeMenuSilent');
  callApi(h.c, 'closeTitleMenuSilent');
  // releaseMap 0x50be0 calls the no-op SM_ReleaseEffSnd 0x5c3c4.
  audioOwnerOf(h.c)?.resetSession?.({ preserveSfx: next?.gamePack?.id === 1 });
  state.audio.playingBgmKey = null;
  state.audio.bgmPlayOk = true;
  paintOwnerOf(h.c)?.reset?.();
  state.input.pendingActions = [];
  state.menu.menuRepaintWanted = null;
  state.session.session = trackNativeNotebookColor(next);
  state.session.halt = null;
  state.session.paused = false;
  if (!keepTimer) callApi(h.c, 'stopTimer');
  const session = state.session.session;
  const snap = session.snapshot();
  state.session.lastSnap = snap;
  state.session.lastMapId = snap.mapId;
  // S24-03: a save load must not inherit a stale banner suppressor.
  state.title.lastTitleMapId = snap.mapId;
  state.title.lastTitleCounter = snap.titleCounter;
  state.screen.lastDialogueKey = dialogueKeyFor(h, snap);
  state.screen.pageIndex = 0;
  state.screen.pagesCache = { key: null, pages: [] };
  state.screen.revealShown = 0;
  state.screen.gameFrame = 0;
  resetFlashlightPhase(h, 'swapSession:flashlight-phase');
  hostHandleOf(h.c, 'portraits')?.reset?.();
  hostHandleOf(h.c, 'placedSprites')?.reset?.();
  state.screen.lastPlacedMapId = snap.mapId ?? null;
  state.menu.armedUseSlot = null;
  state.menu.armedCombineSlot = null;
  state.menu.transferDraft = null;
  state.menu.useCursorArmed = false;
  minimapOf(h.c)?.forceClose?.();
  state.screen.lastGeometry = null;
  state.chrome.lastPanelSig = null;
  ensureTrackLane(h, trackKeyForLane(h, snap), token);
  syncChromeLane(h);
  if (!deferPaint) renderGameLane(h, token);
  buildInspectorLane(h);
  return snap;
}

/* ===== Installer ===== */

/**
 * Browser-safe default warning sink (hosts may override via `c.ports.warn`).
 * @param {...any} args
 * @returns {void}
 */
function defaultWarn(...args) {
  const target = globalThis.console;
  if (!target || typeof target.warn !== 'function') return;
  target.warn(...args);
}

/**
 * Install the Pack-1 session-actions lane on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function installRop1SessionActionsLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) {
    c.state = createRop1HostState({ dom: c.dom, patchPolicy: c.patchPolicy ?? c.policy ?? null });
  }
  if (!c.dom) c.dom = c.state.dom;
  if (!c.ports || typeof c.ports !== 'object') c.ports = {};
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  const host = createSessionActionsHost(c);
  ensureNativeMenu(c);
  registerRop1LaneApi(c, {
    nativeMenu: () => nativeMenuOf(c),
    ensureNativeMenuLayer: () => ensureNativeMenuLayer(c),
    nativeMenuIsOpen: () => nativeMenuIsOpen(c),
    nativeMenuSnapshot: () => nativeMenuSnapshotOf(c),
    chooseOption: /** @param {any} index */ (index) => chooseOptionAction(host, index),
    dismissPopupOfType: /** @param {any} type */ (type) => dismissPopupOfTypeAction(host, type),
    showItemDetail: /** @param {any} slot */ (slot) => showItemDetailAction(host, slot),
    armUseSlot: /** @param {any} slot */ (slot) => armUseSlotAction(host, slot),
    startTransfer: /** @param {any} slot */ (slot) => startTransferAction(host, slot),
    confirmTransfer: /** @param {any} row */ (row) => confirmTransferAction(host, row),
    cancelTransfer: () => cancelTransferAction(host),
    clearLocalArming: () => clearLocalArmingAction(host),
    selectCharUse: /** @param {any} row */ (row) => selectCharUseAction(host, row),
    probeRoomEdge: () => probeRoomEdgeAction(host),
    combineStep: /** @param {any} slot */ (slot) => combineStepAction(host, slot),
    disassembleSlot: /** @param {any} slot */ (slot) => disassembleSlotAction(host, slot),
    stampMenuPaintIdentity: () => stampMenuPaintIdentityAction(host),
    paintSessionAcquisitionOverlay: /** @param {any} token */ (token) => paintSessionAcquisitionOverlayAction(host, token),
    saveToSlot: /** @param {any} slot @param {any} options @param {any} keyEvent */ (slot, options, keyEvent) => saveToSlotAction(host, slot, options, keyEvent),
    swapSession: /** @param {any} next @param {any} options */ (next, options) => swapSessionAction(host, next, options),
    selectedControlId,
    warn: /** @param {...any} args */ (...args) => {
      const sink = c?.ports?.warn;
      (typeof sink === 'function' ? sink : defaultWarn)(...args);
    },
  });
  return c.api ?? null;
}
