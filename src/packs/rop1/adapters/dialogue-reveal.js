// @ts-check
/**
 * Pack-1 (`검은방`) host dialogue layout and typewriter-reveal lane.
 *
 * Wave 4 Option A Stage 4B-1 extraction of `src/app.js` lines 625-869,
 * 4508-4553, 4585-4588, 9363-9653 and 10175-10182: the pure reveal/page
 * helpers, the native placed-sprite frame bank, the portrait tracker, the
 * dialogue pagination cache, the pack-1 typewriter owner and the placed-sprite
 * draw planner.
 *
 * State lives on `c.state.screen.*`, `c.state.assets.*`, `c.state.session.*`,
 * `c.state.choice.*` and `c.state.options.*` (see `./state.js`); the two
 * former app.js const trackers live in `c.runtime` (`portraits`,
 * `placedSprites`) because they are not module-level `let` containers.
 *
 * The six assigned `ungated_app_js` patches (ROP1-B157, ROP1-B234, ROP1-B235,
 * ROP1-B298, ROP1-B299 and ROP1-B380) are gated here: the default `'patched'`
 * policy keeps the exact `src/app.js` behaviour, while `'strict-original'`
 * restores the ARM32 behaviour and emits zero `patchFired` events.
 */

import { getEndingTitle } from '../../../resources/catalogs.js';
import { safeDirectionParts } from '../../../resources/sprites.js';
import { dialogueLayout } from '../../../platform/classic/scene.js';
import { layoutText } from '../../../platform/classic/text.js';
import {
  ENDING_MAX_ID,
  WORD_REVEAL_DELIMITERS,
  createRop1HostState,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
} from './state.js';

/**
 * Normalize a policy seam argument: a bare PatchPolicy, a `{ policy }` deps
 * bag, a host context `c`, or null all resolve through the canonical Pack-1
 * helpers (which fall back to `getActivePatchPolicy()`).
 * @param {any} source
 * @returns {any}
 */
function lanePolicyContext(source) {
  if (source && typeof source.isEnabled === 'function' && typeof source.patchFired === 'function') {
    return { state: { policy: { value: source } } };
  }
  const policy = source && typeof source === 'object' ? source.policy : null;
  if (policy && typeof policy.isEnabled === 'function') {
    return { state: { policy: { value: policy } } };
  }
  return source && typeof source === 'object' ? source : null;
}

/**
 * True when the canonical Pack-1 patch is enabled for this seam argument.
 * @param {any} source
 * @param {string} id
 * @returns {boolean}
 */
function lanePatchEnabled(source, id) {
  return rop1PatchEnabled(lanePolicyContext(source), id);
}

/**
 * Emit Pack-1 `patchFired` telemetry for an enabled patch.
 * @param {any} source
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @param {boolean} [visual]
 * @returns {boolean}
 */
function laneFirePatch(source, id, site, detail = null, visual = false) {
  return rop1FirePatch(lanePolicyContext(source), id, site, detail, visual);
}

// ------------------------------ keyword text -----------------------------

/** Keyword-acquisition subject names (native catalog rows).
 * @param {number} keywordId
 * @returns {string | null}
 */
export function keywordSubject(keywordId) {
  switch (keywordId) {
    case 0: return '의문의 초대';
    case 1: return '각자의 사연';
    case 2: return '키워드 파일';
    case 79: return '퀵세이브';
    default: return null;
  }
}

// ----------------------------- reveal stepping ---------------------------

/** One typewriter step: a single printable glyph/icon per tick; spaces are
 *  revealed within the same tick and never consume one on their own.
 * @param {any[]} items
 * @param {number} revealed
 * @returns {number}
 */
export function advanceRevealOnce(items, revealed) {
  if (!Array.isArray(items)) throw new TypeError('app: page items must be an array');
  let n = Number.isInteger(revealed) && revealed >= 0 ? revealed : 0;
  if (n >= items.length) return items.length;
  while (n < items.length) {
    const item = items[n];
    n += 1;
    if (item && item.kind === 'glyph' && item.char === ' ') continue;
    break;
  }
  return n;
}

/**
 * @param {any} page
 * @returns {any[]}
 */
export function flatPageItems(page) {
  if (!page || !Array.isArray(page.lines)) throw new TypeError('app: laid-out page required');
  return page.lines.flatMap(/** @param {any} line */ (line) => line.items);
}

/** One word-reveal step mirroring HF_GetNextWord 0x47178: no pre-skip of
 *  spaces (unlike the basic HF_GetNextLen path, which skips ' '); when the
 *  item at `revealed` is a delimiter ('\n',' ','!',',','.','?' — the native
 *  table at 0x471b0 returns pos-start+1 immediately) reveal just it, so a
 *  lone space after punctuation costs its own tick; otherwise reveal
 *  through the first delimiter inclusive and stop, never swallowing
 *  trailing spaces. Non-glyph items (icons) are word constituents.
 * @param {any[]} items
 * @param {number} revealed
 * @returns {number}
 */
