/** GAME-PACK 2 (RoP2) sprite frame/motion model — `SP_loadSprite @0x72440`
 * grammar, `SP_drawSprite @0x71fc4` / `SP_drawSpriteEff @0x71a20` addressing
 * and `Objects_drawObject @0x6d6b4` motion.
 *
 * Grammar is byte-verified against `.analysis/rop2/spec-sprites/`
 * (sprite-grammar.md; 351/351 definitions parse to exact EOF, see
 * tests/rop2-sprite-render.test.js which reproduces sprites-parsed.json from
 * wire bytes parsed by THIS module).
 *
 *   record := flags u8 (bit7=hasCollision, low7=N) | table[N] | G u8 actions
 *            | per action: dirCount s8 (<=4; <=0 = empty)
 *            | per dir: cellCount u8
 *            | per cell: partCount s8 | parts (4B narrow / 9B wide bit7 /
 *              4B 0x7F skip) | collision box when hasCollision
 *              (colX s8 == -1 ? 1B : colX,colY,colW,colH 4B s8)
 *
 * Motion: action -> direction (<=4) -> cell (anim frame; word index
 * 50*dir+cell inside a per-action 401-word region at block+0x1c+action*0x644
 * — SP_drawSprite 0x7203c-0x7205c, cells >=50 spill into the next dir's
 * 50-word region, native quirk preserved, see `wordIndex`) -> parts.
 *
 * Tick rule (Objects_drawObject @0x6d6b4, driver GameFrame_Render 0x45854-0x45858
 * -> Map_drawMap walk calling with animate=0 at 0x5f284/0x5f36c/0x5f550/0x5f694):
 *   - kind 3 (room `sno` sprites, cell counter at record+0x44, 0x6d7cc/0x6d7f4):
 *     the cell advances +1 on EVERY drawn frame;
 *   - kind 1 (`sao` overlays + cursors, cell counter at desc+0x1A, 0x6d948):
 *     the advance is gated by `MainFrame_Get()->counter & 1` (0x6d97c-0x6d9a8;
 *     the counter increments once per main frame at 0x5bfa4-0x5bfb4, resetting
 *     past 1000), so the cell advances once every 2nd frame.
 * The old "cell advances every 2nd tick" note is therefore only true on the
 * kind-1 path; room sprites animate at full rate.
 *
 * Hold byte (desc+0x19; 0x6d814/0x6d9c0): 0 = animate with end detection,
 * 1 = animate but NEVER detect the end (infinite loop — this is what
 * Objects_loadObject writes for every loaded object, 0x6de0c kind1 /
 * 0x6e1cc kind3), 0xFF = frozen (no advance; only reached from hold=0 at the
 * end). End: kind 3 sets hold=0xFF AND clamps the counter to maxFrame (single
 * playback freezes on the last cell, 0x6d84c-0x6d870); kind 1 sets hold=0xFF
 * WITHOUT rewriting the counter (0x6d9e0-0x6d9ec) so the overrun cell clamps
 * to 0 in the next draw and the animation loops from cell 0. There is no
 * automatic action fallback: state is only reset by Objects_setMotion
 * @0x6d2b4 (desc+0x17=action, +0x19=hold, +0x1A=0, record+0x44=0), driven by
 * EventMgr_setObjScript 0x3ae68 / GameData_setNpcObjectIdx 0x41d9c.
 *
 * Out-of-range action (s8 desc+0x17 >= s8 block+0x10 action count,
 * 0x6d7a0-0x6d7c0): Objects_drawObject returns BEFORE drawing — no parts,
 * counter not stored, no advance (see `resolveRuntimeTarget`). A zeroed
 * runtime word (unused dir / empty action / cell 0 of a cellCount-0 dir in
 * the calloc'd 401-word region) is a valid blob offset 0: the draw emits the
 * record's FIRST parsed cell (SP_drawSprite 0x72050-0x720b0; grammar §0).
 *
 * Room scene draw order (Map_drawMap @0x5f0a8): background fill
 * (DM_FillRectRGB 0x5f0d0) -> bgi room image (Map_drawMapImg 0x5f1e0) ->
 * def list = sprites+doors Y-sorted (0x5f1f0, LinkedList_sort key node+2,
 * 0x5b194-0x5b1f0) -> top list = overlays Y-sorted (0x5f4b8) -> fgi
 * (Map_drawFgi via 0x603f8) / flashlight mask (0x603ac) + cursor
 * (Cursor_drawCursor 0x5f6e4) -> screen effects (EventMgr_Render:
 * drawSkyImg/drawScreenEffect 0x3fbd8-0x3fbe8, GameFrame UI afterwards).
 * Sprite screen origin = u16 world x + s8 mapState+0x22 + (Map_getShowX
 * [ms+8] - Map_getCameraX [ms+0x14]) (0x5f190-0x5f198 + 0x5f338-0x5f354;
 * identical formula in Cursor_drawCursor 0x30ee8-0x30f78) — see
 * `roomObjectDrawOrigin`.
 *
 * Nothing here touches the DOM: `drawSpriteCell()` returns the ordered
 * draw-command list a canvas renderer consumes, mirroring how RoP1's scene
 * emits `{op:'sprite', parts:[{image,x,y}]}` and `renderer.drawSpriteParts`
 * (src/render/renderer.js:322) executes it.
 */

import { ANCHOR_CENTER, applyAnchor } from '../../../platform/primitives/anchors.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../core/patches/policy.js';

/** GbmImage child records inside an image container are 16 bytes apart. */
export const IMAGE_CHILD_STRIDE = 16;

/** Narrow part b0 value marking a 4-byte skip record (no draw op). */
export const PART_SKIP_BYTE = 0x7F;

/** Caller flag byte (SP_drawSprite stack arg 8, tested at 0x72060-0x72338). */
export const DRAW_FLAGS = {
  EXTENT_Y_POS: 0x01,  // y += s16(extentY(word)) >> 1   (0x72074-0x72088)
  EXTENT_Y_NEG: 0x04,  // y -= (extentY >> 1)            (0x7230c-0x7232c)
  EXTENT_X_POS: 0x08,  // x += s16(extentX(word)) >> 1   (0x7208c-0x720ac)
  EXTENT_X_NEG: 0x20,  // x -= (extentX >> 1)            (0x72330-0x72358)
};

