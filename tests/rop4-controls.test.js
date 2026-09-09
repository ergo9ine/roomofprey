/** GAME-PACK 4 (RoP4) controls parity: menu/skip buttons and the full
 * in-game control inventory, pinned to `libroomofprey4.arm32` slot words.
 *
 * Proves, without touching games 1/2/3 or the VM:
 *  - the MovieSkip dispatch pins (cmp/table words + spot slot->target words
 *    read back from the guest binary, so a wrong file-offset assumption
 *    fails loudly instead of passing silently);
 *  - the module's op->arm map covers all 118 ops exactly once and matches
 *    the fixture slot words;
 *  - the corrected SelectMenu 3/4/5 order (slot words, not the recon gloss);
 *  - Touch_IsInRegion inclusive-AABB semantics;
 *  - every concrete rect the module leaves as a named UNKNOWN (no invented
 *    pixel numbers).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  BACK_AFFORDANCE_ROP4,
  CHARACTER_MENU_DEST_ROP4,
  CONTROLS_ROP4,
  KEY_ROP4,
  KEYWORD_PRESS_ROP4,
  KEYWORD_SELECT_LADDER_ROP4,
  LAYOUT_STRUCT_ROP4,
  MENUFRAME_SELECT_ROP4,
  MENU_FAIL_CLOSED_ROP4,
  MOVIE_SKIP_ARM_ROP4,
  SCENE_BUTTONS_ROP4,
  SCREEN_ROP4,
  SELECT_MENU_ROP4,
  SELECT_SYSTEM_MENU_ROP4,
  SKIP_REFUSE_WAIT4,
  SUBMENU_COMP_ROP4,
  UNKNOWN_RECT_ROP4,
  UISCENE_BLOB_ROP4,
  hitIngameControl4,
  menuGateOpen4,
  movieSkipArm4,
  skipDispatch4,
  skipRefusedWait4,
  touchInRegion4,
} from '../src/render/rop4/controls.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const BIN = fileURLToPath(new URL('../.analysis/rop4/native/libroomofprey4.arm32', import.meta.url));
const SLOTS = fileURLToPath(new URL('./fixtures/rop4-controls/movieskip-slots.json', import.meta.url));
const UISCENE = fileURLToPath(new URL('./fixtures/rop4-controls/uiscene.json', import.meta.url));
const UIREC = fileURLToPath(new URL('../.analysis/rop4/analysis/records/0980-e7806031.bin', import.meta.url));

function u32(addr) {
  const buf = fs.readFileSync(BIN);
  return buf.readUInt32LE(addr);
}

function branchTarget(slot) {
  const w = u32(slot);
  let imm = (w & 0xffffff) << 2;
  if (imm & 0x2000000) imm -= 0x4000000;
  return slot + 8 + imm;
}

test('rop4 controls: guest binary readable at identity offset (pins mean something)', () => {
  assert.equal(u32(0x8676c), 0xe3520075, 'cmp r2,#0x75 MovieSkip dispatch');
  assert.equal(u32(0x97294), 0xe3510006, 'cmp r1,#6 SelectMenu dispatch');
  assert.equal(u32(0x86310), 0xe3560701, 'cmp r6,#0x40000 skip arm');
  assert.equal(u32(0x8669c), 0xe3a01701, 'mov r1,#0x40000 skip synth');
  assert.equal(u32(0xabccc), 0xe3510702, 'cmp r1,#0x80000 IsCancelKey');
  assert.equal(u32(0xabe80), 0xe3510702, 'cmp r1,#0x80000 MenuFrame cancel');
});

test('rop4 controls: MovieSkip table base + spot slot words match fixture', () => {
  const fix = JSON.parse(fs.readFileSync(SLOTS, 'utf8'));
  assert.equal(fix.format, 'roomofprey4-movieskip-v1');
  assert.equal(fix.dispatch_at, MOVIE_SKIP_ARM_ROP4.addrs.dispatch);
  assert.equal(fix.base, MOVIE_SKIP_ARM_ROP4.addrs.table);
  assert.equal(fix.count, 118);
  for (const [op, word] of Object.entries(fix.slots)) {
    assert.equal(u32(fix.base + 4 * Number(op)), Number(word), `slot op${op}`);
  }
});

test('rop4 controls: op->arm map covers 0..117 exactly once, spot targets exact', () => {
  const seen = new Map();
  for (const [arm, ops] of Object.entries(MOVIE_SKIP_ARM_ROP4.arms)) {
    for (const op of ops) {
      assert.ok(!seen.has(op), `op${op} in two arms`);
      seen.set(op, arm);
    }
  }
  assert.equal(seen.size, 118, 'all 118 ops mapped');
  assert.equal(movieSkipArm4(35), 'release');
  assert.equal(movieSkipArm4(43), 'release');
  assert.equal(movieSkipArm4(81), 'showTitle');
  assert.equal(movieSkipArm4(97), 'gated764');
  assert.equal(movieSkipArm4(110), 'switch110');
  assert.equal(movieSkipArm4(0), 'camera');
  assert.equal(movieSkipArm4(9), 'cursor');
  assert.equal(movieSkipArm4(41), 'route41');
  assert.equal(movieSkipArm4(60), 'battle60');
  assert.equal(movieSkipArm4(-1), null);
  assert.equal(movieSkipArm4(118), null);
  const armTarget = {
    release: 0x86968, refuse: 0x8697c, camera: 0x86950, camera2: 0x86984,
    cursor: 0x869ac, countdown: 0x869d4, flag788: 0x869e4, flagf7: 0x869ec,
    gated764: 0x869f4, showTitle: 0x86a0c, popup: 0x86a18, text3340: 0x86a40,
    text58: 0x86a4c, battle60: 0x86a64, textRest: 0x86a78, title62: 0x86a84,
    route41: 0x86aa0, switch110: 0x86970,
  };
  const fix = JSON.parse(fs.readFileSync(SLOTS, 'utf8'));
  for (const [op, word] of Object.entries(fix.slots)) {
    const arm = movieSkipArm4(Number(op));
    assert.equal(branchTarget(fix.base + 4 * Number(op)), armTarget[arm], `op${op} -> ${arm}`);
  }
});

test('rop4 controls: SelectMenu order corrected (slots, not gloss)', () => {
  const at = (i) => branchTarget(0x972a0 + 4 * i);
  const want = [0x972d8, 0x97304, 0x97324, 0x973ec, 0x97364, 0x973c4, 0x972bc];
  want.forEach((t, i) => assert.equal(at(i), t, `SelectMenu case${i}`));
  assert.deepEqual(SELECT_MENU_ROP4.map((e) => e.target), want);
  assert.equal(SELECT_MENU_ROP4[3].changeFrame[1], 14);
  assert.equal(SELECT_MENU_ROP4[4].changeFrame[1], 15);
  assert.equal(SELECT_MENU_ROP4[5].changeFrame, null);
  const sys = (i) => branchTarget(0x9714c + 4 * i);
  assert.deepEqual(SELECT_SYSTEM_MENU_ROP4.map((e) => e.target), [sys(0), sys(1), sys(2), sys(3), sys(4)]);
  assert.deepEqual(MENUFRAME_SELECT_ROP4.targets, [0, 1, 2, 3, 4, 5, 6].map((i) => branchTarget(0xac0d0 + 4 * i)));
});

test('rop4 controls: scene-gated skip/menu component ids', () => {
  assert.equal(SCENE_BUTTONS_ROP4.scene1.skipComp, 0x0e);
  assert.equal(SCENE_BUTTONS_ROP4.scene1.menuComp, 0x1a);
  assert.equal(SCENE_BUTTONS_ROP4.scene2.skipComp, 0x11);
  assert.equal(SCENE_BUTTONS_ROP4.scene2.menuComp, 0x15);
  assert.equal(KEY_ROP4.skipBit, 0x40000);
  assert.equal(KEY_ROP4.cancelBit, 0x80000);
});

test('rop4 controls: Touch_IsInRegion inclusive-AABB semantics', () => {
  assert.equal(touchInRegion4(10, 10, 10, 10, 20, 20), true);
  assert.equal(touchInRegion4(30, 30, 10, 10, 20, 20), true, 'far edge inclusive');
  assert.equal(touchInRegion4(31, 10, 10, 10, 20, 20), false);
  assert.equal(touchInRegion4(9, 10, 10, 10, 20, 20), false);
  assert.equal(touchInRegion4(10, 30, 10, 10, 20, 20), true, 'bottom edge inclusive');
  assert.equal(touchInRegion4(10, 31, 10, 10, 20, 20), false);
});

test('rop4 controls: layout struct shape (strides + field offsets)', () => {
  assert.equal(LAYOUT_STRUCT_ROP4.pageTable.pageStride, 36);
  assert.equal(LAYOUT_STRUCT_ROP4.componentEntry.stride, 64);
  assert.equal(LAYOUT_STRUCT_ROP4.componentEntry.fields.baseX.offset, 0x14);
  assert.equal(LAYOUT_STRUCT_ROP4.componentEntry.fields.baseY.offset, 0x16);
  assert.equal(LAYOUT_STRUCT_ROP4.componentEntry.fields.scaleX.offset, 0x18);
  assert.equal(LAYOUT_STRUCT_ROP4.componentEntry.fields.scaleY.offset, 0x19);
  assert.equal(LAYOUT_STRUCT_ROP4.componentEntry.fields.stateCells.offset, 0x20);
  assert.equal(LAYOUT_STRUCT_ROP4.stateCell.stride, 8);
  assert.equal(LAYOUT_STRUCT_ROP4.stateCell.fields.w.offset, 4);
  assert.equal(LAYOUT_STRUCT_ROP4.stateCell.fields.h.offset, 6);
});

test('rop4 controls: no invented rects — every rect is blob-measured, UNKNOWN, or the 32 slop pin', () => {
  const fix = JSON.parse(fs.readFileSync(UISCENE, 'utf8'));
  const blobNums = new Set();
  for (const e of fix.controls) {
    const c = e.comp;
    blobNums.add(c.x); blobNums.add(c.y); blobNums.add(c.wp); blobNums.add(c.hp);
    blobNums.add(c.id); blobNums.add(c.act);
    for (const f of c.frames) {
      blobNums.add(f.dx); blobNums.add(f.dy); blobNums.add(f.w); blobNums.add(f.h);
      blobNums.add(c.x + (400 * c.wp) / 100 + f.dx);
      blobNums.add(c.y + (240 * c.hp) / 100 + f.dy);
    }
  }
  const names = CONTROLS_ROP4.map((c) => c.control);
  for (const need of ['skip-button', 'menu-button', 'submenu-cell', 'submenu-open-13', 'system-menu-17', 'menu-lock-popup', 'select-box', 'routeselect', 'textbox-advance', 'big-popup-close', 'qte-hotspot', 'collect-popup', 'inventory', 'keyword', 'title-touch', 'option-touch', 'minigame-touch', 'menu-frame', 'staff-roll']) {
    assert.ok(names.includes(need), `inventory has ${need}`);
  }
  assert.equal(CONTROLS_ROP4.length, 19, '19-control inventory');
  const leaves = (v, out) => {
    if (typeof v === 'number') out.push(v);
    else if (v && typeof v === 'object') for (const k of Object.values(v)) leaves(k, out);
  };
  for (const c of CONTROLS_ROP4) {
    assert.ok(c.enabled && c.action, `${c.control} has enabled+action`);
    const r = c.rect;
    if (typeof r === 'string') {
      assert.ok(r.startsWith('UNKNOWN_'), `${c.control} rect named UNKNOWN`);
      assert.ok(Object.values(UNKNOWN_RECT_ROP4).includes(r), `${c.control} UNKNOWN registered`);
      assert.ok(typeof c.why === 'string' && c.why.length > 0, `${c.control} UNKNOWN carries its reason`);
    } else {
      const nums = [];
      leaves(r, nums);
      for (const n of nums) {
        // Blob-measured, the 32 slop pin, or — ONLY for a control that marks
        // itself fullscreen with a code-pinned no-comp-compare Touch_Proc —
        // the committed screen geometry (title-touch).
        const isScreen = c.fullscreen === true && (n === SCREEN_ROP4.w || n === SCREEN_ROP4.h);
        assert.ok(blobNums.has(n) || n === 32 || isScreen, `${c.control} rect number ${n} is blob-measured, the 32 slop pin, or pinned screen geometry`);
      }
      if (c.fullscreen === true) {
        assert.deepEqual({ ...r }, { x: 0, y: 0, w: SCREEN_ROP4.w, h: SCREEN_ROP4.h }, `${c.control} fullscreen rect is exactly the screen`);
      }
      if (r.w === 32 && r.h === 32) {
        assert.equal(r.w, 32, `${c.control} pinned width`);
        assert.equal(r.h, 32, `${c.control} pinned height`);
      }
    }
    const arts = [];
    leaves(c.art, arts);
    for (const n of arts) {
      assert.ok(blobNums.has(n) || n === 32, `${c.control} art number ${n} is blob-measured`);
    }
  }
});

test('rop4 controls: uiscene blob walks exact-EOF 27/27 685/685 472/472', () => {
  assert.equal(UISCENE_BLOB_ROP4.record, 'df1882_0');
  assert.equal(UISCENE_BLOB_ROP4.recordIndex, 980);
  assert.equal(UISCENE_BLOB_ROP4.recordSize, 19718);
  assert.equal(UISCENE_BLOB_ROP4.loader, 0xcee3c);
  const raw = new Uint8Array(fs.readFileSync(UIREC));
  assert.equal(raw.length, 19718);
  assert.equal(createHash('sha256').update(raw).digest('hex'), UISCENE_BLOB_ROP4.recordSha256);
  let off = 0;
  const u8 = () => raw[off++];
  const s16 = () => { const v = raw[off] | (raw[off + 1] << 8); off += 2; return v & 0x8000 ? v - 0x10000 : v; };
  const nl = u8();
  assert.equal(nl, 14);
  assert.equal(Buffer.from(raw.slice(off, off + 13)).toString(), 'panicroom.xml');
  off += nl;
  assert.equal(raw[off] | (raw[off + 1] << 8), 0, 'groupCount');
  off += 2;
  assert.equal(off, 0x11, 'sceneCount lives at file+0x11');
  const scenes = u8();
  assert.equal(scenes, 27);
  let comps = 0;
  let frames = 0;
  let subs = 0;
  const perScene = [];
  for (let s = 0; s < scenes; s += 1) {
    const sl = u8();
    off += sl;
    u8();
    const cc = u8();
    perScene.push(cc);
    comps += cc;
    for (let c = 0; c < cc; c += 1) {
      const cl = u8();
      off += cl;
      off += 4 + 2 + 2;
      const nf = u8();
      frames += nf;
      off += nf * 8;
      const ns = u8();
      subs += ns;
      off += ns * 0x56;
    }
  }
  assert.deepEqual(perScene, [21, 27, 24, 45, 35, 26, 20, 32, 32, 32, 106, 14, 7, 10, 12, 30, 28, 35, 41, 20, 26, 17, 16, 11, 4, 1, 13]);
  assert.equal(comps, 685);
  assert.equal(frames, 472);
  assert.equal(subs, 0);
  assert.equal(off, raw.length, 'exact EOF, residue 0');
  assert.deepEqual(UISCENE_BLOB_ROP4.walk, { scenes: 27, components: 685, frames: 472, subs: 0 });
});

test('rop4 controls: submenu release map + back-affordance verdict', () => {
  const rel = Object.fromEntries(SUBMENU_COMP_ROP4.release.map((e) => [e.comp, e.selectMenu]));
  assert.deepEqual(rel, { 4: 5, 5: null, 6: 0, 7: 0, 8: 1, 9: 2, 10: 3, 11: 4, 12: 6 });
  assert.equal(BACK_AFFORDANCE_ROP4.hasGlobalBackKey, false);
  assert.ok(BACK_AFFORDANCE_ROP4.honoredAt.some((h) => h.addr === 0xabccc));
  assert.ok(BACK_AFFORDANCE_ROP4.honoredAt.some((h) => h.addr === 0xabe80));
});

test('rop4 controls: fixture parity — every fixture comp re-decodes from raw bytes at its wire offset', () => {
  const fix = JSON.parse(fs.readFileSync(UISCENE, 'utf8'));
  assert.equal(fix.format, 'roomofprey4-uiscene-v1');
  assert.equal(fix.recordSize, 19718);
  const raw = Buffer.from(fs.readFileSync(UIREC));
  const byKey = new Map(fix.controls.map((e) => [`${e.scene}:${e.comp.i}`, e]));
  assert.equal(byKey.size, fix.controls.length);
  for (const e of fix.controls) {
    const c = e.comp;
    const slice = raw.slice(c.at, c.at + c.raw.length / 2);
    assert.equal(slice.toString('hex'), c.raw, `scene${e.scene} comp${c.i} raw bytes at +${c.at.toString(16)}`);
    let o = c.at;
    const nl = raw[o++];
    assert.equal(raw.slice(o, o + nl).toString().replace(/\0$/, ''), c.label.replace(/\0$/, ''), `scene${e.scene} comp${c.i} label`);
    o += nl;
    const x = raw.readInt16LE(o); o += 2;
    const y = raw.readInt16LE(o); o += 2;
    assert.equal(x, c.x);
    assert.equal(y, c.y);
    assert.equal(raw[o++], c.wp);
    assert.equal(raw[o++], c.hp);
    assert.equal(raw[o++], c.id, `scene${e.scene} comp${c.i} art id`);
    assert.equal(raw[o++], c.act);
    const nf = raw[o++];
    assert.equal(nf, c.frames.length);
    for (const f of c.frames) {
      assert.deepEqual([raw.readInt16LE(o), raw.readInt16LE(o + 2), raw.readInt16LE(o + 4), raw.readInt16LE(o + 6)], [f.dx, f.dy, f.w, f.h]);
      o += 8;
    }
  }
});

test('rop4 controls: resolved rects equal blob box math (x + 400*wp/100 + dx, ...)', () => {
  const fix = JSON.parse(fs.readFileSync(UISCENE, 'utf8'));
  const box = (scene, comp, frame = 0) => {
    const e = fix.controls.find((k) => k.scene === scene && k.comp.i === comp);
    assert.ok(e, `fixture has scene${scene} comp${comp}`);
    const c = e.comp;
    const f = c.frames[frame];
    assert.ok(f, `scene${scene} comp${comp} frame${frame} exists`);
    return { box: { x: c.x + (400 * c.wp) / 100 + f.dx, y: c.y + (240 * c.hp) / 100 + f.dy, w: f.w, h: f.h }, art: c.id, label: c.label.replace(/\0$/, '') };
  };
  const byName = Object.fromEntries(CONTROLS_ROP4.map((c) => [c.control, c]));
  assert.deepEqual({ ...byName['skip-button'].rect.scene1 }, box(1, 14).box);
  assert.deepEqual({ ...byName['skip-button'].rect.scene2 }, box(2, 17).box);
  assert.equal(byName['skip-button'].art, 19);
  assert.equal(box(1, 14).label, '02_t_skip');
  assert.equal(box(2, 17).label, '02_t_skip');
  assert.deepEqual({ ...byName['menu-button'].rect.scene1 }, box(1, 26).box);
  assert.deepEqual({ ...byName['menu-button'].rect.scene2 }, box(2, 21).box);
  assert.equal(byName['menu-button'].art, 152);
  assert.equal(box(1, 26).label, 'info');
  assert.equal(box(2, 21).label, 'info');
  const sub = byName['submenu-cell'].rect;
  [4, 5, 6, 7, 8, 9, 10, 11, 12].forEach((comp, k) => {
    assert.deepEqual({ ...sub[`comp${comp}`] }, box(0, comp).box, `submenu comp${comp}`);
  });
  assert.deepEqual({ ...byName['submenu-open-13'].rect.state0 }, box(0, 13, 0).box);
  assert.deepEqual({ ...byName['submenu-open-13'].rect.state3 }, box(0, 13, 3).box);
  assert.deepEqual({ ...byName['system-menu-17'].rect }, box(0, 17).box);
  assert.deepEqual({ ...byName['menu-lock-popup'].rect.scene1close }, box(1, 25).box);
  assert.deepEqual({ ...byName['menu-lock-popup'].rect.scene0close }, box(0, 1).box);
  assert.deepEqual({ ...byName['select-box'].rect.scene1row15 }, box(1, 15).box);
  assert.deepEqual({ ...byName['select-box'].rect.scene1confirm22 }, box(1, 22).box);
  assert.deepEqual({ ...byName['select-box'].rect.scene2row16 }, box(2, 16).box);
  assert.deepEqual({ ...byName['routeselect'].rect.comp20 }, box(1, 20).box);
  assert.deepEqual({ ...byName['routeselect'].rect.comp22 }, box(1, 22).box);
  const kw = byName['keyword'].rect;
  for (let comp = 16; comp <= 29; comp += 1) {
    assert.deepEqual({ ...kw[`comp${comp}`] }, box(7, comp).box, `keyword comp${comp}`);
  }
  assert.equal(byName['keyword'].art.comp16, 49);
  for (let comp = 17; comp <= 28; comp += 1) {
    assert.equal(byName['keyword'].art[`comp${comp}`], 51, `keyword comp${comp} art`);
  }
  assert.equal(byName['keyword'].art.comp29, 2);
  assert.equal(box(7, 17).label, '04_c_key01');
  assert.equal(box(7, 29).label, '00_c_close');
  const titleFix = fix.controls.find((k) => k.scene === 25 && k.comp.i === 0);
  assert.ok(titleFix, 'fixture has scene25 comp0');
  assert.deepEqual(titleFix.comp.frames, [], 'title bank comp is frameless: no sub-rect exists');
  assert.equal(titleFix.comp.id, 169);
  assert.deepEqual({ ...byName['title-touch'].rect }, { x: 0, y: 0, w: 400, h: 240 });
  // Inventory: 8 comp-2 cells + chrome, same box math (scene 3 blob at 0x80b).
  const inv = byName['inventory'];
  assert.deepEqual([...inv.comps], [2, 1, 3, 5, 6, 24, 25, 26, 27, 28]);
  for (let cell = 0; cell < 8; cell += 1) {
    assert.deepEqual({ ...inv.rect[`cell${cell}`] }, box(3, 2, cell).box, `inventory cell${cell}`);
  }
  assert.equal(inv.art.cell, 24);
  assert.equal(box(3, 2, 0).label, '03_i_item_all');
  assert.deepEqual({ ...inv.rect.cellChrome24 }, box(3, 24).box);
  assert.deepEqual({ ...inv.rect.cellChrome25 }, box(3, 25).box);
  assert.deepEqual({ ...inv.rect.cellChrome28 }, box(3, 28).box);
  assert.equal(box(3, 24).label, '00_c_popclos');
  assert.equal(box(3, 28).label, '03_i_btn_back');
});

test('rop4 controls: select-box comp correction pinned by parked-op words', () => {
  assert.equal(u32(0x86558), 0xe1d43cb8, 'ldrh r3,[r4,#0xc8] parked op');
  assert.equal(u32(0x86574), 0xe353006a, 'cmp parked,#0x6a');
  assert.equal(u32(0x8657c), 0xe353006b, 'cmp parked,#0x6b');
  assert.equal(u32(0x86584), 0xe3530069, 'cmp parked,#0x69');
  assert.equal(u32(0x8658c), 0xe3a03010, 'comp 0x10 arm');
  assert.equal(u32(0x866c4), 0xe3a0300f, 'op69 -> comp 0x0f');
  assert.equal(u32(0x86614), 0xe3580016, 'scene-1 confirm comp 0x16');
  const sel = CONTROLS_ROP4.find((c) => c.control === 'select-box');
  assert.deepEqual([...sel.comps], [0x0f, 0x10, 0x11, 0x12, 0x16]);
  assert.ok(!sel.comps.includes(0x69) && !sel.comps.includes(0x6a) && !sel.comps.includes(0x6b), 'op ids are not comps');
});

test('rop4 controls: submenu/menu-lock comp ids pinned by words', () => {
  assert.equal(u32(0x97504), 0xe351000d, 'cmp comp,#0x0d open');
  assert.equal(u32(0x9750c), 0xe3510011, 'cmp comp,#0x11 system');
  assert.equal(u32(0x952bc), 0xe3550001, 'menu-lock scene==1 gate');
  assert.equal(u32(0x952cc), 0xe3a01018, 'menu-lock comp 0x18');
  assert.equal(u32(0x952dc), 0xe3a01019, 'menu-lock comp 0x19');
  assert.equal(u32(0x86644), 0xe3530029, 'RouteSelect op 0x29 gate');
  assert.equal(u32(0x8664c), 0xe3580014, 'route comp 0x14');
  assert.equal(u32(0x8665c), 0xe3580015, 'route comp 0x15');
  assert.equal(u32(0x86664), 0xe3580016, 'route comp 0x16');
});

test('rop4 controls: keyword press dispatch pinned by slot words (14 comps, not 12)', () => {
  assert.equal(u32(0xa4850), 0xe2413010, 'sub r3,r1,#0x10 press dispatch');
  assert.equal(u32(0xa4860), 0xe353000d, 'cmp r3,#0xd range');
  assert.equal(u32(0xa4864), 0x908ff103, 'addls pc,pc,r3,lsl#2 table jump');
  // Table base is the executed-pc slot (addr+8): slots live at 0xa486c..0xa48a0.
  assert.equal(KEYWORD_PRESS_ROP4.addrs.table, 0xa486c);
  assert.deepEqual([KEYWORD_PRESS_ROP4.range.first, KEYWORD_PRESS_ROP4.range.last], [0x10, 0x1d]);
  const want = new Map();
  want.set(0x10, 0xa48a4);
  for (let c = 0x11; c <= 0x1c; c += 1) want.set(c, 0xa48c0);
  want.set(0x1d, 0xa48a4);
  // NOTE: both ends (boxmore 0x10 AND close 0x1d) take the Action arm; a first
  // read put 0x10 on the default arm (off-by-one on the addls pc base) — the
  // slot words below are the negative control for that misread.
  for (const [comp, target] of want) {
    assert.equal(branchTarget(0xa486c + 4 * (comp - 0x10)), target, `keyword comp${comp.toString(16)}`);
  }
  assert.deepEqual([...KEYWORD_PRESS_ROP4.arms.action], [0x10, 0x1d]);
  assert.deepEqual([...KEYWORD_PRESS_ROP4.arms.single], [0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c]);
  assert.equal(u32(0xa48a4), 0xe3a02001, 'action arm mov r2,#1');
  assert.equal(u32(0xa48ac), 0xebfe928c, 'action arm bl SetComponentAction @0x492e4');
  const kw = CONTROLS_ROP4.find((c) => c.control === 'keyword');
  assert.deepEqual([...kw.comps], [0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d]);
  // Select ladder @0xa48c0 (reader-decided): Single low byte -> Action value.
  assert.equal(KEYWORD_SELECT_LADDER_ROP4.addrs.singleArm, 0xa48c0);
  assert.equal(KEYWORD_SELECT_LADDER_ROP4.addrs.getSingle, 0x492b0);
  assert.equal(KEYWORD_SELECT_LADDER_ROP4.addrs.setAction, 0x492e4);
  assert.deepEqual(KEYWORD_SELECT_LADDER_ROP4.arms.map((a) => [a.single, a.action]),
    [[0, 2], [1, 3], [4, 6], [5, 7], [8, 9]]);
  assert.equal(u32(0xa48c0), 0xebfe927a, 'select arm bl GetComponentSingle @0x492b0');
  assert.equal(u32(0xa48c4), 0xe21030ff, 'ands r3,r0,#0xff low-byte mask');
  const ladderTargets = new Map([[0, 0xa494c], [1, 0xa4960], [4, 0xa4978], [5, 0xa4990], [8, 0xa4934]]);
  for (const arm of KEYWORD_SELECT_LADDER_ROP4.arms) {
    assert.equal(arm.addr, ladderTargets.get(arm.single), `single ${arm.single} arm addr`);
  }
  assert.equal(u32(0xa494c), 0xe3a02002, 'single 0 -> Action 2');
  assert.equal(u32(0xa4960), 0xe3a02003, 'single 1 -> Action 3');
  assert.equal(u32(0xa4978), 0xe3a02006, 'single 4 -> Action 6');
  assert.equal(u32(0xa4990), 0xe3a02007, 'single 5 -> Action 7');
  assert.equal(u32(0xa4934), 0xe3a02009, 'single 8 -> Action 9');
});

test('rop4 controls: title Touch_Proc carries no comp compare (fullscreen verdict)', () => {
  assert.equal(u32(0xcdb34), 0xe92d4070, 'TitleFrame::Touch_Proc push entry');
  assert.equal(u32(0xcdb38), 0xe5d03079, 'ldrb r3,[r0,#0x79] state gate, not a comp id');
  assert.equal(u32(0xcdb78), 0xebfdf41b, 'BigPopup arm bl @0x4abec (word)');
  // The whole body 0xcdb34..0xcdc40 holds no `cmp r1,#imm` comp compare and no
  // UI-collision veneer call: any tap advances (tails @0x97d98/@0x97dac).
  const body = [];
  for (let a = 0xcdb34; a < 0xcdc40; a += 4) body.push(u32(a));
  const isCmpR1Imm = (w) => (w & 0xfffff000) === 0xe3510000 || (w & 0xffffff00) === 0xe3510000;
  for (const w of body) {
    assert.ok(!isCmpR1Imm(w), `no cmp r1,#imm in title Touch_Proc (word ${w.toString(16)})`);
  }
  const title = CONTROLS_ROP4.find((c) => c.control === 'title-touch');
  assert.equal(title.fullscreen, true);
  assert.equal(title.art, 169);
});

test('rop4 controls: playfield findings — exact HUD overhang values', () => {
  const byName = Object.fromEntries(CONTROLS_ROP4.map((c) => [c.control, c]));
  const x1 = (r) => r.x + r.w;
  const y1 = (r) => r.y + r.h;
  assert.equal(x1(byName['skip-button'].rect.scene1), 400);
  assert.equal(y1(byName['skip-button'].rect.scene1), 233, 'skip bottom below every zone (223)');
  assert.equal(x1(byName['menu-button'].rect.scene1), 401, 'menu s1 one column past 400');
  assert.equal(x1(byName['menu-button'].rect.scene2), 402, 'menu s2 two columns past 400');
  assert.equal(y1(byName['menu-button'].rect.scene2), 241, 'menu s2 one row past the 240 screen edge');
  assert.equal(x1(byName['system-menu-17'].rect), 402);
  assert.equal(y1(byName['system-menu-17'].rect), 237);
  assert.equal(x1(byName['select-box'].rect.scene1confirm22), 401);
  const kw = byName['keyword'].rect;
  assert.equal(x1(kw.comp29), 361, 'keyword close inside the playfield');
  assert.equal(y1(kw.comp28), 200, 'keyword key12 bottom inside every zone band');
  assert.equal(y1(kw.comp16), 230, 'keyword boxmore bottom below every zone (223), HUD-class like skip/menu');
  for (let comp = 16; comp <= 29; comp += 1) {
    assert.ok(x1(kw[`comp${comp}`]) <= 400, `keyword comp${comp} x1 inside 400`);
  }
  assert.deepEqual({ ...byName['title-touch'].rect }, { x: 0, y: 0, w: 400, h: 240 });
  assert.equal(y1(byName['title-touch'].rect), 240, 'title fullscreen bottom past every zone by design');
});

test('rop4 controls: module imports no VM', () => {
  const src = fs.readFileSync(fileURLToPath(new URL('../src/render/rop4/controls.js', import.meta.url)), 'utf8');
  assert.ok(!/^import /m.test(src), 'zero import statements');
  assert.ok(!src.includes('vm-rop4') && !src.includes('state4') && !src.includes('input4'), 'no VM/state/input refs');
});

/** In-game menu/skip host adjudication + the four wait contracts.
 *
 * Native ground (all `libroomofprey4.arm32`): menu comps 0x1a/0x15 ->
 * GotoCharacterMenu @0x80428 (gated [evmgr+0x7c4] > 0 @0x86528); skip comps
 * 0x0e/0x11 -> KeyReleased(0x40000) synth @0x8669c -> [evmgr+0x7c5] := 1
 * @0x86338. The host pulse below is the exact verdict-§4 shape wired into
 * `onRoP4CanvasTap` in src/app.js (setSkipEvent(true); tick();
 * setSkipEvent(false)): op97 tone (gated764 @0x869f4) and op81 showTitle
 * (@0x86a0c + FreeShowTitle @0x80a28) RELEASE; op41 route (StopSkip at entry
 * @0x8b6bc; TickMovie-41 @0x86d7c holds until +0x1D8 == 0xFF) and op26
 * gameover (refuse @0x8697c) REFUSE. The refusal assertions are written to
 * fail loudly on over-release (a skip that releases the route park would let
 * a player walk through a choice they never made).
 */

