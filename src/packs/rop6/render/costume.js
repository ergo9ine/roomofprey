/** RoP6 (회색도시 2) costume catalogue: the cCostume_DataManager record
 *  parser, decoded from pack-6's own bytes and validated over EVERY shipped
 *  record of public/assets6/blobs/costume.png/ (0.bin + 1_0..1_27.bin).
 *
 * This is the lane round 5 left refused by name
 * (`rop6-ui-cos-catalog-undecoded` — "the costume.png DataManager parser
 * @0x144ff0 left unread"). It is now read to the end. The container:
 *
 *  WHERE IT LOADS — `cCostume_DataManager::InitCostumeData @0x143199` opens
 *  the resource NAMED "costume.png" (name literal @0x7B073C reached by
 *  `ldr r1,[pc,#0x34]` @0x1431a6 + `add r1,pc` @0x1431b0; the ctor vtbl word
 *  is `*(0x93D07A)+8` @0x1431b6-0x1431c0, buffer size 0x40000 @0x1431a8) and
 *  reads it through `bl #0x1c0c44` @0x1431c2. Callers: cGameManager::
 *  LoadGameCommonData @0x142a1e/@0x142ac2 + cCostumeModel::InitCostumeModel
 *  @0x145d6e (self-heal).
 *
 *  THE FILE — `LoadResourceData(uchar*) @0x144ff1` (sole caller
 *  `cCostume_ResourceFile::SetReadInfoData @0x14508a`) reads the INFO
 *  header: u32@0 = MODEL COUNT (`str r1,[r5,#8]` @0x144ffe-0x145002, count
 *  must be > 0), u32@4 = header size (`ldr r3,[r4,#4]; adds r4,r4,r3;
 *  str r4,[r5,#0xc]` @0x14501c-0x14502c -> shipped 8), then queues one
 *  LOAD-SET per model (`AddLoadSetNo(i)` @0x14504e in the loop
 *  @0x14504a-0x145058) and `LoadSetData @0x1c07f8` @0x14505c. So the models
 *  are container records /1/0../1/(count-1) — SHIPPED as
 *  `blobs/costume.png/1_0.bin .. 1_27.bin` under a `0.bin` info record of
 *  {u32 28, u32 8} + the STRING POOL that every name offset below resolves
 *  into (pool base = info + 8 — the value stored at this+0xc @0x14502c and
 *  re-anchored as the manager data base [mgr+0xc] that the ctors add —
 *  see NAME BASE below). `LoadModelData(int i, uchar*) @0x144be9` stores the
 *  raw record into vector this+0x10 (@0x144c06-0x144c0a), `new(0x48)` +
 *  Model ctor @0x144c0e/@0x144c1a, the object into vector this+0x1c
 *  (@0x144c20) and inserts the map at this+0x28 keyed by record u32@+8
 *  (`ldr r3,[r6,#4]; ldr r3,[r3,#8]; cmp #0; blt skip` @0x144c24-0x144c2a,
 *  insert @0x144c38 bl @0x143a8c) — uid -> model object.
 *
 *  THE RECORD GRAMMAR (every stride byte-cited; the walk of
 *  `GetPartData @0x1431e5` + `GetCostumeData @0x14325d` + the four ctors is
 *  ONE stream, and this parser proves it: each of the 28 records walks to
 *  EXACTLY its byte length — 28/28, no padding, no slack):
 *   - MODEL, 24 B (@0x144a00-0x144a66): +0 u32 (data-base field -> obj+8
 *     @0x144a00-0x144a16 — SHIPPED VALUES ARE ODD (1, 1029, 1523, ...), so
 *     it is NOT a byte pointer; nothing on the screen path reads obj+8 ->
 *     refused by name, kept raw), +4 u32 raw (packed tag, never decoded
 *     here), +8 i32 CHAR UID (-1 for the shared model 1_0; the map key;
 *     EventChar reads the char table at [mgr+0x30] 16 B rows, s16@+6 = the
 *     MODEL INDEX for InitCostumeModel — @0x1614d2-0x1614e0), +0xc layer
 *     count, +0x10 part count, +0x14 animation count; then the sub-records
 *     follow INLINE from +0x18.
 *   - LAYER, 24 B (ctor @0x143301; cursor `adds r3,#0x18` @0x14332c):
 *     +0 u32 link word (file value 0x20/0x18-style self-relative links —
 *     stored raw, the ctor dereferences it at runtime @0x14331c, refused
 *     by name), +4 u32 raw (packed, stored raw), +8 u32 BASE IMAGE SET
 *     (`cCostumeLayer::C1 @0x1451de` reads [rec+8] and LoadImgSets it —
 *     `cmp r1,#0; blt skip` @0x1451e2, load retry @0x145204-0x145218),
 *     +0xc u32 PART LINK (Model ctor tail @0x144b7c-0x144b8e binds
 *     layer->parts[[rec+0xc]] when in-bounds, cmp #0 blt @0x144b82 — that
 *     is what __Draw dereferences at @0x1452b0), +0x10 ANCHOR X and +0x14
 *     ANCHOR Y (`ldr.w r2,[r8,#0x10]; ldr.w r3,[r8,#0x14]` @0x1453b6/
 *     @0x1453be: X is NEGATED under the flip leg @0x1453bc-0x1453c2, Y is
 *     added RAW @0x1453c4 — the engine's own asymmetry, read past the
 *     ite, trap #1), +0x14+.. none (record is 24 B).
 *   - PART, 16 B (ctor @0x144715; cursor `ldr r3,[r8]` @0x144764 +
 *     `adds r3,#0x10` @0x144768, store @0x14476a — H-AQ4: the stride cite
 *     is the adds, not the store): +0 u32 NAME POOL OFFSET (`obj+0xc = dataBase +
 *     [rec+0]` @0x144738-0x144742; `GetPartName @0x1432a9` returns
 *     [part+0xc]), +4 u32 raw, +8 u32 raw, +0xc u32 COSTUME COUNT
 *     (@0x144770 `ldr r1,[r3,#0xc]` -> reserve; walk `ldr r6,[r3,#0xc]`
 *     @0x14321e). Costumes follow INLINE at part+0x10
 *     (`adds r0,#0x10` @0x143274; part stride 24 B = (3·n)<<3 through
 *     `add.w r3,r3,r3,lsl #1` @0x143210 + `add.w r3,r1,r3,lsl #3`
 *     @0x143216 — 24·layerCount skips the layer array).
 *   - COSTUME, 40 B header (ctor @0x144609; cursor `adds r3,#0x28`
 *     @0x144656-0x14465a; walk `adds r3,#0x28` @0x143244): +0/+4 u32 raw,
 *     +8 u32 NAME POOL OFFSET (obj+0xc @0x14462c-0x144636), +0xc u32 HIDE
 *     FLAG (value 1 removes the row from the list — @0x14419e-0x1441a2
 *     `cmp r1,#1; beq next`, AND the Part ctor counts non-1 costumes into
 *     part obj+0x34 @0x1447b2-0x1447ba), +0x10 u32 ROW IMAGE SET (the
 *     screen's list art: `GetPartCostumeInfo` row+8 @0x14422c, list slot
 *     +0x2c @0x184a22; the row builds its picture through
 *     `LoadImgSet(id)` @0x1a005c in __InitCostumeSlotDataList @0x184b70),
 *     +0x14 u32 ROW CUT = the image index inside that set (row+0xc
 *     @0x144232, slot+0x30 @0x184a2c; `getImage` vtbl+0x28 @0x184b7e; the
 *     engine's state==3 row instead uses the FIXED pair set 100 / cut 6 —
 *     itete @0x184b60-0x184b6c: NE leg [r6,#0x2c]/[r6,#0x30], EQ leg
 *     #0x64/#6), +0x18 u32 raw (row+0x10 @0x144238), +0x1c u32 PRICE KEY
 *     (<0 falls back to the default bucket 0xF4240=1000000 @0x1441d8;
 *     prices themselves are server-only — ItemPriceInfo::SetCostumeInfo has
 *     exactly ONE caller, GameUtilNetwork::OnHttpSuccess @0x199ae8), +0x20/
 *     +0x24 u32 (+0x24 = MATCH COUNT @0x14465e); then the match records.
 *   - MATCH, 12 B (cursor `add.w r2,r3,#0xc` @0x144674-0x144678; walk
 *     @0x143236): +0 u32 LAYER INDEX, +4 u32 IMAGE SET, +8 u32 REV COUNT.
 *     `GetLayerMatchedImageSetIndex(layerIdx) @0x143349` linear-scans the
 *     vector comparing [m+0] @0x143356 and returns [m+4] @0x143378, else
 *     -1 @0x143370. That is the ONLY in-game body-set rule (cCostumeLayer::
 *     __ChangeCostume_AfterProc @0x145878 calls it, loads the set via
 *     LoadImgSet @0x145898 and caches it at layer-obj +0x20 @0x14589c).
 *   - REV (frame-image reversal), 32 B (cursor `add.w r2,r4,#0x20`
 *     @0x1446a0-0x1446a4; walk `add.w r3,r3,r0,lsl #5` @0x14323a): key =
 *     __MakeKey_FrameImageRev(layerIdx, rev+4, rev+8) = layer<<20 |
 *     (rev+4)<<10 | (rev+8), 10 bits each @0x14337c-0x143380; the map node
 *     value = the rev record and GetInFrameImageRevData @0x143389 returns
 *     [rev+0x14] (@0x1433bc). Raw here.
 *   - ANIMATION, 16 B header (ctor @0x144931; cursor `add r3,r2,#0x10`
 *     @0x14496c-0x144970): +0 u32 (data-base field -> obj+8 @0x144950-
 *     @0x14495a — same odd-shape field as the model, raw here), +4/+8 raw,
 *     +0xc u32 NODE COUNT (@0x144974; walk `cmp r3,r5` @0x1449b8); then the
 *     node records, 12 B each (cursor `add.w r2,r3,#0xc` @0x14499c-
 *     @0x1449a0; keyed map insert @0x1449b0 bl @0x144864). __Draw's frame
 *     walk uses them as 16 B nodes {u32 record idx, s16 dx, s16 dy, u8
 *     frames} (@0x145240 `lsl #4` stride, ldrsh +4/+6 @0x1453d2/@0x1453de)
 *     — the frame RECORD lives in the anim's +0 data, so this round keeps
 *     the header + node u32s raw (per-frame image records refused by name).
 *
 *  NAME BASE — every +0(part)/+8(costume) u32 above resolves against the
 *  manager data base ([[0x93D07A]]+0xc, Model ctor @0x1449fa-0x144a04, Part
 *  ctor @0x144730-0x144736, Costume ctor @0x144624-0x14462a, Animation ctor
 *  @0x144948-0x144952). At runtime that base is where the resource reader
 *  landed the blob this parser indexes with `off + 8` — PROVEN, not
 *  guessed: with that base every one of the 56 part names and 140 costume
 *  names decodes as a clean UTF-8 NUL-terminated Korean string with ZERO
 *  U+FFFD (머리/몸/삐친 머리/붕대 착용/… — tests pin samples) and no offset
 *  is out of pool. The odd +0 model fields prove the base is NOT the model
 *  records, and 0.bin[8..] is the only pool that yields clean names.
 *
 * Census (over ALL 28 records — `roP6CostumeCensus`, pinned by tests):
 * 28 models (uids: one shared -1 + 27 chars 0..24 plus 30,31 — 25 of them
 * inside the 25-char buy pool InitCosBuyableData seeds @0x151f88, the rest
 * read state 0 = locked, which is what the store does too), 59 layers,
 * 56 parts (exactly 2 per model = the ROP6_COS.slotPerChar head/body band),
 * 140 costumes (138 listed + 2 hidden by flag==1, both on model 5 = uid 8),
 * 150 matches, 212 revs, 336 animations, and 28/28 exact-EOF walks.
 *
 * Refused BY NAME (never guessed, never a throw): the model/animation +0
 * data-base fields, the layer +0/+4 link words, per-frame record indexing,
 * the ItemPriceInfo price lane (single OnHttpSuccess writer @0x199ae8),
 * and the state==3 fixed icon pair's meaning (published as bytes, cited).
 *
 * Pure: node + browser, no canvas, no DOM, no fetch. The screen consumes it
 * from `src/ui/rop6/costume.js`; pixel proofs load image sets through the
 * frozen `src/render/rop6/assets.js`. Record: .analysis/rop6/audit/AM-costume.md
 * @module render/rop6/costume
 */

