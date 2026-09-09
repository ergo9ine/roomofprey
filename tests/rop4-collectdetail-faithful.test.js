/** Pack-4 CollectDetail frame (2,6) faithfulness: paint and touch audit
 *  against the NATIVE words in .analysis/rop4/native/libroomofprey4.arm32
 *  (VA == file offset) and the shipped scene-6 blob in df1882_0
 *  (.analysis/rop4/analysis/records/0980-e7806031.bin).
 *
 *  READ-ONLY job: defects in the current port are pinned GREEN (documenting
 *  the wrong/missing behaviour) with "FIX MEANS" lines.
 *
 *  ARM jump tables start at PC+8: every `addls pc,pc,rX,lsl#2` pin asserts
 *  base == addls+8 and the +4 fall-through slot is the DEFAULT (never case 0).
 *  Applied to:
 *  - CreateFrame @0x97fac (base 0x97fb4)
 *  - CreateFrame scene setup @0x98090 (base 0x98098)
 *  - CollectDetail::Init @0x54a1c (base 0x54a24)
 *  - CollectDetail::PD_SetInfo @0x535c4 (base 0x535c8)
 *  - CollectDetail::onReleasedComponent @0x54164 (base 0x5416c)
 *
 *  Classifications:
 *  - IMMEDIATE: comp bounds, color immediates (0xff000000, 0x260b00, 0xbe),
 *    geometry offsets (+24, -62, -76, -27, -5, +25, max wrap 220), ChangeFrame args
 *  - CONSTANT-RAM: jump tables, color pool (#222222, #cbc4ba, #645a4e, #948b7f),
 *    format string "%02d." @0xe4a98, scene-6 blob in df1882_0, CSVData ending catalog df1588
 *  - DEVICE-DERIVED: display halves (W/2, H/2) read live from graphics context
 *    ([graphics+0x20] >> 1, [graphics+0x24] >> 1) — never baked.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP4GalleryController } from '../src/ui/rop4/gallery.js';
import { createRoP4CollectDetailController } from '../src/ui/rop4/collectdetail.js';
import { ROP4_GALLERY_DETAIL } from '../src/render/rop4/gallery.js';
import { buildRoP4CollectionModel, setRoP4EndSwitch } from '../src/render/rop4/collection.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const SCENEBIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-collectdetail-faithful', 'collectdetail.json'), 'utf8'));

const u32 = (va) => P4BIN.readUInt32LE(va);
const hx = (n) => `0x${n.toString(16)}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* ---------------- 1. Fixture binary word parity ---------------- */

test('collectdetail fixture: every native word matches libroomofprey4.arm32 byte-for-byte', () => {
  for (const [va, word] of Object.entries(FIX.wordTable)) {
    const actual = u32(parseInt(va, 16)).toString(16).padStart(8, '0');
    assert.equal(actual, word, `word @${va}`);
  }
});

/* ---------------- 2. PC+8 on every dispatch ---------------- */

test('PC+8: all five CollectDetail dispatches use addls+8 as table base and addls+4 as DEFAULT', () => {
  for (const spec of FIX.appliedPcPlus8) {
    const addls = parseInt(spec.addls, 16);
    const base = parseInt(spec.base, 16);
    const def = parseInt(spec.def, 16);
    assert.equal(u32(addls) >>> 8, 0x908ff1, `addls pc,pc,rX,lsl#2 @${spec.addls}`);
    assert.equal(base, addls + 8, `base = addls+8 @${spec.addls} (PC+8 applied)`);
    assert.equal(branchTarget(addls + 4), def, `DEFAULT slot (+4) @${hx(addls + 4)} -> @${spec.def}`);
  }
});

/* ---------------- 3. Locate: Frame 6 ctor & scene setup ---------------- */

