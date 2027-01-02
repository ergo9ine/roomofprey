// @ts-check
/**
 * Pack-1 (`검은방`) room-paint lane — room scene model parts (base map, HUD, dialogue, face, markers, overlays).
 *
 * Extracted from `../room-paint.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { groupChildren, singleImage } from '../../../../resources/assets.js';
import { getProfileName } from '../../../../resources/catalogs.js';
import { resolveInitialBg } from '../../../../resources/maps.js';
import { directionParts } from '../../../../resources/sprites.js';
import { minimapAddress } from '../../../../platform/classic/minimap.js';
import { isRoomIdle, resolveSceneLayout } from '../../application/player-actions.js';
import { invertCountForSnapshot } from '../../../../platform/classic/background.js';
import {
  STANDARD_BORDER,
  STANDARD_FILL_ALPHA,
  effectImagePlacement,
  portraitPlacement,
} from '../../../../platform/classic/scene.js';
import { viewportGeometry } from '../../../../platform/classic/viewport.js';
import { ROP1_HUD_DESCRIPTOR, planHudForSnapshot } from '../../../../platform/classic/native-hud.js';
import { flashlightRadiusFor } from '../../presentation/render/index.js';
import { bgRecordName, dialogueKeyOf, flatPageItems } from '../dialogue-reveal.js';
import {
  lanePatchEnabled,
  laneFirePatch,
  lanePolicyOf,
  hostState,
  packDescriptorOf,
  packIdOf,
  hostOwner,
  callLane,
  assetsOf,
  portraitsOf,
  childItemsFor,
  mapTitleTextVia,
  roomFloorForMapVia,
  timerRemainingMsVia,
  popupForSnapshot,
} from './shared.js';

// ---------------------------------------------------------------------------
// Scene model (app.js L9654-10182)
// ---------------------------------------------------------------------------

/**
 * @param {any} snap
 * @param {boolean} menuOpen
 * @param {boolean} choiceRefUnderlay
 * @returns {any}
 */
export function menuSuspendSnapshot(snap, menuOpen, choiceRefUnderlay) {
  if (!menuOpen) return snap;
  // GMenuFrame_drawMap 0x3b030..0x3b068 draws only drawMap + outer HUD before
  // its dimmer, without EventMgr text or title.
  return { ...snap, alpha: choiceRefUnderlay ? snap.alpha : -1,
    effectSprite: null, effectImage: null,
    dialogue: null, popup: null, titleCounter: null };
}

/**
 * Approved ROP1-B228 (S04-V01): GMenuFrame_drawMap 0x3afe0 ignores the held event screen, but the choice-reference underlay keeps it (alpha 0 colours only; 1..254 keep the overlay before the alpha-200 dimmer and notebook).
 * Strict-original keeps the menu owner's own underlay.
 * @param {any} c
 * @param {any} menu
 * @param {boolean} menuOpen
 * @param {any} snap
 * @returns {boolean}
 */
export function menuChoiceRefUnderlay(c, menu, menuOpen, snap) {
  if (!menuOpen || menu?.snapshot?.()?.choiceRef !== true) return false;
  if (!lanePatchEnabled(c, 'ROP1-B228')) return false;
  laneFirePatch(c, 'ROP1-B228', 'GMenuFrame_drawMap:choice-reference-underlay', { mapId: snap?.mapId }, true);
  return true;
}

/**
 * Resolve map/background geometry; throws the diagnosed boundary when art is
 * missing (caller pauses with the previous complete frame preserved).
 * @param {any} c
 * @param {any} snap
 * @returns {any}
 */