import { PackError } from '../../../platform/primitives/errors.js';

function rop6CostumeError(code, message, info) {
  return new PackError(`rop6-costume-${code}`, `rop6-costume-${code}: ${message}`, {
    pack: 'rop6',
    kind: code,
    info: info || {},
    detail: info ?? null,
  });
}

/** Record strides and field offsets — each one byte-cited in the header. */
export const ROP6_COSTUME = Object.freeze({
  infoHeaderSize: 8, // u32 count @0x144ffe + u32 size @0x14501c; this+0xc = info+8 @0x14502c
  nameBase: 8, // pool = info bytes from +8 (header) — proven by clean names
  modelSize: 24, // @0x144a00-0x144a66
  modelUidOff: 8, // i32; map key @0x144c24-0x144c38
  layerSize: 24, // @0x14332c
  layerBaseSetOff: 8, // LoadImgSet in layer C1 @0x1451de
  layerPartLinkOff: 0xc, // bind @0x144b7c-0x144b8e
  layerAnchorXOff: 0x10, // negated under flip @0x1453bc
  layerAnchorYOff: 0x14, // added raw @0x1453c4
  partSize: 16, // stride adds @0x144768 (H-AQ4; store @0x14476a)
  partCostumeCountOff: 0xc, // @0x144770 / @0x14321e
  costumeHeaderSize: 40, // @0x144656-0x14465a / @0x143244
  costumeHideFlagOff: 0xc, // ==1 skips the row @0x1441a0-0x1441a2
  costumeRowSetOff: 0x10, // list art set @0x184b70 (NE leg @0x184b62)
  costumeRowCutOff: 0x14, // list art image @0x184b7e (NE leg @0x184b68)
  costumePriceKeyOff: 0x1c, // <0 -> bucket 1000000 @0x1441d8
  costumeMatchCountOff: 0x24, // @0x14465e
  matchSize: 12, // @0x144674 / @0x143236
  revSize: 32, // @0x1446a0 / @0x14323a (lsl #5)
  revValueOff: 0x14, // GetInFrameImageRevData @0x1433bc
  revAdjXOff: 0xc, // s32 X adjust applied by cCostumeLayer::__Draw @0x14548e-@0x145494
  revAdjYOff: 0x10, // s32 Y adjust applied by cCostumeLayer::__Draw @0x145496-@0x14549a
  animHeaderSize: 16, // @0x14496c
  animNodeCountOff: 0xc, // @0x144974
  animNodeSize: 12, // @0x14499c
  state3RowSet: 100, // itete @0x184b60-0x184b6c: state==3 leg
  state3RowCut: 6,
  priceBucketDefault: 1000000, // 0xF4240 @0x144194/0x1441d8
  poolChars: 25, // InitCosBuyableData 10000 bits / 400 per char @0x151f94
  poolPartBits: 200, // @0x152092
});