test('locate: CreateFrame @0x97f88 sub-index 6 builds CollectDetail with scene 6', () => {
  // Jump table at 0x97fac, base 0x97fb4. Sub-index 6 is slot 0x97fcc.
  assert.equal(branchTarget(0x97fcc), 0x98648, 'sub-index 6 arm @0x97fcc -> @0x98648');
  // At 0x98648: allocates 0xe8 (232) bytes, calls CollectDetail ctor @0x54e88
  assert.equal(u32(0x98650), 0xe3a000e8, 'mov r0, #0xe8 @0x98650 (alloc 232 bytes)');
  assert.equal(branchTarget(0x98654), 0x61514, 'bl malloc/new @0x98654');
  assert.equal(branchTarget(0x9865c), 0x54e88, 'bl CollectDetail ctor @0x9865c');

  // Scene setup table at 0x98090, base 0x98098. Sub-index 6 is slot 0x980b0.
  assert.equal(branchTarget(0x980b0), 0x98288, 'scene setup arm 6 @0x980b0 -> @0x98288');
  assert.equal(u32(0x9828c), 0xe3a01006, 'mov r1, #6 @0x9828c (UI scene 6)');
  assert.equal(branchTarget(0x98294), 0x4a2d0, 'bl UI_CreateUIScene(frame, 6, 0) @0x98294');
});

/* ---------------- 4. Locate: UI Scene 6 in df1882_0 ---------------- */

test('locate: UI scene 6 (6_COLLEC_DTAIL) in df1882_0 has 20 components at offset 5040..5611', () => {
  // Header: name (14) + groupCount (2) + sceneCount (1) = 17 bytes
  const sceneCount = SCENEBIN.readUInt8(17);
  assert.equal(sceneCount, 27, '27 UI scenes total');

  // Walk to scene 6
  let offset = 18;
  for (let i = 0; i < 6; i++) {
    const nlen = SCENEBIN.readUInt8(offset);
    offset += 1 + nlen + 1; // nlen + name + flag
    const ccount = SCENEBIN.readUInt8(offset);
    offset += 1;
    for (let c = 0; c < ccount; c++) {
      const cnamelen = SCENEBIN.readUInt8(offset);
      offset += 1 + cnamelen + 4; // namelen + name + x + y
      const fcount = SCENEBIN.readUInt8(offset + 4);
      offset += 5 + fcount * 8 + 1; // wp, hp, art, act, fc + frames + subcount
    }
  }

  assert.equal(offset, FIX.scene.startOffset, 'scene 6 starts at byte offset 5040 (0x13b0)');
  const sNamelen = SCENEBIN.readUInt8(offset);
  const sName = SCENEBIN.subarray(offset + 1, offset + 1 + sNamelen).toString('latin1').replace(/\0/g, '').trim();
  assert.equal(sName, '6_COLLEC_DTAIL');
  const compCount = SCENEBIN.readUInt8(offset + 1 + sNamelen + 1);
  assert.equal(compCount, 20, 'scene 6 has 20 components');

  // Verify all 20 component names, wire art, and frames
  let cOffset = offset + 1 + sNamelen + 2;
  for (let c = 0; c < 20; c++) {
    const expected = FIX.scene.comps[c];
    const cnlen = SCENEBIN.readUInt8(cOffset);
    const cname = SCENEBIN.subarray(cOffset + 1, cOffset + 1 + cnlen).toString('latin1').replace(/\0/g, '').trim();
    assert.equal(cname, expected.name, `comp ${c} name`);
    const art = SCENEBIN.readUInt8(cOffset + 1 + cnlen + 6);
    assert.equal(art, expected.art, `comp ${c} art`);
    const fc = SCENEBIN.readUInt8(cOffset + 1 + cnlen + 8);
    assert.equal(fc, expected.frames, `comp ${c} frame count`);
    if (fc > 0) {
      const dx = SCENEBIN.readInt16LE(cOffset + 1 + cnlen + 9);
      const dy = SCENEBIN.readInt16LE(cOffset + 1 + cnlen + 11);
      const w = SCENEBIN.readInt16LE(cOffset + 1 + cnlen + 13);
      const h = SCENEBIN.readInt16LE(cOffset + 1 + cnlen + 15);
      assert.equal(dx, expected.dx, `comp ${c} dx`);
      assert.equal(dy, expected.dy, `comp ${c} dy`);
      assert.equal(w, expected.w, `comp ${c} w`);
      assert.equal(h, expected.h, `comp ${c} h`);
    }
    cOffset += 1 + cnlen + 9 + fc * 8 + 1;
  }
  assert.equal(cOffset, FIX.scene.endOffset, 'scene 6 ends at byte offset 5611 (0x15eb)');
  assert.equal(cOffset - offset, FIX.scene.byteSize, 'scene 6 size is 571 bytes');
});