export function resolveSceneBase(c, snap) {
  const assets = assetsOf(c);
  const map = assets.maps?.get?.(snap.mapId);
  if (!map) throw new Error(`맵 ${snap.mapId}번 자료가 없습니다 (자료 없음).`);
  // Background path: bgImageId === null identifies the INITIAL path
  // (initial-load table + transform, geometry from the map image id);
  // a numeric bgImageId is a raw condition-4/opcode-26 replacement.
  const initial = resolveInitialBg(map.imageId);
  const isInitialPath = snap.bgImageId === null || snap.bgImageId === undefined;
  const rawId = isInitialPath ? initial.raw : snap.bgImageId;
  const flipH = isInitialPath ? initial.flipH : false;
  const flipV = isInitialPath ? initial.flipV : false;
  const bgRecord = assets.manifest?.recordByName?.get?.(bgRecordName(rawId)) ?? null;
  if (!bgRecord) throw new Error(`배경 ${bgRecordName(rawId)} 자료가 없습니다 (자료 없음).`);
  const background = assets.manifest.imageById?.get?.(bgRecord.imageIds[0]) ?? null;
  if (!background) throw new Error(`배경 ${bgRecordName(rawId)} 그림이 없습니다 (자료 없음).`);
  const sceneLayout = resolveSceneLayout(map, snap);
  // Geometry always follows the map image id (initial resolution dims);
  // raw swaps never recalculate it.
  const dims = assets.imageDimensions?.[map.imageId] ?? null;
  if (!dims) throw new Error(`맵 ${snap.mapId}번 이미지 ${map.imageId} 치수가 없습니다 (자료 없음).`);
  const scroll = { x: snap.camera.x, y: snap.camera.y };
  const geometry = viewportGeometry(dims.w, dims.h, scroll.x, scroll.y);
  // Screen shake (Map_SetEffShake 0x4f560 + procCamera state 4) is added ONCE
  // to the draw origin for background tiles, sprites and cursor.
  const shakeDx = Number.isInteger(snap.shake?.dx) ? snap.shake.dx : 0;
  const shakeDy = Number.isInteger(snap.shake?.dy) ? snap.shake.dy : 0;
  geometry.originX += shakeDx;
  geometry.originY += shakeDy;
  // Screen-space UI is placed from the UNSHAKEN show box: native shake offsets
  // move only drawMap/cursor content, never EventMgr screen draws.
  const showStill = {
    x: geometry.originX - shakeDx + scroll.x,
    y: geometry.originY - shakeDy + scroll.y,
    w: geometry.displayedW,
  };
  return { map, background, flipH, flipV, sceneLayout, dims, scroll, geometry, showStill, shakeDx, shakeDy, shakeActive: Boolean(snap.shake) };
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {{ pendingChoiceTextbox: boolean, retiredChoiceTextbox: boolean }}
 */
export function sceneTextboxFlags(c, snap) {
  const state = hostState(c);
  const session = state.session.session;
  const pack1 = packIdOf(c) === 1;
  // tickMovie's phase0 arm only retires the selection opcode. Opcode20 leaves
  // its textbox alive until the next tick's endEvent (0x395b8).
  const pendingChoiceTextbox = pack1 && Boolean(session) && snap.wait === 'yieldTo'
    && session.yieldTo?.op === 20 && snap.dialogue != null;
  const cache = state.screen.pagesCache;
  const choiceOwner = state.choice.choiceOwner;
  const retiredChoiceTextbox = pack1 && Boolean(session)
    && (pendingChoiceTextbox || (snap.wait === 'select'
      && choiceOwner?.session === session && choiceOwner.id === snap.select?.id))
    && cache.textbox === session.dialogue && cache.nativeTextboxRetired === true;
  return { pendingChoiceTextbox, retiredChoiceTextbox };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {boolean} nativeEventMap
 * @param {any} layout
 * @param {boolean} choiceRefUnderlay
 * @returns {boolean}
 */
export function sceneSkipsMap(c, snap, nativeEventMap, layout, choiceRefUnderlay) {
  // Native EventMgr_drawMap (0x37884) does not call drawMap while alpha is zero.
  // Its sprite resource counters and cursor draw callback must also hold;
  // painting an invisible map below the overlay still advances both.
  // GameFrame, quicksave and direct minimap builds are separate native
  // drawMap owners and do not inherit this EventMgr-only gate; the
  // choice-reference notebook underlay does (Approved ROP1-B228).
  return Boolean(layout?.skipMap)
    || (packIdOf(c) === 1 && snap.alpha === 0 && (nativeEventMap || choiceRefUnderlay));
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {{ layout: any, flags: any, menuOpen: boolean, choiceRefUnderlay: boolean }} plan
 * @returns {any}
 */
export function planSceneHud(c, snap, plan) {
  const state = hostState(c);
  const { layout, flags, menuOpen, choiceRefUnderlay } = plan;
  const hudSnap = flags.retiredChoiceTextbox ? { ...snap, dialogue: null }
    : flags.pendingChoiceTextbox ? { ...snap, wait: 'dialogue' } : snap;
  const hudPlan = planHudForSnapshot(hudSnap, {
    skipMap: Boolean(layout?.skipMap),
    menuOpen,
    minigameOpen: Boolean(state.minigame.mg),
    minimapOpen: hostOwner(c, 'minimapController')?.isOpen?.() === true,
  });
  // Approved ROP1-B228 (S04-V01): EventMgr_drawMap 0x3788c also gates the
  // outer HUD on _screenAlpha != 0; the choice-reference underlay follows
  // that scene rule for its held colour instead of the menu owner's outer.
  if (choiceRefUnderlay && snap.alpha === 0) hudPlan.outer = false;
  // EventMgr_drawTextFrame tests isSelectPopup (type3 AND phase > 0).
  const choiceOwner = state.choice.choiceOwner;
  if (packIdOf(c) === 1 && snap.wait === 'select' && hudPlan.textRight === 'menu'
    && choiceOwner?.session === state.session.session && choiceOwner.id === snap.select?.id) {
    const choicePhase = choiceOwner.controller.snapshot();
    if (choicePhase.phase === 0 && !choicePhase.detached && !choicePhase.closed) hudPlan.textRight = 'skip';
  }
  return hudPlan;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} hudPlan
 * @returns {any}
 */
export function sceneHudPayload(c, snap, hudPlan) {
  if (!(hudPlan.outer || hudPlan.bottom !== null || hudPlan.textRight !== null)) return null;
  const hudDesc = packDescriptorOf(c)?.hud ?? ROP1_HUD_DESCRIPTOR;
  const pack1 = packIdOf(c) === 1;
  // Approved ROP1-B240 (S06-V01): the current map id drives the Pack-1 '*MAP' soft-key label visibility in paintHudFullBottom; packs 2-6 keep their band unchanged.
  const mapSoftkeyGated = pack1 && lanePatchEnabled(c, 'ROP1-B240');
  const hidesMapLabel = mapSoftkeyGated && Number.isInteger(snap.mapId) && minimapAddress(snap.mapId) === null;
  if (hidesMapLabel) laneFirePatch(c, 'ROP1-B240', 'paintHudFullBottom:map-softkey', { mapId: snap.mapId }, true);
  const hudMapId = pack1 && !mapSoftkeyGated ? null : snap.mapId;
  const touchRecord = hudPlan.bottom === 'full' && hudDesc.touchRecord
    ? singleImage(assetsOf(c).manifest, hudDesc.touchRecord) : null;
  return {
    ...hudPlan,
    descriptor: hudDesc,
    mapId: hudMapId,
    ui: childItemsFor(c, hudDesc.uiRecord),
    touch: touchRecord ? { url: touchRecord.src, format: touchRecord.format } : null,
  };
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {any}
 */
export function sceneEffectSprite(c, snap) {
  if (!snap.effectSprite) return null;
  const id = snap.effectSprite.id;
  const def = assetsOf(c).sprites.get(`s/RCES${id}`);
  if (!def) throw new Error(`이펙트 스프라이트 s/RCES${id} 정의가 없습니다 (자료 없음).`);
  const nativeGbm = Object.hasOwn(snap.effectSprite, 'imageBankId');
  const imageBankId = nativeGbm ? snap.effectSprite.imageBankId : id;
  return {
    // Native effect sequences and their GBM images have distinct lives.
    images: imageBankId === null ? [] : childItemsFor(c, `s/RMES${imageBankId}`),
    nativeGbm,
    parts: directionParts(def, snap.effectSprite.seq, snap.effectSprite.frame, 1),
    x: snap.effectSprite.x,
    y: snap.effectSprite.y,
  };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} showStill
 * @returns {any}
 */
export function sceneEffectImage(c, snap, showStill) {
  if (!snap.effectImage) return null;
  const id = snap.effectImage.id;
  const record = singleImage(assetsOf(c).manifest, `u/RPE${id}`);
  // Native showX/showY are the viewport origin (geometry origin PLUS camera
  // scroll); EventMgr screen draws ignore map shake offsets.
  const placement = effectImagePlacement(
    snap.effectImage.mode, record.width, record.height, showStill,
  );
  return {
    image: { url: record.src, format: record.format },
    x: placement.x, y: placement.y, anchor: placement.anchor,
  };
}

/**
 * @param {any} layout
 * @returns {any}
 */
export function sceneDialogueFrame(layout) {
  if (!layout.frame) return null;
  // Fullscreen width is unproven (native gives x/y/height only):
  // provisional 238 like the standard frame, flagged.
  const w = layout.kind === 'fullscreen' ? 238 : layout.frame.w;
  return {
    x: layout.frame.x, y: layout.frame.y, w,
    h: layout.frame.h, fillAlpha: STANDARD_FILL_ALPHA, border: STANDARD_BORDER,
  };
}

/**
 * Laid-out page + caption placement + revealed text prefix.
 * @param {any} c
 * @param {any} snap
 * @param {any} layout
 * @param {any} base
 * @returns {{ pageFullyRevealed: boolean, text: any }}
 */
export function sceneDialoguePage(c, snap, layout, base) {
  const state = hostState(c);
  const session = state.session.session;
  const pages = callLane(c, 'pagesForDialogue', snap, layout);
  if (!Array.isArray(pages) || pages.length === 0) {
    throw new Error('대사 페이지를 준비할 수 없습니다 (대사 자료 없음).');
  }
  const page = pages[Math.min(state.screen.pageIndex, pages.length - 1)];
  const items = flatPageItems(page);
  if (state.screen.revealShown > items.length) state.screen.revealShown = items.length;
  const pageFullyRevealed = state.screen.revealShown >= items.length
    && (session?.gamePack?.id !== 1 || state.screen.pagesCache.nativeRawOffset >= page.rawEnd);
  // Caption placement (EventMgr_drawText 0x37240..0x3726c): y follows the
  // laid-out line count, right edge follows the live viewport show box.
  let textX = layout.origin.x;
  let textY = layout.origin.y;
  let alignLayout = layout;
  if (layout.kind === 'caption') {
    const show = base.showStill;
    const rightEdge = Math.min(240, show.x + show.w) - 10;
    const lineCount = Math.max(1, page.lines.length);
    textX = 0;
    textY = show.y + base.geometry.displayedH - 15 * lineCount - 15 + 9;
    alignLayout = { ...layout, rightEdge, nativeFullLineRight: session?.gamePack?.id === 1 };
  }
  // Typewriter: only the revealed prefix paints, re-anchored per line.
  const text = { page: callLane(c, 'slicePageForReveal', page, state.screen.revealShown, alignLayout), x: textX, y: textY };
  return { pageFullyRevealed, text };
}

/**
 * Dn-arrow (EventMgr_drawTextFrame 0x36f34..0x36f68): framed standard/
 * fullscreen pages show p/RMGC child 4 (9x7) once fully revealed.
 * @param {any} c
 * @param {any} layout
 * @param {any} frame
 * @param {boolean} pageFullyRevealed
 * @returns {any}
 */
export function sceneDialogueArrow(c, layout, frame, pageFullyRevealed) {
  if (frame === null) return null;
  if (layout.kind !== 'standard' && layout.kind !== 'fullscreen') return null;
  const state = hostState(c);
  const session = state.session.session;
  // Approved ROP1-B140 (S09-01): suppress the original blank birth-frame arrow.
  // nativePagePending tracks the first frame before tickTextBox initializes
  // the page total. Later pages can have zero glyphs with a known total.
  const originalBirthArrow = session?.gamePack?.id === 1
    && state.screen.pagesCache.nativePagePending === true
    && session.patchEnabled?.('ROP1-B140') === false;
  if (!(pageFullyRevealed || originalBirthArrow)) return null;
  const rmgc = groupChildren(assetsOf(c).manifest, 'p/RMGC');
  const cell = Array.isArray(rmgc) ? rmgc[4] ?? null : null;
  if (!cell) throw new Error('p/RMGC 원본 자료가 없습니다 (자료 없음).');
  return {
    image: { url: cell.src, format: cell.format },
    x: frame.x + 218,
    y: frame.y + frame.h - 8,
    up: state.screen.gameFrame % 6 === 1,
  };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} layout
 * @param {any} base
 * @returns {any}
 */
export function sceneDialogue(c, snap, layout, base) {
  const empty = { frame: null, name: null, text: null, arrow: null, pageFullyRevealed: true };
  if (!layout || !snap.dialogue) return empty;
  const session = hostState(c).session.session;
  const frame = sceneDialogueFrame(layout);
  // Speaker-name geometry stays scene-owned; the app never invents it.
  const name = layout.name ? { ...layout.name } : null;
  const page = sceneDialoguePage(c, snap, layout, base);
  if (snap.wait === 'select' && session?.gamePack?.id === 1) callLane(c, 'syncChoiceOwner');
  const arrow = sceneDialogueArrow(c, layout, frame, page.pageFullyRevealed);
  return { frame, name, text: page.text, arrow, pageFullyRevealed: page.pageFullyRevealed };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {boolean} retiredChoiceTextbox
 * @param {boolean} pageFullyRevealed
 * @returns {any}
 */
export function sceneFace(c, snap, retiredChoiceTextbox, pageFullyRevealed) {
  const state = hostState(c);
  const faceInfo = retiredChoiceTextbox ? null : snap.dialogue?.face;
  if (!faceInfo || faceInfo.faceId === 0) return null;
  const assets = assetsOf(c);
  const def = assets.sprites.get(`s/RCC${faceInfo.faceId}`);
  if (!def) throw new Error(`초상 s/RCC${faceInfo.faceId} 정의가 없습니다.`);
  const rmcImages = groupChildren(assets.manifest, `s/RMC${faceInfo.faceId}`);
  if (!rmcImages.length) throw new Error(`초상 s/RMC${faceInfo.faceId} 그림이 없습니다.`);
  const side = snap.dialogue.side === 'right' ? 'right' : 'left';
  let exprSeq = pageFullyRevealed ? faceInfo.motion - 1 : faceInfo.motion;
  if (!Number.isInteger(exprSeq) || exprSeq < 0) exprSeq = faceInfo.motion;
  const seqFrames = def.parsed?.sequences?.[exprSeq]?.frameCount;
  let exprFrame;
  if (packIdOf(c) === 1) {
    const expression = portraitsOf(c).expressionFor(dialogueKeyOf(snap), faceInfo.faceId,
      faceInfo.motion, pageFullyRevealed, def.parsed?.sequences, state.screen.gameFrame);
    exprSeq = expression.seq;
    exprFrame = expression.frame;
  } else {
    exprFrame = portraitsOf(c).frameFor(dialogueKeyOf(snap), exprSeq, seqFrames);
  }
  return {
    images: childItemsFor(c, `s/RMC${faceInfo.faceId}`),
    partsBase: directionParts(def, 0, 0, 1),
    partsExpr: directionParts(def, exprSeq, exprFrame, 1),
    ...portraitPlacement(side, rmcImages[0].width),
  };
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {any}
 */
export function scenePopup(c, snap) {
  if (!snap.popup) return null;
  // Genuine acquisition popups are owned by the original 117x51 overlay;
  // anything the native model cannot resolve keeps the provisional paint.
  const native = callLane(c, 'acquireModelForPopup', snap.popup);
  if (native) return null;
  return popupForSnapshot(snap.popup, snap, c);
}

/**
 * @param {any} sceneLayout
 * @param {boolean} inspect
 * @returns {{ x: number, y: number }[]}
 */
export function sceneMarkers(sceneLayout, inspect) {
  /** @type {{ x: number, y: number }[]} */
  const markers = [];
  if (!inspect) return markers;
  for (const zone of sceneLayout.zones) {
    if (zone.enabled === false) continue;
    markers.push({ x: zone.x + (zone.w >> 1), y: zone.y + (zone.h >> 1) });
  }
  for (const door of sceneLayout.doors) {
    if (!door || door.eventId === null || door.eventId === undefined) continue;
    markers.push({ x: door.x + ((door.w || 0) >> 1), y: door.y + ((door.h || 0) >> 1) });
  }
  for (const item of sceneLayout.sprites) {
    if (item.eventId === null || item.eventId === undefined) continue;
    if (!item.visible) continue;
    markers.push({ x: item.x, y: item.y });
  }
  return markers;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {boolean} retiredChoiceTextbox
 * @returns {any}
 */
export function sceneCloseup(c, snap, retiredChoiceTextbox) {
  const closeupInfo = retiredChoiceTextbox ? null : snap.dialogue?.closeup;
  if (!closeupInfo) return null;
  const record = singleImage(assetsOf(c).manifest, closeupInfo.resource);
  return {
    image: { url: record.src, format: record.format },
    x: Math.floor((240 - record.width) / 2),
    y: 200 - Math.floor((record.height + 57) / 2),
  };
}

/**
 * Approved ROP1-B234 (S18-V03): drawMap 0x4fbec takes the flashlight radius
 * from this counter & 3 (60/59/58/59), so the 1002-frame wrap at
 * MainFrame_Process 0x4e408..0x4e424 restarts the ping-pong two frames early.
 * Keep a separate 0..3 light phase advanced with every frame and reset with
 * the counter (EventMgr_initTextBox 0x360b4, HandsOnFrame_Finalize 0x490ac).
 * @param {any} c
 * @param {any} snap
 * @param {any} cursor
 * @returns {any}
 */
export function sceneFlashlight(c, snap, cursor) {
  if (snap.flashlight !== true || !cursor) return null;
  const state = hostState(c);
  // Approved ROP1-B234 (S18-V03): use the phase that survives the 1002-frame
  // counter wrap, so the ping-pong stays continuous (58, 59, 60, 59).
  const patched = packIdOf(c) === 1 && lanePatchEnabled(c, 'ROP1-B234');
  const frame = patched && typeof state.screen.flashlightPhase === 'number'
    ? state.screen.flashlightPhase : state.screen.gameFrame;
  return { x: cursor.x, y: cursor.y, radius: flashlightRadiusFor(frame) };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {boolean} deferTimerSample
 * @param {boolean} menuOpen
 * @returns {{ timer: any, timerStrip: any }}
 */
export function sceneTimerParts(c, snap, deferTimerSample, menuOpen) {
  const state = hostState(c);
  const run = state.timers.timerRun;
  const minimapOpen = hostOwner(c, 'minimapController')?.isOpen?.() === true;
  const expiredPaused = packIdOf(c) === 1 && run.expiredWhilePaused === true;
  const eligible = isRoomIdle(snap) && !menuOpen && !minimapOpen && !state.minigame.mg
    && (run.running || run.remainingMs > 0 || expiredPaused);
  if (!eligible) return { timer: null, timerStrip: null };
  const timer = {
    remainingMs: deferTimerSample ? (run.paintRemainingMs ?? run.remainingMs) : timerRemainingMsVia(c, true),
    paused: !run.running,
  };
  const stripRecord = singleImage(assetsOf(c).manifest, 'i/_IMG_TN');
  return { timer, timerStrip: { url: stripRecord.src, format: stripRecord.format } };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} layout
 * @returns {any}
 */
export function sceneBadge(c, snap, layout) {
  const state = hostState(c);
  const useData = Array.isArray(snap.useData) ? snap.useData : null;
  if (useData === null || useData[2] < 1 || snap.cursor?.type !== 1) return null;
  if (packIdOf(c) === 1 && snap.nativeCursorInput?.contact?.mode === 'foot') return null;
  if (useData[0] < 0 || layout?.skipMap) return null;
  const catalogs = state.assets.catalogs;
  let recipient = null;
  try {
    recipient = catalogs ? getProfileName(catalogs, useData[2]) : null;
  } catch {
    /* expected: unreadable catalog rows paint the frame without a badge */
    recipient = null;
  }
  if (typeof recipient !== 'string' || recipient.length === 0) return null;
  const gameUi = childItemsFor(c, 'p/_IMG_G_UI');
  const cell = Array.isArray(gameUi) ? gameUi[0] ?? null : null;
  if (!cell) throw new Error('p/_IMG_G_UI 원본 자료가 없습니다 (자료 없음).');
  return { image: { url: cell.url, format: cell.format }, name: recipient };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} base
 * @returns {any}
 */
export function sceneTitle(c, snap, base) {
  if (!Number.isInteger(snap.titleCounter) || snap.titleCounter < 1) return null;
  const floor = roomFloorForMapVia(c, snap.mapId);
  let badgeImage = null;
  if (floor !== null) {
    try {
      const rmfl = singleImage(assetsOf(c).manifest, `p/RMFL${floor}`);
      badgeImage = { url: rmfl.src, format: rmfl.format };
    } catch {
      /* expected: missing badge art still paints the banner text */
      badgeImage = null;
    }
  }
  return {
    counter: snap.titleCounter,
    text: mapTitleTextVia(c, snap.mapId, { roomBanner: true }),
    nativeRgb565: true, // Pack1 buildSceneState; other pack hosts are separate.
    showW: base.geometry.displayedW,
    showBottom: base.showStill.y + base.geometry.displayedH,
    floor,
    badgeImage,
  };
}

/**
 * Approved ROP1-B410 (S04-R1-01): clip vertical shake blackout strips to uncovered rows behind PatchPolicy.
 * @param {any} c
 * @returns {{ approvedB410: boolean, patchPolicy: any }}
 */
export function sceneShakePolicy(c) {
  if (packIdOf(c) !== 1) return { approvedB410: false, patchPolicy: null };
  const policy = lanePolicyOf(c);
  return { approvedB410: policy?.isEnabled?.('ROP1-B410') === true, patchPolicy: policy };
}

/** Placed-sprite clip receipt context for one snapshot. A live shake and a
 * cover wipe own their renderer receipts (ROP1-B347/B286), and a covered
 * frame returns before any sprite draw or clip in the renderer, so the host
 * ROP1-B380 receipt is rest-only; offsets alone never classify the frame.
 * @param {any} snap
 * @param {any} base
 */
export function placedClipContextFor(snap, base) {
  return {
    shakeActive: base?.shakeActive === true,
    wiping: snap.mapEffect?.kind === 'coverIn' || snap.mapEffect?.kind === 'coverOut',
    covered: snap.covered === true,
  };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} base
 * @param {{ skipMap: boolean, markers: any[], draws: any, cursor: any, flashlight: any }} extras
 * @returns {any}
 */
export function sceneMapPayload(c, snap, base, extras) {
  const pack1 = packIdOf(c) === 1;
  // Approved ROP1-B325 (S04-01): pack-1 shake strips black only the uncovered edge columns; packs 2-6 keep the native |dx| strip.
  const approvedB325 = pack1 && lanePatchEnabled(c, 'ROP1-B325');
  if (approvedB325 && base.shakeDx !== 0) {
    laneFirePatch(c, 'ROP1-B325', 'drawMap:shake-uncovered-columns', { dx: base.shakeDx }, true);
  }
  return {
    background: { url: base.background.src, format: base.background.format },
    bgTransform: { flipH: base.flipH, flipV: base.flipV },
    // Cumulative native opcode-27 inversion ops on the CURRENT background
    // only; sprites/text/UI are never inverted.
    invertCount: invertCountForSnapshot(snap),
    mapInverted: invertCountForSnapshot(snap) > 0,
    mapW: base.dims.w,
    mapH: base.dims.h,
    camera: base.scroll,
    nativeShake: { dx: base.shakeDx, dy: base.shakeDy, approvedB325 },
    nativeShakeActive: base.shakeActive === true,
    ...sceneShakePolicy(c),
    sprites: extras.draws,
    // Native PNG palette decoding does not apply gAMA; opt in here.
    nativePngGamma: true,
    markers: extras.markers,
    cursor: extras.cursor,
    flashlight: extras.flashlight,
    mapEffect: snap.mapEffect ?? null,
    covered: snap.covered === true,
    nativeFocusLcdClip: pack1,
    nativeCursorBoundary: pack1,
    focusSpot: snap.focus?.phase === 'spot' || snap.focus?.phase === 'hold' || snap.focus?.phase === 'cancel'
      ? { x: snap.focus.x, y: snap.focus.y, phase: snap.focus.phase, counter: snap.focus.counter }
      : null,
  };
}
