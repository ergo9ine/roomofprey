// @ts-check
/** Native opening-scene composition model (pure; no DOM, no canvas).
 *
 * Evidence: `.analysis/opencode/review-notes.md` (last sections) plus the
 * live `OpeningSession` view (`src/platform/classic/opening.js`, `.analysis/opencode/opening-api.md`).
 *
 * This module owns ONLY geometry and layout math:
 * - state-effect overlay: stored alpha is the INVERSE of visible opacity
 *   (visible = 255 - stored); alpha < 0 or >= 255 disables the overlay
 *   (EventMgr_drawAlpha 0x35844), and the fill uses the stored RGB
 *   (EventMgr_setColor 0x35594).
 * - native EventMgr_Render order: clear -> map (skipped for textbox
 *   mode 2) -> alpha overlay -> effect sprite -> effect image ->
 *   face + text frame + text -> selection/popup -> map title.
 * - effect-image placement per display mode (EventMgr_drawEffImage):
 *   mode <= 0 at (showX, showY) anchor 9; mode 1 at
 *   (showX + showW - imageW, showY) anchor 9; mode 2 at (0, faceY + 75)
 *   anchor 0x0c; mode 3 at (240 - imageW, faceY + 75) anchor 0x0c;
 *   mode 4 at screen center (120, 200) anchor 0x12.
 *   faceY = screenH - (screenH > 280 ? 99 : 75); showX/showY/showW are the
 *   viewport origin/centering (NOT camera-subtracted world origin).
 * - standard textbox (op 37, mode 0): frame (1, 328, 238, 57), black fill
 *   at 150/255, border #aaa, text at (11, 337), wrap width 218, max 3
 *   lines, line height 15.
 * - centered textbox (op 34, mode 2): no map, no frame, no name; center
 *   x 120, y 190 with no active effect sprite else 228 (base 181/219
 *   plus the 9px text margin).
 * - fullscreen textbox (op 39, mode 1): frame (1, 2), height 385
 *   (400 - 15), max lines floor(385 / 17), text margins 10 (x) / 9 (y).
 * - portraits (op 35 face): direction 1, x 0 (left) or 240 - imageW
 *   (right), y 301, id 0 hidden. Face assets s/RCC{id} / s/RMC{id}.
 * - speaker names from the verified RDI4 profile table (11 rows); profile
 *   255 suppresses the name; otherwise index id % 100, id <= 99 left,
 *   id > 99 right. Labels are never invented.
 *
 * Text LAYOUT (line breaking, pagination, colors, icons) is owned by
 * `src/platform/classic/text.js` (live font-api.md) over the recovered bitmap font
 * (`src/platform/classic/font.js`); this module never tokenizes, measures, or draws
 * glyphs. Icon advances come from exact `c/RPT1` child widths
 * (`exactIconAdvances`), never a guessed constant.
 */

import { centerLineOffset } from './text.js';

export const LOGICAL_WIDTH = 240;
export const LOGICAL_HEIGHT = 400;

/** Default game-tick cadence: floor(1000 / 18fps) = 55ms (option index 3). */
export const GAME_TICK_MS = 55;

/** Native render order (EventMgr_Render 0x39688). */
export const RENDER_ORDER = Object.freeze([
  'clear',
  'map',
  'alpha',
  'effectSprite',
  'effectImage',
  'face',
  'textFrame',
  'text',
  'popup',
]);

/** Verified RDI4 profile names (11 rows; index 10 is literally `???`). */
export const PROFILE_NAMES = Object.freeze([
  '류태현', '김주환', '임선호', '박다희', '정은영',
  '여승아', '윤지애', '허강민', '하무열', '류태현', '???',
]);

/**
 * Speaker display for a session profile id. Null = name suppressed (255).
 * @param {any} profileId
 */
export function speakerInfo(profileId) {
  if (profileId === null || profileId === undefined) return null;
  if (profileId === 255) return null;
  const index = profileId % 100;
  return { name: PROFILE_NAMES[index], side: profileId <= 99 ? 'left' : 'right', index };
}

/** Face baseline: screenH - (screenH > 280 ? 99 : 75). */
export function faceY(screenH = LOGICAL_HEIGHT) {
  return screenH - (screenH > 280 ? 99 : 75);
}

/**
 * State-effect overlay for a session snapshot. Stored alpha is inverse
 * visible opacity (visible = 255 - stored); alpha < 0 disables it, and so
 * does alpha >= 255 (EventMgr_drawAlpha 0x35844 `cmp r2,#0xff; bhi skip`:
 * the fill runs only below full stored alpha). Color is the stored native
 * RGB (EventMgr_setColor 0x35594; black default, white for op-47 kinds 2/3,
 * op-44 RGB), emitted as a canvas-ready rgb() string.
  * @param {any} snap
 */