/** Room objects always draw plain-positioned (Objects_drawObject passes
 * #0x12 at 0x6d7e0/0x6d960; extent bits stay clear so extents are unused). */
export const ROOM_DRAW_FLAGS = 0x12;

/** DM_DrawEffect mode/scale selector for wide parts. The grammar doc says
 * "p4&3"; the disasm reads the wide part's FINAL byte (p8): SP_drawSprite
 * 0x72124 `ldrb r0,[r4,lr]` with lr = partStart+8, 0x72134 `ands r0,#3` ->
 * mode, 0x72154 `lsr r0,#2` -> scale. Effect size/offset args are
 * p4<<2 (0x7213c), p5<<2 (0x72140), p6<<1 (0x72150), p7 verbatim (0x7214c). */
export const EFFECT_MODE = { 0: 0x10, 1: 8, 2: 4, 3: 4 };

/** Anchor SP_drawSprite hardcodes for EVERY part path into the GM/DM blit
 * family (RoP2: `mov r0,#0x12 @0x72184 / str r0,[sp,#0x28] @0x72194` and
 * `mov r0,#0x12 @0x7228c / str r0,[sp,#0x10] @0x72290`): 0x12 =
 * HCENTER|VCENTER in GM_CalcAnchor — each part is centred on its own anchor
 * point (per-part `-(w>>1), -(h>>1)`; at scale != 100 the *StretchClip565
 * blitters centre on the SCALED destination box). NOT a mode word:
 * DM_DrawImage's flip slot is the hardcoded 0x10. */
export const PART_ANCHOR = ANCHOR_CENTER;

/** Narrow part render type (b0>>5)&3 -> blit op + DM flip slot. Type 0's
 * value is DM_DrawImage's hardcoded flip word (0x10), NOT the 0x12 anchor
 * (that is the hardcoded a9, modelled as PART_ANCHOR on every part). */
export const NARROW_OPS = {
  0: { op: 'drawImage', mode: 0x10 },
  1: { op: 'drawImageMirror', mode: 8 },
  2: { op: 'drawImageMirror', mode: 4 },
  3: { op: 'drawImageMirror', mode: 4 }, // never observed in data
};