export function advanceRevealWord(items, revealed) {
  if (!Array.isArray(items)) throw new TypeError('app: page items must be an array');
  let n = Number.isInteger(revealed) && revealed >= 0 ? revealed : 0;
  if (n >= items.length) return items.length;
  const first = items[n];
  const firstChar = first && first.kind === 'glyph' && typeof first.char === 'string' ? first.char : null;
  if (firstChar !== null && WORD_REVEAL_DELIMITERS.includes(firstChar)) return n + 1;
  while (n < items.length) {
    const item = items[n];
    n += 1;
    if (item && item.kind === 'glyph' && typeof item.char === 'string'
      && WORD_REVEAL_DELIMITERS.includes(item.char)) break;
  }
  return n;
}

/**
 * Resolve the live reveal mode from a mode string, host context, or deps bag.
 * @param {any} source
 * @returns {'basic' | 'word' | string}
 */
function resolveTextRevealMode(source) {
  if (typeof source === 'string') return source;
  const fromState = source?.state?.options?.textRevealMode;
  if (typeof fromState === 'string') return fromState;
  const direct = source?.textRevealMode;
  return typeof direct === 'string' ? direct : 'basic';
}

/** Mode-selected typewriter step for the single reveal path.
 * @param {any[]} items
 * @param {number} revealed
 * @param {any} [source]
 * @returns {number}
 */
export function advanceRevealStep(items, revealed, source = null) {
  return resolveTextRevealMode(source) === 'word'
    ? advanceRevealWord(items, revealed)
    : advanceRevealOnce(items, revealed);
}

// ------------------------------ page slicing -----------------------------

/** Visible prefix of a laid-out page after `revealed` items (same tick rule).
 *  With a layout, aligned kinds re-anchor each REVEALED line (never the
 *  full line): 'center' re-centers on the revealed draw-advance sum
 *  (HF_DrawTextAnchorH3 0x47b1c align-1 0x47f10..0x47f2c via HF_GetWidth2
 *  0x470d8, which stops at the revealed end — the text grows outward from
 *  the center while typing; a fully revealed line equals centerLaidOutPage
 *  exactly). Generic 'right' keeps its prefix-based adapter policy;
 *  Pack1 captions explicitly set nativeFullLineRight to measure the whole
 *  line, as HF_DrawTextAnchorH3 align 2 calls HF_GetLineWidth. The default
 *  math mirrors scene.js centerRevealedPage / rightAlignRevealedPage.
 *  Returns new line/item
 *  objects; the cached laid-out page is never mutated.
 * @param {any} page
 * @param {number} revealed
 * @param {any} [layout]
 * @param {any} [context]
 * @returns {any}
 */
export function slicePageForReveal(page, revealed, layout = null, context = null) {
  if (!page || !Array.isArray(page.lines)) throw new TypeError('app: laid-out page required');
  let remaining = Number.isInteger(revealed) && revealed >= 0 ? revealed : 0;
  const align = layout?.align ?? null;
  const rightEdge = layout?.rightEdge ?? null;
  const boxWidth = layout?.wrapWidth ?? null;
  const patchB299 = lanePatchEnabled(context, 'ROP1-B299');
  const lines = page.lines.map(/** @param {any} line */ (line) => {
    if (remaining <= 0) return { ...line, items: [] };
    const take = line.items.slice(0, remaining);
    remaining -= take.length;
    if ((align === 'center' && Number.isInteger(boxWidth) && boxWidth >= 1)
      || (align === 'right' && Number.isFinite(rightEdge))) {
      let sum = 0;
      // Native align 2 calls HF_GetLineWidth (0x47b80..98), unlike
      // align 1's revealed-end HF_GetWidth2 (0x47f10..2c). Only the
      // Pack1 caption owner opts into the full line's fixed right anchor.
      // Approved ROP1-B299 (S09-01): the APK's HF_GetLineWidth (0x47490) lets HF_GetByteLenPrintable (0x4732c, r1=1000) scan past the NUL, while the port sums only this line's own advances.
      const fullLineRight = align === 'right'
        && (layout.nativeFullLineRight === true || !patchB299);
      const measured = fullLineRight ? line.items : take;
      for (const it of measured) sum += Number.isFinite(it?.advance) ? it.advance : 0;
      if (align === 'right' && patchB299 && layout.nativeFullLineRight !== true
        && take.length !== line.items.length) {
        laneFirePatch(context, 'ROP1-B299', 'app.slicePageForReveal.lineWidth', {
          revealed: take.length,
          total: line.items.length,
        });
      }
      let shift = 0;
      if (align === 'center') {
        shift = (boxWidth - sum) >> 1;
      } else {
        shift = rightEdge - (take.length === 0 ? 0 : sum + 1);
      }
      if (shift !== 0) {
        return { ...line, items: take.map(/** @param {any} it */ (it) => ({ ...it, x: it.x + shift, drawX: (it.drawX ?? it.x) + shift })) };
      }
    }
    return { ...line, items: take };
  });
  return { ...page, lines };
}

/** Viewport show-origin for effect modes 0/1: geometry origin PLUS camera
 *  scroll (recovers the native showX/showY, never the camera-subtracted
 *  world origin).
 * @param {any} geometry
 * @param {any} scroll
 * @returns {{ x: number, y: number, w: any }}
 */