export function overlayForSnapshot(snap, { nativeRgb565 = false } = {}) {
  const alpha = snap?.alpha;
  if (!Number.isInteger(alpha) || alpha < 0 || alpha >= 255) return null;
  const sc = snap?.screenColor ?? null;
  const channels = sc !== null && typeof sc === 'object'
    && Number.isFinite(sc.r) && Number.isFinite(sc.g) && Number.isFinite(sc.b)
    ? [sc.r | 0, sc.g | 0, sc.b | 0] : [0, 0, 0];
  const color = `rgb(${channels.join(',')})`;
  return { color, opacity: (255 - alpha) / 255, storedAlpha: alpha,
    ...(nativeRgb565 ? { nativeRgb565: channels } : {}) };
}

/**
 * Effect-image anchor-point placement (native coordinates; the renderer
 * applies the anchor). `show` = { x, y, w } viewport origin/centering.
  * @param {any} mode
  * @param {any} imageW
  * @param {any} imageH
  * @param {any} show
 */
export function effectImagePlacement(mode, imageW, imageH, show, screenW = LOGICAL_WIDTH, screenH = LOGICAL_HEIGHT) {
  if (!Number.isInteger(imageW) || !Number.isInteger(imageH)) {
    throw new TypeError('scene: effect image dimensions must be integers');
  }
  const bottom = faceY(screenH) + 75;
  if (mode <= 0) return { x: show.x, y: show.y, anchor: 9 };
  if (mode === 1) return { x: show.x + show.w - imageW, y: show.y, anchor: 9 };
  if (mode === 2) return { x: 0, y: bottom, anchor: 0x0c };
  if (mode === 3) return { x: screenW - imageW, y: bottom, anchor: 0x0c };
  return { x: 120, y: 200, anchor: 0x12 };
}

/** Standard op-37 textbox geometry — PACK 1 words (RoP1 RFTE box).
 *  NOT the RoP2 textbox: the pack-2 box is the DSC sheet (text.js
 *  ROP2_TEXTBOX_SHEET, full-width bands + 0x292929 body to the bottom at
 *  the +0xbe alpha, text (10, lcdH-65), pitch 16) — the RoP1
 *  (1,328,238,57)/11,337/15 reproduction here was F5 of
 *  sweep-dialogue-select; boot.js no longer imports these. */
export const STANDARD_FRAME = Object.freeze({ x: 1, y: 328, w: 238, h: 57 });
export const STANDARD_TEXT = Object.freeze({
  x: 11, y: 337, wrapWidth: 218, maxLines: 3, lineHeight: 15,
  fill: 'rgba(0,0,0,150/255)', border: '#aaa',
});
export const STANDARD_FILL_ALPHA = 150 / 255;
export const STANDARD_BORDER = '#aaa';

/** Fullscreen op-39 textbox geometry: frame (1,2) height 385
 *  (400 - 15), 15px rows, page cap floor(385/17) = 22 printable lines
 *  (text-api MODE1_*). */
export const FULLSCREEN_FRAME = Object.freeze({ x: 1, y: 2, h: LOGICAL_HEIGHT - 15 });
export const FULLSCREEN_TEXT = Object.freeze({
  marginX: 10, marginY: 9, lineHeight: 15,
  maxLines: Math.trunc((LOGICAL_HEIGHT - 15) / 17),
});

/** Centered op-34 text geometry: width 218, max 2 lines (text-api MODE2_*). */
export const CENTERED_TEXT = Object.freeze({
  centerX: 120, margin: 9, baseYPlain: 181, baseYEffect: 219,
  width: 218, maxLines: 2, lineHeight: 15,
});

/** Borderless op-38 caption geometry (EventMgr_setTextScript 0x37740..0x37768,
 *  EventMgr_drawText 0x37240..0x3726c, EventMgr_drawTextFrame 0x36f84..0x36fbc):
 *  wrap width 218, 15px rows, white, right edge at min(240, showX+showW)-10,
 *  y = showY+showH-15*lineCount-15 plus the 9px text margin. Native lays the
 *  whole text on one page (maxLinePage = total lines); the port opens a wide
 *  page cap (corpus captions are a handful of lines) so short captions never
 *  split. rightEdge/origin.y are finalized per build in app.js, where the
 *  live camera geometry and the laid-out line count are known. */
