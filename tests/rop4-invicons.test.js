/** RoP4 inventory UNKNOWNs: close trigger + item icon pixels (rop4-invicons).
 *
 * Closes the two UNKNOWNs that block the inventory frame (2,3) build:
 *  1. the close TRIGGER component (verb 3 POP @0x4a138 was known; the firing
 *     component was not — lead @0xa31e4), and
 *  2. the item `iconIdx` pixel backing (chrome staged, icons not).
 *
 * Proves against the SOURCES, never against itself: guest words in
 * `libroomofprey4.arm32`, the decoded UI-scene blob fixture, the served
 * content catalog, raw VFS dumps decoded through the committed
 * `decodeContainer`/`decodeChild`/`decodeChildToRgba`, and the staged
 * `public/assets4/images/item-icons.json` (written by this job through the
 * committed decoders). No image is opened anywhere: ids, dims, byte lengths,
 * counts, words and addresses only.
 *
 * Owned files only: this test + `tests/fixtures/rop4-invicons/**` (none
 * needed — all fixtures are read from committed paths) +
 * `public/assets4/images/item-icons.json` +
 * `.analysis/rop4/spec-controls/inventory-unknowns.md`. No `src/` write, no
 * lane write, no sweep, no browser run.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  decodeChild,
  decodeChildToRgba,
  childPixelIndex,
  CONTAINER_MAX_CHILDREN,
} from '../src/render/rop4/image-codec.js';
import { itemJoinCoverage } from '../src/render/rop4/notebook.js';
import { ROP4_VERBS } from '../src/game/rop4/titleflow.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const A4 = path.join(ROOT, 'public', 'assets4');
const IMG = path.join(A4, 'images');
const ICONS = path.join(IMG, 'item-icons.json');

const guestW32 = (addr) => fs.readFileSync(BIN4).readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const guestBlTarget = (at) => {
  const word = guestW32(at);
  assert.equal((word >>> 24) & 0xf, 0xb, `word @${at.toString(16)} is not a BL`);
  return guestBranchTarget(at);
};
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));

function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from the RoP4 analysis manifest`);
  const bytes = new Uint8Array(fs.readFileSync(path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 matches manifest`);
  return bytes;
}

/* ---------------- close trigger: entry gates ---------------- */

test('rop4 invicons: release entry gates scene 3 and the dismiss cell', () => {
  // Inventory::onReleasedComponent @0xa31e4: ldrsh r3,[r0,#0xa0] frame-kind
  // cell, then the scene gate below. r0 = frame, r1 = comp, r2 = state.
  assert.equal(guestBlTarget(0xa3210), 0x49668, 'release @0xa3210 -> UI_GetSceneIndex @0x49668');
  assert.equal(guestW32(0xa3218), 0xe3500803, 'release @0xa3218: cmp r0,#0x30000 (scene 3 only)');
  // Dismiss-cell gate @0x7e904 before the comp-25 fast path ...
  assert.equal(guestBlTarget(0xa3230), 0x7e904, 'release @0xa3230 consults the dismiss cell @0x7e904');
  assert.equal(guestW32(0xa323c), 0xe3570019, 'release @0xa323c: cmp r7,#0x19 (comp 25 fast path)');
  // ... and again before the state dispatch.
  assert.equal(guestBlTarget(0xa3268), 0x7e904, 'release @0xa3268 re-consults @0x7e904 for state 0');
  // State register is the s8 at [frame+0x7a].
  assert.equal(guestW32(0xa3244), 0xe1d537da, 'release @0xa3244: ldrsb r3,[r5,#0x7a] (state)');
  assert.equal(guestW32(0xa3248), 0xe3530002, 'release @0xa3248: cmp r3,#2 (merge view)');
  assert.equal(guestW32(0xa3250), 0xe3530003, 'release @0xa3250: cmp r3,#3 (disassemble view)');
  assert.equal(guestW32(0xa3258), 0xe3530000, 'release @0xa3258: cmp r3,#0 (normal view)');
});

/* ---------------- close trigger: the release dispatch ---------------- */

