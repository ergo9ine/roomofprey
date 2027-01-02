// @ts-check
/** RoP4 room scene renderer: decoded room -> ordered draw-call list (P6).
 *
 *  Guest authority: `libroomofprey4.arm32`.
 *  - Draw order: `DrawObjects 0xbc4bc` is the draw entry point. It reaches
 *    every object table through `Objects::GetEvtObjectCol 0xbc164`, whose
 *    kind arms are byte-verified in the guest: `k5 -> 0xbc1b8`
 *    (`[Objects+0x10]` 0x18 ParObj records), `k4 -> 0xbc1d4`
 *    (`[Objects+0]` 0x1C DoorObj), `k3 -> 0xbc1f0` (`[Objects+4]` 0x1C
 *    ZoneObj), `k1/2 -> 0xbc20c` (AniObj families). `DrawObjects` calls
 *    `GetEvtObjectCol` four times per record (`BL 0xbc65c/0xbc67c/0xbc69c/
 *    0xbc6bc`, `mov r1,#0..3` index sequence) and paints via `DrawObject
 *    0xbbb34` (`BL 0xbc81c`). The per-kind arm selected by the jump table
 *    at `0xbc538` (5 arms `0xbc550/0xbc71c/0xbc764/0xbc780/0xbc79c`) is
 *    NOT closed to a kind id by a store-to-load alias in this job, so the
 *    inter-kind paint sequence is emitted as a named UNKNOWN; families are
 *    serialized deterministically (colAni, ncolAni, par) for byte-exactness
 *    only, and every sprite call carries that UNKNOWN on its `z` field.
 *  - Background first: `Scene::LoadScene 0xab4bc` binds the room image via
 *    `Map::LoadMapImage 0xaac30` (`UM_LoadRes(0x1E4 + s8 bg)` from scene
 *    byte 6 `0xab490`), and the room photograph is the scene-graph root
 *    the object layers paint over. Geometry is landscape: committed bgs
 *    decode 324..421 x 240 (scene 0 bg 40 -> `df524_0` 400x240 8bpp gbmB);
 *    RoP3's portrait 240x400 does not apply.
 *  - Placement fields (same wire as `src/game/rop4/mapfile4.js`, re-derived
 *    here so this module never imports the game layer or the VM):
 *    sections `X = v0 & 0x7FFF` (`lsl/lsr #0x11 0xbd498-508`), Y/W/H =
 *    v1/v2/v3, evt = s8 extra iff v0 < 0 (`cmp sl,#0 0xbd4e0`); keyedA
 *    imgIdx = v0 (`SetImgIdx 0xbb0a8`), X = v1 & 0x7FFF (`bic 0xbd700`),
 *    Y = v2, evt iff v1 bit15 (`tst fp,#0x8000 0xbd740`); keyedB/C are
 *    straight imgIdx/X/Y triples with no masking and no event row
 *    (`0xbd89c-94c` / `0xbda18-b4`).
 *  - Sprite families: colAni def `938+id` / img `614+id` (`0xbd038-06c`),
 *    ncolAni def `1361+id` / img `1262+id` (`0xbd130-164`), par sprite
 *    `1470+id` / img `1460+id` / raw container `1481+id` (`0xbd260-2bc`).
 *    Par W/H read as constant 3 (`mov r8,#3 0xbc264`); colAni/ncolAni
 *    extents are the live sprite collision cell (placement + `SP_GetCol*`
 *    `0xc9940-0xc99d4` via `0xbc424/0xbc46c`, action/dir switch-driven
 *    via `Scene::ObjectAutoSet 0xa7ba0`), so their w/h stay a named
 *    UNKNOWN here.
 *  - Draw-only tables: keyedB (ncolAni) + keyedC (par), 425 per-scene rows
 *    (396 + 29), feed no hit-test dispatch (`Cursor::CheckObject 0x5ea0c`
 *    phases are exactly kinds {4 doors, 1 colAni, 3 zones}) but ARE drawn
 *    (`DrawObjects 0xbc4bc`); this renderer draws them.
 *  - Doors/zones carry no sprite family. Their show byte is read on the
 *    draw path (`DrawObject 0xbbb34` via `GetObjShow 0xbb10c`; door
 *    `+0x0a` has no hit-test reader, so it is draw-only), but whether they
 *    paint pixels is not established: they are emitted as `hotspot` calls
 *    (rect + evtIdx, no pixels) with a named UNKNOWN on `paint`.
 *  - Ten of 1,032 corpus colAni rows have Y > 240 (all ten sit in
 *    unreferenced system room df164_0, Y 333..431). They are surfaced with
 *    a `Y-ABOVE-240` flag, never clamped or dropped.
 *  - Transparency is the 0xF81F key (`gbm2native 0x71ab8` rewrites the
 *    first 0xF81F palette slot with the `SDKImage+0x2c` caller key;
 *    default 0xF81F). Black 0x0000 is opaque. Passed through on every
 *    pixel call; palette application itself is host work (see HOST NOTE).
 *
 *  HOST NOTE (for the wiring job; NOT wired here — `src/app.js` and
 *  `src/game/registry.js` are untouched):
 *  - Palette: expand each call's indexed pixels through the image
 *    container's RGB565 palette (`decodeChildToRgba` in
 *    `src/render/rop4/image-codec.js`); note `copyPalette 0x6ee40`
 *    dithers non-key colors that would collide with the key by 1 LSB.
 *  - Transparency key: skip pixels whose palette WORD equals the 0xF81F key
 *    (the draw path `SDKGraphics::drawRegion 0x682a4` compares the palette
 *    word of every pixel: `cmp r7,r8 0x69150` / `cmp r2,r8 0x697c8`, so
 *    every 0xF81F entry is keyed, not only the first one `gbm2native` rewrites;
 *    `paletteKeyFlags` in image-codec.js). Never treat index 0 / black as empty.
 *  - Scaling: bg widths vary (324/360/399/400/421 x 240); how a narrow bg
 *    meets the 400-wide playfield (stretch / letterbox / offset) is
 *    UNAUDITED — host decides. Placement columns are the record words the
 *    native `DrawObject 0xbbb34` hands the `SP_DrawSpriteEff 0xc9f2c` join
 *    as the ANCHOR with the centre anchor baked (`mov ip,#0x12 0xbbf24/
 *    0xbbf60`); the join adds the frame's s16 extents (0xca02c/0xca03c)
 *    and the leaf CENTRES the cell (`SDKGraphics::drawRegion 0x682a4`
 *    `subne sl,r3,sl,asr #1 0x6835c` / `subne r1,r1,sb,asr #1 0x68368`):
 *    drawn box top-left = X + extentX − (w>>1), Y + extentY − (h>>1)
 *    (H9-wide rule, `wide-anchor.js`). Room def resources are unstaged so
 *    the extent term is per-record UNKNOWN here — painters may only resolve
 *    the exact box from a staged def, never by assuming extent == half-size
 *    (`+x right, +y down`, w/h are the hit-test columns, no camera term).
 *  - Cursor: the cursor rect (`X = cursorX-8 0x5e648`, `Y = cursorY-12
 *    0x5e65c`, W = 18 `0x5e670`, H = 22 `0x5e678`) and its sprite are
 *    host-owned; this list carries room pixels and hotspot rects only.
 *
 *  No VM import, no DOM, no fs, no images: decoded records in, frozen
 *  draw-call list out. Fail-closed: bad shapes throw, never a partial
 *  list.
 */