/* ---------------- 5. Locate: Init ending selector ---------------- */

test('locate: CollectDetail::Init @0x54954 picks ending via ColEnd::CE_GetAttainment @0xd2bb4', () => {
  // Jump table at 0x54a1c, base 0x54a24. ColEnd (caller frame 8) is arm 3 (8 - 5 = 3): slot 0x54a30.
  assert.equal(branchTarget(0x54a30), 0x54af0, 'arm 3 (caller frame 8 ColEnd) -> @0x54af0');
  // At 0x54af0: calls ColEnd::CE_GetAttainment @0xd2bb4 (reads [ColEnd+0x86]), stores into [this+0xe2]
  assert.equal(branchTarget(0x54b04), 0xd2bb4, 'bl ColEnd::CE_GetAttainment @0x54b04');
  assert.equal(u32(0x54b10), 0xe1c40eb2, 'strh r0, [r4, #0xe2] @0x54b10 (selected ending id stored in frame)');
  // Tails to PD_SetInfo(this, caller, -1) @0x53558
  assert.equal(branchTarget(0x54aec), 0x53558, 'b PD_SetInfo @0x54aec');
});

/* ---------------- 6. Locate: Readers (text, art, state) ---------------- */

test('locate: readers — CSVData table stride 24, art tailU16, GetSwitchEnd 2-bit bank with SetSwitchEnd 2', () => {
  // ColEnd arm in PD_SetInfo at 0x535d8 -> @0x538dc
  assert.equal(branchTarget(0x535d8), 0x538dc, 'ColEnd arm in PD_SetInfo @0x535d8 -> @0x538dc');

  // State reader: GetSwitchEnd @0x90458
  assert.equal(branchTarget(0x53928), 0x90458, 'bl GetSwitchEnd @0x53928');
  assert.equal(u32(0x53938), 0xe5c430dd, 'strb r3, [r4, #0xdd] @0x53938 (unlocked flag = 1)');
  assert.equal(u32(0x5393c), 0x05c400dd, 'strbeq r0, [r4, #0xdd] @0x5393c (locked flag = 0 if switch == 0)');

  // Seen-mark: if switch == 1, writes SetSwitchEnd(id, 2) @0x92f7c
  assert.equal(branchTarget(0x5397c), 0x92f7c, 'bl SetSwitchEnd(id, 2) @0x5397c (seen transition)');

  // Title formatting: sprintf(buf, "%02d.", id + 1)
  assert.equal(u32(0x539d4), 0xe2822001, 'add r2, r2, #1 @0x539d4 (1-indexed display id)');
  assert.equal(branchTarget(0x539d8), 0xdb988, 'bl sprintf @0x539d8');
  assert.equal(branchTarget(0x53a08), 0x363cc, 'bl strcat(buf, title) @0x53a08');

  // Locked description: stored in [this+0xcc]
  assert.equal(u32(0x53a3c), 0xe58420cc, 'str r2, [r4, #0xcc] @0x53a3c (locked description pointer)');
  // Unlocked description: stored in [this+0xd0]
  assert.equal(u32(0x53a58), 0xe58400d0, 'str r0, [r4, #0xd0] @0x53a58 (unlocked description pointer)');

  // Art: ldrh r3, [r3, #0x14] (tailU16 at offset 20 in 24-byte row)
  assert.equal(u32(0x53a68), 0xe1d331b4, 'ldrh r3, [r3, #0x14] @0x53a68 (tailU16 art id)');
  assert.equal(u32(0x53a78), 0xe1c43eb0, 'strh r3, [r4, #0xe0] @0x53a78 (stored in [this+0xe0])');
  assert.equal(branchTarget(0x53a88), 0x493c8, 'bl UI_SetComponentVisible(13, 1) @0x53a88 (art comp 13 enabled)');
});