export function showOriginFor(geometry, scroll) {
  if (!geometry || !Number.isInteger(geometry.originX) || !Number.isInteger(geometry.originY)) {
    throw new TypeError('app: viewport geometry required');
  }
  return {
    x: geometry.originX + scroll.x,
    y: geometry.originY + scroll.y,
    w: geometry.displayedW,
  };
}

// ---------------------------- paint identities ---------------------------

/**
 * @typedef {object} Rop1PaintOwner
 * @property {(token: any) => boolean} begin
 * @property {(token: any) => boolean} isOwner
 * @property {() => boolean} busy
 * @property {(token: any) => boolean} finish
 * @property {() => void} reset
 */

/** Owned paint identity: an old generation finishing must never clear a
 *  newer generation's busy flag.
 * @returns {Rop1PaintOwner}
 */
export function createPaintOwner() {
  let owner = 0;
  return {
    begin(token) {
      if (owner !== 0) return false;
      owner = token;
      return true;
    },
    isOwner: (token) => owner === token,
    busy: () => owner !== 0,
    finish(token) {
      if (owner !== token) return false;
      owner = 0;
      return true;
    },
    reset() { owner = 0; },
  };
}

// ---------------------------- portrait frames ----------------------------

/**
 * @typedef {object} Rop1PortraitTracker
 * @property {(nextKey: any, nextSeq: any, frameCount: any) => number} frameFor
 * @property {(nextKey: any, faceId: any, motion: any, fullyRevealed: any, sequences: any, nativeTick: any) => { seq: any, frame: number }} expressionFor
 * @property {() => number} step
 * @property {() => void} reset
 */

/** Portrait counters are independent from MainFrame. Pack1's static
 *  _sprFaces[id]+0xc survives textbox/event/resource release; only its
 *  talking/stopped transition and draw-range normalization reset it.
 *  Other callers retain the prior single-textbox tracker contract.
 * @returns {Rop1PortraitTracker}
 */
export function createPortraitTracker({ nativePack1 = false } = {}) {
  /** @type {any} */
  let key = null;
  /** @type {any} */
  let seq = null;
  let frame = 0;
  /** @type {any} */
  let face = null;
  /** @type {any} */
  let portraitTick = null;
  const faceFrames = new Map();
  return {
    /** Current frame to draw for this dialogue/face/motion + expression
     *  sequence; resets to 0 on a new dialogue, face, motion, or
     *  talking<->stopped sequence change. Repeated calls without step()
     *  are stable (no auto-advance, stale-paint safe). */
    frameFor(nextKey, nextSeq, frameCount) {
      if (nextKey !== key || nextSeq !== seq) {
        key = nextKey;
        seq = nextSeq;
        frame = 0;
      }
      if (!Number.isInteger(frameCount) || frameCount <= 0) return 0;
      return frame % frameCount;
    },
    /** Pack1 setTextBoxWithFace installs the requested motion without
     *  touching the selected sprite counter. tickMovie changes even
     *  talking motions to their preceding stopped motion, not odd ones. */
    expressionFor(nextKey, faceId, motion, fullyRevealed, sequences, nativeTick) {
      if (!nativePack1) throw new Error('Native portrait expression requires Pack1');
      if (!Number.isInteger(nativeTick)) throw new TypeError('Native portrait tick is required');
      face = faceId;
      frame = faceFrames.get(face) ?? 0;
      if (nextKey !== key) {
        key = nextKey;
        seq = motion;
      } else if (nativeTick !== portraitTick) {
        if ((seq & 1) === 0 && fullyRevealed) {
          seq -= 1;
          frame = 0;
        } else if ((seq & 1) !== 0 && !fullyRevealed && (motion & 1) === 0) {
          seq = motion;
          frame = 0;
        }
      }
      // Rebuilding a scene within one native phase is not another tickMovie.
      portraitTick = nativeTick;
      const count = sequences?.[seq]?.frameCount;
      // SS_DrawSpriteFrame returns zero for an out-of-range frame. This
      // is not modulo: a new shorter motion can inherit a larger counter.
      if (!Number.isInteger(count) || count <= 0 || frame < 0 || frame >= count) frame = 0;
      faceFrames.set(face, frame);
      return { seq, frame };
    },
    /** Native spr+0xc increment: called only on the native cadence after
     *  an actual paint of the owning scene (never for stale/cancelled
     *  frames). */
    step() {
      frame += 1;
      if (nativePack1 && face !== null) faceFrames.set(face, frame);
      return frame;
    },
    reset() {
      key = null;
      seq = null;
      frame = 0;
      face = null;
      portraitTick = null;
      // SS_Free and SS_LoadSpriteData never write sprite+0xc: retain
      // native counters even when changing rooms, title, or sessions.
    },
  };
}

// ------------------------- placed-sprite frame bank ----------------------

