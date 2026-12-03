/** RoP4 cursor sprite paint (D2): the DRAWN cursor, per `DrawCursor @0x5e7d8`.
 *
 *  The native draws the cursor every map frame: `Map::DrawMap @0xaa70c` ->
 *  `DrawEffect @0x5e6a0` -> `DrawCursor @0x5e7d8`, skipped when
 *  `[cursor+0x24] == 0` (`@0x5e7f4`). The frame/art select comes from the
 *  LIVE cursor state bytes `+0x14/+0x15/+0x16/+0x28` plus `disp
 *  +0xb8/+0xb9` — data-driven, and the decode found NO image-id immediate
 *  on the path, so this module NEVER bakes one: art resolves BY NAME
 *  (`cursorArtRecordName4`) against the host's staged record table, and an
 *  unstaged record fails closed — the plan paints zero pixels (canvas stays
 *  blank 0x0000, which is opaque black, never "empty") while the MODEL in
 *  `src/game/rop4/cursor4.js` keeps running (a hidden sprite still confirms
 *  at the cursor, exactly like the gated native draw).
 *
 *  Position: the cell is the committed cursor slop geometry — `X =
 *  cursorX-8` (`sub r2,r1,#8 @0x5e64c`), `Y = cursorY-12` (`@0x5e65c`),
 *  W = 18 (`mov r0,#0x12 @0x5e670`), H = 22 (`mov r0,#0x16 @0x5e678`) —
 *  placed at the display origin read LIVE (`disp = [glob+0x98]` halves via
 *  the `readRoP4DisplayLive`/`displayHalves` protocol in
 *  `./effect-sprites.js`; origin d2/d4, zero-scroll funnel precedent
 *  @0xa9f10-0xa9f24). Delta is 1:1 with no scale, so cursor world px land
 *  at display px; no dimension literal lives in this module.
 *
 *  No game-layer import (the scene.js precedent), no DOM, no images, no VM.
 *  Records in, frozen paint plan out; fail-closed on missing live size.
 */
import { readRoP4DisplayLive, displayHalves } from './layout-helpers.js';

/** Paint-plan format tag (fixtures pin this). */
export const ROP4_CURSOR_PAINT_FORMAT = 'roomofprey4-cursor-paint-v1';

/** Draw-path addresses (ids, never pixels). */
export const ROP4_CURSOR_DRAW = Object.freeze({
  draw: '@0x5e7d8',
  via: '@0x5e6a0',
  entry: '@0xaa70c',
  skipGate: '@0x5e7f4',
});

/** Cell immediates (`GetCursorCol* @0x5e648/0x5e65c/0x5e670/0x5e678`).
 *  Pinned equal to `CURSOR_COL_ROP4` (game layer) by
 *  `tests/rop4-cursor-build.test.js` so the two halves cannot drift. */
export const ROP4_CURSOR_COL = Object.freeze({ dx: -8, dy: -12, w: 18, h: 22 });

/** Art-select cells (`DrawCursor @0x5e7d8` reads these; no image-id
 *  immediate exists anywhere on the path — DEVICE-DERIVED/RUNTIME class). */
export const ROP4_CURSOR_ART_CELLS = Object.freeze({
  state: Object.freeze(['+0x14', '+0x15', '+0x16', '+0x28']),
  display: Object.freeze(['+0xb8', '+0xb9']),
  gate: '+0x24',
});

/** The unstaged-art fail-closed name for THIS overlay plan only. The native
 *  cursor lane itself is resolved: `Cursor::LoadRes @0x60508` binds def
 *  1879/1880/1881 over img 1876/1877/1878 and the room frame draws them via
 *  cursordraw.js + cursorframe4.js (ARM-parity pinned, real pixels —
 *  tests/rop4-secondpass-pins.test.js). This legacy name-keyed plan remains
 *  a fallback overlay and still fails closed when ITS stagedArt table lacks
 *  the requested name. */
export const ROP4_UNKNOWN_CURSOR_ART = 'UNKNOWN-cursor-art (DrawCursor @0x5e7d8 picks frame/art from live cursor bytes +0x14/+0x15/+0x16/+0x28 and disp +0xb8/+0xb9; no image-id immediate exists on THIS overlay path — the native lane is Cursor::LoadRes @0x60508 def1879-1881/img1876-1878 via cursordraw.js; resolve by name against the host staged table, never bake an id)';

function needInt(value, what) {
  if (!Number.isInteger(value)) throw new TypeError(`rop4 cursor paint: ${what} needs an integer, got ${String(value)}`);
  return value;
}