/* ---------------- 7. Paint: PreRender & PostRender live-halves anchors ---------------- */

test('paint: PreRender @0x53390 clears opaque black; PostRender @0x5438c anchors text on live halves', () => {
  // PreRender: 0xff000000 (opaque black) FillRect
  assert.equal(u32(0x533a4), 0xe3a014ff, 'mov r1, #0xff000000 @0x533a4 (opaque black)');
  assert.equal(u32(0x533b0), 0xe5942024, 'ldr r2, [r4, #0x24] @0x533b0 (graphics height live)');
  assert.equal(u32(0x533b4), 0xe5943020, 'ldr r3, [r4, #0x20] @0x533b4 (graphics width live)');

  // PostRender:
  // Title text: W/2 + 0x18, H/2 - 0x3e
  assert.equal(u32(0x543ec), 0xe28bb018, 'add fp, fp, #0x18 @0x543ec (X = W/2 + 24)');
  assert.equal(u32(0x543f0), 0xe249903e, 'sub sb, sb, #0x3e @0x543f0 (Y = H/2 - 62)');
  assert.equal(branchTarget(0x5441c), 0x7d8ec, 'bl DrawTextOutline @0x5441c (title)');

  // Locked text: X = W/2 - 0x4c, Y = H/2 - 0x1b
  assert.equal(u32(0x54430), 0xe3a01826, 'mov r1, #0x260000 @0x54430 (color 0x260b00)');
  assert.equal(u32(0x54434), 0xe2811c0b, 'add r1, r1, #0xb00 @0x54434 (color 0x260b00)');
  assert.equal(u32(0x5446c), 0xe241104c, 'sub r1, r1, #0x4c @0x5446c (X = W/2 - 76)');
  assert.equal(u32(0x54470), 0xe242201b, 'sub r2, r2, #0x1b @0x54470 (Y = H/2 - 27)');

  // Unlocked description: X = W/2 - 0x4c, Y = H/2 - 5, max wrap width 0xdc (220)
  assert.equal(u32(0x544e0), 0xe241104c, 'sub r1, r1, #0x4c @0x544e0 (X = W/2 - 76)');
  assert.equal(u32(0x544e8), 0xe2422005, 'sub r2, r2, #5 @0x544e8 (Y = H/2 - 5)');
  assert.equal(u32(0x544ec), 0xe3a030dc, 'mov r3, #0xdc @0x544ec (max wrap width = 220)');
  assert.equal(branchTarget(0x544f4), 0x7d520, 'bl DrawWrappedText @0x544f4');

  // Picture zoom view: dim alpha 0xbe (190), picture at W/2 + 25, H/2, comp 14 on top
  assert.equal(u32(0x54508), 0xe3a000be, 'mov r0, #0xbe @0x54508 (dim alpha 190)');
  assert.equal(u32(0x54548), 0xe2822019, 'add r2, r2, #0x19 @0x54548 (X = W/2 + 25)');
  assert.equal(branchTarget(0x54558), 0x9e7a8, 'bl DrawImage @0x54558');
  assert.equal(u32(0x54564), 0xe3a0200e, 'mov r2, #0xe @0x54564 (comp 14 04_c_back)');
  assert.equal(branchTarget(0x54570), 0x49964, 'b UI_DrawSingleComponent(comp 14) @0x54570');
});