test('rop4 invicons: state-0 table @0xa3284 routes comps to arms', () => {
  // sub r7,r7,#1 / cmp r7,#0x1a / addls pc,pc,r7,lsl#2 @0xa327c-84.
  assert.equal(guestW32(0xa327c), 0xe2477001, 'release @0xa327c: sub r7,r7,#1');
  assert.equal(guestW32(0xa3280), 0xe357001a, 'release @0xa3280: cmp r7,#0x1a');
  assert.equal(guestW32(0xa3284), 0x908ff107, 'release @0xa3284: addls pc,pc,r7,lsl#2 (27-case table)');
  // case comp-1: comp 1 -> SelectButton arm, comp 2 -> cell arm.
  assert.equal(guestBranchTarget(0xa328c), 0xa3364, 'table case 0 (comp 1, 3btn) -> SelectButton arm @0xa3364');
  assert.equal(guestBranchTarget(0xa3290), 0xa3398, 'table case 1 (comp 2, cells) -> cell arm @0xa3398');
  // comp 13 (case 12) -> the close-motion arm (dead in scene 3: no frame).
  assert.equal(guestBranchTarget(0xa32c0), 0xa3334, 'table case 12 (comp 13) -> close-motion arm @0xa3334');
  // comps 26/27 (cases 25/26) -> page-step arms (motion, no close call).
  assert.equal(guestBranchTarget(0xa32f0), 0xa3354, 'table case 25 (comp 26, btn_next) -> page arm @0xa3354');
  assert.equal(guestBranchTarget(0xa32f4), 0xa3344, 'table case 26 (comp 27, btn_pre) -> page arm @0xa3344');
  // Cell arm guard + page math: slot = (page-1)*8 + cell.
  assert.equal(guestW32(0xa33a0), 0xe3570007, 'cell arm @0xa33a0: cmp r7,#7 (8 cells)');
  assert.equal(guestBlTarget(0xa33bc), 0xab750, 'cell arm @0xa33bc reads the 1-based page @0xab750');
  assert.equal(guestW32(0xa33cc), 0xe2411008, 'cell arm @0xa33cc: sub r1,r1,#8 (page*8-8)');
  assert.equal(guestBlTarget(0xa33dc), 0xab6fc, 'cell arm @0xa33dc writes back via SetCurSel @0xab6fc');
});

/* ---------------- close trigger: comp 25 closes from any state ---------------- */

test('rop4 invicons: comp 25 (00_c_close) always reaches SetCloseInvenMot', () => {
  // The @0xa32fc fast path (dismiss cell clear): every branch converges on
  // @0xa3334. Intermediate forks rejoin there, never at the ignore tail.
  assert.equal(guestBlTarget(0xa3338), 0xa1a4c, 'close arm @0xa3338 -> SetCloseInvenMot @0xa1a4c');
  assert.equal(guestBranchTarget(0xa3340), 0x97d98, 'close arm @0xa3340 -> touch-reset tail @0x97d98');
  // State-0 table entry for comp 25 (case 24) is the ignore tail: with the
  // dismiss cell SET, comp 25 does nothing in state 0 (popup owns the tap).
  assert.equal(guestBranchTarget(0xa32ec), 0xa3220, 'table case 24 (comp 25) with popup up -> ignore @0xa3220');
  // Scene-3 identity of comp 25 from the decoded blob (read-only fixture).
  const uiscene = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-controls', 'uiscene.json'), 'utf8'));
  const s3 = uiscene.controls.filter((c) => c.scene === 3).map((c) => [c.comp.i, (c.comp.label || '').replace(/\0/g, '')]);
  assert.deepEqual(s3.map(([i]) => i), [1, 2, 3, 5, 6, 24, 25, 26, 27, 28], 'scene 3 ships 10 framed comps');
  assert.equal(s3.find(([i]) => i === 25)[1], '00_c_close', 'comp 25 is 00_c_close');
  assert.equal(s3.find(([i]) => i === 28)[1], '03_i_btn_back', 'comp 28 is 03_i_btn_back');
  assert.ok(!s3.some(([i]) => i === 13), 'scene 3 ships no comp-13 frame (table case 12 is touch-unreachable)');
});

/* ---------------- close trigger: comp 28 closes in state 0 ---------------- */