import { TRANSPARENT_KEY_565 } from './image-codec.js';

/** Draw-list format tag (fixtures pin this). */
export const ROP4_DRAWLIST_FORMAT = 'roomofprey4-room-drawlist-v1';

/** Draw entry point (order authority for every `orderAuthority` cite). */
export const ROP4_DRAW_OBJECTS_ADDR = 0xbc4bc;
/** Kind-dispatch arms of `GetEvtObjectCol 0xbc164` (all five tables drawn). */
export const ROP4_DRAW_KIND_ARMS = Object.freeze({
  dispatch: 0xbc164,
  parK5: 0xbc1b8,
  doorK4: 0xbc1d4,
  zoneK3: 0xbc1f0,
  aniK12: 0xbc20c,
});
/** Per-record painter reached from `DrawObjects` (`BL 0xbc81c`). */
export const ROP4_DRAW_OBJECT_ADDR = 0xbbb34;
/** Background binder (`UM_LoadRes(0x1E4 + s8 bg)`). */
export const ROP4_LOAD_MAP_IMAGE_ADDR = 0xaac30;
/** Scene-background asset base (`0x1E4 + s8`). */
export const ROP4_SCENE_BG_BASE = 0x1e4;
/** Landscape room height: every committed bg is 240 high. Y > 240 flags. */
export const ROP4_ROOM_H = 240;
/** ParObj W/H constant (`mov r8,#3 0xbc264`). */
export const ROP4_PAR_WH = 3;