function u32(dv, off, b, what) {
  if (off + 4 > b.length) throw rop6CostumeError('walk', `${what}: u32 at +0x${off.toString(16)} runs past the record (${b.length} B)`);
  return dv.getUint32(off, true);
}

function i32(dv, off, b, what) {
  if (off + 4 > b.length) throw rop6CostumeError('walk', `${what}: i32 at +0x${off.toString(16)} runs past the record (${b.length} B)`);
  return dv.getInt32(off, true);
}

/**
 * Parse the staged costume.png data: the info record (names pool) and the
 * `count` model records (container files /1/0../1/(count-1), shipped under
 * public/assets6/blobs/costume.png as 0.bin and 1_0.bin..1_27.bin).
 * @param {{info: Uint8Array, records: Uint8Array[]}} src
 * @returns the catalogue (frozen outer object; rows are plain)
 */
export function parseRoP6CostumeCatalog({ info, records } = {}) {
  if (!(info instanceof Uint8Array)) throw rop6CostumeError('bad-input', 'info must be a Uint8Array (0.bin)');
  if (!Array.isArray(records)) throw rop6CostumeError('bad-input', 'records must be an array of Uint8Array (1_N.bin in set order)');
  const dv = new DataView(info.buffer, info.byteOffset, info.byteLength);
  const count = dv.getUint32(0, true);
  const hdr = dv.getUint32(4, true);
  if (count <= 0 || hdr !== ROP6_COSTUME.infoHeaderSize) {
    throw rop6CostumeError('bad-info', `info header ${count}/${hdr} (want N>0 / ${ROP6_COSTUME.infoHeaderSize})`);
  }
  if (records.length !== count) {
    throw rop6CostumeError('bad-info', `${records.length} model records staged, info says ${count}`);
  }
  // UTF-8 NUL-terminated pool string at info[hdr + off] — header NAME BASE.
  const nameOf = (off) => {
    const start = hdr + off;
    if (off < 0 || start >= info.length) return null;
    let end = start;
    while (end < info.length && info[end] !== 0) end += 1;
    return new TextDecoder('utf-8', { fatal: false }).decode(info.subarray(start, end));
  };

  const models = records.map((b, mi) => {
    if (!(b instanceof Uint8Array)) throw rop6CostumeError('bad-input', `record ${mi} is not a Uint8Array`);
    const mdv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const p = (off, what) => u32(mdv, off, b, `model ${mi} ${what}`);
    const pi = (off, what) => i32(mdv, off, b, `model ${mi} ${what}`);
    const model = {
      index: mi,
      m0Raw: p(0, '+0'), // data-base field — refused by name (odd shipped values)
      m4Raw: p(4, '+4'),
      uid: pi(ROP6_COSTUME.modelUidOff, 'uid'), // map key @0x144c24
      layers: [],
      parts: [],
      anims: [],
    };
    let o = ROP6_COSTUME.modelSize;
    const layerCount = p(0xc, 'layerCount');
    const partCount = p(0x10, 'partCount');
    const animCount = p(0x14, 'animCount');
    for (let li = 0; li < layerCount; li += 1) {
      model.layers.push({
        index: li,
        linkRaw: p(o, 'layer.link'), // +0 link word — raw, refused by name
        tagRaw: p(o + 4, 'layer.tag'),
        baseSet: p(o + ROP6_COSTUME.layerBaseSetOff, 'layer.baseSet'),
        partLink: p(o + ROP6_COSTUME.layerPartLinkOff, 'layer.partLink'),
        anchorX: pi(o + ROP6_COSTUME.layerAnchorXOff, 'layer.anchorX'),
        anchorY: pi(o + ROP6_COSTUME.layerAnchorYOff, 'layer.anchorY'),
      });
      o += ROP6_COSTUME.layerSize;
    }
    for (let pi_ = 0; pi_ < partCount; pi_ += 1) {
      const part = {
        index: pi_,
        nameOff: p(o, 'part.nameOff'),
        raw4: p(o + 4, 'part.raw4'),
        raw8: p(o + 8, 'part.raw8'),
        costumes: [],
      };
      const cc = p(o + ROP6_COSTUME.partCostumeCountOff, 'part.costumeCount');
      o += ROP6_COSTUME.partSize;
      for (let ci = 0; ci < cc; ci += 1) {
        const cos = {
          index: ci,
          raw0: p(o, 'costume.raw0'),
          raw4: p(o + 4, 'costume.raw4'),
          nameOff: p(o + 8, 'costume.nameOff'),
          hideFlag: p(o + ROP6_COSTUME.costumeHideFlagOff, 'costume.flag'),
          rowSet: p(o + ROP6_COSTUME.costumeRowSetOff, 'costume.rowSet'),
          rowCut: p(o + ROP6_COSTUME.costumeRowCutOff, 'costume.rowCut'),
          raw18: p(o + 0x18, 'costume.raw18'),
          priceKey: pi(o + ROP6_COSTUME.costumePriceKeyOff, 'costume.priceKey'),
          matches: [],
        };
        const mc = p(o + ROP6_COSTUME.costumeMatchCountOff, 'costume.matchCount');
        let m = o + ROP6_COSTUME.costumeHeaderSize;
        for (let mi2 = 0; mi2 < mc; mi2 += 1) {
          const match = {
            layerIdx: p(m, 'match.layer'),
            imgSet: p(m + 4, 'match.set'),
            revs: [],
          };
          const rc = p(m + 8, 'match.revCount');
          let r = m + ROP6_COSTUME.matchSize;
          for (let ri = 0; ri < rc; ri += 1) {
            match.revs.push({
              at: r,
              raw: [p(r, 'rev.0'), p(r + 4, 'rev.4'), p(r + 8, 'rev.8')],
              key: ((match.layerIdx << 20) | (p(r + 4, 'rev.key') << 10) | p(r + 8, 'rev.key')) >>> 0,
              value: p(r + ROP6_COSTUME.revValueOff, 'rev.value'),
              adjX: pi(r + ROP6_COSTUME.revAdjXOff, 'rev.adjX'), // s32; X adjust @0x14548e
              adjY: pi(r + ROP6_COSTUME.revAdjYOff, 'rev.adjY'), // s32; Y adjust @0x145496
            });
            r += ROP6_COSTUME.revSize;
          }
          match.revCount = rc;
          cos.matches.push(match);
          m = r;
        }
        cos.matchCount = mc;
        part.costumes.push(cos);
        o = m;
      }
      model.parts.push(part);
    }
    for (let ai = 0; ai < animCount; ai += 1) {
      const anim = { index: ai, dataRaw: p(o, 'anim.data'), raw4: p(o + 4, 'anim.raw4'), raw8: p(o + 8, 'anim.raw8'), nodes: [] };
      const nc = p(o + ROP6_COSTUME.animNodeCountOff, 'anim.nodeCount');
      let nn = o + ROP6_COSTUME.animHeaderSize;
      for (let ni = 0; ni < nc; ni += 1) {
        anim.nodes.push([p(nn, 'anim.node0'), p(nn + 4, 'anim.node4'), p(nn + 8, 'anim.node8')]);
        nn += ROP6_COSTUME.animNodeSize;
      }
      anim.nodeCount = nc;
      model.anims.push(anim);
      o = nn;
    }
    // EXACT-EOF discipline: every record walks to its own byte length.
    if (o !== b.length) {
      throw rop6CostumeError('walk', `model ${mi} (uid ${model.uid}) walked to ${o}, record is ${b.length} B`);
    }
    model.streamEnd = o;
    model.recLen = b.length;
    return model;
  });

  const byUid = new Map();
  for (const m of models) if (m.uid >= 0 && !byUid.has(m.uid)) byUid.set(m.uid, m);

  return Object.freeze({
    kind: 'rop6.costume-catalog',
    count,
    infoBytes: info.length,
    nameOf,
    models: Object.freeze(models),
    modelForUid: (uid) => byUid.get(uid) ?? null, // map insert @0x144c38
    refusals: Object.freeze({
      modelBaseField: { refusal: 'rop6-costume-model-base-field-unresolved', cite: 'Model ctor obj+8 = dataBase + rec[+0] @0x144a00-0x144a16; shipped values odd (1, 1029, 1523, ...) -> not a byte pointer; no screen-path reader found' },
      // Round 10: the anim-instance lane is READ (roP6CostumeAnimMatch +
      // roP6CostumeRestFrame below); what stays unread are the node[2]
      // consumer, the layer frame advancer and the model flip writer.
      animNode2: { refusal: 'rop6-costume-anim-node2-consumer', cite: 'node[2] lands at [layer,#0x1c] (@0x1457ea); no Draw-path reader of [layer,#0x18]/#0x1c found — the rest frame never needs it (frameIdx 0 @0x1457e6)' },
      animAdvance: { refusal: 'rop6-costume-anim-advance-unresolved', cite: 'Draw ticks [model,#0x24] vs the anim limit @0x1456f6-@0x145716 and flags [model,#0x2d], but no Draw-path writer of [layer,#0x14] past the AfterProc reset is mapped — the preview paints frame 0 only' },
      modelFlip: { refusal: 'rop6-costume-model-flip-unresolved', cite: 'flip = FXbit2 ^ anim-byte1-bit7 (ubfx FXbit2 @0x145390, bit7 lsls @0x145396, eor @0x1453a0 — gate C6); Draw arms FXbit2 iff [model,#0x2c] != 0 (@0x145676-@0x14567a) and no writer of [model,#0x2c] is mapped — the preview models the fresh 0' },
      priceLane: { refusal: 'rop6-costume-price-is-server-lane', cite: 'ItemPriceInfo::SetCostumeInfo @0x14fb01 has exactly ONE caller: GameUtilNetwork::OnHttpSuccess @0x199ae8 (MakeCostumeInfo @0x14fabd likewise, @0x199a8a) — no local writer; round 10 models the T18 feed in src/ui/rop6/costume.js (createRoP6ItemPriceInfo)' },
    }),
  });
}