export const CAPTION_TEXT = Object.freeze({
  width: 218, maxLines: 64, lineHeight: 15, margin: 9, edgeMargin: 10,
});

/** Exact native namebox (EventMgr_drawTextFrame 0x36ecc..36f10 region).
 *  White rect alpha 180/255 with black name text; slant strips fill the
 *  frame corner. Left box (1,313,43,15) text at (6,315); right box
 *  (196,313,43,15) text at (201,315). */
export const NAMEBOX_FILL_ALPHA = 180 / 255;
export const NAMEBOX_LEFT = Object.freeze({ x: 1, y: 313, w: 43, h: 15 });
export const NAMEBOX_RIGHT = Object.freeze({ x: 196, y: 313, w: 43, h: 15 });
export const NAME_TEXT_LEFT = Object.freeze({ x: 6, y: 315 });
export const NAME_TEXT_RIGHT = Object.freeze({ x: 201, y: 315 });
export const NAMEBOX_SLANT_LEFT = Object.freeze([
  { x: 44, y: 314, w: 2, h: 14 },
  { x: 46, y: 315, w: 1, h: 13 },
  { x: 47, y: 316, w: 1, h: 12 },
  { x: 48, y: 318, w: 1, h: 10 },
]);
export const NAMEBOX_SLANT_RIGHT = Object.freeze([
  { x: 194, y: 314, w: 2, h: 14 },
  { x: 193, y: 315, w: 1, h: 13 },
  { x: 192, y: 316, w: 1, h: 12 },
  { x: 191, y: 318, w: 1, h: 10 },
]);

/** Keyword-acquisition popup subjects (verified native i/RDI6_touch,t/RTGM).
 *  Original popup skin/rect is unknown: the renderer draws a plain readable
 *  black/gray notice (NOT pixel-identical to native) with heading
 *  '키워드 입수' plus the subject below. Never invent story text. */
export const POPUP_HEADING = '키워드 입수';
export const KEYWORD_SUBJECTS = Object.freeze({
  0: '의문의 초대',
  1: '각자의 사연',
  2: '키워드 파일',
  79: '퀵세이브',
});
export const POPUP_BOX = Object.freeze({ w: 160, h: 44, y: 140 });

/** Resolve a keyword popup notice. Unknown ids yield an explicit readable
  * @param {any} keywordId
  * @param {any} heading
  * @param {any} subject
 */
export function popupNotice(keywordId, heading, subject) {
  const head = typeof heading === 'string' && heading.length > 0 ? heading : POPUP_HEADING;
  const known = Object.hasOwn(KEYWORD_SUBJECTS, keywordId) ? (/** @type {any} */ (KEYWORD_SUBJECTS))[keywordId] : null;
  const sub = typeof subject === 'string' && subject.length > 0
    ? subject
    : (known ?? `알 수 없는 키워드 ${String(keywordId)}`);
  return { heading: head, subject: sub, known: known !== null };
}

/**
 * Portrait placement: { x, y } anchor-point (top-left), or hidden for id 0.
 * @param {any} side
 * @param {any} imageW
 */
export function portraitPlacement(side, imageW, screenH = LOGICAL_HEIGHT) {
  return { x: side === 'right' ? LOGICAL_WIDTH - imageW : 0, y: faceY(screenH) };
}

/**
 * Dialogue layout descriptor for a session snapshot, or null when no
 * dialogue waits. `hasEffectSprite` selects the centered base Y.
 * Standard names carry the exact native namebox (white 180/255 rect +
 * slant strips, black text); mode 1/2 and profile 255 suppress the name.
  * @param {any} snap
  * @param {any} hasEffectSprite
 */