/** Native placed-sprite frame bank (drawAniObj 0x3a21c + SS_DrawSpriteColl
 *  0x5cf40, direct APK disassembly in
 *  `.analysis/opencode/headless-visual-audit.md` bounded native addendum).
 *
 *  The phase lives on the LOADED RESOURCE (keyed by global resource id,
 *  `resource+0xc`), not on the local placed index: the corpus has no room
 *  with a duplicate global sprite id, so the two keyings coincide here,
 *  but the resource-key contract is kept explicit. `AniObject_SetMotion`
 *  (0x39a58) only writes local motion+0x24 and never resets the phase;
 *  normalization against the new sequence happens at draw time only.
 *  `loadEvtObj` (0x3a540..57c, calloc) installs a freshly zeroed bank on
 *  every room load, including same-room reloads.
 *
 *  Draw-phase rule per successful owned paint, in front-to-back draw
 *  order: `rendered = stored < 0 || stored >= frameCount ? 0 : stored`
 *  (0x5cf64..94), draw that frame (empty-part frames still count as a
 *  native call), then store `rendered + 1` (0x3a30c..324). Hidden objects
 *  exit at 0x3a248: no call, no advance. Empty sequences (frameCount 0)
 *  make no native call and never advance. Stale/cancelled paints commit
 *  nothing. Never a global-frame modulo; a motion-change reset happens only as
 *  Approved ROP1-B361 (S03-01): the APK keeps the counter across a motion change
 *  (AniObject_SetMotion 0x39a58 writes only placement motion+0x24), while the
 *  port clears one resource's counter when opcode 30 changes that sprite's motion. */
/** Native SS_DrawSpriteColl frame normalization (0x5cf64..94): a
 *  negative or out-of-range stored phase draws frame 0. Null when the
 *  sequence itself is empty (no native call, no advance). Pure.
 * @param {any} stored
 * @param {any} frameCount
 * @returns {any}
 */
export function normalizePlacedFrame(stored, frameCount) {
  if (!Number.isInteger(frameCount) || frameCount <= 0) return null;
  if (!Number.isInteger(stored) || stored < 0 || stored >= frameCount) return 0;
  return stored;
}

/**
 * @typedef {object} Rop1PlacedSpriteTracker
 * @property {(resourceId: any) => number} storedFor
 * @property {(resourceId: any, frameCount: any) => any} renderedFor
 * @property {(resourceId: any, rendered: any) => void} commit
 * @property {() => void} reset
 * @property {(resourceId: any) => void} resetResource
 */

/** @returns {Rop1PlacedSpriteTracker} */
export function createPlacedSpriteTracker() {
  const bank = new Map();
  return {
    /** Raw stored counter for a resource (fresh bank reads 0). */
    storedFor(resourceId) {
      return bank.has(resourceId) ? bank.get(resourceId) : 0;
    },
    /** Normalized frame the next draw of this resource/sequence paints
     *  (null when the sequence is empty: no native call). Side-effect
     *  free: repeated builds never advance. */
    renderedFor(resourceId, frameCount) {
      return normalizePlacedFrame(bank.has(resourceId) ? bank.get(resourceId) : 0, frameCount);
    },
    /** Commit one successful owned draw: store rendered+1. */
    commit(resourceId, rendered) {
      if (!Number.isInteger(rendered) || rendered < 0) return;
      bank.set(resourceId, rendered + 1);
    },
    /** Fresh room load (loadEvtObj calloc bank): every phase restarts at 0. */
    reset() {
      bank.clear();
    },
    // Approved ROP1-B361 (S03-01): the APK keeps the counter across a motion change (drawAniObj 0x3a21c keeps rec+0xc), while the port clears one resource's counter here when opcode 30 changes that sprite's motion.
    resetResource(resourceId) {
      bank.delete(resourceId);
    },
  };
}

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

// -------------------------- dialogue page owners -------------------------

/** Room-load ownership for the placed-sprite bank (native loadEvtObj
 *  calloc): every real room entry installs a zeroed bank, including
 *  same-room reloads. Called on the live snapshot before painting --
 *  never from a speculative/stale build.
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
function syncPlacedBankFor(c, snap) {
  if (!snap || snap.mapId === undefined) return;
  const screen = c.state.screen;
  if (snap.mapId !== screen.lastPlacedMapId) {
    screen.lastPlacedMapId = snap.mapId;
    placedTrackerOf(c).reset();
  }
}

/** Textbox identity for portrait resets. The global native MainFrame has
 *  separate completion/initTemp ownership; setTextBox does not reset it.
 * @param {any} snap
 * @returns {string | null}
 */
export function dialogueKeyOf(snap) {
  const dialogue = snap?.dialogue;
  if (!dialogue) return null;
  const face = dialogue.face;
  return `${snap.mapId}:${dialogue.mode}:${dialogue.profileId}:${dialogue.textId}:` +
    (face ? `${face.a}:${face.faceId}:${face.motion}` : 'noface');
}

/** Pagination for the waiting dialogue (pages complete before advanceDialogue).
 * @param {any} c
 * @param {any} snap
 * @param {any} layout
 * @returns {any}
 */
