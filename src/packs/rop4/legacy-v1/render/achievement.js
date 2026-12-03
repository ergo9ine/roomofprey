/** RoP4 (game pack 4) ACHIEVEMENT BAR renderer — pure arithmetic, segmented tiling, fail-closed.
 *
 *  Native implementation references:
 *  - Mission: `Mission::CM_DrawAchievement @0x5265c` (wrapper @0x52b20, BL @0x52b5c)
 *    Reads state cell `+0x92` (ldrsb r3, [r0, #0x92] @0x52660).
 *    Scales scalar (0..24) to percentage p (0..100) via magic-divide by 24:
 *      mul r2, r3, 100
 *      smull r0, r3, r2, 0x2aaaaaab
 *      rsb r2, r2, r3, asr #2
 *    Scales p to 0..216 px budget via magic-divide by 100:
 *      mul r3, r2, 216
 *      smull ip, fp, r3, 0x51eb851f
 *      rsb fp, r2, fp, asr #5
 *  - Keyword: `Keyword::KW_DrawAchievement @0xa6348` (wrapper @0xa6b24, BL @0xa6b68)
 *    Reads known / total (200), scales to percentage, then applies identical
 *    magic-divide by 100 (`0x51eb851f`) to obtain 0..216 px budget.
 *  - ColEnd (Gallery): `ColEnd::CE_DrawAchievement @0xd3600` (wrapper @0xd3bac, BL @0xd3be8)
 *    Reads unlocked / total (40), scales to percentage, then applies identical
 *    magic-divide by 100 (`0x51eb851f`) to obtain 0..216 px budget.
 *
 *  Tiling and Blit Geometry:
 *  - Anchor: component 8 position (X, Y) via `BaseFrame::UI_GetComponentPositionX/Y @0x49274/@0x49238`.
 *  - Base Blit X: `compX + 0xa` (10 px offset, mov r6, #0xa @0x52700 / @0xa63fc / @0xd36b0).
 *  - Blit Y: `compY + 0x1f` (31 px offset, add r3, r3, #0x1f @0x52750 / @0xa644c / @0xd3700).
 *  - Head cap `df2185_0` (1x12): segment 0 (`cmp r3,#0 / bne` @0x52778 -> image `[+0x84]` @0x5278c; ColEnd `[+0x8c]`
 *    @0xd3738, Keyword `[+0xb4]` @0xa6488) — a budget of 1 is the head alone (Unicorn-pinned).
 *  - Fill strip `df2186_0` (1x12 raw-single): tiled 1 px per segment (add r6, r6, #1 @0x5276c)
 *    for segment index i = 0 .. budget - 2.
 *  - Tail cap `df2187_0` (1x12 raw-single): blitted at i = budget - 1 (cmp r5, sb @0x52714 / @0xa6410 / @0xd36c0).
 *  - If budget == 0: no fill segments and no tail cap are drawn.
 *
 *  State Source & Fail-Closed:
 *  - Keyword: `buildKeywordFrame` in `src/render/rop4/notebook.js` models `summary.known` / 200
 *    and WIRES the bar (planAchievementBarForFrame, per frame after chrome before cells — the
 *    native wrapper BL @0xa6b68 site). The native per-tab cells [frame,#0xaa]/[frame,#0xa8]
 *    (writers @0xa5990/@0xa59b0 and @0xa4644 over [gd+0x1938+2i]) fold to the port's modelled
 *    full-domain known/200 count (the @0x906cc full-range reading arm); per-tab membership is
 *    NOT modelled and never guessed.
 *  - ColEnd: `buildRoP4CollectionModel` in `src/render/rop4/collection.js` models the
 *    `CE_GetAttainmentCnt @0xd31bc` outputs per tab (tabs[i].unlocked / tabs[i].total, the
 *    exact [+0x88]/[+0x9a] cells the bar reads) and WIRES the bar per tab + whole view (the
 *    native wrapper BL @0xd3be8 site).
 *  - Mission: unmodelled in port (cell +0x92 has no JS model — the ctor @0x53288 only zeroes
 *    it @0x532d0, no open-count computation exists under `src/render/rop4/`) -> FAILS CLOSED
 *    by name at resolveAchievementFrameState; no frame calls the renderer for it.
 *
 *  Anchor (CONSTANT-RAM, never baked): the bar hangs off component INDEX 8 (`04_c_box`) of the
 *  frame's UI scene (keyword 7_COLLEC_KEY / colend 8_COLLEC_END / mission 9_COLLEC_MISS) at
 *  (baseX + wPct*scaleW/100, baseY + hPct*scaleH/100) — the `UI_GetComponentPositionX/Y`
 *  r2!=0 arms @0xd0498/@0xd052c (the draws call with r1=#8, r2=#1). The blob cells are
 *  cited by record + byte offset below; achievementBarAnchor() derives the position from them
 *  at the committed screen scale (controls.js SCREEN_ROP4), exactly like the controls.js rects.
 */