/** Sprite family bases (immediates in `Objects::LoadObject`). */
export const ROP4_COL_ANI_DEF_BASE = 938;
export const ROP4_COL_ANI_IMG_BASE = 614;
export const ROP4_NCOL_ANI_DEF_BASE = 1361;
export const ROP4_NCOL_ANI_IMG_BASE = 1262;
export const ROP4_PAR_SPR_BASE = 1470;
export const ROP4_PAR_IMG_BASE = 1460;
export const ROP4_PAR_RAW_BASE = 1481;

/** Inter-kind paint sequence: NOT established (jump table `0xbc538`
 *  arm-to-kind mapping not closed). Families serialize colAni, ncolAni,
 *  par for determinism only. */
export const ROP4_UNKNOWN_INTER_KIND_ORDER = 'UNKNOWN-inter-kind-paint-order (DrawObjects @0xbc4bc jump table @0xbc538 arm-to-kind mapping not closed; serialization colAni,ncolAni,par is deterministic, not engine order)';
/** No clipping rule was found on the draw path. */
export const ROP4_UNKNOWN_CLIP = 'UNKNOWN-no-clipping-rule (no clip consumer found on the DrawObjects @0xbc4bc path; host must not invent one)';
/** ColAni/ncolAni extents need the live sprite cell (switch-driven action). */
export const ROP4_UNKNOWN_SPRITE_CELL = 'UNKNOWN-live-sprite-cell (placement + SP_GetCol* @0xc9940 cell via @0xbc424/0xbc46c; action/dir via ObjectAutoSet @0xa7ba0)';
/** Doors/zones: rect known, painting not established. */
export const ROP4_UNKNOWN_HOTSPOT_PAINT = 'UNKNOWN-whether-painted (no sprite family; show byte read by DrawObject @0xbbb34 via GetObjShow @0xbb10c only)';