function pagesForDialogueFor(c, snap, layout) {
  const dialogue = snap.dialogue;
  const key = `${snap.mapId}:${dialogue.mode}:${dialogue.profileId}:${dialogue.textId}`;
  const session = c.state.session.session;
  const screen = c.state.screen;
  const assets = c.state.assets;
  const textbox = session?.dialogue ?? null;
  if (screen.pagesCache.key !== key || screen.pagesCache.textbox !== textbox) {
    // Real recovered-font layout (live text-api.md): raw markers/colors
    // preserved, icon advances from exact c/RPT1 widths, overflow paginates.
    // Pages stay left-laid-out here: slicePageForReveal owns per-prefix
    // center alignment and the Pack1 caption's full-line right alignment,
    // so the cached page never carries an anchor offset.
    // Captions (kind 'caption') open one wide page: native
    // EventMgr_setTextScript 0x37740..0x37768 sets maxLinePage to the total
    // line count, so the whole caption shows at once (layout.maxLines is
    // the wide caption cap from dialogueLayout).
    // Approved ROP1-B119 (S09-V01, round 10): the APK maps a-i to help icons in every H3 string (HF_DrawTextAnchorH3 0x47e20..0x484ec); the port draws a-i as t/RFTE Latin glyphs in map-51 op37 studio dialogue lines 196/197/200/201.
    const laidOut = layoutText(dialogue.rawText, {
      font: assets.bitmapFont,
      width: layout.wrapWidth,
      maxLines: layout.maxLines,
      lineHeight: layout.lineHeight,
      align: 'left',
      iconAdvance: assets.iconAdvances,
      packId: session?.gamePack?.id ?? 1,
      mapId: snap.mapId,
      textId: dialogue.textId,
      mode: dialogue.mode,
      profileId: dialogue.profileId,
      face: dialogue.face,
      closeup: dialogue.closeup,
    });
    const pages = laidOut.pages;
    // Approved opening-text corrections (ROP1-B292..B297) change the served
    // length, so the pack-1 typewriter must scan the laid-out (served)
    // string, not snap.dialogue.rawText: page rawStart/rawEnd and item
    // rawIndex are offsets into laidOut.sourceText (servedDialogueText).
    const revealRaw = laidOut.sourceText ?? dialogue.rawText;
    // Reachable ROP1 text owners begin after initTextBox: event initTemp,
    // ordinary textbox retirement, or the corpus choice -> opcode-20
    // event boundary. setTextBox itself DOES NOT zero page-total/offset
    // (0x36b9c..0x36c74); this latch models those reset owners, not an
    // arbitrary direct native setter inheriting an unfinished old page.
    // Later pages and repaints are not newly initialized textboxes.
    screen.pagesCache = { key, pages, textbox, revealRaw, nativePagePending: true,
      nativeRevealPage: 0, nativeRawOffset: pages[0]?.rawStart ?? 0 };
    screen.pageIndex = 0;
    screen.revealShown = 0;
  }
  if (screen.pagesCache.nativeRevealPage !== screen.pageIndex) {
    screen.pagesCache.nativeRevealPage = screen.pageIndex;
    screen.pagesCache.nativeRawOffset = screen.pagesCache.pages[Math.min(screen.pageIndex, screen.pagesCache.pages.length - 1)]?.rawStart ?? 0;
  }
  return screen.pagesCache.pages;
}

/** Plain screen-reader text for one laid-out page (markers resolved).
 *  S06-02 (r36 S06): the pack-1 mirror carries the page's own
 *  characters. EventMgr_drawText 0x370fc -> HF_DrawTextAnchorH3
 *  0x47b1c draws the raw script bytes; icon codes draw c/RPT1
 *  pictures (0x48480) with no added characters, and a soft wrap
 *  adds no space. So in pack 1 an icon contributes no word, a
 *  soft wrap joins with no space, and only a literal ';' hard
 *  break becomes one space (source spaces are kept as glyphs).
 *  Packs 2-6 keep the port word '［그림］' and the ' ' join.
 *  S06-02 (r35 S07 round 3): preserve each revealed source space even
 *  when HF_DrawTextAnchorH3 skips it at a line start (0x47df8) and emit
 *  a hard-break space only when its ';' is in the revealed range. The
 *  layout retains that boundary as `line.separator` (soft wraps get their
 *  literal spaces, hard breaks their ';' plus following spaces); the
 *  mirror joins only up to the last line with revealed items, so a birth
 *  frame is '' and 'AAA;BBB' reveals 'A', not 'A '.
 * @param {any} page
 * @param {any} [packId]
 * @returns {string}
 */
export function laidOutPageText(page, packId = null) {
  const isPack1 = packId === 1 || (packId !== null && typeof packId === 'object' && packId.id === 1);
  if (isPack1) {
    if (!Array.isArray(page?.lines) || page.lines.length === 0) return '';
    const texts = page.lines.map(/** @param {any} line */ (line) => line.items.map(/** @param {any} item */ (item) => (item.kind === 'glyph' ? item.char : '')).join(''));
    let last = -1;
    for (let i = 0; i < page.lines.length; i += 1) {
      if (Array.isArray(page.lines[i]?.items) && page.lines[i].items.length > 0) last = i;
    }
    if (last < 0) return '';
    let out = texts[0] ?? '';
    for (let i = 1; i <= last; i += 1) {
      const separator = typeof page.lines[i]?.separator === 'string'
        ? page.lines[i].separator
        : (page.lines[i - 1]?.hardBreak === true ? ' ' : '');
      out += separator + (texts[i] ?? '');
    }
    return out;
  }
  return page.lines
    .map(/** @param {any} line */ (line) => line.items.map(/** @param {any} item */ (item) => (item.kind === 'glyph' ? item.char : '［그림］')).join(''))
    .join(' ');
}