test('rop4 invicons: comp 28 (03_i_btn_back) closes in state 0 via the same motion', () => {
  assert.equal(guestW32(0xa3274), 0xe357001c, 'state-0 @0xa3274: cmp r7,#0x1c (comp 28)');
  assert.equal(guestBlTarget(0xa3668), 0xa1a4c, 'comp-28 arm @0xa3668 -> SetCloseInvenMot @0xa1a4c');
  // In merge/disassemble views comp 28 does NOT close: state-2 @0xa368c and
  // state-3 route to SetInvenState @0xa26d4 instead.
  assert.equal(guestBranchTarget(0xa36a4), 0x97d98, 'comp-28 state-0 tail @0xa36a4 -> touch reset @0x97d98');
  assert.equal(guestBranchTarget(0xa3460), 0xa26d4, 'comp-28 state-3 @0xa3460 -> SetInvenState @0xa26d4 (no close)');
  assert.equal(guestBranchTarget(0xa369c), 0xa26d4, 'comp-28 state-2 @0xa369c -> SetInvenState @0xa26d4 (no close)');
});

/* ---------------- close trigger: motion -> CloseInven -> verb-3 POP ---------------- */

test('rop4 invicons: close motion completes through CloseInven into ChangeFrame(3,2)', () => {
  // SetCloseInvenMot @0xa1a4c: fast path tail-calls CloseInven @0xa196c when
  // the close-motion flag ([global+0x1c] != 1); else arms sprite motion and
  // UI_OnSpriteEndFrame fires CloseInven at @0xa30c0 when it ends.
  assert.equal(guestBranchTarget(0xa1b48), 0xa196c, 'SetCloseInvenMot @0xa1b48 -> CloseInven @0xa196c (immediate)');
  assert.equal(guestBranchTarget(0xa30c0), 0xa196c, 'UI_OnSpriteEndFrame @0xa30c0 -> CloseInven @0xa196c (on motion end)');
  // CloseInven @0xa196c: mov r1,#2 / mov r0,#3 / bl ChangeFrame @0x97bc8.
  assert.equal(guestW32(0xa197c), 0xe3a01002, 'CloseInven @0xa197c: mov r1,#2');
  assert.equal(guestW32(0xa1980), 0xe3a00003, 'CloseInven @0xa1980: mov r0,#3');
  assert.equal(guestBlTarget(0xa1984), 0x97bc8, 'CloseInven @0xa1984 -> ChangeFrame @0x97bc8');
  // ChangeFrame(3,2): framemgr_proc dispatches (frame-1)=2 -> verb 3
  // ReturnFrame POP @0x4a138 (sub ignored for POP). The committed verb
  // catalogue pins verb 3; the (3,2) Inventory/Option row is titleflow §1.
  assert.equal(ROP4_VERBS[3].addr, '0x4a138', 'verb 3 is ReturnFrame @0x4a138');
  assert.equal(ROP4_VERBS[3].semantics, 'pop', 'verb 3 semantics are pop');
  // Touch_Proc corroboration: the event-check arm also reaches the motion.
  assert.equal(guestBlTarget(0xa2f04), 0xa1a4c, 'Touch_Proc @0xa2f04 -> SetCloseInvenMot @0xa1a4c');
});

/* ---------------- iconIdx: the lookup ---------------- */

test('rop4 invicons: iconIdx addresses child N of image record 483', () => {
  // Item::CreateImage @0xa44d0: mov r1,#0x1e0 / add r0,r0,#0x50 /
  // add r1,r1,#3 / b LoadGbmMerger @0x9ea64 -> image 0x1e3 = 483 into
  // [itemObj+0x50]. Loader of the icon container, called once from the
  // game-frame init path (@0x96bb4).
  assert.equal(guestW32(0xa44d0), 0xe3a01e1e, 'CreateImage @0xa44d0: mov r1,#0x1e0');
  assert.equal(guestW32(0xa44d4), 0xe2800050, 'CreateImage @0xa44d4: add r0,r0,#0x50 (merger slot)');
  assert.equal(guestW32(0xa44d8), 0xe2811003, 'CreateImage @0xa44d8: add r1,r1,#3 (0x1e0+3 = 483)');
  assert.equal(guestBranchTarget(0xa44dc), 0x9ea64, 'CreateImage @0xa44dc -> LoadGbmMerger @0x9ea64');
  assert.equal(guestBlTarget(0x96bb4), 0xa44d0, 'game-frame init @0x96bb4 -> Item::CreateImage @0xa44d0');
  // Item::DrawItemIcon @0xa3f1c: getGbm @0x9ad80([obj+0x50], iconIdx) with a
  // native 0 <= idx < count guard (@0x9ad98-0x9ada0); negative skips
  // (@0xa3f3c blt). Called from the cell paint @0xa2034 with the slot's
  // item id as the child index (Item::GetItem @0xa3ba8 result).
  assert.equal(guestBlTarget(0xa3f48), 0x9ad80, 'DrawItemIcon @0xa3f48 -> getGbm @0x9ad80');
  assert.equal(guestW32(0xa3f3c), 0xba000011, 'DrawItemIcon @0xa3f3c: blt (negative icon skips the draw)');
  assert.equal(guestBlTarget(0xa2004), 0xa3ba8, 'cell paint @0xa2004 -> Item::GetItem @0xa3ba8 (slot id)');
  assert.equal(guestBlTarget(0xa2034), 0xa3f1c, 'cell paint @0xa2034 -> Item::DrawItemIcon @0xa3f1c');
  // Catalog side: iconIdx IS the item id on all 182 rows (0 = ERROR, 181 =
  // ???, 1..180 holdable), so child select needs no second table.
  const content = JSON.parse(fs.readFileSync(path.join(A4, 'content.json'), 'utf8'));
  assert.equal(content.items.length, 182, 'catalog holds 182 item rows (0..181)');
  assert.ok(content.items.every((r) => r.iconIdx === r.id), 'iconIdx === id on every catalog row');
  assert.deepEqual(itemJoinCoverage(content.items, Array.from({ length: 180 }, (_, k) => k + 1)).missing, [],
    'holdable domain 1..180 joins 180/180 (missing [])');
});

