// @ts-check
/**
 * Ending status text and the placed-sprite draw planner.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { getEndingTitle } from '../../../../resources/catalogs.js';
import { safeDirectionParts } from '../../../../resources/sprites.js';
import { ENDING_MAX_ID } from '../state.js';
import { laneFirePatch, lanePatchEnabled } from './shared.js';
import { normalizePlacedFrame } from './trackers.js';

// ------------------------------ ending text ------------------------------

/**
 * Ending terminal status from the validated VM `endingId` field (opcode 54
 * emits `{type:'ending',mapId,endingId,unlocked,isNew}`). Never reads the
 * obsolete scalar `effect.value` and never conflates a GameOver kind
 * (`kind`/`gameOverId`/`id`) with the unlocked ending id. Legal packed-bank
 * ids 0..ENDING_MAX_ID (core profile.js, 24-bit bank; named catalog rows
 * are currently 0..17) use the original catalog title when present, else a
 * numeric fallback; missing/non-integer/out-of-range ids use a safe generic
 * notice (never `undefined`, never an invented unlock). Pure; the `ending`
 * branch below notifies exactly this text.
 * @param {any} catalogsArg
 * @param {any} effect
 * @param {number} [maxId]
 * @returns {string}
 */
export function endingStatusText(catalogsArg, effect, maxId = ENDING_MAX_ID) {
  const id = effect?.endingId;
  if (!Number.isInteger(id) || id < 0 || id > maxId) return '엔딩 안내를 표시합니다.';
  let title = null;
  try {
    title = catalogsArg ? getEndingTitle(catalogsArg, id) : null;
  } catch { title = null; }
  if (title) return `엔딩: ${title}`;
  return `엔딩 ${id}번.`;
}

// --------------------------- placed draw planner -------------------------

/**
 * Resolve placed-sprite definitions from a host context `c` or a deps bag.
 * @param {any} source
 * @returns {Map<string, any> | null}
 */
function spriteDefsOf(source) {
  const fromState = source?.state?.assets?.sprites;
  if (fromState && typeof fromState.get === 'function') return fromState;
  const direct = source?.sprites;
  return direct && typeof direct.get === 'function' ? direct : null;
}

/**
 * Resolve one image group through the assets lane (`c.api.childItems`) or a
 * standalone deps-bag override; never reaches into another lane's privates.
 * @param {any} source
 * @param {string} recordName
 * @returns {Array<{ url: string, format: string }>}
 */
function childItemsOf(source, recordName) {
  if (source && typeof source.api?.childItems === 'function') return source.api.childItems(recordName);
  const direct = source?.childItems;
  return typeof direct === 'function' ? direct(recordName) : [];
}

/**
 * Resolve one placed-sprite definition and sequence from the loaded bank.
 * @param {Map<string, any> | null} defs
 * @param {any} item
 * @param {string[]} skipped
 * @returns {{ name: string, def: any, seq: number, frameCount: number } | null}
 */
function planPlacedSprite(defs, item, skipped) {
  const name = `os/_SPR_ANI_${String(item.resourceId).padStart(2, '0')}`;
  const def = defs && typeof defs.get === 'function' ? defs.get(name) : null;
  if (!def) {
    skipped.push(`${name} (정의 없음)`);
    return null;
  }
  const sequences = def.parsed?.sequences;
  const seqCount = sequences?.length ?? 0;
  const seq = Number.isInteger(item.seq) && item.seq >= 0 && item.seq < seqCount ? item.seq : 0;
  const frameCount = sequences?.[seq]?.frameCount;
  if (!Number.isInteger(frameCount) || frameCount <= 0) {
    skipped.push(`${name} (빈 시퀀스)`);
    return null;
  }
  return { name, def, seq, frameCount };
}

/**
 * Draw-phase frame for one placed resource, chaining duplicate draws inside
 * the same paint. Null when no live bank is supplied (frame-0 probe).
 * @param {any} tracker
 * @param {Map<number, number>} pending
 * @param {number} resourceId
 * @param {number} frameCount
 * @returns {number}
 */
function placedFrameFor(tracker, pending, resourceId, frameCount) {
  if (!tracker) return 0;
  const stored = pending.has(resourceId)
    ? pending.get(resourceId)
    : tracker.storedFor(resourceId);
  return normalizePlacedFrame(stored, frameCount);
}