/**
 * @param {any} imageId
 * @returns {string}
 */
export function bgRecordName(imageId) {
  return `mt/_IMG_M_${String(imageId).padStart(2, '0')}`;
}

// ---------------------------- typewriter owner ---------------------------

/** Live portrait tracker kept beside the lane's state (former app.js const).
 * @param {any} c
 * @returns {any}
 */
function portraitsTrackerOf(c) {
  const runtime = c.runtime ?? (c.runtime = {});
  runtime.portraits ??= createPortraitTracker({ nativePack1: true });
  return runtime.portraits;
}

/** Live placed-sprite bank kept beside the lane's state (former app.js const).
 * @param {any} c
 * @returns {any}
 */
function placedTrackerOf(c) {
  const runtime = c.runtime ?? (c.runtime = {});
  runtime.placedSprites ??= createPlacedSpriteTracker();
  return runtime.placedSprites;
}

/**
 * Resolve the ordinary/proceed textbox owners for this tick.
 * @param {any} c
 * @param {any} snap
 * @param {any} ordinaryProceed
 * @returns {{ ordinaryOwner: any, proceedOwner: any, active: boolean }}
 */
function confirmRevealOwners(c, snap, ordinaryProceed) {
  const session = c.state.session.session;
  const ordinaryOwner = snap.wait === 'dialogue' && ordinaryProceed?.textbox === session.dialogue
    ? ordinaryProceed : null;
  if (ordinaryOwner) ordinaryOwner.result = 'pending';
  const choiceOwner = c.state.choice.choiceOwner;
  const proceedOwner = snap.wait === 'select' && choiceOwner?.session === session
    && choiceOwner.id === snap.select?.id
    && choiceOwner.textboxProceed?.textbox === session.dialogue ? choiceOwner : null;
  return { ordinaryOwner, proceedOwner, active: Boolean(ordinaryOwner || proceedOwner) };
}

/** Advance the dialogue page by one revealed prefix (pack-1 confirmed OK).
 * @param {any} c
 * @param {any} pages
 * @returns {void}
 */
function turnRevealPage(c, pages) {
  const screen = c.state.screen;
  screen.pageIndex += 1;
  screen.pagesCache.nativeRevealPage = screen.pageIndex;
  screen.pagesCache.nativeRawOffset = pages[screen.pageIndex].rawStart;
  screen.revealShown = 0;
}

/** Retire the finished textbox and reset the MainFrame / flashlight phase.
 * @param {any} c
 * @returns {void}
 */
function retireRevealTextbox(c) {
  const screen = c.state.screen;
  screen.pagesCache.nativeTextboxRetired = true;
  screen.pagesCache.nativeRawOffset = 0;
  screen.pageIndex = 0;
  screen.revealShown = 0;
  screen.gameFrame = 0;
  if (lanePatchEnabled(c, 'ROP1-B234')) {
    if (typeof screen.flashlightPhase === 'number') {
      const phase = screen.flashlightPhase;
      screen.flashlightPhase = 0; // Approved ROP1-B234 (S18-V03): reset with the counter.
      if (phase !== 0) laneFirePatch(c, 'ROP1-B234', 'app.tickDialogueReveal.retireTextbox', { phase });
    }
  }
  portraitsTrackerOf(c).reset();
}

/**
 * Service a confirmed dialogue page (ordinary movie or choice prompt). The
 * page-still-typing arm completes the page; a completed non-last page turns;
 * a completed last page retires the text owner.
 * @param {any} c
 * @param {any} page
 * @param {any[]} pages
 * @param {any[]} items
 * @param {{ ordinaryOwner: any, proceedOwner: any }} owners
 * @returns {boolean}
 */
function serviceConfirmReveal(c, page, pages, items, owners) {
  const { ordinaryOwner, proceedOwner } = owners;
  if (ordinaryOwner) ordinaryOwner.result = 'serviced';
  else proceedOwner.textboxProceed = null;
  const screen = c.state.screen;
  const offset = screen.pagesCache.nativeRawOffset;
  if (offset < page.rawEnd && !proceedOwner) {
    // Partial page + pending OK: force current-page end on this real
    // Process tick (0x37460), not at the input/paint callback.
    screen.pagesCache.nativeRawOffset = page.rawEnd;
    screen.revealShown = items.length;
  } else if (offset >= page.rawEnd && screen.pageIndex < pages.length - 1) {
    // Completed page + pending OK: turn once, with an empty prefix;
    // later phase>0 ticks type the next page normally (0x37444..50).
    turnRevealPage(c, pages);
  } else if (ordinaryOwner) {
    // The ordinary movie returns false and lets tickEvent pump its
    // continuation. Do not replace this owner from the input callback.
    ordinaryOwner.result = 'retire';
    return true;
  } else if (offset < page.rawEnd) {
    // Approved ROP1-B235 (S10-02): the APK's page-still-typing arm only
    // completes the page and keeps the prompt box through the eight confirm
    // paints (0x373e0..0x373fc); the port retires a confirmed choice's box
    // in this same tick, so neither the leftover prompt nor the phase-0 SKIP
    // label can appear between the choice and its follow-up event.
    if (lanePatchEnabled(c, 'ROP1-B235')) {
      retireRevealTextbox(c);
      laneFirePatch(c, 'ROP1-B235', 'app.tickDialogueReveal.confirmedTyping', {
        offset,
        rawEnd: page.rawEnd,
        pageIndex: screen.pageIndex,
      });
    } else {
      // Native: complete the page and keep the prompt box.
      screen.pagesCache.nativeRawOffset = page.rawEnd;
      screen.revealShown = items.length;
    }
  } else {
    // Approved ROP1-B235 (S10-02): a confirmed choice whose page was still
    // typing retires here too; a last completed page initTextBox retires
    // only the text owner and resets MainFrame (0x3746c/0x360b4).
    // tickMovie's select arm ignores its false result (0x37ed8 mov r0,#1),
    // so quest, popup countdown and the VM wait remain owned until the
    // close receipt.
    retireRevealTextbox(c);
  }
  return true;
}