/** The part's LIST rows — `__GetPartCostumeInfo_Common @0x144139`: every
 *  costume whose rec+0xc flag is NOT 1 (@0x14419e-0x1441a2), in record
 *  order. Returns {name, idx, set, cut, raw18, priceKey, matches} rows. */
export function roP6CostumeRows(catalog, model, part) {
  if (!catalog || catalog.kind !== 'rop6.costume-catalog') throw rop6CostumeError('bad-catalog', 'needs a parseRoP6CostumeCatalog result');
  if (!model || !Number.isInteger(part) || part < 0 || part >= model.parts.length) {
    throw rop6CostumeError('bad-part', `model ${model ? model.index : 'null'} has no part ${String(part)}`);
  }
  return model.parts[part].costumes
    .filter((c) => c.hideFlag !== 1)
    .map((c) => ({
      name: catalog.nameOf(c.nameOff),
      idx: c.index, // obj+8 = ctor idx arg (@0x1447ce movs -> r2)
      set: c.rowSet, // slot+0x2c @0x184a22
      cut: c.rowCut, // slot+0x30 @0x184a2c
      raw18: c.raw18,
      priceKey: c.priceKey,
      matches: c.matches.map((m) => ({ layerIdx: m.layerIdx, imgSet: m.imgSet })),
    }));
}