export function dialogueLayout(snap, hasEffectSprite) {
  const dialogue = snap?.dialogue;
  if (!dialogue) return null;
  const speaker = speakerInfo(dialogue.profileId);
  if (dialogue.mode === 3) {
    // Genuine op-38 caption: borderless, right-aligned white text just above
    // the bottom of the map viewport, all lines on one page (native
    // EventMgr_setTextScript 0x37740..0x37768 sets maxLinePage = total lines;
    // EventMgr_drawTextFrame 0x36f84..0x36fbc right-aligns each line via
    // HF_DrawTextAnchorH3 align 2 at min(240, showX+showW)-10). The host
    // finalizes rightEdge/origin.y per build (camera + line count).
    return {
      kind: 'caption', skipMap: false, frame: null, name: null,
      origin: { x: 0, y: 0 }, align: 'right',
      wrapWidth: CAPTION_TEXT.width, maxLines: CAPTION_TEXT.maxLines, lineHeight: CAPTION_TEXT.lineHeight,
      rightEdge: null,
    };
  }
  if (dialogue.mode === 2 || (dialogue.mode === null && !dialogue.face)) {
    // Genuine op-34 centered text (op-35 portraits carry a face object).
    // Native centered box: wrap width 218, max 2 lines (text-api MODE2_*),
    // opened at x 11 so the 218 box centers on screen x 120 (11 + 218/2).
    // Centering itself stays `centerLineOffset` floor((box-advance)/2):
    // native HF_GetWidth2 accumulates from 1, which cancels the rounding.
    const y = (hasEffectSprite ? CENTERED_TEXT.baseYEffect : CENTERED_TEXT.baseYPlain) + CENTERED_TEXT.margin;
    return {
      kind: 'centered', skipMap: true, frame: null, name: null,
      origin: { x: 11, y }, align: 'center',
      wrapWidth: CENTERED_TEXT.width, maxLines: CENTERED_TEXT.maxLines, lineHeight: CENTERED_TEXT.lineHeight,
    };
  }
  if (dialogue.mode === 1) {
    return {
      kind: 'fullscreen', skipMap: false,
      frame: { ...FULLSCREEN_FRAME },
      name: null,
      origin: {
        x: FULLSCREEN_FRAME.x + FULLSCREEN_TEXT.marginX,
        y: FULLSCREEN_FRAME.y + FULLSCREEN_TEXT.marginY,
      },
      align: 'left',
      wrapWidth: LOGICAL_WIDTH - FULLSCREEN_FRAME.x * 2 - FULLSCREEN_TEXT.marginX * 2,
      maxLines: FULLSCREEN_TEXT.maxLines, lineHeight: FULLSCREEN_TEXT.lineHeight,
    };
  }
  const name = speaker === null ? null : {
    text: speaker.name,
    side: speaker.side,
    // Exact native namebox (EventMgr_drawTextFrame): white 180/255 rect
    // with black text; slant strips fill the frame corner. Render the
    // box (and slants) before the name text.
    ...(speaker.side === 'right'
      ? {
        x: NAME_TEXT_RIGHT.x, y: NAME_TEXT_RIGHT.y, align: 'left', color: '#000',
        box: { ...NAMEBOX_RIGHT }, slants: NAMEBOX_SLANT_RIGHT.map((s) => ({ ...s })),
      }
      : {
        x: NAME_TEXT_LEFT.x, y: NAME_TEXT_LEFT.y, align: 'left', color: '#000',
        box: { ...NAMEBOX_LEFT }, slants: NAMEBOX_SLANT_LEFT.map((s) => ({ ...s })),
      }),
  };
  return {
    kind: 'standard', skipMap: false,
    frame: { ...STANDARD_FRAME },
    name,
    origin: { x: STANDARD_TEXT.x, y: STANDARD_TEXT.y },
    align: 'left',
    wrapWidth: STANDARD_TEXT.wrapWidth,
    maxLines: STANDARD_TEXT.maxLines, lineHeight: STANDARD_TEXT.lineHeight,
  };
}

/**
 * Exact icon advances from the nine `c/RPT1` child widths (frames 0..8
 * for native `a..i`). Validates; never guesses. (Colors/markers/layout
 * live in text.js; this is only the manifest-derived metric.)
  * @param {any} widths
 */
export function exactIconAdvances(widths) {
  if (!Array.isArray(widths) || widths.length !== 9) {
    throw new TypeError('scene: icon widths need exactly 9 c/RPT1 child widths');
  }
  return Object.freeze(widths.map((w, i) => {
    if (!Number.isInteger(w) || w < 0) throw new RangeError(`scene: icon width ${i} invalid`);
    return w;
  }));
}

/**
 * Center a left-laid-out text.js page inside `boxWidth` for the native
 * mode-2 box. This keeps the owner's `centerLineOffset`
 * (floor((boxWidth - advance) / 2), matching native HF_GetWidth2 whose
 * width accumulator starts at 1) and shifts both `x` and `drawX` pens;
 * the caller adds `dialogueLayout` origin.x (11) to reach screen pixels.
 * The adapter is retained so scene-side centering stays native-exact
 * without changing the text owner's scope.
  * @param {any} page
  * @param {any} boxWidth
 */
export function centerLaidOutPage(page, boxWidth) {
  if (!page || !Array.isArray(page.lines)) throw new TypeError('scene: laid-out page required');
  if (!Number.isInteger(boxWidth) || boxWidth < 1) throw new RangeError('scene: boxWidth must be >= 1');
  const lines = page.lines.map((/** @type {any} */ line) => {
    const off = centerLineOffset(line.width, boxWidth);
    if (off === 0) return line;
    return {
      ...line,
      items: line.items.map((/** @type {any} */ it) => ({ ...it, x: it.x + off, drawX: (it.drawX ?? it.x) + off })),
    };
  });
  return { ...page, lines };
}