/** Live-cell selection rule (reversed; full trace in
 *  `.analysis/rop4/spec-scene/cells.md`). Drawn cell of a colAni/ncolAni
 *  record at a given moment:
 *  - WHICH sprite: bound at load (`Objects::LoadObject 0xbcf78` family
 *    tables; resolved per record by `GetObjectSprietResS 0xbba2c`; 0 means
 *    the record draws nothing, `0xbbc60/0xbbd98`).
 *  - WHICH action: live `[rec+0x16]` (motA), read on the draw path by
 *    `GetEvtObjectCol 0xbc240` (`ldrbeq sl,[r2,#0x16]`) for the X/Y/W/H
 *    columns and by `DrawObject 0xbbb34` for the pixels. Kind 1 skips
 *    unless `motA < SP_GetActionCnt 0xc996c` (`ldrsb r0,[r1,#8]`; call
 *    `0xbbdb4`, guard `bge 0xbbdd4`); kind 2 has NO action-count guard
 *    and instead requires a global enable `s8[base+0x270]+0x18 != 0`
 *    (`ldrsb/cmp/beq 0xbbc40-4c`; pool word `0x270 0xbbf84`; the struct
 *    behind `base` is a named UNKNOWN, the offsets/polarity are pinned).
 *    Either kind also draws via the `sb == -1` alt variant
 *    (`SP_DrawSprite 0xca4bc 0xbbf78/0xbbf38`, rejoining post-draw
 *    `0xbbe30/0xbbcd8`), which skips the action-count guard but keeps
 *    show/sprite (and kind-2 enable) gates; what drives `sb` to -1 is
 *    untraced (DrawObjects incoming s8) and stays UNKNOWN.
 *  - WHICH cell of the action: live `[rec+0x19]` (frame), drawn by
 *    `SP_DrawSpriteEff 0xc9f2c` with wrap `frame > max -> store 0, draw 0`
 *    (`0xc9f98-9fa4`) and `frame < 0 -> store 0, draw 0` (`0xca1b8`);
 *    `max = SP_GetMaxFrame 0xc993c(sprite, motA, sub) = cellCnt - 1`.
 *  - WHAT advances it: `DrawObject` post-draw `frame = (frame + 1) & 0xff`
 *    (`strb 0xbbd0c` kind2 / `0xbbe5c` kind1; kind 2 additionally gated by
 *    global `[base+0x270]+0x0c` bit0 == 0, `tst/bne 0xbbce4-ee`), then the
 *    one-shot latch `if (motB == 0 && frame > max) { motB = -1; }`
 *    (`strb 0xbbd60` kind2 / `0xbbeb4` kind1), with kind 1 ALSO clamping
 *    `frame = max` (`strb 0xbbed0`; kind 2 keeps the overshot frame).
 *    One `DrawObjects 0xbc4bc` execution advances each drawn record once.
 *  - WHO writes the selectors: `AniObj::SetAniDef 0xbb2c0` at load
 *    (`motA/sub/frame = 0, motB = 1`: `strb 0xbb2c8/2cc/2d0/2d4`);
 *    `Objects::SetMotion 0xbb3bc` from op50 (`frame := 0, motA, motB`:
 *    `strb 0xbb3e4/3e8/3ec`) and from the load-time appliers
 *    (`SetColAniObjMotIdx 0x9337c` / `SetNColAniObjMot 0x932c0` restore the
 *    banked nibble with `motB := 1, frame := 0`); the sub byte `[+0x17]` has
 *    NO other writer in the binary (always 0).
 *  - op51 (doors) selects NO sprite cell: door records carry no sprite
 *    family and `DrawObject` has no door arm (kinds 2/1/5 only,
 *    `0xbbb74-88`); op51 writes the draw-only show byte `[rec+0x0a]`.
 *  CLOCK: animation is TIME-driven by the render pump — `DrawObjects` runs
 *  once per `Map::DrawMap 0xa9dfc` (sole BL caller `0xa9f80`), which runs
 *  per `PreRender` (`EventMgr::PreRender 0x8a9ec`, `GameFrame::PreRender
 *  `0x96650/0x96700`) PLUS extra unscripted passes from `EventMgr::SetBlur
 *  0x87484`. The script pump (`EventMgr::ProcEvt 0x7e0e0` <- `TickMovie`,
 *  where op97 ticks `+0x765`) is a different function and never draws, so
 *  the on-screen frame index (DrawObjects executions since load/last op50)
 *  is NOT script state: a named gap the host owns. The draw-call list shape
 *  is unchanged by all of this — the host feeds these pure functions with
 *  its own clock and sprite tables (`tests/fixtures/rop4-scenerender/
 *  sprite-cells.json` pins the needed `maxFrames`).
 */