/** GetLayerMatchedImageSetIndex(costume, layerIdx) @0x143349-0x14337a:
 *  linear scan [m+0]==layerIdx -> [m+4], else -1 @0x143370. */
export function roP6CostumeLayerSet(catalog, model, part, costumeIdx, layerIdx) {
  const cos = model?.parts?.[part]?.costumes?.[costumeIdx];
  if (!cos) return -1;
  for (const m of cos.matches) if (m.layerIdx === layerIdx) return m.imgSet;
  return -1;
}

/** Full-catalogue census — every record counted, never sampled. */
export function roP6CostumeCensus(catalog) {
  const out = {
    models: catalog.count,
    uids: catalog.models.map((m) => m.uid),
    sharedModels: catalog.models.filter((m) => m.uid < 0).length,
    chars: catalog.models.filter((m) => m.uid >= 0).length,
    poolInChars: catalog.models.filter((m) => m.uid >= 0 && m.uid < ROP6_COSTUME.poolChars).length,
    layers: 0,
    parts: 0,
    costumes: 0,
    listedCostumes: 0,
    hiddenCostumes: 0,
    matches: 0,
    revs: 0,
    anims: 0,
    animNodes: 0,
    eofExact: 0,
    rowSets: new Set(),
    negRowArt: 0,
    state3IconPair: [ROP6_COSTUME.state3RowSet, ROP6_COSTUME.state3RowCut],
    layersPerModel: {},
    costumesPerPart: {},
    namesDecode: { part: 0, costume: 0, bad: 0 },
  };
  for (const m of catalog.models) {
    out.layers += m.layers.length;
    out.parts += m.parts.length;
    out.anims += m.anims.length;
    for (const a of m.anims) out.animNodes += a.nodeCount;
    if (m.streamEnd === m.recLen) out.eofExact += 1;
    out.layersPerModel[m.index] = m.layers.length;
    for (const part of m.parts) {
      const key = `${m.uid}:${part.index}`;
      out.costumesPerPart[key] = part.costumes.length;
      if (catalog.nameOf(part.nameOff)) out.namesDecode.part += 1;
      else out.namesDecode.bad += 1;
      for (const c of part.costumes) {
        out.costumes += 1;
        if (c.hideFlag === 1) out.hiddenCostumes += 1;
        else out.listedCostumes += 1;
        out.matches += c.matches.length;
        for (const mm of c.matches) out.revs += mm.revCount;
        // rowSet = -1: LoadImgSet @0x1a005c returns 0 for id < 0 (@0x1a0060-
        // @0x1a0064) -> the slot carries no art object (@0x184b74 beq leg), and
        // __Draw_CostumeSlot skips the picture (@0x182fe8 `cbz r2`).
        if (c.rowSet === 0xffffffff) out.negRowArt += 1;
        else out.rowSets.add(c.rowSet);
        if (catalog.nameOf(c.nameOff)) out.namesDecode.costume += 1;
        else out.namesDecode.bad += 1;
      }
    }
  }
  out.distinctRowSets = out.rowSets.size;
  out.rowSets = [...out.rowSets].sort((a, b) => a - b);
  out.uids.sort((a, b) => a - b);
  return out;
}