import { expandStagedChild } from '../../render/images.js';
import { countRop4PaintedPixels } from '../../render/layout-helpers.js';
import { SCREEN_ROP4, UISCENE_BLOB_ROP4 } from '../../render/controls.js';

export const ACHIEVEMENT_BAR_BASE_OFFSET_X = 10;
export const ACHIEVEMENT_BAR_BASE_OFFSET_Y = 31;
export const ACHIEVEMENT_BAR_MAX_BUDGET = 216;
export const ACHIEVEMENT_BAR_HEIGHT = 12;

export const ACHIEVEMENT_BAR_FILL_ASSET = 'df2186_0';
export const ACHIEVEMENT_BAR_TAIL_ASSET = 'df2187_0';
export const ACHIEVEMENT_BAR_TRACK_ASSET = 'df2185_0';
/** The first segment of the three frame bars (`cmp r3,#0 / bne` -> image `[+0x8c|+0x84|+0xb4]` at i == 0): the head cap. */
export const ACHIEVEMENT_BAR_HEAD_ASSET = ACHIEVEMENT_BAR_TRACK_ASSET;

/** Component INDEX the achievement bar anchors on in every one of the three frames
 *  (`mov r1,#8 @0x52724/@0x5277c/@0x52794/@0x527c8/@0x527dc/@0xa6420/@0xa6478/...`). */
export const ACHIEVEMENT_BAR_ANCHOR_COMP = 8;

/**
 * The `04_c_box` blob cells (component index 8 of the three COLLEC_* UI scenes) the bar
 * anchors on — CONSTANT-RAM values read out of record df1882_0 (UI-scene blob,
 * `UIData::load @0xcee3c`, identity pinned in controls.js UISCENE_BLOB_ROP4), each cited by
 * its byte offset inside the record payload. Positions are DERIVED from these cells at the
 * committed screen scale (never a baked pair), mirroring the controls.js rect convention.
 * `stateCells 0`: the box ships no state frames (the 5.3 rule), so it draws nothing itself —
 * it exists to host this anchor; the achievement blit is its only painter.
 */
export const ACHIEVEMENT_BAR_ANCHOR_ROP4 = Object.freeze({
  comp: ACHIEVEMENT_BAR_ANCHOR_COMP,
  label: '04_c_box',
  wireArt: 36,
  stateCells: 0,
  record: UISCENE_BLOB_ROP4.record,
  recordIndex: UISCENE_BLOB_ROP4.recordIndex,
  recordSha256: UISCENE_BLOB_ROP4.recordSha256,
  posGetters: Object.freeze({ x: 0xd0460, y: 0xd04f4, veneerX: 0x49274, veneerY: 0x49238 }),
  frames: Object.freeze({
    keyword: Object.freeze({
      scene: 7, uiScene: '7_COLLEC_KEY', at: 5836,
      baseX: -94, baseY: -78, wPct: 50, hPct: 50,
      wrapperState: 1, wrapperBl: 0xa6b68,
    }),
    colend: Object.freeze({
      scene: 8, uiScene: '8_COLLEC_END', at: 6770,
      baseX: -94, baseY: -78, wPct: 50, hPct: 50,
      wrapperState: 2, wrapperBl: 0xd3be8,
    }),
    mission: Object.freeze({
      scene: 9, uiScene: '9_COLLEC_MISS', at: 7705,
      baseX: -94, baseY: -78, wPct: 50, hPct: 50,
      wrapperState: 3, wrapperBl: 0x52b5c,
    }),
  }),
});