/* ---------------- 8. Touch: onReleasedComponent jump table ---------------- */

test('touch: onReleasedComponent @0x54120 12-slot jump table maps comps 4..15 with NO native SFX', () => {
  // Gate: comp 0xe (14 back) when zoomed
  assert.equal(u32(0x54140), 0xe351000e, 'cmp r1, #0xe @0x54140');
  // Jump table at 0x54164, base 0x5416c
  assert.equal(u32(0x5415c), 0xe2466004, 'sub r6, r6, #4 @0x5415c (comp - 4)');
  assert.equal(u32(0x54160), 0xe356000b, 'cmp r6, #0xb @0x54160 (12 slots: comps 4..15)');
  assert.equal(u32(0x54164), 0x908ff106, 'addls pc, pc, r6, lsl #2 @0x54164 (base 0x5416c)');

  // Verify all 12 arms
  const expectedTargets = [
    0x541d8, // comp 4: ChangeFrame(5, 4) ProfileBase
    0x541ec, // comp 5: ChangeFrame(5, 7) Keyword
    0x54290, // comp 6: ChangeFrame(5, 8) ColEnd
    0x542d0, // comp 7: ChangeFrame(5, 9) Mission
    0x54200, // comp 8: inert (04_c_titlbg)
    0x541b4, // comp 9: paging (04_c_nextp)
    0x541b4, // comp 10: paging (04_c_prep)
    0x542b8, // comp 11: prev ending (PD_SetInfo 0xb)
    0x54264, // comp 12: next ending (PD_SetInfo 0xc)
    0x54208, // comp 13: art zoom ChangeFrame(2, 2)
    0x54240, // comp 14: back -> ChangeFrame(3, caller)
    0x542a4, // comp 15: close -> ChangeFrame(4, 2) TopState
  ];

  expectedTargets.forEach((target, i) => {
    const slot = 0x5416c + i * 4;
    assert.equal(branchTarget(slot), target, `comp ${i + 4} slot @${hx(slot)} -> @${hx(target)}`);
  });

  // Verify ChangeFrame targets in arm bodies
  assert.equal(u32(0x541dc), 0xe3a01004, 'comp 4 -> ChangeFrame(5, 4) ProfileBase @0x541dc');
  assert.equal(u32(0x541f0), 0xe3a01007, 'comp 5 -> ChangeFrame(5, 7) Keyword @0x541f0');
  assert.equal(u32(0x54294), 0xe3a01008, 'comp 6 -> ChangeFrame(5, 8) ColEnd @0x54294');
  assert.equal(u32(0x542d4), 0xe3a01009, 'comp 7 -> ChangeFrame(5, 9) Mission @0x542d4');
  assert.equal(u32(0x542a8), 0xe3a01002, 'comp 15 -> ChangeFrame(4, 2) TopState @0x542a8');
  assert.equal(u32(0x54308), 0xe3a00002, 'comp 13 -> ChangeFrame(2, 2) picture view @0x54308');
  assert.equal(u32(0x542e4), 0xe3a00003, 'comp 14 -> ChangeFrame(3, caller) pop @0x542e4');
});

/* ---------------- 9. Port comparison: Disagreements pinned GREEN ---------------- */

