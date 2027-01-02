// @ts-check
/* GAME-PACK 3 (RoP3) sprite frame/motion model — third-generation grammar
 * (`SP_loadSprite @0x8b3d8`, parsed by `src/resources/rop3/sprites.js`),
 * `SP_drawSprite @0x8af58` / `SP_drawSpriteEff @0x8a99c` addressing and
 * `Objects_drawObject @0x83abc` motion, validated against
 * `.analysis/rop3/spec-sprites/` (448/448 exact-EOF; tests/rop3-sprite.test.js
 * reproduces sprites-parsed.json from the raw VFS record bytes with THIS
 * grammar and pins every render rule below against corpus records).
 *
 * The record grammar is the RoP2 generation with u16 collision boxes (see the
 * resource module). THE RENDER SEMANTICS ARE THE RoP2 MODEL — re-verified
 * byte-for-byte in RoP3's binary, not assumed:
 *
 * Motion (Objects_drawObject @0x83abc; dispatch cmp #1/#3/#5 @0x83ac8-0x83af8,
 * kind 5 = NEW particle popups, kinds 0/2/4 draw nothing):
 *  - kind 3 (room `sno` sprites): cell counter at POOL RECORD +0x44
 *    (`ldrsb [r7,#0x44]` @0x83d6c/0x83f1c, stored back `strb r0,[r7,#0x44]`
 *    @0x83d94). The cell advances +1 on EVERY animated frame (@0x83dc0-0x83dd4
 *    u8 wrap). hold byte desc+0x19 (desc stride 0x1c, `ldrb [r4,#1]`
 *    @0x83db4): 0xFF frozen checked BEFORE the advance (@0x83db8),
 *    0 loader-default... RoP3 writes 1 for every placed sprite/overlay too
 *    (`mov ip,#1; strb ip,[r2,#1]` @0x84598-0x845a0 overlay loop,
 *    @0x84950-0x84978 sprite loop) — hold != 0 skips end detection
 *    (@0x83dd4), so placed sprites loop forever. End with hold=0:
 *    s8(newCell) > s8(maxFrame) -> hold=0xFF AND counter clamped to maxFrame
 *    (`mvn/strb [r4,#1]` @0x83df8-0x83dfc, `strb r0,[r7,#0x44]` @0x83e10,
 *    SP_getMaxFrame @0x8a930) — single playback freezes on the LAST cell.
 *  - kind 1 (`sao` overlays + cursors): cell counter at desc+0x1A (`ldrsb
 *    [r7,#2]` @0x83be8, `strb r0,[r7,#2]` @0x83c10). The advance is GATED by
 *    `MainFrame_Get()->counter & 1` (@0x83c1c-0x83c28, bl MainFrame_Get
 *    @0x84df8) — once every 2nd frame. The increment runs BEFORE the hold
 *    check (@0x83c2c-0x83c48 then @0x83c5c-0x83c68), and the end path sets
 *    hold=0xFF WITHOUT rewriting the counter (`mvngt/strbgt [r4,#1]`
 *    @0x83c88-0x83c8c) — overrun cells clamp to 0 in the next draw, so the
 *    animation keeps cycling instead of freezing.
 *  - both kinds: caller `animate` byte (3rd stack arg, `cmp fp,#0` @0x83c14/
 *    @0x83d98) skips the advance AFTER the counter store. Map_drawMap's walks
 *    pass animate=0 (@0x753d4/0x754bc/0x756a0/0x757c8), i.e. room animation is
 *    driver-controlled, exactly the RoP2 regime (0x5f284/0x5f36c/... there).
 *  - reset only via Objects_setMotion @0x83694 (kinds 1/3): desc+0x19=hold,
 *    desc+0x17=action, desc+0x1a=0 (@0x836e8-0x836f0), record+0x44=0
 *    (@0x8375c-0x83764). dir (desc+0x18) is NOT reset. No automatic action
 *    fallback.
 *  - out-of-range action (s8 desc+0x17 >= s8 struct+0x10 count, SP_getActionCnt
 *    @0x8a954): Objects_drawObject returns BEFORE the draw and before the
 *    counter store (@0x83d40-0x83d60, kind-3 path; the port applies the same
 *    fail-closed skip for kind 1, whose native path would read past the block
 *    array instead).
 *  - kind 5 particles (`po/` trio): Objects_drawParticle @0x83f9c draws via
 *    SP_drawSpriteEffSimple @0x8aef8 and unconditionally advances the pool-slot
 *    cell byte (+0x40 of a 0x44-stride slot) by +1 per draw call
 *    (@0x84034-0x84044) — no hold byte, no frame-parity gate.
 *
 * Draw-time cell addressing (SP_drawSprite @0x8af58, identical to RoP2):
 * images[0]==NULL, dir<0 or a NULL part blob return 0 before addressing
 * (@0x8af6c-0x8af98); cell outside [0..maxFrame] (incl. negative, s8) is
 * clamped to 0 (@0x8afbc-0x8aff4) and the CLAMPED drawnCell is what the draw
 * returns for the caller to store back (@0x8b284-0x8b288, `mov r0,sb`
 * @0x8afa0). Cell word = blocks + action*0x644 + 4 + 4*(50*dir+cell)
 * (@0x8afd8-0x8affc); a calloc-zero word is blob offset 0 = the record's
 * FIRST parsed cell (grammar §0/§5 — the same native quirk as RoP2).
 * Extent caller-flags (bits 0x01 +Y / 0x04 −Y at block+1204+2word,
 * 0x08 +X / 0x20 −X at block+804+2word, `>>1` signed, masked to s16)
 * @0x8b018-0x8b050 / @0x8b2ec-0x8b338 (plain) and @0x8aa54-0x8ad84 (eff);
 * room objects pass flags=0x12 (`mov ip,#0x12` @0x83bf8/0x83d80/0x83efc/
 * 0x83f30) where extents are unused.
 *
 * Part composite (SP_drawSprite part loop @0x8b190-0x8b284, sequential —
 * stream order IS paint order): `0x7F` skip consumes 4 bytes, emits nothing
 * (@0x8b19c-0x8b1a4); image slot = b0&0x1F (`and r2,r2,#0x1f` @0x8b1c4, 0 in
 * ALL 79,610 corpus parts); container = images[slot] with a sticky-previous
 * fallback when the slot is NULL (`cmp lr,#0; movne r6,lr` @0x8b1d8-0x8b1dc);
 * CHILD STRIDE 24 (`mov ip,#0x18; mul` @0x8b1fc/0x8b28c, vs RoP2's #4-shift);
 * narrow type (b0>>5)&3: 0 -> DM_DrawImage @0x39a78 flip-slot 0x10 (@0x39ad8;
 * the `mov r0,#0x12` @0x8b294 is its a9 ANCHOR argument, not a mode),
 * 1 -> DM_DrawImageMirror @0x39bc4 mode 8, 2/3 -> mode 4 (@0x8b1f4-0x8b20c,
 * @0x8b268). Mirror-type usage is HEAVY in this generation (25,126 type-1
 * narrow parts vs 15 total in RoP2, grammar §6). PART ANCHORING: every part
 * path hardcodes anchor 0x12 (narrow @0x8b294, wide @0x8b108/@0x8b128,
 * mirror @0x8b210/@0x8b21c) and DM_DrawImage{,Mirror} tail into the shared
 * BSS blitter GM_DrawImageMirrorClip565 @0x62498 (`ldr pc,[ip]` via
 * GOT+0x73c), which calls GM_CalcAnchor @0x5ad74 — so EVERY part is centred
 * on its OWN anchor point, x -= w>>1 / y -= h>>1 (per-part, NOT a uniform
 * sprite translation; the composite is distorted if you draw at the raw
 * point). Wide parts at scale != 100 reach GM_DrawImageStretchClip565
 * @0x5db68, where GM_CalcAnchor is fed the SCALED DESTINATION size
 * ((srcW*scaleX)/100 @0x5dbe8-0x5dbfc, (srcH*scaleY)/100 @0x5dc28-0x5dc3c,
 * bl @0x5dc94) — centring still happens, on the scaled box.
 * `w`/`h` are the child's u16 at child+2/child+4 (SP_getResSImgW/H
 * @0x8a900/@0x8a918) = the emitted `width`/`height`. Wide 9B parts ->
 * DM_DrawEffect @0x3da44 (@0x8b170) with mode = p8&3 {0:0x10,1:8,2/3:4} and scale = p8>>2
 * read from the FINAL byte p8 (`ldrb r2,[r4,ip]` ip=part+8 @0x8b0b8,
 * `ands fp,r2,#3` @0x8b0c8, `lsr r2,r2,#2` @0x8b0e0) — grammar §0/§5 says
 * "p4&3"; the disasm proves p8 (the identical RoP2 grammar-doc bug and fix).
 * Size/offset args are p4<<2 (@0x8b0bc/0x8b100), p5<<2 (@0x8b0b4/0x8b11c),
 * p6<<1 (@0x8b0d4/0x8b114), p7 verbatim (@0x8b0b0/0x8b104) with fixed
 * selectors #5 (@0x8b10c) and #0x12 (@0x8b128), the RoP2 pattern. The wide
 * command carries alpha255 = p7 verbatim, scale = p8>>2, angle = p6<<1,
 * mode = p8&3 and the post-transpose boxW/boxH; placement is TOP-LEFT at
 * 100/100 non-grey, centred (on the scaled/transposed box) otherwise — the
 * same per-case rule the pack-2 fix proved (GM_CalcAnchorR @0x5add8 no-ops
 * anchor 0x12). SP_drawSpriteEff's scaled paths default the byte slot to
 * 0xff (@0x8ae00-0x8ae14) — a separate caller, not this plain stream.
 *
 * Room scene (Map_drawMap @0x751f4): bg fill DM_FillRectRGB (@0x75254/0x752e0)
 * -> Map_drawBgi (@0x75330, NEW bgi bank) -> Map_drawMapImg (@0x7533c) ->
 * def-list walk (@0x75340-0x75600: sprites kind 3 + doors kind 2, s16-y
 * ascending) -> top-list walk (@0x75604-0x757fc: overlays kind 1) -> fgi
 * (Map_drawFgi @0x76394) / cursor (Cursor_drawCursor @0x7633c) -> screen
 * effects (ParticleOnIdle @0x763cc...). Sprite origin = u16 world x +
 * s8 mapState+0x6c/0x6d (@0x75394-0x753a0, RoP2: ms+0x22/0x23) +
 * (showX-camX, showY-camY) where the delta is computed once from
 * ms+8/ms+0xa minus ms+0x14/ms+0x16 (@0x752e8-0x75308) and applied at every
 * walk site (@0x753ac/0x754a0/0x7566c) before the s16 wrap.
 *
 * Nothing here touches the DOM: `drawSpriteCell3()` returns the ordered
 * draw-command list a canvas renderer consumes, mirroring
 * src/render/rop2/sprite.js (same shapes; where RoP3 matches RoP2 the
 * behaviour is reused verbatim and only the citations change).
 */