export const ROP4_OBJECT_AUTO_SET_ADDR = 0xa7ba0;
/** Per-record painter hosts call per frame (BL `0xbc81c` from DrawObjects). */
export const ROP4_DRAW_OBJECT_FN_ADDR = 0xbbb34;
/** Record initializer (motA/sub/frame 0, motB 1). */
export const ROP4_SET_ANI_DEF_ADDR = 0xbb2c0;
/** Motion writer (frame 0, motA, motB). */
export const ROP4_SET_MOTION_ADDR = 0xbb3bc;
/** Action-count guard reader. */
export const ROP4_GET_ACTION_CNT_ADDR = 0xc996c;
/** Max-frame reader (cellCnt - 1). */
export const ROP4_GET_MAX_FRAME_ADDR = 0xc993c;
/** Effect-path sprite painter (owns the wrap). */
export const ROP4_DRAW_SPRITE_EFF_ADDR = 0xc9f2c;
/** Render-pump entry (sole DrawObjects caller `0xa9f80`). */
export const ROP4_DRAW_MAP_ADDR = 0xa9dfc;
/** Per-frame render dispatch (plus blur extras `0x87484`). */
export const ROP4_PRE_RENDER_ADDR = 0x8a924;
/** Script pump (ticks waits; never draws). */
export const ROP4_PROC_EVT_ADDR = 0x7e0e0;
/** Load-time motion restorer, colAni (bank gd+0x550, motB := 1). */
export const ROP4_COL_ANI_MOT_IDX_ADDR = 0x9337c;
/** Load-time motion restorer, ncolAni (bank gd+0xd3b, motB := 1). */
export const ROP4_NCOL_ANI_MOT_IDX_ADDR = 0x932c0;
/** AniObj live-cell byte offsets (0x1c stride records). */
export const ROP4_ANI_OFF_ACTION = 0x16;
export const ROP4_ANI_OFF_SUB = 0x17;
export const ROP4_ANI_OFF_LOOP = 0x18;
export const ROP4_ANI_OFF_FRAME = 0x19;
/** One-shot latch value (`mvn r0,#0; strb` `0xbbd60/0xbbeb4`). */
export const ROP4_MOT_ONE_SHOT_DONE = -1;

/** Which cell index of `(motA)` is drawn for a stored frame counter.
 *  `SP_DrawSpriteEff 0xc9f2c`: `frame > maxFrame` stores 0 and draws 0
 *  (`0xc9f98-9fa4`); `frame < 0` stores 0 and draws 0 (`0xca1b8`).
 *  `maxFrame` is `SP_GetMaxFrame 0xc993c` for the action (cellCnt - 1).
 */
/**
* @param {any} opts
* @returns {any}
*/
export function selectColAniCell({ frame, maxFrame } = {}) {
  needInt(frame, 'frame');
  needInt(maxFrame, 'maxFrame');
  if (frame < 0 || frame > maxFrame) return 0;
  return frame;
}

/** Post-draw advance of one record (`DrawObject 0xbbb34`: `strb 0xbbd0c`
 *  kind2 / `0xbbe5c` kind1, then the one-shot latch `0xbbd60` kind2 /
 *  `0xbbeb4` kind1 plus the kind-1-only `frame = max` clamp `0xbbed0`).
 *  `kind` selects the latch shape (1 = colAni, 2 = ncolAni).
 *  Returns `{ frame, motB }`.
 */
/**
* @param {any} opts
* @returns {any}
*/
export function advanceColAniFrame({ frame, motB, maxFrame, kind = 1 } = {}) {
  needInt(frame, 'frame');
  needInt(motB, 'motB');
  needInt(maxFrame, 'maxFrame');
  if (kind !== 1 && kind !== 2) throw new RangeError(`rop4 scene render: kind needs 1|2, got ${kind}`);
  if (frame < 0 || frame > 0xff) throw new RangeError(`rop4 scene render: frame needs u8 0..255, got ${frame}`);
  const next = (frame + 1) & 0xff;
  if (motB === 0 && next > maxFrame) {
    if (kind === 1) return { frame: maxFrame, motB: ROP4_MOT_ONE_SHOT_DONE };
    return { frame: next, motB: ROP4_MOT_ONE_SHOT_DONE };
  }
  return { frame: next, motB };
}

/** Load-time / op50 motion application (`Objects::SetMotion 0xbb3bc`:
 *  `strb 0xbb3e4/3e8/3ec`). The appliers (`0x9337c/0x932c0`) always pass
 *  the banked nibble with `motB = 1`; op50 passes script `(motA, motB)`.
 */
/**
* @param {any} opts
* @returns {any}
*/
export function applyColAniMotion({ motA, motB }) {
  needInt(motA, 'motA');
  needInt(motB, 'motB');
  return Object.freeze({ motA, motB, frame: 0 });
}

/** Whether a colAni/ncolAni record paints this pass: show row nonzero
 *  (`GetObjShow 0xbb10c` guards `0xbbc2c` kind2 / `0xbbd7c` kind1),
 *  sprite resolved (`GetObjectSprietResS 0xbba2c` nonzero `0xbbc60` kind2 /
 *  `0xbbd98` kind1), kind-2 global enable (`0xbbc40-4c`), and — normal
 *  path only — `motA < actionCount` (`SP_GetActionCnt 0xc996c`, kind-1-only
 *  guard `bge 0xbbdd4`). The `sb == -1` alt variants (`0xbbee8/0xbbf40`)
 *  skip the action-count guard (`altPath: true`).
 */