test('port comparison FIXED: CollectDetail (2,6) is built — the gallery cell tap opens the live detail route', () => {
  // FIXED (collectDetail build, collectdetail-build.md): the port HAS the
  // renderer (src/render/rop4/collectdetail.js: title "%02d."+CSV title,
  // table2 locked copy, df(531+tailU16)_0 pictures, zoom dim) + the
  // controller (src/ui/rop4/collectdetail.js: the @0x54120 table,
  // SetSwitchEnd(id,2) iff 1, no SFX), and the gallery cell tap returns the
  // live route instead of the named fail-closed. Move BACK means: deleting
  // src/*/rop4/collectdetail.js x2 and restoring
  // ROP4_GALLERY_DETAIL_FAIL_CLOSED re-swallows the tap (the gallery
  // repaints, the detail never opens — collectdetail.md §5).
  const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  const bank = new Array(11).fill(0);
  setRoP4EndSwitch(bank, 25, 1);
  const model = buildRoP4CollectionModel({ endings: CONTENT.endings, endingBank: bank });
  const ctl = createRoP4GalleryController({ model, endingBank: bank, tab: 3 });

  // Former disagreement 1+2: the renderer exists and the locked copy resolves.
  const tap = ctl.tapCell(0); // filtered list [25] -> id 25 (gallery writes 2 @0xd4c8c)
  assert.equal(tap.action, 'collect-detail');
  assert.ok(!('paintFailClosed' in tap), 'the named fail-closed is replaced by the live route');
  const detail = createRoP4CollectDetailController({
    bank: tap.detail.bank, endings: CONTENT.endings, chars: CONTENT.chars,
    list: tap.detail.list, endingId: tap.detail.endingId, caller: 8, tab: tap.detail.tab, page: tap.detail.page,
  });
  const plan = detail.detailPlan({ w: 400, h: 240 });
  assert.equal(plan.texts.title.text, `26.${CONTENT.endings[25].title}`, 'sprintf "%02d." @0x539c0 strcat CSV title +4 @0x53a08');
  assert.equal(plan.texts.header.text, CONTENT.chars[0].job, 'locked copy = table2 [0x1c] + cat*24 + 0xc @0x53a38 (ending 25 category 0)');
  assert.equal(plan.texts.body.text, CONTENT.endings[25].dsc, 'unlocked description +12 -> [0xd0] @0x53a58');
  assert.equal(plan.image.record, 'df619_0', 'LoadGbm(531+88) @0x540d4');

  // Former disagreement 3: the tap carries the native STATE transition.
  assert.deepEqual(ROP4_GALLERY_DETAIL.changeFrame, [2, 6]);
  assert.equal(ROP4_GALLERY_DETAIL.screen, 'CollectDetail');
  assert.deepEqual(tap.changeFrame, [2, 6]);

  // Player experience now: the tap opens CollectDetail (2,6) — title, copy,
  // picture zoom, prev/next, back to the gallery; the app.js mount DIFF is
  // reported in collectdetail-build.md §5 (app.js belongs to another writer).
});

/* ---------------- 10. Classifications ---------------- */

test('classifications: IMMEDIATE, CONSTANT-RAM, and DEVICE-DERIVED correctly categorized', () => {
  assert.ok(FIX.classifications.IMMEDIATE.length >= 8);
  assert.ok(FIX.classifications['CONSTANT-RAM'].length >= 8);
  assert.ok(FIX.classifications['DEVICE-DERIVED'].length >= 1);
  for (const item of FIX.classifications['DEVICE-DERIVED']) {
    assert.ok(item.includes('live') && item.includes('halves'), 'device-derived must be live halves');
  }
});

/* ---------------- 11. Phone-case blindness ---------------- */

test('phone-case blindness: headless tests walk op111 script unlocks but never test CollectDetail (2,6)', () => {
  const headlessContent = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-cases.mjs'), 'utf8');
  // Headless cases test ending scripts in-game (op111) and assert no gameover,
  // but NEVER tap a gallery cell or enter CollectDetail (2,6).
  assert.ok(headlessContent.includes('rop4EndingWalk39'), 'headless has script ending walk');
  assert.ok(!headlessContent.includes('CollectDetail'), 'headless has NO CollectDetail test');
  assert.ok(!headlessContent.includes('collect-detail'), 'headless has NO collect-detail tap test');
});