const s8 = (v) => (v >= 128 ? v - 256 : v);
const s16 = (v) => (((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : (v & 0xffff)) | 0);

const toHex = (bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('');

/** Runtime cell-word index of a cell (SP_loadSprite writes the u32 blob
 * offset at block+4+4*word; words >=50 spill into the NEXT dir's region —
 * 117 such cells exist, max cellCount 76, harmless while that dir is unused). */
export function cellWordIndex(dir, cell) {
  return dir * 50 + cell;
}

function fail(bytes, pos, msg) {
  const error = new Error(`rop2 sprite: ${msg} at byte ${pos}/${bytes.length}`);
  error.pos = pos;
  return error;
}

function readParts(bytes, pos, count, name) {
  const parts = [];
  for (let p = 0; p < count; p += 1) {
    if (pos >= bytes.length) throw fail(bytes, pos, `${name}: part ${p} missing`);
    const b0 = bytes[pos];
    const wide = (b0 & 0x80) !== 0;
    const size = b0 === PART_SKIP_BYTE ? 4 : wide ? 9 : 4;
    if (pos + size > bytes.length) throw fail(bytes, pos, `${name}: part ${p} truncated`);
    if (b0 === PART_SKIP_BYTE) {
      parts.push({ skip: true });
    } else if (wide) {
      const rawType = (b0 >> 5) & 3;
      const tail = bytes[pos + 8];
      parts.push({
        skip: false,
        wide: true,
        type: rawType === 1 ? 1 : 2,          // normalized like the native draw (0x72238-0x72240)
        image: b0 & 0x1f,                     // always 0 in all 351 records
        child: bytes[pos + 1],
        x: s8(bytes[pos + 2]),
        y: s8(bytes[pos + 3]),
        param: bytes[pos + 4],
        p5: bytes[pos + 5],
        p6: bytes[pos + 6],
        p7: bytes[pos + 7],
        p8: tail,
        effectArgs: toHex(bytes.subarray(pos + 5, pos + 9)),
        mode: EFFECT_MODE[tail & 3],
        scale: tail >> 2,
      });
    } else {
      parts.push({
        skip: false,
        wide: false,
        type: (b0 >> 5) & 3,
        image: b0 & 0x1f,
        child: bytes[pos + 1],
        x: s8(bytes[pos + 2]),
        y: s8(bytes[pos + 3]),
      });
    }
    pos += size;
  }
  return { parts, pos };
}

/**
 * Parse one sprite definition record (the `sno`/`sao`/`s` payload bytes).
 * Returns the frame/motion model plus runtime-geometry metadata:
 * `exactEof` reproduces the spec's parsed-exact-eof property per record.
 */
export function parseSpriteRecord(bytes, name = '', opts = null) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('rop2 sprite: bytes must be a Uint8Array');
  if (bytes.length < 1) throw fail(bytes, 0, `${name}: empty record`);
  const flagsByte = bytes[0];
  const hasCollision = (flagsByte & 0x80) !== 0;
  const tableLen = flagsByte & 0x7f;
  let pos = 1;
  if (pos + tableLen > bytes.length) throw fail(bytes, pos, `${name}: table truncated`);
  const table = Array.from(bytes.subarray(pos, pos + tableLen));
  pos += tableLen;
  if (pos >= bytes.length) throw fail(bytes, pos, `${name}: missing action count`);
  const actionCount = bytes[pos];
  pos += 1;

  const actions = [];
  let origin = -1; // first F byte of the record (blob-offset fixed point)
  for (let g = 0; g < actionCount; g += 1) {
    if (pos >= bytes.length) throw fail(bytes, pos, `${name}: action ${g} header missing`);
    const dirCount = s8(bytes[pos]);
    pos += 1;
    const dirs = [];
    actions.push({ index: g, dirCount, empty: dirCount <= 0, dirs });
    if (dirCount <= 0) continue; // empty action: nothing follows
    for (let j = 0; j < dirCount; j += 1) {
      if (pos >= bytes.length) throw fail(bytes, pos, `${name}: act${g} dir${j} header missing`);
      const cellCount = bytes[pos];
      pos += 1;
      const cells = [];
      dirs.push({ index: j, cellCount, cells });
      if (cellCount === 0) continue; // empty dir: nothing follows
      for (let k = 0; k < cellCount; k += 1) {
        if (pos >= bytes.length) throw fail(bytes, pos, `${name}: act${g} dir${j} cell${k} F missing`);
        if (origin < 0) origin = pos;
        const cellStart = pos;
        const partCount = s8(bytes[pos]);
        pos += 1;
        const { parts, pos: afterParts } = readParts(bytes, pos, Math.max(partCount, 0), name);
        pos = afterParts;
        let box = null;
        if (hasCollision) {
          if (pos >= bytes.length) throw fail(bytes, pos, `${name}: act${g} dir${j} cell${k} box missing`);
          const colX = s8(bytes[pos]);
          pos += 1;
          box = { colX };
          if (colX !== -1) {
            if (pos + 3 > bytes.length) throw fail(bytes, pos, `${name}: act${g} dir${j} cell${k} box body missing`);
            box.colY = s8(bytes[pos]);
            box.colW = s8(bytes[pos + 1]);
            box.colH = s8(bytes[pos + 2]);
            pos += 3;
          }
        }
        cells.push({
          index: k,
          wordIndex: cellWordIndex(j, k),
          blobOffset: cellStart - origin,
          partCount: Math.max(partCount, 0),
          parts,
          box,
        });
      }
    }
  }

  const record = {
    name,
    byteLength: bytes.length,
    consumed: pos,
    exactEof: pos === bytes.length,
    header: { flagsByte, hasCollision, tableLen, table, actionCount },
    partStreamOrigin: origin,
    actions,
    collision: null,
  };
  record.getMaxFrame = (action, dir) => getMaxFrame(record, action, dir);
  record.getCell = (action, dir, cell) => getCell(record, action, dir, cell);
  if (hasCollision) record.collision = simulateRuntimeCollision(record, opts);
  return record;
}

/** `SP_getMaxFrame @0x719b4`: `ldrb` cellCount, `sub #1`, s8 sign-extended
 * (`lsl #0x18; asr #0x18` @0x719cc-0x719d0) — so cellCount 0 yields -1 and the
 * native compares/returns it as s8. Invalid action/dir reads a zeroed block
 * byte -> -1. */
export function getMaxFrame(record, action, dir) {
  if (action < 0) return -1;
  const act = record.actions[action];
  if (!act || act.empty || dir < 0 || dir >= act.dirCount) return -1;
  return s8(act.dirs[dir].cellCount - 1);
}

/** Cell lookup; null when the addressing is out of range. */
export function getCell(record, action, dir, cell) {
  const act = record.actions[action];
  if (!act || act.empty || dir < 0 || dir >= act.dirCount) return null;
  const dr = act.dirs[dir];
  if (cell < 0 || cell >= dr.cells.length) return null;
  return dr.cells[cell];
}

/** True when a cell puts at least one blit on screen (a cell whose parts are
 * all 0x7F skip records is as empty as F==0: the draw loop emits nothing). */
export function cellHasDrawables(cell) {
  return !!cell && cell.partCount > 0 && cell.parts.some((p) => !p.skip);
}

/** Index of the first cell of (action, dir) with drawable parts within
 * [0, getMaxFrame], -1 when the whole direction is empty. 11 dirs in the
 * corpus have empty leading cells (e.g. `sao/SPR_AO_00` action 2 cell 0,
 * `s/SPR_EVT_05` action 0 cells 0..17) — the animation's first real frame
 * is at a cell index > 0. */
export function firstNonEmptyCell(record, action, dir) {
  const maxFrame = getMaxFrame(record, action, dir);
  const dr = record.actions[action]?.dirs[dir];
  if (!dr) return -1;
  for (let k = 0; k <= maxFrame && k < dr.cells.length; k += 1) {
    if (cellHasDrawables(dr.cells[k])) return k;
  }
  return -1;
}

/**
 * Runtime per-action collision arrays, reproducing the native overwrite
 * quirk (sprite-grammar.md §2, SP_loadSprite per-cell box writes):
 * colX[action] = LAST parsed cell wins (all cells refresh it);
 * colY/colW/colH[action] refresh only on a dir's FIRST cell (k==0) whose
 * colX != -1 — so multi-cell dirs only refresh X, single-cell dirs refresh all.
 */
function resolveSimulatedCollisionBox(colX, colY, colW, colH, record, opts) {
  if (colX === -1 && (colY !== 0 || colW !== 0 || colH !== 0)
    && applyRoP2Patch(resolveRoP2PatchPolicy(opts?.policy ?? null), 'ROP2-B17', 'SP_loadSprite:colX-sentinel', { name: record?.name ?? '' })) {
    return { colX: 0, colY: 0, colW: 0, colH: 0 };
  }
  return { colX, colY, colW, colH };
}

export function simulateRuntimeCollision(record, opts = null) {
  if (!record.header.hasCollision) return null;
  const out = [];
  for (const act of record.actions) {
    // runtime arrays are zero-initialised u16[G]; cells overwrite them as parsed
    let colX = 0;
    let colY = 0;
    let colW = 0;
    let colH = 0;
    if (!act.empty) {
      for (const dr of act.dirs) {
        for (const c of dr.cells) {
          if (!c.box) continue;
          colX = c.box.colX; // every cell refreshes colX (last wins)
          if (c.index === 0 && c.box.colX !== -1) {
            colY = c.box.colY;
            colW = c.box.colW;
            colH = c.box.colH;
          }
        }
      }
    }
    out.push(resolveSimulatedCollisionBox(colX, colY, colW, colH, record, opts));
  }
  return out;
}

/** B17-suppressed (all-zero) or raw mixed-sentinel (`colX=-1` with a live
 * Y/W/H component) collision for one action. */
function isMixedSentinelCollision(base) {
  const suppressed = base.colX === 0 && base.colY === 0 && base.colW === 0 && base.colH === 0;
  const rawMixed = base.colX === -1 && (base.colY !== 0 || base.colW !== 0 || base.colH !== 0);
  return suppressed || rawMixed;
}

function isInteractiveEventId(eventId) {
  return Number.isInteger(eventId) && eventId >= 0 && eventId !== 0xfc19;
}

/** A first-cell box is restorable only when the action still ends on the
 * sentinel, and the box has positive integer dimensions/origin. */
function isValidMixedFirstCellBox(lastColX, firstBox) {
  if (lastColX !== -1 || !firstBox) return false;
  if (!(firstBox.colW > 0 && firstBox.colH > 0)) return false;
  return Number.isInteger(firstBox.colX) && Number.isInteger(firstBox.colY);
}

function findMixedFirstCellBox(record, action) {
  const act = record?.actions?.[action];
  if (!act || act.empty || !Array.isArray(act.dirs)) return null;
  let firstBox = null;
  let lastColX = null;
  for (const dr of act.dirs) {
    for (const c of dr.cells) {
      if (!c.box) continue;
      lastColX = c.box.colX;
      if (c.index === 0 && c.box.colX !== -1) firstBox = c.box;
    }
  }
  return isValidMixedFirstCellBox(lastColX, firstBox) ? firstBox : null;
}

/**
 * Placed-object collision resolver shared by `world-input.js` and `room.js` cull.
 * Returns `record.collision[action]` by default; only when B17 suppressed (or
 * would suppress) a mixed valid-first-cell / later-sentinel box on an interactive
 * placement with positive first-cell dimensions, restores that first cell's box.
 */
export function resolvePlacedSpriteCollision(record, action, eventId, policy = null) {
  const base = Number.isInteger(action) && action >= 0 ? (record?.collision?.[action] ?? null) : null;
  if (!base) return null;
  if (!isMixedSentinelCollision(base)) return base;
  if (!isInteractiveEventId(eventId)) return base;
  const firstBox = findMixedFirstCellBox(record, action);
  if (!firstBox) return base;
  if (!applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B17', 'Objects_getEvtObjCol:preserve-mixed-first-cell-box', {
    name: record?.name ?? '', action, eventId,
  })) {
    return base;
  }
  return { colX: firstBox.colX, colY: firstBox.colY, colW: firstBox.colW, colH: firstBox.colH };
}