/**
 * Name for the art record the state bytes select: `+0x14` (mot) and `+0x15`
 * (sub) key the sprite, `+0x16` (frame) keys the cell within it. Purely a
 * NAME — resolution against `stagedArt` decides painted pixels; the ProcCursor
 * gate (`[cursor+0x14] == 2`, @0x5f418) is state, not an id.
 */
export function cursorArtRecordName4(art = {}) {
  const mot = needInt(art.s14 ?? 0, 'cursor +0x14 (art mot)');
  const sub = needInt(art.s15 ?? 0, 'cursor +0x15 (art sub)');
  const frame = needInt(art.s16 ?? 0, 'cursor +0x16 (art frame)');
  return `rop4-cursor-mot${mot}-sub${sub}-frame${frame}`;
}

/**
 * Build the per-frame cursor paint plan.
 *
 * @param {object} args
 * @param {{x:number,y:number}} args.cursor  session cursor cells (+0xc/+0xe)
 * @param {number} [args.drawGate=1]        [+0x24]: 0 skips the draw @0x5e7f4
 * @param {object} [args.art]               {s14,s15,s16,s28} runtime select bytes
 * @param {number} [args.displayW/H|canvasW/H|fallbackW/H] LIVE view size
 * @param {number} [args.originX/originY]   display halves d2/d4 (0 on the
 *   host paint path; the caller reads them live, never bakes)
 * @param {object} [args.stagedArt]         host-staged `{name: assetRecord}`
 *   table; an absent name fails closed (zero pixel calls)
 */
export function buildRoP4CursorPaint4({ cursor, drawGate = 1, art = {}, stagedArt = {}, originX = 0, originY = 0, ...live } = {}) {
  if (!cursor || !Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) {
    throw new TypeError('rop4 cursor paint: cursor {x,y} from the session required');
  }
  needInt(drawGate, 'cursor +0x24 (draw gate)');
  const size = readRoP4DisplayLive(live);
  const halves = displayHalves(size, originX, originY);
  const rect = Object.freeze({
    x: halves.d2 + Math.trunc(cursor.x) + ROP4_CURSOR_COL.dx,
    y: halves.d4 + Math.trunc(cursor.y) + ROP4_CURSOR_COL.dy,
    w: ROP4_CURSOR_COL.w,
    h: ROP4_CURSOR_COL.h,
  });
  const gateOpen = drawGate !== 0;
  const name = cursorArtRecordName4(art);
  const record = stagedArt && typeof stagedArt === 'object' ? stagedArt[name] ?? null : null;
  const pixelCalls = gateOpen && record
    ? Object.freeze([Object.freeze({ kind: 'sprite', name, record, rect })])
    : Object.freeze([]);
  return Object.freeze({
    format: ROP4_CURSOR_PAINT_FORMAT,
    draw: ROP4_CURSOR_DRAW,
    display: Object.freeze({ w: size.w, h: size.h }),
    origin: Object.freeze({ x: halves.d2, y: halves.d4 }),
    gate: Object.freeze({ byte: ROP4_CURSOR_ART_CELLS.gate, open: gateOpen, skipAddr: ROP4_CURSOR_DRAW.skipGate }),
    cursor: Object.freeze({ x: cursor.x, y: cursor.y }),
    rect,
    art: Object.freeze({
      name,
      status: record ? 'staged' : 'unstaged',
      record: record ?? null,
      ...(record ? {} : { failClosed: ROP4_UNKNOWN_CURSOR_ART }),
    }),
    pixelCalls,
    canvasBlank: pixelCalls.length === 0,
  });
}

/**
 * Execute a plan against a 2d context. Zero-context-safe and never throws on
 * unstaged art: an unstaged record paints NOTHING (fail-closed; no invented
 * pixels — host chrome overlays stay a host decision). Returns the plan.
 */
export function paintRoP4Cursor(ctx, plan) {
  if (!plan || !Array.isArray(plan.pixelCalls)) {
    throw new TypeError('rop4 cursor paint: plan from buildRoP4CursorPaint4 required');
  }
  if (!ctx || typeof ctx.fillRect !== 'function') return plan;
  for (const call of plan.pixelCalls) {
    const asset = call.record;
    if (asset && Number.isFinite(asset.width) && typeof ctx.drawImage === 'function') {
      ctx.drawImage(asset, call.rect.x, call.rect.y);
    }
  }
  return plan;
}