/**
* @param {any} opts
* @returns {any}
*/
export function isColAniDrawn({ show, spriteResolved, motA, actionCount, kind = 1, globalEnable = 1, altPath = false } = {}) {
  needInt(show, 'show');
  needInt(motA, 'motA');
  needInt(actionCount, 'actionCount');
  if (kind !== 1 && kind !== 2) throw new RangeError(`rop4 scene render: kind needs 1|2, got ${kind}`);
  if (show === 0) return false;
  if (!spriteResolved) return false;
  if (kind === 2 && globalEnable === 0) return false;
  if (altPath) return true;
  return motA >= 0 && motA < actionCount;
}

/**
 * @param {any} call
 * @returns {any}
 */
function freezeCall(call) {
  return Object.freeze(call);
}

/**
 * @param {any} value
 * @param {any} what
 * @returns {any}
 */
function needInt(value, what) {
  if (!Number.isInteger(value)) throw new TypeError(`rop4 scene render: ${what} needs an integer, got ${value}`);
  return value;
}

/**
 * @param {any} value
 * @param {any} what
 * @returns {any}
 */
function needRecord(value, what) {
  if (!value || typeof value !== 'object') throw new TypeError(`rop4 scene render: ${what} must be an object`);
  return value;
}

/** Background asset name for a scene bg id (`0x1E4 + s8` via `0xaac30`). */
/**
* @param {any} bg
* @returns {any}
*/
export function sceneBgAsset(bg) {
  needInt(bg, 'bg');
  return `df${ROP4_SCENE_BG_BASE + bg}_0`;
}

/**
 * @param {any} mapFile
 * @param {any} x
 * @returns {any}
 */
function sectionPlacements(mapFile, x) {
  const out = [];
  for (const sec of mapFile.sections ?? []) {
    if (sec.x !== x) continue;
    for (const e of sec.entries) {
      out.push({
        x: e.f[0] & 0x7fff,
        y: e.f[1],
        w: e.f[2],
        h: e.f[3],
        evtIdx: e.extra,
      });
    }
  }
  return out;
}

/**
 * @param {any} mapFile
 * @returns {any}
 */
function colAniPlacements(mapFile) {
  return (mapFile.keyedA ?? []).map(/** @param {any} e @returns {any} */ (e) => ({
    imgIdx: e.f[0],
    x: e.f[1] & 0x7fff,
    y: e.f[2],
    evtIdx: e.extra,
  }));
}

/**
 * @param {any} rows
 * @returns {any}
 */
function triplePlacements(rows) {
  return (rows ?? []).map(/** @param {any} e @returns {any} */ (e) => ({ imgIdx: e[0], x: e[1], y: e[2] }));
}

/**
 * @param {any} y
 * @returns {any}
 */
function oorFlags(y) {
  return y > ROP4_ROOM_H ? Object.freeze(['Y-ABOVE-240 (surfaced, not clamped; 10/1032 corpus rows, all in unreferenced df164_0)']) : Object.freeze([]);
}

/**
 * Build one room's ordered draw-call list.
 *
 * @param {object} args
 * @param {object} args.scene `{id|null, mapFile, bgm, entry, bg}` — scene
 *   header (byte 3 = room file id, byte 5 = entry-node id, byte 4 = BGM).
 *   `id` may be null for rooms no scene references (40 A-files) and for
 *   system rooms.
 * @param {object} args.mapFile decoded A-band room file
 *   (`decodeRoP4MapFile` output: `{sections, keyedA, keyedB, keyedC}`).
 * @param {object} args.bg `{asset, w, h, bpp}` — host-resolved background
 *   descriptor (this module never decodes images; the host proves dims via
 *   `decodeChild` from `src/render/rop4/image-codec.js`).
 */
/**
 * @param {any} state
 * @param {any} background
 * @returns {any}
 */