/** Frame-name -> anchor cell (same aliasing as resolveAchievementFrameState). */
function achievementAnchorCell(frameName) {
  const norm = String(frameName).trim().toLowerCase();
  if (norm === 'keyword' || norm === 'kw') return ACHIEVEMENT_BAR_ANCHOR_ROP4.frames.keyword;
  if (norm === 'colend' || norm === 'collection' || norm === 'gallery' || norm === 'ce') {
    return ACHIEVEMENT_BAR_ANCHOR_ROP4.frames.colend;
  }
  if (norm === 'mission' || norm === 'cm' || norm.includes('mission')) {
    return ACHIEVEMENT_BAR_ANCHOR_ROP4.frames.mission;
  }
  throw new Error(`rop4 achievement: unrecognised frame '${frameName}' (fail closed)`);
}

/**
 * Derive the frame's component-8 anchor position from its blob cell, at the committed
 * pack scale (SCREEN_ROP4): X = baseX + wPct*W/100, Y = baseY + hPct*H/100 — the integer
 * form of the `UI_GetComponentPositionX/Y` r2!=0 arms (@0xd0498/@0xd052c). Never a baked
 * pair; unknown frames fail closed.
 */
export function achievementBarAnchor(frameName) {
  const cell = achievementAnchorCell(frameName);
  return Object.freeze({
    frame: cell === ACHIEVEMENT_BAR_ANCHOR_ROP4.frames.keyword ? 'keyword'
      : cell === ACHIEVEMENT_BAR_ANCHOR_ROP4.frames.colend ? 'colend' : 'mission',
    scene: cell.scene,
    uiScene: cell.uiScene,
    comp: ACHIEVEMENT_BAR_ANCHOR_COMP,
    baseX: cell.baseX,
    baseY: cell.baseY,
    wPct: cell.wPct,
    hPct: cell.hPct,
    blobAt: cell.at,
    x: cell.baseX + Math.trunc(cell.wPct * SCREEN_ROP4.w / 100),
    y: cell.baseY + Math.trunc(cell.hPct * SCREEN_ROP4.h / 100),
  });
}


/**
 * Scales an achievement scalar to 0..216 px budget using exact native ARM32
 * integer arithmetic (smull magic-divide by 24 and 100).
 *
 * Native proof table:
 *  percentage 0   ->   0 px
 *  percentage 50  -> 108 px
 *  percentage 100 -> 216 px
 *
 * @param {number} scalar - Achievement count or percentage (0..total or 0..100)
 * @param {number|null} [total=null] - Total count (24 for Mission, 200 for Keyword, 40 for ColEnd). If omitted/null, scalar is percentage 0..100.
 * @returns {number} Budget in pixels (0..216)
 */
export function calculateAchievementBudget(scalar, total = null) {
  if (typeof scalar !== 'number' || !Number.isInteger(scalar)) {
    throw new TypeError(`rop4 achievement: scalar must be an integer, got ${scalar}`);
  }
  let p;
  if (total === null || total === undefined) {
    if (scalar < 0 || scalar > 100) {
      throw new RangeError(`rop4 achievement: percentage scalar must be in 0..100, got ${scalar}`);
    }
    p = scalar;
  } else {
    if (typeof total !== 'number' || !Number.isInteger(total) || total <= 0) {
      throw new TypeError(`rop4 achievement: total must be a positive integer, got ${total}`);
    }
    if (scalar < 0 || scalar > total) {
      throw new RangeError(`rop4 achievement: scalar ${scalar} outside 0..${total}`);
    }
    if (total === 24) {
      // Mission::CM_DrawAchievement @0x52664-0x52684:
      // mul r2, r3, 100; smull r0, r3, r2, 0x2aaaaaab; rsb r2, r2, r3, asr #2
      const prod1 = BigInt(scalar) * 100n;
      const smull1 = prod1 * 0x2aaaaaabn;
      const hi1 = Number(BigInt.asIntN(32, smull1 >> 32n));
      p = (hi1 >> 2) - (Number(prod1) >> 31);
    } else {
      // Keyword / ColEnd integer division
      p = Math.floor((scalar * 100) / total);
    }
  }

  // Common percentage-to-budget scaling in all three draw routines (@0x52688/@0xa63d8/@0xd368c):
  // mul r3, r2, 216
  // smull ip, fp, r3, 0x51eb851f
  // rsb fp, r2, fp, asr #5
  const prod2 = BigInt(p) * 216n;
  const smull2 = prod2 * 0x51eb851fn;
  const hi2 = Number(BigInt.asIntN(32, smull2 >> 32n));
  const budget = (hi2 >> 5) - (Number(prod2) >> 31);
  return budget;
}