/* ------------------------------------------------------------------ motion */

/** Hold byte (desc+0x19) regimes, Objects_drawObject 0x6d814-0x6d874 (kind 3)
 * and 0x6d9c0-0x6d9ec (kind 1):
 *  0   animate, end detection on  (Objects_setMotion @0x6d2b4 scripted value;
 *      kind 3 freezes at maxFrame once the end is reached)
 *  1   animate, end detection off (Objects_loadObject loader default for EVERY
 *      placed object: 0x6de0c kind1 / 0x6e1cc kind3 — room sprites loop forever)
 *  255 frozen: no advance at all (0x6d81c; written by the end path via `mvn`) */
export const MOTION_HOLD = Object.freeze({ ANIMATED: 0, LOADER: 1, FROZEN: 0xff });

/** Loader default (0x6de0c/0x6e1cc): every placed room object/overlay starts
 * action 0, dir 0, cell 0, hold = 1 -> animates and loops forever. */
export function createLoadedMotionState() {
  return { cell: 0, hold: MOTION_HOLD.LOADER };
}

/** Motion state for a scripted `Objects_setMotion(kind, slot, action, hold)`
 * reset (0x6d2b4: desc+0x19=hold, +0x1A=0, record+0x44=0). Default hold 0 =
 * "animate with end detection"; pass MOTION_HOLD.LOADER for the native
 * placed-object default (or use `createLoadedMotionState`). */
export function createMotionState({ hold = 0 } = {}) {
  return { cell: 0, hold };
}

/**
 * SP_drawSprite cell selection (0x72024-0x72058): cells outside
 * [0, maxFrame] draw cell 0 and the function RETURNS 0 — the caller stores
 * that back into the counter (Objects_drawObject 0x6d7f4 `strb r0,[r7,#0x44]`).
 */
export function resolveDrawnCell(record, action, dir, cell) {
  const maxFrame = getMaxFrame(record, action, dir);
  if (maxFrame < 0) return { maxFrame, drawnCell: 0, valid: false };
  if (cell < 0 || cell > maxFrame) return { maxFrame, drawnCell: 0, valid: false };
  return { maxFrame, drawnCell: cell, valid: true };
}

/** The record's first parsed cell — the one at blob offset 0 (partStreamOrigin
 * byte, SP_loadSprite copies the part stream verbatim). SP_drawSprite reads the
 * cell word's u32 blob offset without any "is it written" test (0x72050-0x72068):
 * an unwritten word (unused dir, cellCount-0 dir, dirCount<=0 action) is 0 =
 * this cell, so such addressing draws the first parsed cell's parts. */
