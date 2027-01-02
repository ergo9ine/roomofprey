// @ts-check
/* GAME-PACK 3 (RoP3) sprite resource index + THIRD-GENERATION record parser.
 *
 * RoP3's sprite grammar is a third generation: the RoP1 parser matches 0/342
 * and the RoP2 parser only survives on non-collision records
 * (`.analysis/rop3/spec-sprites/sprite-grammar.md` §0: byte-identical to the
 * RoP2 grammar EXCEPT the collision box — per-cell `4 x u16 LE` with the
 * 0x7FFF "no box" sentinel instead of `4 x s8` with -1). `SP_loadSprite`
 * @0x8b3d8 (box region @0x8b8ec): `UM_ByteToInt16` @0x8f5dc reads colX as u16
 * LE (`orr r0,r3,r0,lsl #8`); `cmp #0x7f00+0xff` @0x8b91c-0x8b928 selects
 * 2-byte "no box" vs 8-byte box body (`add r4,r4,#6` @0x8b93c). The runtime
 * per-action colX/Y/W/H arrays are u16[G] at struct+0x28/2c/30/34 (stride 2,
 * `add fp,fp,#2` @0x8b89c) read back as SIGNED s16 by SP_getColX/Y/W/H
 * @0x8a95c/0x8a96c/0x8a97c/0x8a98c (`ldrsh`).
 *
 * Corpus: 448 definitions (342 `sno` + 31 `sao` + 8 `po/SPR_PO` + 67 `s`),
 * all parsing to exact EOF (`.analysis/rop3/spec-sprites/sprites-parsed.json`
 * summary.parsedExact = 448/448) — reproduced record-by-record by
 * tests/rop3-sprite.test.js from the raw VFS payload bytes.
 *
 * Frame model (unchanged from the RoP2 generation, grammar §1):
 *   record := flags u8 (bit7 hasCollision, low7 = table length N)
 *          |  table[N] | G u8 actionCount (SP_getActionCnt @0x8a954 reads s8)
 *          |  per action: B s8 dirCount (<=0 empty)
 *          |  per dir:    P u8 cellCount (0 empty; <=50 in all data)
 *          |  per cell:   F s8 partCount | F parts (4B narrow / 9B wide bit7
 *             / 4B 0x7F skip) | u16 LE collision box when hasCollision
 *
 * Containers renamed `IMG_*` -> `MGR_*`; the Gbm child stride grew 16 -> 24
 * (`Gbm_CreateImage` @0x5a758 `mov r0,#0x18; mul` calloc, and the draw
 * `mov ip,#0x18; mul sl,ip,sl` @0x8b1fc/0x8b28c). New `po/` particle trio
 * (`po/SPR_PO_%02d` + `po/MGR_PO_%02d` + `po/PAR_PO_%02d`, grammar §3,
 * Objects_makeParObj @0x840c8 / SP_loadSpResS @0x8ba78) and a `bgi/`
 * background bank (`bgi/IMG_BGI_%02d` via Map_loadBgi @0x735f8, the new
 * condition-13 bgiType). The second-set re-skin remaps sno ids by +230
 * (`addne r4,#0xe6` @0x847a4/@0x848b8, Map_isSecondSetFile).
 */

/** GbmImage child stride inside an image container: 24 (RoP2: 16). */
export const IMAGE_CHILD_STRIDE = 24;

/** Narrow part b0 value marking a 4-byte skip record (no draw op). */
export const PART_SKIP_BYTE = 0x7F;

/** u16 "no box" collision sentinel for the third generation (s16 read-back:
 * the stored 0x7FFF comes out of the s16 getters as +32767). */
export const COL_BOX_SENTINEL = 0x7fff;

/** Second-set re-skin id delta (Objects_loadObject `addne r4,#0xe6`). */
export const SECOND_SET_ID_DELTA = 230;