function controlSession(mapId, funcHex) {
  const session = new RoP4GameSession({
    maps: [{
      id: mapId,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  return session;
}

/** The exact host pulse from `onRoP4CanvasTap` (src/app.js in-game branch). */
function hostSkipPulse(session) {
  session.setSkipEvent(true);
  session.tick();
  session.setSkipEvent(false);
  return session.snapshot();
}

test('rop4 controls host: hit-test, gate, refuse set and dispatch words', () => {
  // Derived from the blob rects (CONTROLS_ROP4): menu-only (382,204) sits in
  // both menu rects above the skip band (y < 206); skip-only (361,220) sits
  // on the skip scene-1 left edge outside both menu rects (x < 362/363).
  assert.equal(hitIngameControl4(382, 204), 'menu', 'menu-only point hits menu');
  assert.equal(hitIngameControl4(382, 205), 'menu', 'menu band above skip holds');
  assert.equal(hitIngameControl4(361, 220), 'skip', 'skip-only sliver hits skip');
  assert.equal(hitIngameControl4(381, 220), 'skip', 'overlap resolves to skip');
  assert.equal(hitIngameControl4(390, 230), 'skip', 'overlap corner resolves to skip');
  assert.equal(hitIngameControl4(80, 137), null, 'room point hits no control');
  assert.equal(hitIngameControl4(0, 0), null, 'origin hits no control');
  assert.equal(hitIngameControl4(200, 100), null, 'mid-screen hits no control');
  // Gate: open only at room idle ([evmgr+0x7c4] writer unaudited — the
  // conservative host equivalent; never open under a wait).
  assert.equal(menuGateOpen4(null), true, 'gate open at room idle');
  assert.equal(menuGateOpen4(undefined), true, 'gate open when wait unset');
  for (const w of ['tone', 'showTitle', 'route', 'gameover', 'credits', 'dialogue', 'select']) {
    assert.equal(menuGateOpen4(w), false, `gate closed under ${w}`);
  }
  // Refuse set: the waits the host never pulses (pins in controls.js).
  for (const w of ['route', 'gameover', 'dialogue', 'select', 'qte', 'minigame', 'itemPopup']) {
    assert.equal(skipRefusedWait4(w), true, `skip refuses ${w} without pulsing`);
  }
  assert.deepEqual([...SKIP_REFUSE_WAIT4], ['route', 'gameover', 'dialogue', 'select', 'qte', 'minigame', 'itemPopup']);
  for (const w of ['tone', 'showTitle', 'screen', 'hold', 'credits', 'battle', null, undefined]) {
    assert.equal(skipRefusedWait4(w), false, `skip pulses ${String(w)} (VM arms decide)`);
  }
  // Dispatch words (`skip:43` precedent).
  assert.equal(skipDispatch4('idle'), 'skip:idle');
  assert.equal(skipDispatch4('released', 'tone'), 'skip:released-tone');
  assert.equal(skipDispatch4('released', 'showTitle'), 'skip:released-showTitle');
  assert.equal(skipDispatch4('refused', 'route'), 'skip:refused-route');
  assert.equal(skipDispatch4('refused', 'gameover'), 'skip:refused-gameover');
  // Menu destination: GotoCharacterMenu leads to the character/submenu
  // SelectMenu surface, which the port has NOT built — fail closed.
  assert.equal(MENU_FAIL_CLOSED_ROP4, 'menu:unbuilt-character-menu');
  assert.equal(CHARACTER_MENU_DEST_ROP4.gotoCharacterMenu, 0x80428);
  assert.equal(CHARACTER_MENU_DEST_ROP4.portHasIt, false);
  assert.equal(CHARACTER_MENU_DEST_ROP4.failClosed, MENU_FAIL_CLOSED_ROP4);
});

test('rop4 controls contract: skip RELEASES op97 tone (gated764 @0x869f4)', () => {
  const session = controlSession(700, '61000000000064000a11');
  assert.equal(session.loadMap(700).wait, 'tone', 'op97 parks tone (pre-pulse guard)');
  assert.equal(session.game.toneBusy4, 1, 'tone busy held (pre-pulse guard)');
  assert.equal(session.snapshot().skipping, false, 'no skip held (pre-pulse guard)');
  const idle = hostSkipPulse(session);
  assert.equal(idle.wait, null, 'the pulse releases the tone wait');
  assert.equal(session.game.toneBusy4, 0, 'tone busy cleared by the release');
  assert.equal(session.game.toneLeft4, 0, 'tone countdown cleared by the release');
  assert.equal(idle.skipping, false, 'the flag does not survive the pulse');
  assert.equal(idle.status, 'done', 'the chunk drains to idle past the release');
});

test('rop4 controls contract: skip RELEASES op81 showTitle (@0x86a0c + FreeShowTitle @0x80a28)', () => {
  const session = controlSession(701, '5111');
  assert.equal(session.loadMap(701).wait, 'showTitle', 'op81 parks showTitle (pre-pulse guard)');
  assert.equal(session.game.showTitleBusy4, 0, 'title busy held (pre-pulse guard)');
  const idle = hostSkipPulse(session);
  assert.equal(idle.wait, null, 'the pulse releases the showTitle wait');
  assert.equal(session.game.showTitleBusy4, 0xff, 'FreeShowTitle cleared the busy byte');
  assert.equal(idle.skipping, false, 'the flag does not survive the pulse');
  assert.equal(idle.status, 'done', 'the chunk drains to idle past the release');
});

test('rop4 controls contract: skip REFUSES op41 route park (StopSkip @0x8b6bc; TickMovie-41 @0x86d7c)', () => {
  const session = controlSession(702, '2909');
  assert.equal(session.loadMap(702).wait, 'route', 'op41 parks route (pre-pulse guard)');
  assert.deepEqual(
    { routeId: session.route.routeId, count: session.route.count, dsts: [...session.route.dsts] },
    { routeId: 9, count: 1, dsts: [1] },
    'route menu intact (pre-pulse guard)',
  );
  const refused = hostSkipPulse(session);
  // LOUD refusal: any over-release (wait null, route cleared, verdict
  // committed) fails here — a released route park walks a choice unmade.
  assert.equal(refused.wait, 'route', 'the pulse MUST NOT release the route park');
  assert.deepEqual(
    { routeId: session.route.routeId, count: session.route.count, dsts: [...session.route.dsts] },
    { routeId: 9, count: 1, dsts: [1] },
    'the route menu survives the pulse untouched',
  );
  assert.equal(refused.skipping, false, 'the flag does not survive the pulse');
  assert.ok(!session.effects.some((e) => e?.type === 'routeResult'), 'no route verdict committed by the pulse');
  assert.ok(session.effects.some((e) => e?.type === 'routeMenu'), 'the route menu effect still owns the frame');
});

test('rop4 controls contract: skip REFUSES op26 gameover hold (refuse @0x8697c)', () => {
  const session = controlSession(703, '1a11');
  assert.equal(session.loadMap(703).wait, 'gameover', 'op26 parks gameover (pre-pulse guard)');
  assert.deepEqual(session.pendingRequest, { type: 'gameover', id: null }, 'gameover request held (pre-pulse guard)');
  const refused = hostSkipPulse(session);
  // LOUD refusal: any over-release (wait null, request consumed, resolve
  // effect) fails here — only resolveGameOver (FreeGameOver @0x809a0) ends it.
  assert.equal(refused.wait, 'gameover', 'the pulse MUST NOT release the gameover hold');
  assert.deepEqual(session.pendingRequest, { type: 'gameover', id: null }, 'the gameover request survives the pulse');
  assert.equal(refused.skipping, false, 'the flag does not survive the pulse');
  assert.ok(!session.effects.some((e) => e?.type === 'gameoverResolve'), 'no gameover resolve committed by the pulse');
  assert.ok(session.effects.some((e) => e?.type === 'gameover' && e?.via === 'op26'), 'the gameover hold still owns the frame');
});