/**
 * Builds the layout of 1-px segmented columns for the achievement bar.
 *
 * @param {Object} options
 * @param {number} options.scalar
 * @param {number|null} [options.total=null]
 * @param {number} [options.anchorX=0]
 * @param {number} [options.anchorY=0]
 * @returns {Object} Layout descriptor with budget, coordinates, and segments
 */
export function buildAchievementBarSegments({
  scalar,
  total = null,
  anchorX = 0,
  anchorY = 0,
  head = false,
} = {}) {
  const budget = calculateAchievementBudget(scalar, total);
  const startX = anchorX + ACHIEVEMENT_BAR_BASE_OFFSET_X;
  const startY = anchorY + ACHIEVEMENT_BAR_BASE_OFFSET_Y;
  const segments = [];

  // `head` = the three frame bars (ColEnd @0xd3600, Keyword @0xa6348, Mission @0x5265c; replayed under Unicorn,
  // tests/rop4-parity-saves-achievement.test.js): segment 0 is the HEAD cap df2185_0 (`cmp r3,#0` / `bne` @0xd3724 ->
  // `ldr sl,[r4,#0x8c]` @0xd3738), segments 1..budget-2 the df2186_0 fill, the LAST (i != 0) the df2187_0 tail
  // (`cmp r5,sb` @0xd36c0 -> `[+0x94]` @0xd3774) — a budget of 1 is the head alone. Without `head` (the battle gauge
  // strip that shares this tiling) segment 0 stays a fill.
  for (let i = 0; i < budget; i += 1) {
    const isHead = head && i === 0;
    const isTail = !isHead && (i === budget - 1);
    segments.push(Object.freeze({
      index: i,
      x: startX + i,
      y: startY,
      asset: isHead ? ACHIEVEMENT_BAR_HEAD_ASSET : (isTail ? ACHIEVEMENT_BAR_TAIL_ASSET : ACHIEVEMENT_BAR_FILL_ASSET),
      isTail,
      isHead,
    }));
  }

  const headCount = head && budget > 0 ? 1 : 0;
  const tailCount = budget > 0 && !(head && budget === 1) ? 1 : 0;
  return Object.freeze({
    budget,
    anchorX,
    anchorY,
    startX,
    startY,
    width: budget,
    height: ACHIEVEMENT_BAR_HEIGHT,
    fillCount: Math.max(0, budget - headCount - tailCount),
    headCount,
    tailCount,
    segments: Object.freeze(segments),
  });
}

/**
 * Resolves achievement scalar and total for a given frame name.
 * Fails closed if the frame's state source is unmodelled (Mission).
 *
 * @param {string} frameName - 'keyword', 'colend' / 'collection', or 'mission'
 * @param {Object|number} [state={}] - Frame model or raw count
 * @returns {{ frame: string, scalar: number, total: number }}
 */