export function firstParsedCell(record) {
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

/**
 * Full native addressing decision for one draw call, mirroring
 * Objects_drawObject + SP_drawSprite/SP_drawSpriteEff entry order:
 *  - s8(action) >= s8(actionCount) -> SKIPPED: Objects_drawObject returns at
 *    0x6d7b4-0x6d7c0 BEFORE the draw; nothing is emitted and the counter is
 *    not stored or advanced;
 *  - dir < 0 -> SP_drawSprite returns 0 before addressing (0x71ff4-0x72008):
 *    drawnCell 0 (stored back by the caller), no parts;
 *  - cell clamped to 0 when outside [0, maxFrame] (s8 semantics);
 *  - parsed cell for the clamped (action, dir, drawnCell), else the zeroed
 *    word's blob offset 0 -> `firstParsedCell` (native quirk; `cell` is then
 *    reported with `wordZero: true`).
 */
export function resolveRuntimeTarget(record, actionArg, dirArg, cell) {
  const action = s8(actionArg);            // ldrsb desc+0x17 (0x6d7b8)
  const dir = s8(dirArg);                  // ldrsb desc+0x18 (0x6d7d0)
  const actionCount = s8(record.header.actionCount); // SP_getActionCnt ldrsb (0x719d8)
  if (action < 0 || action >= actionCount) {
    return { skipped: true, maxFrame: -1, drawnCell: null, target: null, wordZero: false };
  }
  const { maxFrame, drawnCell } = resolveDrawnCell(record, action, dir, cell);
  if (dir < 0) return { skipped: false, maxFrame, drawnCell: 0, target: null, wordZero: false };
  const target = getCell(record, action, dir, drawnCell);
  if (target) return { skipped: false, maxFrame, drawnCell, target, wordZero: false };
  const wordTarget = firstParsedCell(record);
  return { skipped: false, maxFrame, drawnCell: 0, target: wordTarget, wordZero: !!wordTarget };
}

/**
 * Advance the motion state after one draw, faithful to Objects_drawObject.
 * kind 'object' (room `sno` sprites, cell at record+0x44, 0x6d7f8-0x6d874):
 * advances every drawn frame; hold=1 (loader default) loops forever, hold=0
 * freezes permanently at maxFrame via the hold byte once the counter passes
 * the end.
 * kind 'cursor' (`sao` overlays / cursors, cell at desc+0x1A, 0x6d974-0x6d9f0):
 * advance is skipped while `gateOpen === false` (MainFrame counter bit0 set,
 * 0x6d984 — every-other-frame motion, `gateOpen` must be
 * `(mainFrameCounter & 1) === 0`); at the end the hold byte is set WITHOUT
 * rewriting the counter and the increment precedes the hold check, so overrun
 * cells clamp to 0 inside the next draw and the animation keeps cycling
 * 0..maxFrame instead of freezing (native quirk).
 */
export function advanceMotion(state, record, action, dir, drawnCell, options = {}) {
  const { kind = 'object', animate = true, gateOpen = true } = options;
  const maxFrame = getMaxFrame(record, action, dir);
  state.cell = drawnCell;                 // strb r0 of the draw return value
  state.drawnCell = drawnCell;            // pre-step snapshot for live room paint (S03-11)
  if (!animate) return state;
  if (kind === 'object') {
    if (state.hold === 0xff) return state; // frozen (0x6d81c)
    state.cell = (drawnCell + 1) & 0xff;   // u8 wrap (0x6d828-0x6d830)
    if (state.hold !== 0) return state;    // (0x6d834)
    if (((state.cell << 24) >> 24) > maxFrame) { // s8 compare (0x6d84c-0x6d854)
      state.hold = 0xff;                   // mvn/strb (0x6d858-0x6d85c)
      state.cell = maxFrame & 0xff;        // strb r0 of SP_getMaxFrame (0x6d870)
    }
    return state;
  }
  // cursor path: the increment happens BEFORE the hold check (0x6d98c-0x6d9a8),
  // gated only by MainFrame counter bit0 (0x6d97c-0x6d988); once hold is set
  // the end check is gone, so overrun cells keep cycling (SP_drawSprite clamps
  // them to 0 -> loops).
  if (gateOpen) state.cell = (state.cell + 1) & 0xff;
  if (state.hold !== 0) return state;
  if (((state.cell << 24) >> 24) > maxFrame) state.hold = 0xff; // s8 compare, NO counter rewrite
  return state;
}

/* ------------------------------------------------------------------- draw */

/** Container child resolution: `images[b0 & 0x1f] + child*16` (16-byte Gbm
 * records: +0 pixels, +4 w, +8 h). Containers are `{children:[...]}` (or bare
 * arrays). `childByteOffset` is the native address delta inside the container. */
export function resolvePartImage(images, part, previous = null) {
  const entry = images ? images[part.image] : null;
  // native sticky: `movne r6, r3` (0x72258) — a null slot keeps the previous
  // part's container; slot 0 is always loaded by the callers, so data never hits it.
  const container = entry || previous;
  const children = Array.isArray(container) ? container : container?.children || null;
  const childRecord = children && children[part.child] !== undefined
    ? children[part.child] : null;
  return { container: container || null, childRecord };
}

/**
 * Compute runtime per-cell extents for an action/dir/cell
 * (SP_loadSprite @0x72440, lines 0x72698-0x72920):
 *
 *   extentX = (max_dx + width_of_child_with_max_dx) - min_dx
 *   extentY = (max_dy + height_of_child_with_max_dy) - min_dy
 *
 * Narrow parts (4B) and wide parts (9B) contribute their s8 dx/dy offsets;
 * 0x7F skip records do not contribute. Unused/empty cells return { extentX: 0, extentY: 0 }.
 */
export function computeCellExtents(record, images, action = 0, dir = 0, cell = 0) {
  const act = record?.actions?.[action];
  if (!act) return { extentX: 0, extentY: 0 };
  const d = act.dirs?.[dir];
  if (!d) return { extentX: 0, extentY: 0 };
  const c = d.cells?.[cell];
  if (!c || !c.parts || c.parts.length === 0) return { extentX: 0, extentY: 0 };

  let minX = 999;
  let maxX = 0;
  let maxXChild = 0;
  let minY = 999;
  let maxY = 0;
  let maxYChild = 0;
  let sticky = null;

  for (const part of c.parts) {
    if (part.skip) continue;
    const entry = images ? images[part.image] : null;
    if (entry) sticky = entry;

    if (part.x < minX) minX = part.x;
    if (part.y < minY) minY = part.y;
    if (part.x > maxX) {
      maxX = part.x;
      maxXChild = part.child;
    }
    if (part.y > maxY) {
      maxY = part.y;
      maxYChild = part.child;
    }
  }

  const container = sticky || (images ? images[0] : null);
  const children = Array.isArray(container) ? container : container?.children;
  const childX = children ? children[maxXChild] : null;
  const childY = children ? children[maxYChild] : null;
  const w = childX ? (childX.width ?? childX.w ?? 0) : 0;
  const h = childY ? (childY.height ?? childY.h ?? 0) : 0;

  const extentX = (maxX + w) - minX;
  const extentY = (maxY + h) - minY;
  return {
    extentX: extentX > 0 ? extentX : 0,
    extentY: extentY > 0 ? extentY : 0,
  };
}

/**
 * Build the draw-command list for one (action, dir, cell) — the canvas
 * renderer's per-object per-tick work. Parts carry the native ANCHOR POINT
 * in `x`/`y` and the DRAW BOX top-left in `left`/`top` (per-part centring:
 * `applyAnchor(x, y, anchorWidth, anchorHeight, PART_ANCHOR)` — consumers
 * blit at left/top; wide parts anchor on the scaled destination box).
 * Out-of-range cells draw cell 0
 * (SP_drawSprite clamp); the returned `drawnCell` is what the native draw
 * function returns and the object motion state stores back.
 *
 * `extents` (optional): {extentX, extentY} u16 cell extents for the cell word
 * (runtime arrays at struct+804/+1204); only consulted when the caller flags
 * carry extent bits — room objects pass ROOM_DRAW_FLAGS (0x12) where they are
 * unused. The native extent VALUES come from SP_loadSprite range math and are
 * still untraced (spec §7.3); the port supplies them when parity demands.
 *
 * `firstFrame` (default true): first-frame selection (PORT policy for static
 * repaints, off the native byte path). When the clamped target is a parsed
 * cell 0 and that cell is empty (all cells drawable only from index > 0 —
 * `sao/SPR_AO_00` action 2, `s/SPR_EVT_05` action 0, 11 dirs in the corpus),
 * the frame shown is the FIRST REAL CELL, bounded by getMaxFrame exactly like
 * the draw-time clamp range test (0x72024-0x72058 compares against
 * SP_getMaxFrame @0x719b4): the native counter starts at 0 and the same walk
 * through the in-range cells surfaces exactly this frame, so an idle/static
 * first paint must not render the empty cell 0. Pass `firstFrame: false` for
 * raw native cell-0 behaviour. The selected index is reported as `drawnCell`,
 * so `stepSprite`/`advanceMotion` continue the animation from real content.
 * The redirect never fires on the zeroed-word quirk target (`wordZero`),
 * which native renders verbatim.
 *
 * `bindings` (default 'lenient'): with 'strict' a drawable part whose
 * `images[b0&0x1F] + child*16` child record cannot resolve THROWS (fail
 * closed) instead of emitting a never-blittable command.
 *
 * Frames report `skipped: true` (drawnCell null, no parts) for an
 * out-of-range action — Objects_drawObject returns before even calling the
 * draw there (0x6d7b4-0x6d7c0), so the caller must not touch the counter.
 */
export function drawSpriteCell(record, images, {
  action = 0, dir = 0, cell = 0, x = 0, y = 0,
  flags = ROOM_DRAW_FLAGS, extents = null, firstFrame = true, bindings = 'lenient',
} = {}) {
  const runtime = resolveRuntimeTarget(record, action, dir, cell);
  if (runtime.skipped) {
    // Objects_drawObject 0x6d7b4-0x6d7c0: return before the draw call.
    return {
      op: 'sprite', name: record.name, action, dir, drawnCell: null, wordZero: false,
      skipped: true, x, y, flags, parts: [], box: null,
    };
  }
  let { drawnCell } = runtime;
  let target = runtime.target;
  if (firstFrame && !runtime.wordZero && drawnCell === 0 && !cellHasDrawables(target)) {
    const first = firstNonEmptyCell(record, action, dir);
    if (first > 0) {
      drawnCell = first;
      target = getCell(record, action, dir, drawnCell);
    }
  }
  const frame = {
    op: 'sprite', name: record.name, action, dir, drawnCell, wordZero: runtime.wordZero,
    skipped: false, x, y, flags, parts: [], box: target ? target.box : null,
  };
  if (!target || target.partCount === 0) return frame;

  let originX = x;
  let originY = y;
  const cellExtents = extents ?? ((flags & (DRAW_FLAGS.EXTENT_Y_POS | DRAW_FLAGS.EXTENT_Y_NEG
    | DRAW_FLAGS.EXTENT_X_POS | DRAW_FLAGS.EXTENT_X_NEG)) ? computeCellExtents(record, images, action, dir, drawnCell) : null);
  if (cellExtents) {
    if (flags & DRAW_FLAGS.EXTENT_Y_POS) originY += cellExtents.extentY >> 1;
    if (flags & DRAW_FLAGS.EXTENT_Y_NEG) originY -= cellExtents.extentY >> 1;
    if (flags & DRAW_FLAGS.EXTENT_X_POS) originX += cellExtents.extentX >> 1;
    if (flags & DRAW_FLAGS.EXTENT_X_NEG) originX -= cellExtents.extentX >> 1;
  }

  let sticky = null;
  for (const part of target.parts) {
    if (part.skip) continue; // 0x7F: consumed 4 bytes, emits nothing
    const entry = images ? images[part.image] : null;
    if (entry) sticky = entry;             // sticky-null: `cmp r3,#0; movne r6,r3` (0x72254-0x72258)
    // Image binding `images[b0 & 0x1F] + child*16` (Gbm child stride), the
    // container being the sticky one when the slot is null (0x72248/0x72258).
    const { container, childRecord } = resolvePartImage(images, part, sticky);
    if (bindings === 'strict' && !childRecord) {
      // Native keeps reading `container + child*16` past the container's real
      // children (Gbm stride, 0x72294) — a malformed binding is silent memory
      // garbage there. The port fails closed instead of emitting a command
      // that can never blit.
      throw new Error(`rop2 sprite: ${record.name} cell ${drawnCell} part ${frame.parts.length}: `
        + `images[${part.image}]+child*${IMAGE_CHILD_STRIDE} (child ${part.child}) does not resolve `
        + `(container ${container ? 'present' : 'MISSING'})`);
    }
    // Native SP_drawSprite hardcodes the GM/DM anchor 0x12 on EVERY part
    // path (0x72184/0x72194 and 0x7228c/0x72290) -> GM_CalcAnchor centring:
    // each part's top-left is its anchor point MINUS half its own box
    // (per-part, not per-sprite). Wide parts at scale != 100 reach the
    // *StretchClip565 blitters, where the anchor centring uses the SCALED
    // destination box ((srcW*scaleX)/100 / (srcH*scaleY)/100, RoP3 byte trace
    // @0x5dbe8-0x5dc94 of the identical function). left/top are null ONLY
    // when the child box is unresolved (lenient bindings).
    const anchorWidth = childRecord ? childRecord.width ?? childRecord.w ?? null : null;
    const anchorHeight = childRecord ? childRecord.height ?? childRecord.h ?? null : null;
    const partX = originX + part.x;              // native ANCHOR POINT (s8 dx)
    const partY = originY + part.y;              // native ANCHOR POINT (s8 dy)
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
    const base = {
      image: part.image,                   // slot index as RoP1 drawSpriteParts consumes it
      imageSlot: part.image,
      child: part.child,
      childByteOffset: part.child * IMAGE_CHILD_STRIDE,
      container: container || null,
      width: anchorWidth,
      height: anchorHeight,
      x: partX,                            // ANCHOR POINT — consumers draw at left/top
      y: partY,                            // (narrow: centred; wide: §1.3 per-case)
      anchor: ANCHOR_CENTER,               // the 0x12 SP_drawSprite hardcodes (PART_ANCHOR)
      anchorWidth: Number.isInteger(boxWidth) ? boxWidth : null,   // box GM_CalcAnchor centres on
      anchorHeight: Number.isInteger(boxHeight) ? boxHeight : null,
      left,                                // x - anchorWidth>>1
      top,                                 // y - anchorHeight>>1
    };
    if (part.wide) {
      // Wide 9B part -> DM_DrawEffect (bl @0x721f4): size/offset args pushed at
      // 0x72114-0x721a0 — p4<<2 (0x7213c), p5<<2 (0x72140), p6<<1 (0x72150),
      // p7 verbatim (0x7214c) — and the mode/scale split from the FINAL byte p8
      // (0x72124 `ldrb r0,[r4,lr]` lr=part+8; 0x72134 `ands #3` -> mode selector
      // 0x72148-0x72170 {0:0x10 plain, 1:8 flip, 2/3:4 flip}; 0x72154 `lsr #2`
      // -> scale). Trailing 0x72180 `#5` + 0x72194 `#0x12` are fixed effect
      // selectors. Alpha is the p7 BYTE (alpha255): it reaches
      // GM_DrawEffectClip as the alpha arg (0x72190) and the leaves lerp with
      // it (opaque iff >= 248, `cmp #0x1e; bhi`).
      // Placement (libroomofprey2.arm32 verification):
      // SP_drawSprite @0x71fc4 pushes anchor 0x12 @0x72184/@0x72194 -> DM_DrawEffect
      // @0x3662c -> GM_DrawEffectClip @0x4bcc0 -> GM_DrawImageRotateClip @0x4afb4 (plain)
      // or GM_DrawImageBlendingRotateClip @0x4b244 (blend). Both call GM_CalcAnchorR @0x4adc8,
      // which no-ops anchor 0x12 at angle 0/180/90/270 (only tests bits 8/0x20/1/4).
      // Angle 0 & 180 hand the blit to 565 leaves with HARD-CODED anchor 0x12:
      //   plain: mov r3,#0x12; str r3,[sp,#0x20] @0x4b0bc/@0x4b0c0 -> GM_DrawImageMirrorClip565 @0x51a9c
      //   blend: mov r3,#0x12; str r3,[sp,#0x28] @0x4b368/@0x4b370 -> GM_DrawImageBlendingClip565 @0x4ff78
      // Each leaf calls GM_CalcAnchor @0x4ad64 (`bl #0x4ad64` @0x51b04 and @0x50010),
      // which for 0x12 subtracts w>>1 and h>>1. Transposed arms (90/270) call rotated
      // leaves (0x4f590/0x4da54) which also call GM_CalcAnchor (`bl #0x4ad64` @0x4f5f8/@0x4daec)
      // with anchor 0x12 on the transposed box. Scaled (Stretch) leaves also invoke
      // GM_CalcAnchor (`bl #0x4ad64` @0x4d698/@0x4d1a8/@0x4c2bc).
      // Uniform rule: EVERY wide part is centred on its post-scale, post-transpose
      // footprint: (partX - footW>>1, partY - footH>>1).
      const angle = part.p6 << 1;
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
        mode: part.mode,
        mirror: part.mode !== 0x10,        // effect mode 8/4 = DM_DrawImageMirror flips
        scale: part.scale,
        alpha255: part.p7,
        angle,
        transposed,
        boxW: Number.isInteger(footW) ? footW : null,   // blit footprint (post-transpose)
        boxH: Number.isInteger(footH) ? footH : null,
        left: placedLeft,                  // native placement: top-left or centred
        top: placedTop,
        // DM_DrawEffect size/offset args (0x72114-0x721a0): p4<<2, p5<<2,
        // p6<<1, p7; mode/scale split from p8 (mode | scale<<2).
        effectArgs: part.effectArgs,
        effectParams: { arg4: part.param << 2, arg5: part.p5 << 2, arg6: part.p6 << 1, arg7: part.p7, p8: part.p8 },
      });
    } else {
      // Narrow 4B part: type (b0>>5)&3 selects the blit — 0x72228-0x72230 decode,
      // wide normalization at 0x72238-0x72240 (never reaches here), mirror mode
      // select at 0x72274-0x72284 (`cmp #1 -> #8`, else `#4`) with
      // DM_DrawImageMirror bl (0x722f0); type 0 -> DM_DrawImage (bl 0x723bc),
      // whose slot 0x72360-0x72364 value is the flip word 0x10 — the 0x12 the
      // grammar notes call "mode 0x12" is the a9 ANCHOR (0x72184/0x72194).
      const { op, mode } = NARROW_OPS[part.type];
      frame.parts.push({ ...base, op, mode, mirror: part.type !== 0 });
    }
  }
  return frame;
}