import {
  IMAGE_CHILD_STRIDE,
  PART_SKIP_BYTE,
  COL_BOX_SENTINEL,
  parseSpriteRecord3,
  getMaxFrame3,
  getCell3,
  cellWordIndex,
  simulateRuntimeCollision3,
  } from '../../domain/data/sprites.js';
import { alphaFraction,
} from '../../../../platform/primitives/alpha-domains.js';
import { ANCHOR_CENTER, applyAnchor } from '../../../../platform/primitives/anchors.js';
import { applyRoP3Patch } from '../../domain/patches/policy.js';

export {
  parseSpriteRecord3, getMaxFrame3, getCell3, cellWordIndex,
  simulateRuntimeCollision3, IMAGE_CHILD_STRIDE, PART_SKIP_BYTE, COL_BOX_SENTINEL,
};

/* Caller flag byte (SP_drawSprite stack arg, tested @0x8b02c-0x8b338). */
export const /** @type {any} */ DRAW_FLAGS = {
  EXTENT_Y_POS: 0x01,  // y += s16(extentY(word)) >> 1   (0x8b31c-0x8b334)
  EXTENT_Y_NEG: 0x04,  // y -= (extentY >> 1)            (0x8b018-0x8b028)
  EXTENT_X_POS: 0x08,  // x += s16(extentX(word)) >> 1   (0x8b02c-0x8b04c)
  EXTENT_X_NEG: 0x20,  // x -= (extentX >> 1)            (0x8b2ec-0x8b318)
};