export function resolveAchievementFrameState(frameName, state = {}) {
  if (typeof frameName !== 'string') {
    throw new TypeError(`rop4 achievement: frameName must be a string, got ${frameName}`);
  }
  const norm = frameName.trim().toLowerCase();

  // Mission frame: state cell +0x92 is unmodelled in the port -> FAIL CLOSED by name
  if (norm === 'mission' || norm === 'cm' || norm.includes('mission')) {
    throw new Error('rop4 achievement: Mission frame state source (cell +0x92 @0x52660) is unmodelled in the port (fail closed)');
  }

  // Keyword frame: known keywords out of 200 (KW_DrawAchievement @0xa6348)
  if (norm === 'keyword' || norm === 'kw') {
    let scalar;
    let total = 200;
    if (state?.summary?.known !== undefined) {
      scalar = state.summary.known;
      total = state.summary.total ?? 200;
    } else if (typeof state?.known === 'number') {
      scalar = state.known;
      total = state.total ?? 200;
    } else if (typeof state === 'number') {
      scalar = state;
    } else {
      throw new Error('rop4 achievement: Keyword state missing known count');
    }
    return { frame: 'keyword', scalar, total };
  }

  // ColEnd / Collection frame: unlocked endings out of 40 (CE_DrawAchievement @0xd3600)
  if (norm === 'colend' || norm === 'collection' || norm === 'gallery' || norm === 'ce') {
    let scalar;
    let total = 40;
    if (state?.summary?.unlocked !== undefined) {
      scalar = state.summary.unlocked;
      total = state.summary.total ?? 40;
    } else if (typeof state?.unlocked === 'number') {
      scalar = state.unlocked;
      total = state.total ?? 40;
    } else if (typeof state === 'number') {
      scalar = state;
    } else {
      throw new Error('rop4 achievement: ColEnd state missing unlocked count');
    }
    return { frame: 'colend', scalar, total };
  }

  throw new Error(`rop4 achievement: unrecognised frame '${frameName}' (fail closed)`);
}

/**
 * Composites or paints an achievement bar into a target buffer or context.
 *
 * @param {Object} options
 * @param {number} options.scalar - Achievement scalar (or percentage)
 * @param {number|null} [options.total=null] - Total possible count
 * @param {number} [options.anchorX=0] - Component 8 anchor X
 * @param {number} [options.anchorY=0] - Component 8 anchor Y
 * @param {Object} [options.target=null] - Target buffer { data, width, height }
 * @param {Object} [options.ctx=null] - 2D context with putImageData/createImageData
 * @param {Uint8ClampedArray|null} [options.fillRgba=null] - 1x12 RGBA bytes for df2186_0
 * @param {Uint8ClampedArray|null} [options.tailRgba=null] - 1x12 RGBA bytes for df2187_0
 * @param {Map|Object|null} [options.pixelMap=null] - Map of asset name -> decoded image JSON
 * @returns {Object} Render receipt with coordinates, budget, segments painted, and disciplined pixel count
 */
export function renderAchievementBar({
  scalar,
  total = null,
  anchorX = 0,
  anchorY = 0,
  target = null,
  ctx = null,
  fillRgba = null,
  tailRgba = null,
  headRgba = null,
  head = false,
  pixelMap = null,
} = {}) {
  const layout = buildAchievementBarSegments({ scalar, total, anchorX, anchorY, head });

  // Resolve RGBA pixel columns if pixelMap is provided
  let fillCol = fillRgba;
  let tailCol = tailRgba;
  if (!fillCol && pixelMap) {
    const doc = pixelMap.get ? pixelMap.get(ACHIEVEMENT_BAR_FILL_ASSET) : pixelMap[ACHIEVEMENT_BAR_FILL_ASSET];
    if (doc?.children?.[0]) fillCol = expandStagedChild(doc.children[0]);
  }
  if (!tailCol && pixelMap) {
    const doc = pixelMap.get ? pixelMap.get(ACHIEVEMENT_BAR_TAIL_ASSET) : pixelMap[ACHIEVEMENT_BAR_TAIL_ASSET];
    if (doc?.children?.[0]) tailCol = expandStagedChild(doc.children[0]);
  }

  let headCol = headRgba;
  if (head && !headCol && pixelMap) {
    const doc = pixelMap.get ? pixelMap.get(ACHIEVEMENT_BAR_HEAD_ASSET) : pixelMap[ACHIEVEMENT_BAR_HEAD_ASSET];
    if (doc?.children?.[0]) headCol = expandStagedChild(doc.children[0]);
  }
  const needsFill = layout.fillCount > 0;
  const needsTail = layout.tailCount > 0;
  const needsHead = layout.headCount > 0;
  if ((needsFill && !fillCol) || (needsTail && !tailCol) || (needsHead && !headCol)) {
    throw new Error('rop4 achievement: rendering non-empty bar requires fill and tail pixel bytes (or pixelMap)');
  }
  const columnOf = (seg) => (seg.isHead ? headCol : (seg.isTail ? tailCol : fillCol));

  let disciplinedPainted = 0;

  // Composite into target buffer { data, width, height } if supplied
  if (target && target.data && target.width && target.height) {
    for (const seg of layout.segments) {
      const src = columnOf(seg);
      for (let row = 0; row < ACHIEVEMENT_BAR_HEIGHT; row += 1) {
        const destY = seg.y + row;
        const destX = seg.x;
        if (destX >= 0 && destX < target.width && destY >= 0 && destY < target.height) {
          const destIdx = (destY * target.width + destX) * 4;
          const srcIdx = row * 4;
          target.data[destIdx] = src[srcIdx];
          target.data[destIdx + 1] = src[srcIdx + 1];
          target.data[destIdx + 2] = src[srcIdx + 2];
          target.data[destIdx + 3] = src[srcIdx + 3];
          if (src[srcIdx + 3] > 127 && (src[srcIdx] + src[srcIdx + 1] + src[srcIdx + 2]) > 30) {
            disciplinedPainted += 1;
          }
        }
      }
    }
  }

  // Paint onto 2D context via putImageData if supplied
  if (ctx && typeof ctx.putImageData === 'function') {
    for (const seg of layout.segments) {
      const src = columnOf(seg);
      let imgData = null;
      if (typeof ctx.createImageData === 'function') {
        imgData = ctx.createImageData(1, ACHIEVEMENT_BAR_HEIGHT);
        imgData.data.set(src.subarray(0, 1 * ACHIEVEMENT_BAR_HEIGHT * 4));
      } else {
        imgData = { width: 1, height: ACHIEVEMENT_BAR_HEIGHT, data: src };
      }
      ctx.putImageData(imgData, seg.x, seg.y);
    }
    if (!target) {
      disciplinedPainted = layout.budget * ACHIEVEMENT_BAR_HEIGHT;
    }
  }

  return Object.freeze({
    ...layout,
    placedAt: Object.freeze({ x: layout.startX, y: layout.startY }),
    segmentsPainted: layout.segments.length,
    paintedPixels: disciplinedPainted,
  });
}