/**
 * One full render tick exactly like Objects_drawObject(kind, ...): draw the
 * current cell, store the returned cell back, then advance. Returns the frame
 * (command list) and mutates `state` — EXCEPT for an out-of-range action,
 * where native returns at 0x6d7b4-0x6d7c0 before the draw and the counter
 * store, so `state` is left untouched (frame.skipped === true).
 * `kind`: 'object' = room sprite (record+0x44 counter, advances every frame),
 * 'cursor' = overlay/cursor (desc+0x1A counter, advances only when
 * `gateOpen` — `(MainFrame counter & 1) === 0`, 0x6d97c-0x6d9a8).
 * `hold` regimes: 0 end-detect, 1 loader default (endless loop), 0xFF frozen.
 */
export function stepSprite(record, state, images, {
  action = 0, dir = 0, x = 0, y = 0, flags = ROOM_DRAW_FLAGS,
  kind = 'object', animate = true, gateOpen = true, extents = null,
  firstFrame = true, bindings = 'lenient',
} = {}) {
  const frame = drawSpriteCell(record, images, {
    action, dir, cell: state.cell, x, y, flags, extents, firstFrame, bindings,
  });
  if (frame.skipped) return frame;
  advanceMotion(state, record, action, dir, frame.drawnCell, { kind, animate, gateOpen });
  return frame;
}