/**
 * Build one placed-sprite draw and emit the ROP1-B380 clip receipt. Native
 * mode keeps the LCD clip flag; patched Pack 1 drops it so the renderer
 * clips to the room picture instead. The receipt is rest-only: a live
 * shake or a cover wipe is classified (and reported) by the renderer as
 * ROP1-B347/B286, and a covered frame returns before any sprite draw or
 * clip in the renderer, so none of those frames emit the host receipt.
 * @param {any} context
 * @param {any} item
 * @param {any[]} parts
 * @param {number} rendered
 * @param {{ shakeActive?: boolean, wiping?: boolean, covered?: boolean } | null} [clipContext]
 * @returns {any}
 */
function placedDrawFor(context, item, parts, rendered, clipContext = null) {
  /** @type {any} */
  const draw = {
    images: childItemsOf(context, `o/_IMG_ANI_${String(item.resourceId).padStart(2, '0')}`),
    // Approved ROP1-B380 (S03-01): APK paints placed sprites with only the LCD clip so 8 sprites overhang into the margin; pack 1 clips them to the room picture, so no LCD flag is kept.
    parts,
    x: item.x,
    y: item.y,
  };
  if (lanePatchEnabled(context, 'ROP1-B380')) {
    if (clipContext?.shakeActive !== true && clipContext?.wiping !== true
      && clipContext?.covered !== true) {
      laneFirePatch(context, 'ROP1-B380', 'app.mapSpriteDraws.placedSpriteClip', {
        resourceId: item.resourceId,
        rendered,
      }, true);
    }
  } else {
    draw.nativeLcdClip = true;
  }
  return draw;
}

/**
 * Native placed-sprite draw plan for one room build (drawAniObj 0x3a21c +
 * SS_DrawSpriteColl 0x5cf40). Hidden objects draw nothing, empty sequences
 * draw nothing, and the rendered frame is the resource phase normalized
 * against the CURRENT sequence. `tracker` supplies the live bank (null =
 * frame-0 probe without advancing); when `advanceLog` is an array, one
 * `{ resourceId, rendered }` entry per successful draw is appended in
 * draw order (duplicates chain: the second draw of a shared resource in
 * one paint sees the first draw's `rendered + 1`). The caller commits the
 * log ONLY after an actual owned paint; stale/cancelled builds discard it.
 * @param {any} layout
 * @param {string[]} skipped
 * @param {any} [tracker]
 * @param {Array<{ resourceId: number, rendered: number }> | null} [advanceLog]
 * @param {any} [context]
 * @returns {Array<any>}
 */
export function mapSpriteDraws(layout, skipped, tracker = null, advanceLog = null, context = null, clipContext = null) {
  const draws = [];
  // ROP1 resolver preserves initial signed-Y/load order separately from
  // local slots used by hit testing. Bare synthetic probes have no room
  // definition and retain their explicitly supplied draw order.
  const ordered = layout.spriteDrawOrder ?? layout.sprites ?? [];
  const defs = spriteDefsOf(context);
  const pending = new Map(); // intra-paint chain for shared resources
  for (const item of ordered) {
    if (!item.visible) continue;
    const plan = planPlacedSprite(defs, item, skipped);
    if (!plan) continue;
    const rendered = placedFrameFor(tracker, pending, item.resourceId, plan.frameCount);
    const parts = safeDirectionParts(plan.def, plan.seq, rendered, 1);
    if (!parts) {
      skipped.push(`${plan.name} (빈 시퀀스)`);
      continue;
    }
    if (tracker) pending.set(item.resourceId, rendered + 1);
    if (Array.isArray(advanceLog)) advanceLog.push({ resourceId: item.resourceId, rendered });
    draws.push(placedDrawFor(context, item, parts, rendered, clipContext));
  }
  return draws;
}

/**
 * Placed-sprite draws actually present in the built scene. When the
 * dialogue layout skips the map (center/mode-2), the renderer draws no
 * map sprites, so this returns empty draws AND an empty advance plan —
 * committing phases for undrawn sprites would desync the native
 * resource+0xc frame bank. Pure over inputs; safe to unit-test without
 * assets for the skipMap branch.
 * @param {any} skipMap
 * @param {any} sceneLayout
 * @param {any} skipped
 * @param {any} tracker
 * @param {any} [context]
 * @param {any} [clipContext]
 * @returns {any}
 */
export function placedDrawsForScene(skipMap, sceneLayout, skipped, tracker, context = null, clipContext = null) {
  if (skipMap) return { draws: [], placedAdvances: [] };
  /** @type {Array<{ resourceId: number, rendered: number }>} */
  const placedAdvances = [];
  const draws = mapSpriteDraws(sceneLayout, skipped, tracker, placedAdvances, context, clipContext);
  return { draws, placedAdvances };
}