// ---------------------------------------------------------------------------
// Round 10: the anim-instance lane + the character preview cell (rest frame).
//
// m_pnlCharModelArea__OnDraw @0x180e50 calls cCostumeModel::Draw @0x1455fd
// (guards @0x145604-@0x145640; per-layer cCostumeLayer::__Draw @0x145288
// @0x1456dc), which InitCostumeModel @0x145c55 sets up: per part,
// ChangeCostume(p, GetCosData(char, p, 0), 1) (@0x145d10-@0x145d3e — what=0,
// the WEAR lane, unlike the talk portrait's what=1 in SetTalkCharCos
// @0x1614f4), then SetCurrentAnimationIndex(0, 1) (@0x145d40-@0x145d46 — the
// REST anim is 0) and UpdateDrawParams (@0x145d4a-@0x145d4c — the matched
// sets cached at layer+0x20 via LoadImgSet @0x145898).
// ---------------------------------------------------------------------------

/** The rest animation index (SetCurrentAnimationIndex(0, 1) @0x145d40-@0x145d46). */
export const ROP6_COSTUME_REST_ANIM = 0;

/** The rest frame index ([layer,#0x14] = 0 in __ChangeAnimation_AfterProc @0x1457e6). */
export const ROP6_COSTUME_REST_FRAME = 0;

/**
 * Name one animation node for a layer — `__ChangeAnimation_AfterProc
 * @0x145771`: the anim's node vector is indexed DIRECTLY by the layer index
 * ([animRsc+#0xc][layerIdx] @0x1457b6, bounds @0x1457a8-@0x1457ae), and
 * node[0] MUST equal the layer index (`ldr r4,[r2]` @0x1457bc, `cmp r4,r3`
 * @0x1457be, beq @0x1457c0 — gate C5). node[1] is the frameSet index into
 * the BASE set's spriteData array ([baseSet,#0x18][frameSetIdx] @0x1457d2-
 * @0x1457d8, bounds: `ldrh r4,[r1,#0x32]` @0x1457cc + cmp/bge @0x1457ce-@0x1457d0
 * — gate C5). node[2] lands at [layer,#0x1c]
 * (@0x1457e4-@0x1457ea) whose consumer is UNREAD (refused by name).
 * @returns `{layer, frameSet, extra}` or `{refusal, cite}` (never throws).
 */