/**
 * Convenience entry point to render the achievement bar for a named frame.
 * Fails closed for Mission by name.
 */
export function renderAchievementBarForFrame(frameName, state, options = {}) {
  const { scalar, total } = resolveAchievementFrameState(frameName, state);
  // the three frame bars start with the df2185_0 head cap (see buildAchievementBarSegments `head`)
  return renderAchievementBar({ head: true, ...options, scalar, total });
}

/**
 * Per-frame BAR PLAN — the call the frame renderers make where the native wrappers BL
 * their draw routine: keyword wrapper @0xa6b24 BL @0xa6b68, ColEnd wrapper @0xd3bac BL
 * @0xd3be8 (per frame while open: after the frame chrome, before the cells). Pure data
 * (no pixel bytes): resolves the frame's own count (fail closed for Mission), derives
 * the component-8 anchor from its blob cell, and lays the 1-px segmented columns.
 *
 * @param {string} frameName - 'keyword' | 'colend'/'collection'/'gallery' | 'mission' (throws)
 * @param {Object|number} state - the frame model / counts the frame already computes
 * @returns {Object} frozen { frame, scalar, total, budget, anchor..., startX/Y, segments, drawOrder }
 */
export function planAchievementBarForFrame(frameName, state = {}) {
  const { frame, scalar, total } = resolveAchievementFrameState(frameName, state);
  const anchor = achievementBarAnchor(frame);
  const layout = buildAchievementBarSegments({
    scalar, total, anchorX: anchor.x, anchorY: anchor.y, head: true,
  });
  const cell = ACHIEVEMENT_BAR_ANCHOR_ROP4.frames[frame];
  return Object.freeze({
    ...layout,
    ...anchor,
    scalar,
    total,
    drawOrder: `after frame chrome, before cells (native wrapper BL @0x${cell.wrapperBl.toString(16)}; drawn per-frame while the frame's draw state ${cell.wrapperState} is live)`,
    headAsset: ACHIEVEMENT_BAR_HEAD_ASSET,
    fillAsset: ACHIEVEMENT_BAR_FILL_ASSET,
    tailAsset: ACHIEVEMENT_BAR_TAIL_ASSET,
  });
}