function appendBackgroundCall(state, background) {
  state.calls.push(freezeCall({
    seq: state.seq++,
    kind: 'background',
    asset: background.asset,
    x: 0,
    y: 0,
    w: background.w,
    h: background.h,
    bpp: background.bpp ?? 'UNKNOWN-host-resolved',
    key: TRANSPARENT_KEY_565,
    clip: ROP4_UNKNOWN_CLIP,
    z: 'background-first (room photograph root via Map::LoadMapImage @0xaac30; objects paint over)',
  }));
}

/**
 * @param {any} state
 * @param {any} o
 * @param {any} index
 * @returns {any}
 */
function appendColAniCall(state, o, index) {
  needInt(o.imgIdx, `keyedA[${index}].imgIdx`);
  state.calls.push(freezeCall({
    seq: state.seq++,
    kind: 'sprite',
    family: 'colAni',
    index,
    imgIdx: o.imgIdx,
    defAsset: `df${ROP4_COL_ANI_DEF_BASE + o.imgIdx}_0`,
    imgAsset: `df${ROP4_COL_ANI_IMG_BASE + o.imgIdx}_0`,
    x: o.x,
    y: o.y,
    w: ROP4_UNKNOWN_SPRITE_CELL,
    h: ROP4_UNKNOWN_SPRITE_CELL,
    evtIdx: o.evtIdx,
    key: TRANSPARENT_KEY_565,
    clip: ROP4_UNKNOWN_CLIP,
    z: ROP4_UNKNOWN_INTER_KIND_ORDER,
    flags: Object.freeze([
      ...(o.evtIdx === null ? ['INERT-NO-EVENT (flag-clear row; never dispatches; still drawn)'] : []),
      ...oorFlags(o.y),
    ]),
  }));
}

/**
 * @param {any} state
 * @param {any} o
 * @param {any} index
 * @returns {any}
 */
function appendNcolAniCall(state, o, index) {
  needInt(o.imgIdx, `keyedB[${index}].imgIdx`);
  state.calls.push(freezeCall({
    seq: state.seq++,
    kind: 'sprite',
    family: 'ncolAni',
    index,
    imgIdx: o.imgIdx,
    defAsset: `df${ROP4_NCOL_ANI_DEF_BASE + o.imgIdx}_0`,
    imgAsset: `df${ROP4_NCOL_ANI_IMG_BASE + o.imgIdx}_0`,
    x: o.x,
    y: o.y,
    w: ROP4_UNKNOWN_SPRITE_CELL,
    h: ROP4_UNKNOWN_SPRITE_CELL,
    evtIdx: null,
    key: TRANSPARENT_KEY_565,
    clip: ROP4_UNKNOWN_CLIP,
    z: ROP4_UNKNOWN_INTER_KIND_ORDER,
    flags: Object.freeze(['DRAW-ONLY (no dispatch consumer; drawn via DrawObjects @0xbc4bc)', ...oorFlags(o.y)]),
  }));
}

/**
 * @param {any} state
 * @param {any} o
 * @param {any} index
 * @returns {any}
 */
function appendParCall(state, o, index) {
  needInt(o.imgIdx, `keyedC[${index}].imgIdx`);
  state.calls.push(freezeCall({
    seq: state.seq++,
    kind: 'sprite',
    family: 'par',
    index,
    imgIdx: o.imgIdx,
    sprAsset: `df${ROP4_PAR_SPR_BASE + o.imgIdx}_0`,
    imgAsset: `df${ROP4_PAR_IMG_BASE + o.imgIdx}_0`,
    rawAsset: `df${ROP4_PAR_RAW_BASE + o.imgIdx}_0`,
    x: o.x,
    y: o.y,
    w: ROP4_PAR_WH,
    h: ROP4_PAR_WH,
    evtIdx: null,
    key: TRANSPARENT_KEY_565,
    clip: ROP4_UNKNOWN_CLIP,
    z: ROP4_UNKNOWN_INTER_KIND_ORDER,
    flags: Object.freeze(['DRAW-ONLY (kind 5 -> @0xbc1b8; W/H const 3 @0xbc264)', ...oorFlags(o.y)]),
  }));
}

/**
 * @param {any} state
 * @param {any} o
 * @param {any} index
 * @param {any} family
 * @returns {any}
 */