/**
 * Draw-advance sum of laid-out items (HF_GetWidth2 0x470d8 domain: the sum
 * of per-glyph advances; the native +1 accumulator lives at the call site).
  * @param {any} items
 */
export function revealedAdvances(items) {
  if (!Array.isArray(items)) throw new TypeError('scene: laid-out items required');
  let sum = 0;
  for (const it of items) sum += Number.isFinite(it?.advance) ? it.advance : 0;
  return sum;
}

/**
 * Re-center one REVEALED page inside `boxWidth` (native mode-2 typewriter,
 * HF_DrawTextAnchorH3 0x47b1c align-1 path 0x47f10..0x47f2c): each line is
 * centered on HF_GetWidth2 of its revealed prefix (x = base - (w>>1)), so
 * the text grows outward from the center while typing. The offset uses the
 * same centerLineOffset rule as the full-line adapter, evaluated on the
 * revealed advances: for a fully revealed line this equals
 * centerLaidOutPage exactly (the (box-Σ)>>1 rounding matches native
 * 120-((1+Σ)>>1) for every Σ). Returns a new page; never mutates the input.
  * @param {any} page
  * @param {any} boxWidth
 */
export function centerRevealedPage(page, boxWidth) {
  if (!page || !Array.isArray(page.lines)) throw new TypeError('scene: laid-out page required');
  if (!Number.isInteger(boxWidth) || boxWidth < 1) throw new RangeError('scene: boxWidth must be >= 1');
  const lines = page.lines.map((/** @type {any} */ line) => {
    const off = centerLineOffset(revealedAdvances(line.items), boxWidth);
    if (off === 0) return line;
    return {
      ...line,
      items: line.items.map((/** @type {any} */ it) => ({ ...it, x: it.x + off, drawX: (it.drawX ?? it.x) + off })),
    };
  });
  return { ...page, lines };
}

/**
 * Right-align one REVEALED page at `rightEdge` (native mode-3 caption,
 * EventMgr_drawTextFrame 0x36f84..0x36fbc via HF_DrawTextAnchorH3 align 2:
 * x = rightEdge - nativeLineWidth, where HF_GetWidth2 0x470f4 measures
 * 1+Σadvances for a nonempty line). Typewriter reveal keeps working: the
 * edge-anchored prefix grows leftward while typing. Returns a new page;
 * never mutates the input.
  * @param {any} page
  * @param {any} rightEdge
 */
export function rightAlignRevealedPage(page, rightEdge) {
  if (!page || !Array.isArray(page.lines)) throw new TypeError('scene: laid-out page required');
  if (!Number.isFinite(rightEdge)) throw new TypeError('scene: rightEdge must be finite');
  const lines = page.lines.map((/** @type {any} */ line) => {
    const sum = revealedAdvances(line.items);
    const nativeWidth = line.items.length === 0 ? 0 : sum + 1;
    const shift = rightEdge - nativeWidth;
    if (shift === 0) return line;
    return {
      ...line,
      items: line.items.map((/** @type {any} */ it) => ({ ...it, x: it.x + shift, drawX: (it.drawX ?? it.x) + shift })),
    };
  });
  return { ...page, lines };
}

/**
 * Request-generation gate: guards EVERY post-await app-state commit so a
 * stale render/enter can never overwrite newer title/game state (reviewer
 * defect: stale `render` returning null wiped live geometry; stale
 * `enterMap` overwrote title/game status).
 */
export function createGate() {
  let generation = 0;
  return {
    /** Cancel all in-flight work; returns the fresh token. */
    issue() { generation += 1; return generation; },
    /**
     * True only for the newest token (and never for non-issued tokens).
     * @param {any} token
     */
    isCurrent(token) { return Number.isInteger(token) && token === generation && token > 0; },
    current() { return generation; },
  };
}

/**
 * Audio-track key for a session snapshot: `bgm:<id>` when enabled,
 * `'stop'` on enabled 0, null when no BGM state. Lets the host avoid
 * restarting the same track on every click.
  * @param {any} snap
 */
export function bgmKeyForSnapshot(snap) {
  const bgm = snap?.bgm;
  if (!bgm) return null;
  return bgm.enabled === 0 || bgm.stopped ? 'stop' : `bgm:${bgm.id}`;
}