/**
 * Advance one page's raw reveal offset across escapes/spaces and delimiters
 * (HF_GetNextLen 0x472c0 / HF_GetNextWord 0x47178).
 * @param {string} raw
 * @param {number} start
 * @param {any} page
 * @param {string} mode
 * @returns {{ next: number, delimiter: boolean, offEnd: boolean }}
 */
function scanRevealAdvance(raw, start, page, mode) {
  let next = Math.max(page.rawStart, Math.min(page.rawEnd, start));
  const scanned = next < page.rawEnd;
  let delimiter = false;
  while (next < page.rawEnd) {
    const char = String.fromCodePoint(/** @type {number} */ (raw.codePointAt(next)));
    next += char.length;
    if (';&|{}$\\'.includes(char)) continue;
    if (mode === 'word') {
      if (' !,.?\n'.includes(char)) {
        delimiter = true;
        break;
      }
    } else if (char !== ' ') break;
  }
  return { next, delimiter, offEnd: scanned && mode === 'word' && !delimiter };
}

/**
 * Consume a trailing run of zero-width escape codes and spaces (native
 * HF_GetByteLenPrintable 0x4732c counts them into the page total).
 * @param {string} raw
 * @param {number} next
 * @param {number} pageEnd
 * @returns {number}
 */
function trailingRevealEnd(raw, next, pageEnd) {
  let tail = next;
  while (tail < pageEnd) {
    const tailChar = String.fromCodePoint(/** @type {number} */ (raw.codePointAt(tail)));
    if (!(';&|{}$\\'.includes(tailChar) || tailChar === ' ')) break;
    tail += tailChar.length;
  }
  return tail;
}

/**
 * Advance the pack-1 raw reveal offset for the current page.
 * @param {any} c
 * @param {any} snap
 * @param {any} page
 * @param {any[]} items
 * @returns {boolean}
 */
function advancePack1Reveal(c, snap, page, items) {
  const screen = c.state.screen;
  // HF_GetNextLen 0x472c0 skips spaces/escapes, then consumes one
  // printable character; HF_GetNextWord 0x47178 scans through its first
  // delimiter. Track source UTF-16 offsets (token.rawIndex), NOT
  // native byte counts: one recovered Korean character is one step in
  // either representation, while its encoded byte width differs.
  // Scan the served (laid-out) string cached by pagesForDialogue, not the
  // shipped rawText: corrected offsets into the served string stop one
  // glyph short (or one long) when scanned against the shipped string.
  const raw = screen.pagesCache.revealRaw ?? snap.dialogue.rawText;
  const start = screen.pagesCache.nativeRawOffset;
  const mode = resolveTextRevealMode(c);
  const scan = scanRevealAdvance(raw, start, page, mode);
  let next = scan.next;
  // Approved ROP1-B157 (S09-V01): the APK's HF_GetNextWord 0x472a8 returns end+1-start when its scan runs off the text, which EventMgr_setCurLineLength 0x37344..0x3734c clamps to _talkPageTotalLength; the port stops the word reveal exactly at page.rawEnd.
  // Approved ROP1-B298 (S01-R27-02): the APK counts trailing escapes/spaces into the page total (HF_GetByteLenPrintable 0x4732c) so its last-glyph tick needs one more empty tick and the arrow waits; the port completes the page on the last-glyph tick instead.
  if (scan.offEnd) {
    if (lanePatchEnabled(c, 'ROP1-B157')) {
      next = Math.min(page.rawEnd, next);
      laneFirePatch(c, 'ROP1-B157', 'app.tickDialogueReveal.wordScanEnd', {
        start,
        rawEnd: page.rawEnd,
      });
    } else {
      // Native (end+1)-start length, clamped to _talkPageTotalLength by
      // EventMgr_setCurLineLength 0x37344..0x3734c.
      next = Math.min(page.rawEnd, next + 1);
    }
  }
  if (lanePatchEnabled(c, 'ROP1-B298')) {
    const tail = trailingRevealEnd(raw, next, page.rawEnd);
    if (tail > next && tail >= page.rawEnd) {
      next = page.rawEnd;
      laneFirePatch(c, 'ROP1-B298', 'app.tickDialogueReveal.trailingAdvance', {
        start,
        next,
        rawEnd: page.rawEnd,
      });
    }
  }
  screen.pagesCache.nativeRawOffset = next;
  screen.revealShown = items.filter((item) => item.rawIndex + (item.char?.length ?? 1) <= next).length;
  return next !== start;
}