/* Room objects always draw plain-positioned (`mov ip,#0x12` @0x83bf8/0x83d80
 * in Objects_drawObject; extent bits stay clear). */
export const ROOM_DRAW_FLAGS = 0x12;

/* Wide-part DM_DrawEffect mode/scale selector — from the FINAL byte p8,
 * NOT p4 (ldrb part+8 @0x8b0b8; `ands #3` @0x8b0c8 mode, `lsr #2` @0x8b0e0
 * scale; {0:0x10 plain @0x8b0e4, 1:mirror-8 @0x8b0ec, 2/3:mirror-4}). */
export const /** @type {any} */ EFFECT_MODE = { 0: 0x10, 1: 8, 2: 4, 3: 4 };

/* Anchor SP_drawSprite hardcodes for EVERY part path into the GM/DM blit
 * family (narrow a9 @0x8b294, wide a16 @0x8b108/@0x8b128, mirror a10
 * @0x8b210/@0x8b21c): 0x12 = HCENTER|VCENTER in GM_CalcAnchor @0x5ad74 —
 * each part is centred on its own anchor point (per-part `-(w>>1), -(h>>1)`,
 * scaled destination size at scale != 100, @0x5dbe8-0x5dc94). */
export const PART_ANCHOR = ANCHOR_CENTER;

/* Narrow part render type (b0>>5)&3 -> blit op + DM flip slot
 * (@0x8b1f4-0x8b20c decode, @0x8b268 mirror bl, @0x8b2e4 plain bl).
 * Type 0's slot value is the mirror/flip word DM_DrawImage hardcodes
 * `mov r1,#0x10 / str r1,[sp,#0x24] @0x39ad8` — NOT the 0x12 anchor
 * (that is a9 @0x8b294, modelled as PART_ANCHOR on every emitted part). */
export const /** @type {any} */ NARROW_OPS = {
  0: { op: 'drawImage', mode: 0x10 },
  1: { op: 'drawImageMirror', mode: 8 },
  2: { op: 'drawImageMirror', mode: 4 },
  3: { op: 'drawImageMirror', mode: 4 }, // never observed in data
};

/* Particle popups: pool slot stride 0x44, cell byte at slot+0x40
 * (`mov r7,#0x44; mul` / `add sl,r0,#0x40` @0x83fe4-0x84000 in
 * Objects_drawParticle @0x83f9c). */
export const PARTICLE_SLOT_STRIDE = 0x44;
export const PARTICLE_CELL_OFFSET = 0x40;

