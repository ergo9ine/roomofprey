// @ts-check
/**
 * Session acquisition overlay art resolution and paint.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { describePopup } from '../../presentation/ui/panels.js';
import { acquisitionIdentityOf, popupAckStillValid } from '../../presentation/ui/native-acquisition.js';
import { acquisitionFramePhase, paintAcquisition } from '../../presentation/render/native-acquisition.js';
import { acquisitionToDrawList } from '../../presentation/render/index.js';
import { groupChildren } from '../../../../resources/assets.js';
import { KEYWORD_HEADING } from '../state.js';
import { catalogsOf, lastSnapOf, notifyLane, screenState, sessionState } from './shared.js';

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
export async function paintSessionAcquisitionOverlayAction(h, token) {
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