/* Room-sprite placement sentinel for "no event" (desc+0x14 = -999 when the
 * x-bit15 event byte is absent, Objects_loadObject @0x84940 `strheq r1`,
 * grammar §4; RoP2 used -1). */
export const ROOM_EVENT_ID_NONE = -999;

/**
 * @param {any} v
 * @returns {any}
 */
const s8 = (v) => (v >= 128 ? v - 256 : v);
/**
 * @param {any} v
 * @returns {any}
 */
const s16 = (v) => (((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : (v & 0xffff)) | 0);

/**
 * @param {any} bytes
 * @returns {any}
 */
const toHex = (bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('');

/* Runtime cell-word index (SP_drawSprite @0x8aff0 `mov ip,#0x32; mla ip,r3,ip,r1`:
 * block word = 50*dir+cell, same spill-tolerant stride as RoP2 — but all 11,316
 * corpus cells fit (P <= 50, grammar §0), so no live spill). */
/**
 * @param {any} dir
 * @param {any} cell
 * @returns {any}
 */
export function cellWordIndex(dir, cell) {
  return dir * 50 + cell;
}

/**
 * @param {any} bytes
 * @param {any} pos
 * @param {any} msg
 * @returns {any}
 */
function fail(bytes, pos, msg) {
  const error = /** @type {any} */ (new Error(`rop3 sprite: ${msg} at byte ${pos}/${bytes.length}`));
  error.pos = pos;
  return error;
}

/**
 * @param {any} bytes
 * @param {any} pos
 * @param {any} count
 * @param {any} name
 * @returns {any}
 */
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
      parts.push({
        skip: false,
        wide: true,
        type: (b0 >> 5) & 3,                   // raw stream byte (ignored by the
                                                // native wide draw: mode comes from
                                                // p8, see EFFECT_MODE in the renderer)
        image: b0 & 0x1f,                      // always 0 in all 448 records
        child: bytes[pos + 1],
        x: s8(bytes[pos + 2]),
        y: s8(bytes[pos + 3]),
        param: bytes[pos + 4],                 // p4 -> arg p4<<2 (0x8b0bc/0x8b100)
        p5: bytes[pos + 5],                    // -> p5<<2 (0x8b0b4/0x8b11c)
        p6: bytes[pos + 6],                    // -> p6<<1 (0x8b0d4/0x8b114)
        p7: bytes[pos + 7],                    // verbatim (0x8b0b0/0x8b104)
        p8: bytes[pos + 8],                    // mode p8&3 / scale p8>>2 (0x8b0c8-0x8b0f4)
        effectArgs: toHex(bytes.subarray(pos + 5, pos + 9)),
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

/** THIRD GENERATION: per-cell collision box, u16 LE with the 0x7FFF sentinel.
 * Reads colX via the native's UM_ByteToInt16 semantics (2 bytes LE); when it
 * equals 0x7FFF the cell carries ONLY those 2 bytes (grammar §2), else 3 more
 * u16 follow (colY/colW/colH). Values are returned s16-sign-extended exactly
 * like the SP_getColX.. read-back (`ldrsh`). */
/**
 * @param {any} bytes
 * @param {any} pos
 * @param {any} name
 * @returns {any}
 */
function readBox3(bytes, pos, name) {
  if (pos + 2 > bytes.length) throw fail(bytes, pos, `${name}: colX missing`);
  const cx = bytes[pos] | (bytes[pos + 1] << 8);
  pos += 2;
  if (cx === COL_BOX_SENTINEL) {
    return { box: { colX: s16(cx) }, pos };
  }
  if (pos + 6 > bytes.length) throw fail(bytes, pos, `${name}: box body missing`);
  const box = {
    colX: s16(cx),
    colY: s16(bytes[pos] | (bytes[pos + 1] << 8)),
    colW: s16(bytes[pos + 2] | (bytes[pos + 3] << 8)),
    colH: s16(bytes[pos + 4] | (bytes[pos + 5] << 8)),
  };
  return { box, pos: pos + 6 };
}

/**
 * Parse one RoP3 sprite definition record (the `sno`/`sao`/`po`/`s` payload
 * bytes). Same record shape as the committed RoP2 model (so the RoP3 renderer
 * mirrors the RoP2 renderer) plus the gen-3 box encoding. `exactEof`
 * reproduces the spec's parsed-exact-eof property per record.
 */
/**
 * @param {any} bytes
 * @param {any} name
 * @returns {any}
 */
export function parseSpriteRecord3(bytes, name = '') {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('rop3 sprite: bytes must be a Uint8Array');
  if (bytes.length < 1) throw fail(bytes, 0, `${name}: empty record`);
  const flagsByte = bytes[0];
  const hasCollision = (flagsByte & 0x80) !== 0;   // `bic r3,r3,#0x7f; strb` @0x8b3fc-0x8b400
  const tableLen = flagsByte & 0x7f;               // `and r4,r4,#0x7f; str [r0,#4]` @0x8b40c
  let pos = 1;
  if (pos + tableLen > bytes.length) throw fail(bytes, pos, `${name}: table truncated`);
  const table = Array.from(bytes.subarray(pos, pos + tableLen));
  pos += tableLen;
  if (pos >= bytes.length) throw fail(bytes, pos, `${name}: missing action count`);
  const actionCount = bytes[pos];                  // `strb ip,[lr,#0x10]` @0x8b470
  pos += 1;

  const actions = [];
  let origin = -1; // first F byte of the record (blob-offset fixed point, §5)
  for (let g = 0; g < actionCount; g += 1) {
    if (pos >= bytes.length) throw fail(bytes, pos, `${name}: action ${g} header missing`);
    const dirCount = s8(bytes[pos]);               // `lsl #0x18; asr #0x18; ble empty` @0x8b544-0x8b558
    pos += 1;
    /** @type {any[]} */
    const dirs = [];
    actions.push({ index: g, dirCount, empty: dirCount <= 0, dirs });
    if (dirCount <= 0) continue; // empty action: nothing follows
    for (let j = 0; j < dirCount; j += 1) {
      if (pos >= bytes.length) throw fail(bytes, pos, `${name}: act${g} dir${j} header missing`);
      const cellCount = bytes[pos];                // block[0+j] u8 @0x8b590
      pos += 1;
      /** @type {any[]} */
      const cells = [];
      dirs.push({ index: j, cellCount, cells });
      if (cellCount === 0) continue; // empty dir: nothing follows (0x8b594 `cmp #0; beq`)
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
          const read = readBox3(bytes, pos, `act${g} dir${j} cell${k}`);
          box = read.box;
          pos = read.pos;
        }
        cells.push({
          index: k,
          wordIndex: cellWordIndex(j, k),
          blobOffset: cellStart - origin,          // `rsbne r1,r3,r4` @0x8b5f8 (cell0 = 0)
          partCount: Math.max(partCount, 0),
          parts,
          box,
        });
      }
    }
  }

  /** @type {any} */
  const record = {
    name,
    family: name.includes('/') ? name.split('/')[0] : '',
    byteLength: bytes.length,
    consumed: pos,
    exactEof: pos === bytes.length,
    header: { flagsByte, hasCollision, tableLen, table, actionCount },
    partStreamOrigin: origin,
    actions,
    collision: null,
  };
  record.getMaxFrame = (/** @type {any} */ action, /** @type {any} */ dir) => getMaxFrame3(record, action, dir);
  record.getCell = (/** @type {any} */ action, /** @type {any} */ dir, /** @type {any} */ cell) => getCell3(record, action, dir, cell);
  if (hasCollision) record.collision = simulateRuntimeCollision3(record);
  return record;
}

/* `SP_getMaxFrame @0x8a930`: cellCount u8 at blocks[action*0x644+dir],
 * `sub #1`, s8 sign-extended (`lsl #0x18; asr #0x18` @0x8a948-0x8a94c) —
 * cellCount 0 yields -1, exactly like RoP2 @0x719b4. */
/**
 * @param {any} record
 * @param {any} action
 * @param {any} dir
 * @returns {any}
 */
export function getMaxFrame3(record, action, dir) {
  if (action < 0) return -1;
  const act = record.actions[action];
  if (!act || act.empty || dir < 0 || dir >= act.dirCount) return -1;
  return s8(act.dirs[dir].cellCount - 1);
}

/** Cell lookup; null when the addressing is out of range. */
/**
 * @param {any} record
 * @param {any} action
 * @param {any} dir
 * @param {any} cell
 * @returns {any}
 */
export function getCell3(record, action, dir, cell) {
  const act = record.actions[action];
  if (!act || act.empty || dir < 0 || dir >= act.dirCount) return null;
  const dr = act.dirs[dir];
  if (cell < 0 || cell >= dr.cells.length) return null;
  return dr.cells[cell];
}

/*
 * Runtime per-action u16 collision arrays, THIRD-GEN QUIRK (grammar §2,
 * verified tighter than RoP2): the colX write is guarded on the dir's FIRST
 * cell (`cmp r1,#0 ... ldreq/strheq` @0x8b8f8-0x8b918) and the colY/W/H
 * writes additionally require colX != 0x7FFF at that same k==0 cell
 * (@0x8b92c-0x8b9ac/0x8b9bc-0x8ba0c); boxes of later cells are parsed and
 * DISCARDED (`add r4,r4,#6` @0x8b93c jumps without touching the arrays).
 * RoP2 refreshed colX on EVERY cell (last wins) — here the last DIR's k==0
 * cell wins (dirs overwrite each other; calloc-zero arrays @0x8b4bc-0x8b4ec),
 * and a k==0 `no box` stores the raw 0x7FFF in colX while leaving
 * colY/colW/H at their previous value (getters read s16, so 0x7FFF -> 32767).
 */
/**
 * @param {any} record
 * @returns {any}
 */
export function simulateRuntimeCollision3(record) {
  if (!record.header.hasCollision) return null;
  const out = [];
  for (const act of record.actions) {
    let colX = 0;
    let colY = 0;
    let colW = 0;
    let colH = 0;
    if (!act.empty) {
      for (const dr of act.dirs) {
        const first = dr.cells[0];
        if (!first || !first.box) continue;        // only the k==0 cell writes
        colX = first.box.colX;
        if (first.box.colX !== s16(COL_BOX_SENTINEL) && 'colW' in first.box) {
          colY = first.box.colY;
          colW = first.box.colW;
          colH = first.box.colH;
        }
      }
    }
    out.push({ colX, colY, colW, colH });
  }
  return out;
}

/* ---------------------------------------------------------------- pairing */

/* `sno/SPR_NO_%02d` <-> `ino/MGR_NO_%02d` (Objects_loadObject @0x84334 ->
 * Objects_loadObjSpr @0x84300; the +230 second-set shift is rop3RoomSpritePair's, below). */
/**
 * @param {any} id
 * @param {any} _
 * @returns {any}
 */
export function spritePair(id, { secondSet = false } = {}) {
  const abs = secondSet ? Number(id) + SECOND_SET_ID_DELTA : Number(id);
  const pad = String(abs).padStart(2, '0');
  return { image: `ino/MGR_NO_${pad}`, definition: `sno/SPR_NO_${pad}` };
}

/* [P3-C09] Map_isSecondSetFile @0x726a4: `ldrsb r0,[r3,#4]` @0x726b8 reads the
 * map's room byte (SCR[3], stored by Map_eventSceneInfo `ldrb r1,[r0,#3]`
 * @0x722c8 / `strb r1,[r2,#4]` @0x722e0), `cmp r0,#0x63` @0x726bc, `movgt r0,#1`
 * @0x726c4: a room whose SIGNED byte is 100..127 is a second-set file. */
/**
 * @param {any} roomId
 * @returns {any}
 */
export function rop3IsSecondSetRoom(roomId) {
  return (((Number(roomId) & 0xff) << 24) >> 24) > 0x63;
}

/* [P3-C09] Objects_loadObject @0x84334's kind-3 resource for a placement or
 * pool id in room `roomId`: a second-set room adds 230 exactly once to BOTH the
 * pool slot id (`addne r4,r4,#0xe6` @0x847a4, the sno/ino names it formats) and
 * the placement's descriptor id (`addne r3,r3,#0xe6` @0x848b8, the value
 * Objects_drawObject / Objects_getEvtObjCol match), so the placement draws and
 * collides with sno/SPR_NO_<id+230> + ino/MGR_NO_<id+230>. These are the only
 * two Map_isSecondSetFile callers (@0x84798 / @0x848a4): overlays (sao/iao),
 * doors, pars, the room image and every absolute id stay unshifted. */
/**
 * @param {any} id
 * @param {any} roomId
 * @returns {any}
 */
export function rop3RoomSpritePair(id, roomId) {
  return spritePair(id, { secondSet: rop3IsSecondSetRoom(roomId) });
}

/* Definition family -> paired image family (grammar §3, string-pool pairing):
 * sno/SPR_* -> ino/MGR_*, sao/SPR_* -> iao/MGR_*, po/SPR_* -> po/MGR_*,
 * s/SPR_* -> i/MGR_* with the call-site special cases:
 * `SPR_EVT_%02d_400` -> i/MGR_EVT_%02d (EventMgr_loadEvtSpr @0x4aa84-0x4aa8c
 * alt format when global+0x4e == 400 && id >= 9), `SPR_GM_P_T` -> i/MGR_GM_P
 * (LoadFrame_loadCommon), `SPR_EC_*` -> i/IMG_EC (surviving legacy name). */
/**
 * @param {any} name
 * @returns {any}
 */
export function imageOfDefinition(name) {
  const match = /^(sno|sao|po|s)\/(SPR_(?:.+))$/.exec(name);
  if (!match) return null;
  const [, fam, stem] = match;
  if (fam === 'sno') return `ino/MGR_${stem.slice(4)}`;
  if (fam === 'sao') return `iao/MGR_${stem.slice(4)}`;
  if (fam === 'po') return `po/${stem.replace('SPR_', 'MGR_')}`;
  if (stem.endsWith('_400')) return `i/MGR_${stem.slice(4, -4)}`;
  if (stem === 'SPR_GM_P_T') return 'i/MGR_GM_P';
  if (stem.startsWith('SPR_EC')) return 'i/IMG_EC';
  return `i/MGR_${stem.slice(4)}`;
}

/* The new `po/` particle trio (grammar §3/§4): `po/SPR_PO_%02d` sprite
 * definition + `po/MGR_PO_%02d` image container (both via SP_loadSpResS
 * @0x8ba78 tail-calling SP_loadSprite) + `po/PAR_PO_%02d` particle-engine
 * config blob (ParticleOpen @0x86080 — NOT the sprite grammar; consumed
 * through parObjNames below). Objects_makeParObj @0x840c8, slot stride 0x44. */
/**
 * @param {any} id
 * @returns {any}
 */
export function particleTriple(id) {
  const pad = String(id).padStart(2, '0');
  return {
    definition: `po/SPR_PO_${pad}`,
    container: `po/MGR_PO_${pad}`,
    config: `po/PAR_PO_${pad}`,
  };
}

/* [P3-C10] Objects_makeParObj @0x840c8(x, y, po, spr): the particle config
 *  is chosen by `po` (sprintf "po/PAR_PO_" @0x8413c over ldrsb [tok+9]
 *  @0x4ba04) and the sprite pair by `spr` (po/MGR_PO_ @0x8419c, po/SPR_PO_
 *  @0x841b8 over ldrsb [tok+0xa] @0x4b9f8), independently (scene 42 ships
 *  po 9 / spr 0). */
/**
 * @param {any} po
 * @param {any} spr
 * @returns {any}
 */
export function parObjNames(po, spr) {
  const p = particleTriple(po);
  const s = particleTriple(spr);
  return { config: p.config, definition: s.definition, container: s.container };
}

/* `bgi/` background bank (new in RoP3): `bgi/IMG_BGI_%02d` ids 0..2 loaded by
 * Map_loadBgi @0x735f8 (sprintf `'%s%02d'` + GM_LoadImage @0x7363c) and gated
 * by the NEW condition-13 bgiType (byte at mapState+0x90, @0x73640: 0 tiles /
 * 1,3 static anchors); a 4th bare `bgi/IMG_BGI_` record exists and is stray
 * (grammar §7.6 — the loader only ever builds %02d ids). */
/**
 * @param {any} i
 * @returns {any}
 */
export function bgiRecordName(i) {
  return `bgi/IMG_BGI_${String(i).padStart(2, '0')}`;
}

/* Overlay binding for one placement entry of the three 5B object lists
 * (`objects.default/top/bottom`, Objects_loadObject placement loop
 * @0x844cc-0x84608). The entry byte IS the absolute AO id: the record stores
 * `byte - 1` (@0x843fc-0x84438 `sub r4,ip,#1; strh r4,[slot]`) and kind-1
 * draws look the room overlay pool up by it (Objects_drawObject @0x83bb8-
 * 0x83bb4 scan, slot stride 0x48), where pool list `imageResources[k]` also
 * stores `k - 1` (@0x845b0-0x845b4). So AO name index = byte - 1 and the byte
 * must be PRESENT in `imageResources`; byte 0 is "none" (@0x8462c-0x84630
 * skip). Returns null for none/unresolvable — callers must fail closed,
 * mirroring that nothing is ever drawn for those placements (same contract as
 * RoP2's overlayNamesForPlacement, shapes per grammar §4). */
/**
 * @param {any} idByte
 * @param {any} imageResources
 * @returns {any}
 */
export function overlayNamesForPlacement3(idByte, imageResources) {
  if (!Number.isInteger(idByte) || idByte <= 0) return null;
  if (!Array.isArray(imageResources) || !imageResources.includes(idByte)) return null;
  const pad = String(idByte - 1).padStart(2, '0');
  return { definition: `sao/SPR_AO_${pad}`, container: `iao/MGR_AO_${pad}` };
}

/* Byte address of a part's child record inside its paired container
 * (Gbm stride 24, @0x8b1fc). */
/**
 * @param {any} child
 * @returns {any}
 */
export function imageChildAddress3(child) {
  if (!Number.isInteger(child) || child < 0) throw new RangeError('rop3 sprites: bad child index');
  return child * IMAGE_CHILD_STRIDE;
}

/* Gbm merger container child count: u32 LE at container byte 0
 * (getMergedGbmData @0x5a4b8; getMergedGbmImgCount reads it as u16 — all
 * counts are < 65536, so the u32 read is what the parsed corpus recorded). */
/**
 * @param {any} data
 * @returns {any}
 */
export function containerChildCount3(data) {
  if (!(data instanceof Uint8Array) || data.length < 4) return null;
  return data[0] | (data[1] << 8) | (data[2] << 16) | (data[3] * 0x1000000);
}

/* ------------------------------------------------------------------ index */

/**
 * @param {any} p
 * @returns {any}
 */
const projPart = (p) => {
  if (p.skip) return { skip: true };
  /** @type {any} */
  const out = { type: p.type, child: p.child, x: p.x, y: p.y };
  if (p.wide) {
    out.wide = true;
    out.param = p.param;
    out.effectArgs = p.effectArgs;
  }
  return out;
};

/**
 * @param {any} c
 * @returns {any}
 */
const projCell = (c) => ({
  index: c.index,
  wordIndex: c.wordIndex,
  blobOffset: c.blobOffset,
  partCount: c.partCount,
  parts: c.parts.map(projPart),
  box: c.box,
});

/**
 * @param {any} a
 * @returns {any}
 */
const projAction = (a) => ({
  index: a.index,
  dirCount: a.dirCount,
  empty: a.empty,
  dirs: a.dirs.map((/** @type {any} */ dr) => ({
    index: dr.index,
    cellCount: dr.cellCount,
    cells: dr.cells.map(projCell),
  })),
});

/** Project a parsed record down to the fields sprites-parsed.json records. */
/**
 * @param {any} record
 * @returns {any}
 */
export function projectToSpec3(record) {
  return {
    name: record.name,
    family: record.family,
    pairedImage: imageOfDefinition(record.name),
    byteLength: record.byteLength,
    header: { ...record.header },
    actionCount: record.actions.length,
    cellTotal: record.actions.reduce((/** @type {any} */ n, /** @type {any} */ a) => n + a.dirs.reduce((/** @type {any} */ m, /** @type {any} */ d) => m + d.cells.length, 0), 0),
    partTotal: record.actions.reduce(
      (/** @type {any} */ n, /** @type {any} */ a) => n + a.dirs.reduce((/** @type {any} */ m, /** @type {any} */ d) => m + d.cells.reduce((/** @type {any} */ q, /** @type {any} */ c) => q + c.parts.length, 0), 0), 0),
    actions: record.actions.map(projAction),
  };
}

/**
 * Index the byte-verified `sprites-parsed.json` corpus
 * (`.analysis/rop3/spec-sprites/`, 448 exact-EOF definitions + containers)
 * and the extracted asset manifest. Provides the definition -> paired-image
 * binding manifest used by `src/render/rop3/sprite.js` frame commands.
 */
/**
 * @param {any} parsedJson
 * @param {any} manifestJson
 * @returns {any}
 */
export function loadRoP3ParsedSprites(parsedJson, manifestJson = null) {
  if (!parsedJson || parsedJson.format !== 'roomofprey3-sprites-parsed-v1'
    || !Array.isArray(parsedJson.sprites)) {
    throw new Error('rop3 sprites: unexpected sprites-parsed.json format');
  }
  const byName = new Map();
  for (const def of parsedJson.sprites) {
    if (!def || typeof def.name !== 'string') continue;
    if (byName.has(def.name)) throw new Error(`rop3 sprites: duplicate ${def.name}`);
    if (def.pairedImage !== imageOfDefinition(def.name)) {
      throw new Error(`rop3 sprites: pairing mismatch for ${def.name}`);
    }
    byName.set(def.name, def);
  }
  const containers = new Map();
  for (const cont of parsedJson.containers || []) {
    if (cont && typeof cont.name === 'string') containers.set(cont.name, cont);
  }
  const manifestByName = new Map();
  if (manifestJson && Array.isArray(manifestJson.records)) {
    for (const rec of manifestJson.records) {
      if (rec && typeof rec.name === 'string') manifestByName.set(rec.name, rec);
    }
  }
  return {
    raw: parsedJson,
    byName,
    containers,
    definitionCount: byName.size,
    parsedExact: parsedJson.summary?.parsedExact ?? 0,
    familyCounts: parsedJson.summary?.byFamily ?? {},
    collisionDefinitions: parsedJson.summary?.collisionDefinitions ?? 0,
        /**
     * @param {any} definitionName
     */
    pairedImageOf(definitionName) {
      const def = byName.get(definitionName);
      return def ? def.pairedImage : null;
    },
    /** Child count of a paired image container (manifest `imageIds` length),
     * or null when the container is not indexed here. */
        /**
     * @param {any} containerName
     */
    containerChildCount(containerName) {
      const cont = containers.get(containerName);
      if (cont && Number.isInteger(cont.imageCount)) return cont.imageCount;
      const rec = manifestByName.get(containerName);
      return rec && Array.isArray(rec.imageIds) ? rec.imageIds.length : null;
    },
  };
}