/* ------------------------------------------------------- room scene layers */

/** Map_drawMap per-frame layer order (see the file header for the sites).
 * `objects` = LinkedList def list: sno sprite instances (kind 3, drawn) merged
 * with door descs (kind 2, Objects_drawObject returns without drawing),
 * ascending s16 y. `overlays` = top list: sao overlays (kind 1), ascending
 * s16 y, half-rate gated advance. fgi/flashlight/cursor then screens. */
export const ROOM_DRAW_SEQUENCE = Object.freeze({
  layers: Object.freeze(['bgFill', 'bgi', 'objects', 'overlays', 'fgi', 'cursor', 'screenFx']),
  spriteKind: 3,
  doorKind: 2,
  overlayKind: 1,
});

/** LinkedList_sort key @0x5b194-0x5b1f0: node+2 (the placement's u16 y read
 * as s16) ASCENDING; addNodes inserts at the tail of equal keys, so equal-y
 * entries keep their load-order (wire) sequence. `keyOf` extracts the u16 y
 * (default: the entry's own `y`). */
export function sortByNativeDrawOrder(entries, keyOf = (e) => e.y) {
  return entries
    .map((entry, seq) => ({ entry, seq }))
    .sort((a, b) => (s16(keyOf(a.entry)) - s16(keyOf(b.entry))) || (a.seq - b.seq))
    .map((w) => w.entry);
}