export function roP6CostumeAnimMatch(model, animIdx, layerIdx) {
  if (!model || !Array.isArray(model.anims) || !Number.isInteger(animIdx) || animIdx < 0) {
    return { refusal: 'rop6-costume-anim-oob', cite: 'animIdx < 0 exits @0x14578c-@0x14578e' };
  }
  if (animIdx >= model.anims.length) {
    return { refusal: 'rop6-costume-anim-oob', cite: 'animIdx bounds ([rsc+#0x40]-[rsc+#0x3c])>>2 @0x145790-@0x14579a' };
  }
  if (!Number.isInteger(layerIdx) || layerIdx < 0) {
    return { refusal: 'rop6-costume-anim-oob', cite: 'layerIdx < 0 exits @0x1457a6-@0x1457a8' };
  }
  const anim = model.anims[animIdx];
  if (!anim || !Array.isArray(anim.nodes) || layerIdx >= anim.nodes.length) {
    return { refusal: 'rop6-costume-anim-oob', cite: 'node-vector bounds ([anim+#0x10]-[anim+#0xc])>>2 @0x1457a8-@0x1457ae' };
  }
  const node = anim.nodes[layerIdx];
  if (!node || node[0] !== layerIdx) {
    return { refusal: 'rop6-costume-anim-layer-mismatch', cite: 'node[0] must equal layerIdx (ldr @0x1457bc, cmp @0x1457be — gate C5)' };
  }
  return { layer: node[0] >>> 0, frameSet: node[1] >>> 0, extra: node[2] >>> 0 };
}

/**
 * Resolve one layer's REST frame — the exact __Draw read chain for
 * frameIdx 0 (the AfterProc reset @0x1457e6; Draw never advances
 * [layer,#0x14] itself — the advancer is refused, see the catalog
 * refusals):
 * - matched set via GetLayerMatchedImageSetIndex @0x143349; -1 KILLS the
 *   layer (blt @0x145880 in the AfterProc, beq @0x1452a6 in __Draw);
 * - spriteData = baseSet.datas[frameSetIdx] (the [baseSet,#0x18] array;
 *   the port reads it through `spriteSetOf(set)` -> a
 *   parseRoP6SpriteSet result, AY-owned, consumed here, never edited);
 * - cut = spriteData.cuts[0] (the 16-B runtime node IS the file cut:
 *   [0]=frame @0x145308, [4]=dx s16 @0x1453d2/@0x14559a, [6]=dy s16
 *   @0x1453de; flip negates dx AND anchorX @0x1453bc/@0x1453d0);
 * - frame = baseSet.frames[cut.frame] (bounds @0x145312-@0x145316);
 *   zero parts skips (cut==0 @0x14532c-@0x145334);
 * - per part: image = getImage(matchedSet, part.image) (vtbl+0x28
 *   @0x145452; NULL skips @0x145454), position = anchor + cut offsets +
 *   part dx/dy + the REV adjust (GetInFrameImageRevData(costume,
 *   layerIdx, recIdx, partIdx) @0x143388 @0x14547a — r2 = frameNode[0]
 *   @0x14546a, r3 = the part counter @0x14541a/@0x145512; matched here on
 *   rev.raw[1]===recIdx && rev.raw[2]===partIdx).
 * @param {{model, layerIdx, costumeIdx, animIdx?, spriteSetOf, drawFxBit2?}} o
 * @returns the plan or `{skipped, cite}` (every skip cites its guard).
 */