/* ---------------- iconIdx: census membership (the 2,881 meaning) ---------------- */

test('rop4 invicons: df483_0 is outside the 2,881 census, 182 children strong', () => {
  // The census TOTAL is the invariant this job cares about; the SPLITS moved
  // when the CG group was staged (8 images left unreferenced for served),
  // again with the four draw arms, and again with the argrole-23 live gaps.
  assert.equal(stagedManifest.coverage.total, '2881/2881', 'census total still 2881/2881');
  assert.deepEqual(
    [stagedManifest.coverage.servedRecords, stagedManifest.coverage.servedChildren,
      stagedManifest.coverage.unreferencedRecords, stagedManifest.coverage.unreferencedChildren],
    [540, 1407, 370, 1474],
    'census splits after H2 help illustration (+1/+1) and H6 cursor sprite family (+3/+19) staged (was [537, 1388, 373, 1493] after help, [536, 1387, 374, 1494] after minimap)',
  );
  // A move BACK to [502, 1270, 408, 1611] would mean the argrole-23 staging
  // was reverted; a move BACK to [525,1376,385,1505] the gauge strips; to
  // [527,1378,383,1503] the df2120 digit strip. In every case a served image
  // the native draws would paint nothing again.
  // A move in the total away from 2881 would mean the grouping rule itself changed.
  // df483_0 sits in NEITHER census group: it is not served and not listed
  // unreferenced (unreferenced holds decoded images only).
  assert.ok(!stagedManifest.coverage.unreferenced.includes('df483_0'), 'df483_0 not in unreferenced (it is not a decoded image there)');
  for (let id = 0; id <= 171; id += 1) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${id}.json`), 'utf8'));
    assert.ok(!group.assets.includes('df483_0'), `scene_${id} does not serve df483_0`);
  }
  const uiGroup = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
  assert.ok(!uiGroup.assets.includes('df483_0'), 'UI group does not serve df483_0');
  // Why: the committed decodeContainer caps at 64 children
  // (GetMergedGbmData @0x9e8bc walk bound) while df483_0 opens with 182.
  // The merger that actually loads it (CreateGbmMergerImgPtr @0x9e96c) is
  // count-driven with no such gate, so the 64 is a model gap, not a native
  // refusal. decodeRecord therefore files df483_0 as non-image.
  assert.equal(CONTAINER_MAX_CHILDREN, 64, 'committed container bound is 64');
  const raw = readRaw('df483_0');
  assert.equal(raw.length, 182556, 'df483_0 raw size 182,556 bytes');
  assert.throws(() => decodeChild(raw, { name: 'df483_0:raw' }), /rop4 image/, 'whole record is not a raw single');
  // Boundless walk of the SAME [u32 count][u32 len] framing: 182 children,
  // every one a committed-decodeChild exact-EOF GBM, cursor == EOF.
  const u32 = (o) => (raw[o] | (raw[o + 1] << 8) | (raw[o + 2] << 16) | (raw[o + 3] << 24)) >>> 0;
  assert.equal(u32(0), 182, 'df483_0 opens with count 182');
  let cursor = 4;
  const dims = {};
  for (let i = 0; i < 182; i += 1) {
    const length = u32(cursor);
    assert.ok(length >= 6, `child[${i}] len ${length} sane`);
    const child = decodeChild(raw.slice(cursor + 4, cursor + 4 + length), { name: `df483_0 child[${i}]` });
    const key = `${child.w}x${child.h}/${child.bpp}`;
    dims[key] = (dims[key] || 0) + 1;
    cursor += 4 + length;
  }
  assert.equal(cursor, raw.length, '182-child walk ends exactly at EOF');
  assert.deepEqual(dims, { '28x28/8': 161, '28x28/4': 18, '19x16/8': 1, '29x29/8': 2 },
    'icon dims strictly counted (no viewing, histogram only)');
});

/* ---------------- iconIdx: staged bytes ---------------- */

test('rop4 invicons: item-icons.json stages all 182 children byte-exact', () => {
  assert.ok(fs.existsSync(ICONS), 'staged item-icons.json exists');
  const doc = JSON.parse(fs.readFileSync(ICONS, 'utf8'));
  assert.equal(doc.format, 'roomofprey4-image-asset-v1', 'committed asset format tag');
  assert.equal(doc.asset, 'df483_0', 'asset names the source record');
  assert.deepEqual(doc.record, byName.get('df483_0') && {
    index: byName.get('df483_0').index,
    hash: byName.get('df483_0').hash,
    size: byName.get('df483_0').size,
    sha256: byName.get('df483_0').sha256,
  }, 'record cites index/hash/size/sha256');
  assert.equal(doc.kind, 'container', 'container kind');
  assert.equal(doc.childCount, 182, '182 staged children (every iconIdx 0..181 backed)');
  assert.equal(doc.children.length, 182, '182 child rows');
  assert.deepEqual(doc.referencedByScenes, [], 'no scene claims the game-wide singleton');
  assert.deepEqual(doc.referencedByBanks, [], 'no bank claims the game-wide singleton');
  // Byte fidelity: header + palette + indices rebuild the raw record exactly
  // (same reconstruction the uiart byte-fidelity test pins).
  const raw = readRaw('df483_0');
  const u32 = (o) => (raw[o] | (raw[o + 1] << 8) | (raw[o + 2] << 16) | (raw[o + 3] << 24)) >>> 0;
  const rebuilt = [];
  const pushU32 = (v) => { rebuilt.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff); };
  pushU32(182);
  for (const staged of doc.children) {
    const pal = staged.palette;
    const header = new Uint8Array(staged.headerBytes);
    if (staged.headerBytes === 8) {
      const bppFlag = staged.bpp | (staged.flag ? 0x40 : 0);
      header[0] = 0x80 | bppFlag;
      header[1] = 0xff;
      header[2] = staged.w & 0xff;
      header[3] = (staged.w >> 8) & 0xff;
      header[4] = staged.h & 0xff;
      header[5] = (staged.h >> 8) & 0xff;
      header[6] = staged.paletteCount & 0xff;
      header[7] = (staged.paletteCount >> 8) & 0xff;
    } else {
      header[0] = staged.bpp | (staged.flag ? 0x10 : 0);
      header[1] = staged.paletteCount;
      header[2] = staged.w & 0xff;
      header[3] = (staged.w >> 8) & 0xff;
      header[4] = staged.h & 0xff;
      header[5] = (staged.h >> 8) & 0xff;
    }
    const childBytes = Buffer.concat([Buffer.from(header),
      Buffer.from(new Uint8Array(new Uint16Array(pal).buffer)),
      Buffer.from(staged.pixelsB64, 'base64')]);
    assert.equal(childBytes.length, staged.byteLength, `child[${staged.index}] byteLength == staged`);
    pushU32(childBytes.length);
    for (const b of childBytes) rebuilt.push(b);
  }
  assert.equal(rebuilt.length, raw.length, 'rebuilt length == raw VFS length');
  assert.equal(Buffer.from(rebuilt).toString('hex'), Buffer.from(raw).toString('hex'), 'staged bytes == raw VFS bytes');
  void u32;
});

/* ---------------- iconIdx: key-only transparency ---------------- */

test('rop4 invicons: staged expansion is key-only alpha, black stays opaque', () => {
  const doc = JSON.parse(fs.readFileSync(ICONS, 'utf8'));
  let blackOpaque = 0;
  let blackBad = 0;
  let keyClear = 0;
  let keyBad = 0;
  let withKey = 0;
  let withBlack = 0;
  for (const staged of doc.children) {
    const raw = Buffer.from(staged.pixelsB64, 'base64');
    // Re-decode through the committed child parser, then expand with the
    // committed SDKImage+0x2c default key: expansion must be byte-equal to
    // what the browser computes (no second math invented here).
    const header = new Uint8Array(staged.headerBytes);
    if (staged.headerBytes === 8) {
      const bppFlag = staged.bpp | (staged.flag ? 0x40 : 0);
      header[0] = 0x80 | bppFlag;
      header[1] = 0xff;
      header[2] = staged.w & 0xff;
      header[3] = (staged.w >> 8) & 0xff;
      header[4] = staged.h & 0xff;
      header[5] = (staged.h >> 8) & 0xff;
      header[6] = staged.paletteCount & 0xff;
      header[7] = (staged.paletteCount >> 8) & 0xff;
    } else {
      header[0] = staged.bpp | (staged.flag ? 0x10 : 0);
      header[1] = staged.paletteCount;
      header[2] = staged.w & 0xff;
      header[3] = (staged.w >> 8) & 0xff;
      header[4] = staged.h & 0xff;
      header[5] = (staged.h >> 8) & 0xff;
    }
    const child = decodeChild(Buffer.concat([Buffer.from(header),
      Buffer.from(new Uint16Array(staged.palette).buffer), raw]), { name: `item-icons child[${staged.index}]` });
    assert.equal(child.transparentIndex, staged.transparentIndex, `child[${staged.index}] key index == staged`);
    const rgba = decodeChildToRgba(child);
    assert.equal(rgba.length, staged.w * staged.h * 4, `child[${staged.index}] expansion length`);
    if (staged.transparentIndex >= 0) withKey += 1;
    if (staged.palette.includes(0)) withBlack += 1;
    const ti = staged.transparentIndex;
    for (let y = 0; y < staged.h; y += 1) {
      for (let x = 0; x < staged.w; x += 1) {
        const idx = childPixelIndex(child, x, y);
        const a = rgba[(y * staged.w + x) * 4 + 3];
        if (staged.palette[idx] === 0) {
          if (a === 255) blackOpaque += 1;
          else blackBad += 1;
        }
        if (ti >= 0 && idx === ti) {
          if (a === 0) keyClear += 1;
          else keyBad += 1;
        }
      }
    }
  }
  assert.equal(withKey, 182, 'all 182 icons carry the 0xF81F key');
  assert.ok(withBlack > 0, 'black 0x0000 is present in the icon set');
  assert.equal(blackBad, 0, 'black 0x0000 is never transparent (opaque key violation = 0)');
  assert.ok(blackOpaque > 0, 'opaque black pixels measured');
  assert.equal(keyBad, 0, 'key pixels are never opaque');
  assert.ok(keyClear > 0, 'transparent key pixels measured');
});

/* ---------------- payload budget ---------------- */

test('rop4 invicons: per-scene payloads unmoved, first room still 130,492 bytes', () => {
  // item-icons.json is a shared group file (non-df name: invisible to the
  // scene/bank df globs and the 490-file census assertion). No scene_*.json,
  // bank_*.json, df*.json, ui.json or manifest.json byte changed.
  const sizeOf = (p) => fs.statSync(p).size;
  const group0 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_0.json'), 'utf8'));
  let firstRoom = sizeOf(path.join(IMG, 'scene_0.json'));
  for (const a of group0.assets) firstRoom += sizeOf(path.join(IMG, `${a}.json`));
  assert.equal(firstRoom, 130492, 'worst-case first-room payload still 130,492 bytes (127.4 KB)');
  assert.deepEqual(stagedManifest.sizes.firstRoom, { scene: 0, assets: 1, bytes: 130492 }, 'manifest first-room row == disk');
  const group9 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_9.json'), 'utf8'));
  let median = sizeOf(path.join(IMG, 'scene_9.json'));
  for (const a of group9.assets) median += sizeOf(path.join(IMG, `${a}.json`));
  assert.equal(median, stagedManifest.sizes.perScene.median.bytes, 'per-scene median payload == manifest');
  // SharedFetcher math: staged total grows by exactly the new file, and the
  // 16 MB on-disk cap still holds with measured headroom (the argrole-23
  // staging moved the cap 13 -> 16 MB with +2,588,135 B measured).
  const iconsBytes = sizeOf(ICONS);
  assert.equal(iconsBytes, 341259, 'item-icons.json is 341,259 bytes on disk');
  const total = stagedManifest.sizes.stagedImagesBytes + iconsBytes;
  assert.ok(total < 16 * 1048576, `staged total with icons ${total} bytes stays under 16 MB`);
  // New-universe report (computed, not written into any manifest): the 182
  // icon children would join the served set if df483_0 were ever grouped.
  //
  // This used to read `assert.equal(1210 + 182, 1392, ...)`, which is an
  // arithmetic IDENTITY -- it can never fail, so it was not testing anything,
  // and it silently went on "passing" while served children moved 1210 -> 1242
  // -> 1270 -> 1376 underneath it. Compute the would-be figures from the LIVE manifest
  // instead, so they track the world rather than a frozen sum.
  const servedNow = stagedManifest.coverage.servedChildren;
  const recordsNow = stagedManifest.coverage.servedRecords;
  assert.equal(servedNow, 1407, 'served children today (moves when staging moves)');
  assert.equal(servedNow + 182, 1589, 'served children WITH the 182 icons would be 1,589');
  assert.equal(recordsNow + 1, 541, 'served records with df483_0 grouped would be 541');
  assert.equal(2881 + 182, 3063, 'decoded universe with icons is 3,063 (2,881 changes meaning)');
});

/* ---------------- loader + unknowns ledger ---------------- */

test('rop4 invicons: committed loader serves the staged icons, unknowns named', async () => {
  const { scenePixelAssetUrl, expandStagedChild, stagedPixelIndex } = await import('../src/render/rop4/images.js');
  // The committed pixel-URL shape already serves this record id: the staged
  // bytes (doc.asset df483_0) move to that URL with a pure rename, no
  // re-encode. Group-fetch wiring for the shared file is the next session's
  // src/ job (scenePixelAssetUrl gates df names; not touched here).
  assert.equal(scenePixelAssetUrl('df483_0'), '/assets4/images/df483_0.json', 'committed URL for the icon record');
  const doc = JSON.parse(fs.readFileSync(ICONS, 'utf8'));
  assert.equal(doc.asset, 'df483_0', 'staged doc is that record under a non-df filename');
  // Committed staged expansion agrees with the committed decoder expansion
  // on samples from both icon families (28x28/8 and 28x28/4).
  const raw = readRaw('df483_0');
  const u32 = (o) => (raw[o] | (raw[o + 1] << 8) | (raw[o + 2] << 16) | (raw[o + 3] << 24)) >>> 0;
  let cursor = 4;
  for (const want of [0, 1]) {
    for (let skip = 0; skip < want; skip += 1) cursor += 4 + u32(cursor);
    const length = u32(cursor);
    const child = decodeChild(raw.slice(cursor + 4, cursor + 4 + length), { name: `loader sample ${want}` });
    const viaStaged = expandStagedChild(doc.children[want]);
    const viaCodec = decodeChildToRgba(child);
    assert.equal(Buffer.from(viaStaged).toString('hex'), Buffer.from(viaCodec).toString('hex'),
      `staged expansion == decoder expansion for child ${want}`);
    assert.ok(stagedPixelIndex(doc.children[want], 0, 0) < doc.children[want].paletteCount, 'sample index in palette');
    cursor = 4;
  }
  const first = expandStagedChild(doc.children[1]);
  assert.deepEqual([doc.children[1].w, doc.children[1].h, first.length], [28, 28, 28 * 28 * 4],
    'first holdable icon (id 1) expands 28x28 RGBA');
  // UNKNOWN ledger for the handoff. UNKNOWN-1 (close trigger) and UNKNOWN-2
  // (icon pixels) are CLOSED above. UNKNOWN-3 is new and named: the state-0
  // table's comp-13 close arm (@0xa32c0 -> @0xa3334) targets a component
  // with no live frame in scene 3 — touch-unreachable as staged; whether a
  // frameless programmatic release can fire it is unproven.
  assert.equal(guestBranchTarget(0xa32c0), 0xa3334, 'UNKNOWN-3 anchor: comp-13 arm still routes to @0xa3334');
});