/**
 * Native room draw order for one mf room (Objects_loadObject inserts sprites
 * then doors into the def list 0x6e1f0-0x6e244, overlays into the top list
 * 0x6e29c-0x6e2c4; Map_drawMap walks def @0x5f1f0 before top @0x5f4b8).
 * `sprites` = maps.json room.sprites (kind 3), `doors` = room.doors (kind 2,
 * emitted but NEVER drawn by Objects_drawObject 0x6d6e0-0x6d6ec),
 * `overlays` = room.objects.default ++ room.objects.top ++ room.objects.bottom
 * in THAT wire order (all three 5B lists feed the single kind-1 overlay
 * table, Objects_loadObject 0x6dd70 list-index loop).
 * Returns the ordered draw plan entries { layer, kind, entry }.
 */
export function nativeRoomDrawOrder({ sprites = [], doors = [], overlays = [] }) {
  const yOf = (plan) => plan.entry.y;
  const objects = sortByNativeDrawOrder([
    ...sprites.map((entry) => ({ layer: 'objects', kind: ROOM_DRAW_SEQUENCE.spriteKind, entry })),
    ...doors.map((entry) => ({ layer: 'objects', kind: ROOM_DRAW_SEQUENCE.doorKind, entry })),
  ], yOf);
  const overlayList = sortByNativeDrawOrder(
    overlays.map((entry) => ({ layer: 'overlays', kind: ROOM_DRAW_SEQUENCE.overlayKind, entry })),
    yOf,
  );
  return [...objects, ...overlayList];
}

/**
 * Native room-object draw ORIGIN (the `x`/`y` arguments Map_drawMap passes to
 * Objects_drawObject): screenX = u16 world x + s8 mapState+0x22 +
 * (showX - cameraX), screenY = u16 world y + s8 mapState+0x23 +
 * (showY - cameraY), s16-wrapped at the call (0x5f190-0x5f198 computes
 * showX-camX / showY-camY from Map_getShowX/CameraX (ms+8 / ms+0x14);
 * 0x5f338-0x5f354 adds rec.x + mapState s8 bytes; overlays use the identical
 * formula at 0x5f664-0x5f688; Cursor_drawCursor 0x30ee8-0x30f78 likewise).
 * `view` carries showX/showY/camX/camY (see rop2MapView in ../viewport.js);
 * `mapStateOffset` is { x, y } s8 (usually 0,0).
 */
export function roomObjectDrawOrigin(worldX, worldY, view, mapStateOffset = { x: 0, y: 0 }) {
  return {
    x: s16((worldX & 0xffff) + s8(mapStateOffset.x) + (s16(view.showX) - s16(view.camX))),
    y: s16((worldY & 0xffff) + s8(mapStateOffset.y) + (s16(view.showY) - s16(view.camY))),
  };
}