export function roP6CostumeRestFrame(o = {}) {
  const { model, layerIdx, costumeIdx } = o;
  const animIdx = o.animIdx === undefined ? ROP6_COSTUME_REST_ANIM : o.animIdx;
  const spriteSetOf = o.spriteSetOf;
  if (!model || !Array.isArray(model.layers) || !Number.isInteger(layerIdx) || layerIdx < 0 || layerIdx >= model.layers.length) {
    return { skipped: 'rop6-costume-rest-layer-oob', cite: 'layer vector bounds (Draw guards @0x145610-@0x145620)' };
  }
  const layer = model.layers[layerIdx];
  const match = roP6CostumeAnimMatch(model, animIdx, layerIdx);
  if (match.refusal) return { skipped: match.refusal, cite: match.cite };
  const part = layer.partLink;
  const cos = model?.parts?.[part]?.costumes?.[costumeIdx];
  if (!cos) {
    return { skipped: 'rop6-costume-rest-costume-oob', cite: 'ChangeCostume idx bounds (ite lt + orrs @0x1458f0-@0x1458f6 fail leg)' };
  }
  let matchedSet = -1;
  let matchRec = null;
  for (const m of cos.matches) {
    if (m.layerIdx === layerIdx) { matchedSet = m.imgSet; matchRec = m; break; }
  }
  if ((matchedSet | 0) < 0) {
    return { skipped: 'rop6-costume-rest-no-matched-set', cite: 'setIdx < 0 exits the AfterProc @0x14587c-@0x145880; [layer,#0x20]==0 skips __Draw @0x1452a6-@0x1452aa' };
  }
  if (typeof spriteSetOf !== 'function') {
    return { skipped: 'rop6-costume-rest-no-sprite-loader', cite: 'host must supply spriteSetOf(set) (LoadImgSet @0x1a005c lane)' };
  }
  const base = spriteSetOf(layer.baseSet >>> 0);
  if (!base || !Array.isArray(base.spriteDatas)) {
    return { skipped: 'rop6-costume-rest-no-base-set', cite: 'base LoadImgSet NULL leg (cmp/blt @0x1451e2, retry @0x145204-@0x145218)' };
  }
  if (match.frameSet >= base.spriteDatas.length) {
    return { skipped: 'rop6-costume-rest-frameset-oob', cite: 'frameSetIdx vs u16 [baseSet,#0x32] (ldrh @0x1457cc, cmp/bge @0x1457ce-@0x1457d0 — gate C5)' };
  }
  const sd = base.spriteDatas[match.frameSet];
  if (!sd || !Array.isArray(sd.cuts) || sd.cuts.length === 0) {
    return { skipped: 'rop6-costume-rest-no-cuts', cite: 'byte [frameSet,#4]==0 exits @0x1457de-@0x1457e2' };
  }
  const cut = sd.cuts[ROP6_COSTUME_REST_FRAME];
  const recIdx = cut.frame >>> 0;
  if (recIdx >= base.frames.length) {
    return { skipped: 'rop6-costume-rest-frame-oob', cite: 'recIdx vs u16 [baseSet,#0x30] @0x145312-@0x145316' };
  }
  const frame = base.frames[recIdx];
  if (!frame || !Array.isArray(frame.parts) || frame.parts.length === 0) {
    return { skipped: 'rop6-costume-rest-zero-parts', cite: 'cut u16 == 0 exits @0x14532c-@0x145334' };
  }
  const fxBit = (o.drawFxBit2 | 0) & 1; // Draw arms it iff [model,#0x2c] != 0 @0x145676-@0x14567a (fresh 0, writer unread)
  const flip = (((sd.data1 >>> 7) & 1) ^ fxBit) & 1; // ubfx FXbit2 @0x145390, bit7 lsls @0x145396, eor @0x1453a0 (gate C6)
  const parts = frame.parts.map((pt, i) => {
    let revAdjX = 0;
    let revAdjY = 0;
    if (matchRec && Array.isArray(matchRec.revs)) {
      for (const rev of matchRec.revs) {
        if (Array.isArray(rev.raw) && (rev.raw[1] >>> 0) === recIdx && (rev.raw[2] >>> 0) === (i >>> 0)) {
          revAdjX = rev.adjX | 0; // [rev,#0xc] @0x145490-@0x145494
          revAdjY = rev.adjY | 0; // [rev,#0x10] @0x145496-@0x14549a
          break;
        }
      }
    }
    return {
      image: pt.image >>> 0, // getImage(matchedSet, u16) @0x14544c-@0x145452
      dx: pt.dx | 0, // s16 [entry,#4] @0x145460/@0x145482
      dy: pt.dy | 0, // s16 [entry,#6] @0x145470/@0x145484
      flip: pt.flip & 0x3, // ubfx #0x10,#2 @0x1454cc-@0x1454d0
      revAdjX,
      revAdjY,
    };
  });
  const notes = [];
  if (match.extra !== 0) notes.push('rop6-costume-anim-node2-consumer');
  return {
    layer: layerIdx,
    part,
    costumeIdx,
    anim: animIdx,
    baseSet: layer.baseSet >>> 0,
    matchedSet: matchedSet >>> 0,
    frameSet: match.frameSet,
    cut: { frame: recIdx, dx: cut.dx | 0, dy: cut.dy | 0 },
    anchorX: layer.anchorX | 0,
    anchorY: layer.anchorY | 0,
    flip,
    parts,
    notes,
  };
}

/**
 * Paint one rest-frame plan through a real loader (`loadImage(set, img) ->
 * {w,h,rgba}` — the frozen createRop6AssetLoader). Positions are RELATIVE
 * to the caller-supplied origin (the device adds the panel origin at
 * OnDraw @0x180e50: x = originX - modelX @0x180e7c-@0x180e80, y =
 * (int)(modelY + 0.5) @0x180e88-@0x180e98): x = origin.x + anchorX +
 * cut.dx + part.dx + revAdjX (anchorX and cut.dx NEGATED under flip
 * @0x1453bc/@0x1453d0-@0x1453d6), y likewise raw. Returns per-part pixel
 * counts (trap #7: the pixels themselves are summed, never calls).
 */
export async function paintRoP6CostumePreview(plan, loadImage, origin = {}) {
  if (!plan || !Array.isArray(plan.parts)) throw rop6CostumeError('bad-plan', 'paintRoP6CostumePreview needs a roP6CostumeRestFrame plan');
  if (typeof loadImage !== 'function') throw rop6CostumeError('bad-loader', 'paintRoP6CostumePreview needs loadImage(set, img)');
  const ox = Number.isInteger(origin.x) ? origin.x : 0;
  const oy = Number.isInteger(origin.y) ? origin.y : 0;
  const out = [];
  for (const pt of plan.parts) {
    const img = await loadImage(plan.matchedSet, pt.image);
    if (!img) { out.push({ image: pt.image, art: null }); continue; } // GetImage NULL @0x145454
    let opaque = 0;
    for (let i = 3; i < img.rgba.length; i += 4) if (img.rgba[i] !== 0) opaque += 1;
    const sx = plan.flip ? -1 : 1;
    out.push({
      image: pt.image,
      art: { set: plan.matchedSet, w: img.w, h: img.h, opaquePx: opaque },
      x: ox + sx * plan.anchorX + sx * plan.cut.dx + pt.dx + pt.revAdjX,
      y: oy + plan.anchorY + plan.cut.dy + pt.dy + pt.revAdjY,
      flip: plan.flip,
      partFlip: pt.flip,
    });
  }
  return out;
}