function appendHotspotCall(state, o, index, family) {
  state.calls.push(freezeCall({
    seq: state.seq++,
    kind: 'hotspot',
    family,
    index,
    x: o.x,
    y: o.y,
    w: o.w,
    h: o.h,
    evtIdx: o.evtIdx,
    paint: ROP4_UNKNOWN_HOTSPOT_PAINT,
    z: ROP4_UNKNOWN_INTER_KIND_ORDER,
    flags: Object.freeze([
      ...(o.evtIdx === null ? ['INERT-NO-EVENT (flag-clear row; never dispatches)'] : []),
      ...oorFlags(o.y),
    ]),
  }));
}

/**
 * @param {any} args
 * @returns {any}
 */
function validateRoomDrawListInput(args) {
  const sc = needRecord(args.scene, 'scene');
  const mf = needRecord(args.mapFile, 'mapFile');
  const background = needRecord(args.bg, 'bg');
  if (sc.id !== null) needInt(sc.id, 'scene.id');
  for (const key of ['mapFile', 'bgm', 'entry', 'bg']) needInt(sc[key], `scene.${key}`);
  if (!Array.isArray(mf.sections) || !Array.isArray(mf.keyedA) || !Array.isArray(mf.keyedB) || !Array.isArray(mf.keyedC)) {
    throw new TypeError('rop4 scene render: mapFile needs sections/keyedA/keyedB/keyedC arrays');
  }
  if (typeof background.asset !== 'string' || background.asset.length === 0) {
    throw new TypeError('rop4 scene render: bg.asset must be a non-empty string');
  }
  for (const key of ['w', 'h']) needInt(background[key], `bg.${key}`);
  if (background.w <= 0 || background.h <= 0) {
    throw new RangeError(`rop4 scene render: bg dims must be positive, got ${background.w}x${background.h}`);
  }
  return { sc, mf, background };
}

/**
* @param {any} opts
* @returns {any}
*/
export function buildRoP4RoomDrawList({ scene, mapFile, bg } = {}) {
  const { sc, mf, background } = validateRoomDrawListInput({ scene, mapFile, bg });
  const state = { calls: [], seq: 0 };
  appendBackgroundCall(state, background);
  colAniPlacements(mf).forEach(/** @param {any} o @param {any} index @returns {any} */ (o, index) => appendColAniCall(state, o, index));
  triplePlacements(mf.keyedB).forEach(/** @param {any} o @param {any} index @returns {any} */ (o, index) => appendNcolAniCall(state, o, index));
  triplePlacements(mf.keyedC).forEach(/** @param {any} o @param {any} index @returns {any} */ (o, index) => appendParCall(state, o, index));
  sectionPlacements(mf, 1).forEach(/** @param {any} o @param {any} index @returns {any} */ (o, index) => appendHotspotCall(state, o, index, 'door'));
  sectionPlacements(mf, 0).forEach(/** @param {any} o @param {any} index @returns {any} */ (o, index) => appendHotspotCall(state, o, index, 'zone'));
  return Object.freeze({
    format: ROP4_DRAWLIST_FORMAT,
    sceneId: sc.id,
    mapFileId: sc.mapFile,
    bgm: sc.bgm,
    entry: sc.entry,
    bgId: sc.bg,
    bgAsset: background.asset,
    orderAuthority: 'DrawObjects @0xbc4bc via GetEvtObjectCol @0xbc164 (k1/2->@0xbc20c, k3->@0xbc1f0, k4->@0xbc1d4, k5->@0xbc1b8) + DrawObject @0xbbb34 (BL @0xbc81c); bg via Map::LoadMapImage @0xaac30 (asset 0x1E4+s8)',
    interKindOrder: ROP4_UNKNOWN_INTER_KIND_ORDER,
    landscape: 'landscape 240-high (bgs 324..421x240; NOT RoP3 portrait 240x400)',
    bg: Object.freeze({ ...background }),
    oorSurfaced: 'Y-ABOVE-240 rows are flagged, never clamped (10/1032 corpus rows, all in unreferenced df164_0)',
    calls: Object.freeze(state.calls),
  });
}