const s8 = (/** @type {any} */ v) => (v >= 128 ? v - 256 : v);
const s16 = (/** @type {any} */ v) => (((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : (v & 0xffff)) | 0);

/* ------------------------------------------------------------------ motion */

/* Hold byte (desc+0x19) regimes, Objects_drawObject @0x83db4-0x83dd4 (kind 3)
 * and @0x83c5c-0x83c68 (kind 1):
 *  0   animate, end detection on  (Objects_setMotion @0x83694 scripted value)
 *  1   animate, end detection off (Objects_loadObject loader default for EVERY
 *      placed object: @0x84598-0x845a0 overlays, @0x84950-0x84978 sprites —
 *      room sprites loop forever)
 *  255 frozen: no advance at all (kind-3 check `cmp #0xff; beq` @0x83db8;
 *      written by the end path via `mvn` @0x83df8/0x83c88) */
export const /** @type {any} */ MOTION_HOLD = Object.freeze({ ANIMATED: 0, LOADER: 1, FROZEN: 0xff });

/** Loader default: every placed room object/overlay starts action 0, dir 0,
 * cell 0, hold = 1 -> animates and loops forever. */
export function createLoadedMotionState3() {
  return { cell: 0, hold: MOTION_HOLD.LOADER };
}

/** Motion state for a scripted `Objects_setMotion(kind, slot, action, hold)`
 * reset. Default hold 0 = "animate with end detection"; pass
 * MOTION_HOLD.LOADER for the native placed-object default. */
export function createMotionState3(/** @type {any} */ { hold = 0 } = {}) {
  return { cell: 0, hold };
}

/*
 * SP_drawSprite cell selection (@0x8afbc-0x8aff4): cells outside
 * [0, maxFrame] (s8 math) draw cell 0 and the CLAMPED value is what gets
 * stored back by the caller — the direct clamp+report, RoP2-identical.
 */
export function resolveDrawnCell3(/** @type {any} */ record, /** @type {any} */ action, /** @type {any} */ dir, /** @type {any} */ cell) {
  const maxFrame = getMaxFrame3(record, action, dir);
  if (maxFrame < 0) return { maxFrame, drawnCell: 0, valid: false };
  if (cell < 0 || cell > maxFrame) return { maxFrame, drawnCell: 0, valid: false };
  return { maxFrame, drawnCell: cell, valid: true };
}

/* The record's first parsed cell — the one at blob offset 0
 * (partStreamOrigin byte; the part blob is a verbatim copy of
 * res[origin:EOF], struct+0x24 @0x8ba1c-0x8ba3c). SP_drawSprite reads the
 * cell word's u32 blob offset with no "was it written" test (@0x8b000
 * `ldr r5,[r4,#4]`): an unwritten word (unused dir, cellCount-0 dir,
 * dirCount<=0 action, action >= G for kind 1 — calloc'd blocks) is 0 and
 * addresses THIS cell, so such addressing draws the first parsed cell. */
export function firstParsedCell3(/** @type {any} */ record) {
  for (const act of record.actions) {
    if (act.empty) continue;
    for (const dr of act.dirs) {
      for (const c of dr.cells) {
        if (c.blobOffset === 0) return c;
      }
    }
  }
  return null;
}

/** True when a cell puts at least one blit on screen (a cell whose parts are
 * all 0x7F skip records is as empty as F==0: the draw loop emits nothing). */
export function cellHasDrawables3(/** @type {any} */ cell) {
  return !!cell && cell.partCount > 0 && cell.parts.some((/** @type {any} */ p) => !p.skip);
}

/** Index of the first cell of (action, dir) with drawable parts within
 * [0, getMaxFrame], -1 when the whole direction is empty. 374 dirs in the
 * RoP3 corpus have empty leading cells (e.g. `s/SPR_CH_02` a6..a9,
 * `sno/SPR_NO_102` a0d0) — the animation's first real frame sits at a cell
 * index > 0. */
export function firstNonEmptyCell3(/** @type {any} */ record, /** @type {any} */ action, /** @type {any} */ dir) {
  const maxFrame = getMaxFrame3(record, action, dir);
  const dr = record.actions[action]?.dirs[dir];
  if (!dr) return -1;
  for (let k = 0; k <= maxFrame && k < dr.cells.length; k += 1) {
    if (cellHasDrawables3(dr.cells[k])) return k;
  }
  return -1;
}

/*
 * Full native addressing decision for one draw call, mirroring
 * Objects_drawObject + SP_drawSprite/SP_drawSpriteEff entry order:
 *  - s8(action) >= s8(actionCount) -> SKIPPED: Objects_drawObject returns at
 *    @0x83d54-0x83d60 (kind-3 path) BEFORE drawing — no parts, counter not
 *    stored, no advance;
 *  - dir < 0 -> SP_drawSprite returns before addressing (@0x8af88-0x8af9c):
 *    drawnCell 0 (stored back by the caller), no parts;
 *  - cell clamped to 0 when outside [0, maxFrame] (s8 semantics);
 *  - parsed cell for the clamped (action, dir, drawnCell), else the zeroed
 *    word's blob offset 0 -> `firstParsedCell3` (native quirk; reported with
 *    `wordZero: true`) — drawnCell stays the clamped frame (the return).
 */
export function resolveRuntimeTarget3(/** @type {any} */ record, /** @type {any} */ actionArg, /** @type {any} */ dirArg, /** @type {any} */ cell) {
  const action = s8(actionArg);                  // ldrsb desc+0x17 (0x83d58)
  const dir = s8(dirArg);                        // ldrsb desc+0x18 (0x83d70)
  const actionCount = s8(record.header.actionCount); // SP_getActionCnt @0x8a954
  if (action < 0 || action >= actionCount) {
    return { skipped: true, maxFrame: -1, drawnCell: null, target: null, wordZero: false };
  }
  const { maxFrame, drawnCell } = resolveDrawnCell3(record, action, dir, cell);
  if (dir < 0) return { skipped: false, maxFrame, drawnCell: 0, target: null, wordZero: false };
  const target = getCell3(record, action, dir, drawnCell);
  if (target) return { skipped: false, maxFrame, drawnCell, target, wordZero: false };
  const wordTarget = firstParsedCell3(record);
  // the zeroed word draws blob offset 0, but SP_drawSprite/SP_drawSpriteEff
  // still RETURN the clamped frame (sb, restored @0x8b284 -> `mov r0,sb`
  // @0x8afa0; Unicorn: cell word 0, maxFrame 5 -> frame 3 returns 3), which
  // the caller stores back — never 0
  return { skipped: false, maxFrame, drawnCell, target: wordTarget, wordZero: !!wordTarget };
}

/*
 * Advance the motion state after one draw, faithful to Objects_drawObject.
 * kind 'object' (room `sno` sprites, record+0x44 counter): advances every
 * animated frame (@0x83dc0-0x83dd0 u8 +1); hold=1 (loader default) loops
 * forever (@0x83dd4); hold=0 freezes permanently at maxFrame once the
 * counter passes the end (@0x83df8-0x83e10); 0xFF skips everything
 * (@0x83db8).
 * kind 'cursor' (`sao` overlays / cursors, desc+0x1A counter): advance is
 * skipped while `gateOpen === false` (`MainFrame_Get()->counter & 1` set,
 * @0x83c24); the increment PRECEDES the hold check (@0x83c2c-0x83c68) and at
 * the end the hold byte is set WITHOUT rewriting the counter
 * (@0x83c88-0x83c8c), so overrun cells clamp to 0 inside the next draw and
 * the animation keeps cycling 0..maxFrame instead of freezing.
 * kind 'particle' (`po/` popups, Objects_drawParticle): +1 on EVERY draw call,
 * unconditional — no hold byte, no parity gate (@0x84034-0x84044).
 */
export function advanceMotion3(/** @type {any} */ state, /** @type {any} */ record, /** @type {any} */ action, /** @type {any} */ dir, /** @type {any} */ drawnCell, /** @type {any} */ options = {}) {
  const { kind = 'object', animate = true, gateOpen = true } = options;
  const policy = options.policy ?? state.policy ?? null;
  const maxFrame = getMaxFrame3(record, action, dir);
  if (kind === 'particle') {
    // Objects_drawParticle stores nothing back from the draw (@0x84034 has no
    // strb of r0): the slot byte at slot+0x40 counts up on its own while the
    // draw clamps out-of-range values to cell 0 (SP_drawSpriteEff @0x8aa10-
    // 0x8aa4c). The counter therefore wraps through 255, not through
    // maxFrame.
    if (animate) state.cell = (state.cell + 1) & 0xff;
    return state;
  }
  state.cell = drawnCell;                        // strb r0 (0x83d94 / 0x83c10)
  if (!animate) return state;                    // cmp fp,#0 (0x83d98 / 0x83c14)
  if (kind === 'object') {
    if (state.hold === 0xff) return state;       // frozen (0x83db8)
    state.cell = (drawnCell + 1) & 0xff;         // ldrb +1 &0xff (0x83dc0-0x83dd0)
    if (state.hold !== 0) return state;          // loader loop (0x83dd4 bne)
    if (((state.cell << 24) >> 24) > maxFrame) { // s8 compare (0x83dec-0x83df4)
      state.hold = 0xff;                         // mvn/strb (0x83df8-0x83dfc)
      state.cell = maxFrame & 0xff;              // strb SP_getMaxFrame r0 (0x83e10)
    }
    return state;
  }
  // cursor path: gated increment BEFORE the hold check (0x83c1c-0x83c48),
  // end detection only while hold === 0 (0x83c5c-0x83c68); the end sets hold
  // with NO counter rewrite (0x83c88-0x83c8c) -> overrun cells clamp to 0 in
  // the next draw (SP_drawSprite @0x8afbc-0x8aff4) and the sequence cycles.
  if (state.hold === 0xff && applyRoP3Patch(policy, 'ROP3-B30', 'sprite:kind1HoldFreeze', { action, cell: state.cell })) return state;
  if (gateOpen) state.cell = (state.cell + 1) & 0xff;
  if (state.hold !== 0) return state;
  if (((state.cell << 24) >> 24) > maxFrame) {
    state.hold = 0xff;
    if (applyRoP3Patch(policy, 'ROP3-B30', 'sprite:kind1HoldClampMax', { action, maxFrame })) state.cell = maxFrame & 0xff;
  }
  return state;
}

/* ------------------------------------------------------------------- draw */

/* Container child resolution: `images[b0 & 0x1f] + child*24` (stride grew
 * from RoP2's 16: Gbm_CreateImage callocs 0x18-byte records @0x5a74c-0x5a758
 * and the draw multiplies by #0x18 @0x8b1fc/0x8b28c; the draw copies the
 * child's words at child+4 (+ the u16 w/h pair the extent math reads at
 * child+2/child+4 via `ldrh` @0x8b7d4/0x8b824). Containers are
 * `{children:[...]}` (or bare arrays). */
export function resolvePartImage3(/** @type {any} */ images, /** @type {any} */ part, /** @type {any} */ previous = null) {
  const entry = images ? images[part.image] : null;
  // native sticky: `cmp lr,#0; movne r6,lr` @0x8b1d8 — a null slot keeps the
  // previous part's container; slot 0 is always loaded by the callers.
  const container = entry || previous;
  const children = Array.isArray(container) ? container : container?.children || null;
  const childRecord = children && children[part.child] !== undefined
    ? children[part.child] : null;
  return { container: container || null, childRecord };
}

/**
/**
 * @param {any} arg
 * @returns {any}
 */
function spriteOrigin(arg) {
  const { x, y, flags, extents } = arg;
  let originX = x;
  let originY = y;
  if (extents) {
    if (flags & DRAW_FLAGS.EXTENT_Y_POS) originY += extents.extentY >> 1;
    if (flags & DRAW_FLAGS.EXTENT_Y_NEG) originY -= extents.extentY >> 1;
    if (flags & DRAW_FLAGS.EXTENT_X_POS) originX += extents.extentX >> 1;
    if (flags & DRAW_FLAGS.EXTENT_X_NEG) originX -= extents.extentX >> 1;
  }
  return { originX, originY };
}

/**
 * @param {any} arg
 * @returns {any}
 */
function buildSpritePartBase(arg) {
  const { part, container, childRecord, originX, originY } = arg;
  const anchorWidth = childRecord ? childRecord.width ?? childRecord.w ?? null : null;
  const anchorHeight = childRecord ? childRecord.height ?? childRecord.h ?? null : null;
  // Native SP_drawSprite hardcodes GM/DM anchor 0x12 on EVERY part path
  // (@0x8b294 narrow, @0x8b108/@0x8b128 wide, @0x8b210/@0x8b21c mirror).
  // NARROW: GM_CalcAnchor @0x5ad74 centres the part's top-left at anchor
  // point MINUS half its own box (per-part). WIDE: the box below is the
  // SCALED destination size (srcW*scaleX/100 @0x5dbe8-0x5dc94) but the
  // actual placement is per-case (see the wide arm); `base.left/top` is
  // only the narrow answer, overridden for wide. At scale!=100 the
  // *StretchClip565 blitters feed GM_CalcAnchor the SCALED box (ARM signed
  // /100 truncation; scale = p4<<2 / p5<<2, 100 on the proven fast path
  // @0x5bdcc-0x5bdd0). left/top are null ONLY when the child box is
  // unresolved (lenient bindings) — a never-blittable command.
  const partX = originX + part.x;              // native ANCHOR POINT (@0x8b168 asr #24)
  const partY = originY + part.y;              // native ANCHOR POINT (@0x8b16c asr #24)
  let boxWidth = anchorWidth;
  let boxHeight = anchorHeight;
  if (part.wide && Number.isInteger(boxWidth) && Number.isInteger(boxHeight)) {
    boxWidth = Math.trunc((anchorWidth * (part.param << 2)) / 100);
    boxHeight = Math.trunc((anchorHeight * (part.p5 << 2)) / 100);
  }
  const [left, top] = Number.isInteger(boxWidth) && boxWidth >= 0
    && Number.isInteger(boxHeight) && boxHeight >= 0
    ? applyAnchor(partX, partY, boxWidth, boxHeight, ANCHOR_CENTER)
    : [null, null];
  return {
    image: part.image,
    imageSlot: part.image,                     // b0 & 0x1F (@0x8b1c4, 0 in all data)
    child: part.child,
    childByteOffset: part.child * IMAGE_CHILD_STRIDE,
    container: container || null,
    width: anchorWidth,
    height: anchorHeight,
    x: partX,                                  // ANCHOR POINT — consumers must draw at left/top
    y: partY,                                  // (narrow centred; wide per-case §1.3)
    anchor: ANCHOR_CENTER,                     // the 0x12 SP_drawSprite hardcodes (PART_ANCHOR)
    anchorWidth: Number.isInteger(boxWidth) ? boxWidth : null,   // scaled box (untransposed)
    anchorHeight: Number.isInteger(boxHeight) ? boxHeight : null,
    left,                                      // narrow: x - anchorWidth>>1 (wide overrides)
    top,                                       // narrow: y - anchorHeight>>1 (wide overrides)
  };
}

/**
 * @param {any} arg
 * @returns {any}
 */
function spriteWidePart(arg) {
  const { frame, base, part } = arg;
  // DM_DrawEffect (@0x8b170, bl @0x8b0bc-@0x8b128): args p4<<2 / p5<<2 /
  // p6<<1 / p7 verbatim with fixed selectors 5 and 0x12; mode/scale split
  // from the FINAL byte p8 (@0x8b0c8 `ands #3`, @0x8b0e0 `lsr #2`).
  // PLACEMENT is uniformly CENTRED (guest3.arm32 verification):
  // SP_drawSprite @0x8af58 -> GM_DrawImageRotateClip @0x5afcc (plain) or
  // GM_DrawImageBlendingRotateClip @0x5b27c (blend). Both call GM_CalcAnchorR @0x5add8,
  // which no-ops anchor 0x12 at angle 0/180/90/270 (only tests bits 8/0x20/1/4).
  // Angle 0 & 180 pass hard-coded anchor 0x12 to non-rotating 565 leaves:
  //   plain: mov r3,#0x12 @0x5b0dc -> GM_DrawImageMirrorClip565 @0x62498
  //   blend: mov r3,#0x12 @0x5b3a4 -> GM_DrawImageBlendingClip565 @0x607b0
  // Each leaf calls GM_CalcAnchor @0x5ad74 (`bl #0x5ad74` @0x62500 and @0x60860),
  // which for 0x12 subtracts w>>1 and h>>1. Rotated (90/270) and Stretch leaves
  // also invoke GM_CalcAnchor @0x5ad74.
  // Uniform rule: EVERY wide part is centred on its post-scale, post-transpose
  // footprint: (partX - footW>>1, partY - footH>>1).
  const boxWidth = base.anchorWidth;
  const boxHeight = base.anchorHeight;
  const partX = base.x;
  const partY = base.y;
  const angle = part.p6 << 1;
  const blend = part.p8 >> 2;
  const transposed = angle === 90 || angle === 270;
  const footW = Number.isInteger(boxWidth) ? (transposed ? boxHeight : boxWidth) : null;
  const footH = Number.isInteger(boxHeight) ? (transposed ? boxWidth : boxHeight) : null;
  const resolved = Number.isInteger(footW) && Number.isInteger(footH);
  const [placedLeft, placedTop] = !resolved
    ? [null, null] // unresolved box -> no blit coordinate (fail closed)
    : applyAnchor(partX, partY, footW, footH, ANCHOR_CENTER);
  frame.parts.push({
    ...base,
    op: 'drawEffect',
    mode: EFFECT_MODE[part.p8 & 3],
    mirror: (part.p8 & 3) !== 0,             // effect mode 8/4 = DM_DrawImageMirror flips
    scale: blend,
    alpha255: part.p7,
    angle,
    transposed,
    boxW: Number.isInteger(footW) ? footW : null,   // blit footprint (post-transpose)
    boxH: Number.isInteger(footH) ? footH : null,
    left: placedLeft,                        // native placement: top-left or centred
    top: placedTop,
    effectArgs: part.effectArgs,
    effectParams: {
      arg4: part.param << 2,
      arg5: part.p5 << 2,
      arg6: part.p6 << 1,
      arg7: part.p7,
      p8: part.p8,
    },
  });
}

/*
 * Build the draw-command list for one (action, dir, cell) — the canvas
 * renderer's per-object per-tick work, the direct RoP2 `drawSpriteCell` shape
 * with 24-byte child addressing. Parts carry the native ANCHOR POINT in
 * `x`/`y` and the DRAW BOX top-left in `left`/`top`. Placement is per-case
 * (room-paint §1.3): NARROW parts are centred (`applyAnchor(x, y, w, h,
 * PART_ANCHOR)`); WIDE parts are TOP-LEFT at 100/100 non-grey and centred on
 * the scaled (and transposed at 90/270) box when scaled or blend-16 gray.
 * Wide parts also carry `alpha255` (the p7 byte), `scale` (p8>>2 blend slot),
 * `angle`/`transposed` and the post-transpose `boxW`/`boxH`.
 * Out-of-range cells draw cell 0 (clamp
 * @0x8afbc-0x8aff4); `drawnCell` is what the draw returns and the motion
 * state stores back.
 *
 * `extents` (optional): {extentX, extentY} u16 cell extents for the cell word
 * (runtime arrays at block+804/+1204, written by SP_loadSprite's part-scan
 * min/max + extremal-child-dimension math @0x8b788-0x8b8e8 with the 24-byte
 * stride); only consulted when the caller flags carry extent bits — room
 * objects pass ROOM_DRAW_FLAGS (0x12) where they are unused.
 *
 * `firstFrame` (default true): PORT policy for static repaints, identical to
 * RoP2's — when the clamped target is a parsed cell 0 and that cell is empty
 * (374 corpus dirs have empty leading cells), the frame shown is the FIRST
 * REAL CELL bounded by getMaxFrame; never fires on the zeroed-word quirk
 * target (`wordZero`). Pass false for raw native cell-0 behaviour.
 *
 * `bindings` (default 'lenient'): with 'strict' a drawable part whose
 * `images[b0&0x1F] + child*24` child record cannot resolve THROWS (fail
 * closed) before any state mutation, instead of emitting a never-blittable
 * command.
 *
 * Frames report `skipped: true` (drawnCell null, no parts) for an
 * out-of-range action — Objects_drawObject returns before the draw and the
 * counter store (@0x83d54-0x83d60).
 */

/**
 * @param {any} arg
 * @returns {any}
 */
function spritePushPart(arg) {
  const { frame, part, images, bindings, record, drawnCell, originX, originY } = arg;
  let sticky = arg.sticky;
  if (part.skip) return sticky; // 0x7F: consumed 4 bytes (0x8b1a0), emits nothing
  const entry = images ? images[part.image] : null;
  if (entry) sticky = entry;                   // sticky-null @0x8b1d8-0x8b1dc
  const { container, childRecord } = resolvePartImage3(images, part, sticky);
  if (bindings === 'strict' && !childRecord) {
    // Native keeps reading `container + child*24` past the container's real
    // children (stride @0x8b1fc) — a malformed binding is silent memory
    // garbage there. The port fails closed BEFORE mutating anything.
    throw new Error(`rop3 sprite: ${record.name} cell ${drawnCell} part ${frame.parts.length}: `
      + `images[${part.image}]+child*${IMAGE_CHILD_STRIDE} (child ${part.child}) does not resolve `
      + `(container ${container ? 'present' : 'MISSING'})`);
  }
  const base = buildSpritePartBase({ part, container, childRecord, originX, originY });
  if (part.wide) spriteWidePart({ frame, base, part });
  else {
    const { op, mode } = NARROW_OPS[part.type];
    frame.parts.push({ ...base, op, mode, mirror: part.type !== 0 });
  }
  return sticky;
}

export function drawSpriteCell3(/** @type {any} */ record, /** @type {any} */ images, /** @type {any} */ {
  action = 0, dir = 0, cell = 0, x = 0, y = 0,
  flags = ROOM_DRAW_FLAGS, extents = null, firstFrame = true, bindings = 'lenient',
} = {}) {
  const runtime = resolveRuntimeTarget3(record, action, dir, cell);
  if (runtime.skipped) {
    // Objects_drawObject @0x83d54-0x83d60: return before the draw call.
    return {
      op: 'sprite', name: record.name, action, dir, drawnCell: null, wordZero: false,
      skipped: true, x, y, flags, parts: [], box: null,
    };
  }
  let { drawnCell } = runtime;
  let target = runtime.target;
  if (firstFrame && !runtime.wordZero && drawnCell === 0 && !cellHasDrawables3(target)) {
    const first = firstNonEmptyCell3(record, action, dir);
    if (first > 0) {
      drawnCell = first;
      target = getCell3(record, action, dir, drawnCell);
    }
  }
  const /** @type {any} */ frame = {
    op: 'sprite', name: record.name, action, dir, drawnCell, wordZero: runtime.wordZero,
    skipped: false, x, y, flags, parts: [], box: target ? target.box : null,
  };
  if (!target || target.partCount === 0) return frame;

  const { originX, originY } = spriteOrigin({ x, y, flags, extents });

  let sticky = null;
  for (const part of target.parts) {
    sticky = spritePushPart({ frame, part, images, sticky, bindings, record, drawnCell, originX, originY });
  }
  return frame;
}

/**
 * One full render tick exactly like Objects_drawObject(kind, ...): draw the
 * current cell, store the returned cell back, then advance. Mutates `state`
 * EXCEPT for an out-of-range action, where native returns before the draw and
 * the counter store and `state` stays untouched (frame.skipped === true).
 * `kind`: 'object' = room sprite (record+0x44, every frame), 'cursor' =
 * overlay/cursor (desc+0x1A, `(MainFrame counter & 1) === 0` gated via
 * `gateOpen`), 'particle' = `po/` popup (slot+0x40, unconditional +1).
 */
export function stepSprite3(/** @type {any} */ record, /** @type {any} */ state, /** @type {any} */ images, /** @type {any} */ {
  action = 0, dir = 0, x = 0, y = 0, flags = ROOM_DRAW_FLAGS,
  kind = 'object', animate = true, gateOpen = true, extents = null,
  firstFrame = true, bindings = 'lenient', policy = null,
} = {}) {
  const frame = drawSpriteCell3(record, images, {
    action, dir, cell: state.cell, x, y, flags, extents, firstFrame, bindings,
  });
  if (frame.skipped) return frame;
  advanceMotion3(state, record, action, dir, frame.drawnCell, { kind, animate, gateOpen, policy });
  return frame;
}

/** Canvas fraction for one emitted draw op through the RoP3 alpha guard
 * (divisor picked from the field NAME: `*Pct` 0..100 vs `*255` 0..255). */
export function frameAlphaFraction(/** @type {any} */ op, /** @type {any} */ site = 'rop3 sprite op') {
  return alphaFraction(op, site);
}

/* ------------------------------------------------------- room scene layers */

/* Map_drawMap @0x751f4 per-frame layer order (see the file header sites).
 * `objects` = def list: kind-3 sno sprite instances merged with kind-2 door
 * descs (emitted, NEVER drawn — Objects_drawObject dispatch @0x83ac8-0x83af0
 * only handles 1/3/5), s16-y ascending. `overlays` = top list: kind-1 sao
 * overlays, s16-y ascending, half-rate gated advance. NEW in RoP3: the
 * `bgi` layer is Map_drawBgi (@0x75330, the bgi/ bank) BEFORE the room image
 * itself (Map_drawMapImg @0x7533c); kind-5 particle popups ride the walk
 * (@0x75840) and ParticleOnIdle @0x763cc. */
export const /** @type {any} */ ROOM_DRAW_SEQUENCE = Object.freeze({
  layers: Object.freeze(['bgFill', 'bgi', 'mapImg', 'objects', 'overlays', 'fgi', 'cursor', 'screenFx']),
  spriteKind: 3,
  doorKind: 2,
  overlayKind: 1,
  particleKind: 5,
});

/* LinkedList_sort @0x6d1f4 comparator (@0x6d218-0x6d224): node+2 (the
 * placement's u16 y read as SIGNED s16) ASCENDING; ties keep insertion order
 * (LinkedList_addNodes @0x6d340 appends at the tail of equal keys), so equal-y
 * entries keep their wire/load sequence. */
export function sortByNativeDrawOrder3(/** @type {any} */ entries, /** @type {any} */ keyOf = (/** @type {any} */ e) => e.y) {
  return entries
    .map((/** @type {any} */ entry, /** @type {any} */ seq) => ({ entry, seq }))
    .sort((/** @type {any} */ a, /** @type {any} */ b) => (s16(keyOf(a.entry)) - s16(keyOf(b.entry))) || (a.seq - b.seq))
    .map((/** @type {any} */ w) => w.entry);
}

/*
 * Native room draw order for one mf room. Objects_loadObject @0x84334 tail
 * inserts into the lists in this order: makeDefList @0x6d460 (@0x84998),
 * sprites FIRST (count at ms+8, loop @0x849a8-0x849d8), then doors
 * (count ms+7, loop @0x849e8-0x84a28), then makeTopList @0x6d490 (@0x84a2c)
 * with the kind-1 overlay placements (@0x84a3c-0x84a70), then
 * makeParList @0x6d430 (@0x84a74, particles). Map_drawMap walks def
 * (@0x75340) before top (@0x75604).
 * `sprites` = room.sprites (kind 3), `doors` = room.doors (kind 2),
 * `overlays` = room.objects.default ++ top ++ bottom in THAT wire order.
 * Returns the ordered draw plan entries { layer, kind, entry }.
 */
export function nativeRoomDrawOrder3(/** @type {any} */ { sprites = [], doors = [], overlays = [] }) {
  const yOf = (/** @type {any} */ plan) => plan.entry.y;
  const objects = sortByNativeDrawOrder3([
    ...sprites.map((/** @type {any} */ entry) => ({ layer: 'objects', kind: ROOM_DRAW_SEQUENCE.spriteKind, entry })),
    ...doors.map((/** @type {any} */ entry) => ({ layer: 'objects', kind: ROOM_DRAW_SEQUENCE.doorKind, entry })),
  ], yOf);
  const overlayList = sortByNativeDrawOrder3(
    overlays.map((/** @type {any} */ entry) => ({ layer: 'overlays', kind: ROOM_DRAW_SEQUENCE.overlayKind, entry })),
    yOf,
  );
  return [...objects, ...overlayList];
}

/*
 * Native room-object draw ORIGIN — the x/y arguments Map_drawMap passes to
 * Objects_drawObject: the camera delta (showX − camX, showY − camY) is
 * computed ONCE per frame from mapState u16s — ms+8/ms+0xa minus
 * ms+0x14/ms+0x16 (@0x752e8-0x75308, `rsb` pairs, u16-masked, stored at
 * @0x75320-0x75328) — then added to the placement u16 plus the s8
 * mapState fine bytes ms+0x6c/ms+0x6d (@0x75394-0x753b0 def walk,
 * @0x75488-0x754a4, @0x75650-0x75670 top walk, @0x757ac-0x757e4) with the
 * s16 wrap at the call (lsl/lsr #0x10 then asr #0x10). RoP2 used the same
 * formula with the fine bytes at ms+0x22/0x23 — camera math UNCHANGED,
 * the field moved. `view` carries showX/showY/camX/camY; `mapStateOffset`
 * is the ms+0x6c/0x6d s8 pair (usually 0,0).
 */
export function roomObjectDrawOrigin3(/** @type {any} */ worldX, /** @type {any} */ worldY, /** @type {any} */ view, /** @type {any} */ mapStateOffset = { x: 0, y: 0 }) {
  return {
    x: s16((worldX & 0xffff) + s8(mapStateOffset.x) + (s16(view.showX) - s16(view.camX))),
    y: s16((worldY & 0xffff) + s8(mapStateOffset.y) + (s16(view.showY) - s16(view.camY))),
  };
}