/**
 * Pack-1 branch of the typewriter owner.
 * @param {any} c
 * @param {any} snap
 * @param {{ page: any, pages: any[], items: any[], birthPage: boolean, ordinaryProceed: any }} reveal
 * @returns {boolean}
 */
function pack1RevealTick(c, snap, reveal) {
  const { page, pages, items, birthPage, ordinaryProceed } = reveal;
  const owners = confirmRevealOwners(c, snap, ordinaryProceed);
  // tickTextBox's zero-total branch initializes the first printable
  // prefix but does NOT clear _proceedTalk (0x37458). A confirm on the
  // blank birth frame therefore completes the page on the SECOND tick.
  if (owners.active && !birthPage && page.rawEnd > page.rawStart) {
    return serviceConfirmReveal(c, page, pages, items, owners);
  }
  return advancePack1Reveal(c, snap, page, items);
}

/** Service only the textbox that already owned the start of this tick.
 * EventMgr_tickEvent calls tickMovie at 0x3957c before running new opcodes
 * at 0x3960c; a textbox created by those opcodes first paints with no glyphs.
 * Compare the VM's textbox object, not its text key: consecutive commands
 * may create a fresh textbox with exactly the same map/text/face values.
 * @param {any} c
 * @param {any} snap
 * @param {any} dialogueAtTickStart
 * @param {any} [ordinaryProceed]
 * @returns {boolean}
 */
function tickDialogueRevealFor(c, snap, dialogueAtTickStart, ordinaryProceed = null) {
  if (!snap.dialogue || snap.skipping) return false;
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  if (!layout) return false;
  const session = c.state.session.session;
  const screen = c.state.screen;
  const newTextbox = session.dialogue !== dialogueAtTickStart;
  if (newTextbox) screen.pagesCache = { key: null, pages: [] };
  const pages = pagesForDialogueFor(c, snap, layout);
  if (newTextbox) return false;
  if (screen.pagesCache.nativeTextboxRetired === true) return false;
  const birthPage = screen.pagesCache.nativePagePending === true;
  screen.pagesCache.nativePagePending = false;
  const page = pages[Math.min(screen.pageIndex, pages.length - 1)];
  const items = flatPageItems(page);
  if (session.gamePack?.id === 1) {
    return pack1RevealTick(c, snap, { page, pages, items, birthPage, ordinaryProceed });
  }
  if (screen.revealShown >= items.length) return false;
  screen.revealShown = advanceRevealStep(items, screen.revealShown, c);
  return true;
}

// ------------------------------ installer --------------------------------

/**
 * Install the Pack-1 dialogue/typewriter lane on `c`. Registers the six
 * stateful host seams plus the pure helpers that other lanes call through
 * `c.api` (policy-bound so an explicit `c.state.policy.value` is honored).
 * @param {any} c
 * @returns {any}
 */
export function installRop1DialogueRevealLane(c) {
  if (!c || typeof c !== 'object') return c;
  if (!c.state) c.state = createRop1HostState();
  portraitsTrackerOf(c);
  placedTrackerOf(c);
  registerRop1LaneApi(c, {
    syncPlacedBank: /** @param {any} snap */ (snap) => syncPlacedBankFor(c, snap),
    dialogueKeyOf,
    pagesForDialogue: /** @param {any} snap @param {any} layout */ (snap, layout) => pagesForDialogueFor(c, snap, layout),
    tickDialogueReveal: /** @param {any} snap @param {any} dialogueAtTickStart @param {any} [ordinaryProceed] */ (snap, dialogueAtTickStart, ordinaryProceed = null) => (
      tickDialogueRevealFor(c, snap, dialogueAtTickStart, ordinaryProceed)
    ),
    laidOutPageText,
    bgRecordName,
    keywordSubject,
    advanceRevealOnce,
    advanceRevealWord,
    advanceRevealStep: /** @param {any} items @param {any} revealed */ (items, revealed) => advanceRevealStep(items, revealed, c),
    flatPageItems,
    slicePageForReveal: /** @param {any} page @param {any} revealed @param {any} [layout] */ (page, revealed, layout = null) => (
      slicePageForReveal(page, revealed, layout, c)
    ),
    showOriginFor,
    createPaintOwner,
    createPortraitTracker,
    normalizePlacedFrame,
    createPlacedSpriteTracker,
    mapSpriteDraws: /** @param {any} layout @param {any} skipped @param {any} tracker @param {any} advanceLog @param {any} clipContext */ (layout, skipped, tracker = null, advanceLog = null, clipContext = null) => (
      mapSpriteDraws(layout, skipped, tracker, advanceLog, c, clipContext)
    ),
    endingStatusText,
    placedDrawsForScene: /** @param {any} skipMap @param {any} sceneLayout @param {any} skipped @param {any} tracker @param {any} clipContext */ (skipMap, sceneLayout, skipped, tracker, clipContext = null) => (
      placedDrawsForScene(skipMap, sceneLayout, skipped, tracker, c, clipContext)
    ),
  });
  return c;
}
