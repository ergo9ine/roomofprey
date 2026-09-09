/** RoP4 SYSTEM MENU (GameFrame state 4) wired: proof for
 *  src/render/rop4/{charactermenu,systemmenu}.js + src/ui/rop4/systemmenu.js.
 *
 *  Every served byte is cross-checked against the committed decoders
 *  (controls.js rects/arms), the df1882_0 UI-scene record (re-walked here)
 *  and the native words (libroomofprey4.arm32, VA == file offset) — never
 *  against itself. No DOM, no VM, no image is opened (hard rule).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CONTROLS_ROP4,
  SELECT_SYSTEM_MENU_ROP4,
  SUBMENU_COMP_ROP4,
} from '../src/render/rop4/controls.js';
import {
  CHARMENU_SYSTEM_MENU_ROP4,
  CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4,
  CHARMENU_COLLECT_OPEN_DISPATCH_ROP4,
  CHARMENU_MAP_OPEN_DISPATCH_ROP4,
  CHARMENU_CURSOR_DISPATCH_ROP4,
  CHARMENU_ICONTALK_DISPATCH_ROP4,
  CHARMENU_ICONTALK_REFUSED_DISPATCH_ROP4,
  CHARMENU_LOCK_POPUP_DISPATCH_ROP4,
  CHARMENU_INVENTORY_OPEN_DISPATCH_ROP4,
  CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4,
  CHARMENU_FAIL_CLOSED_ROP4,
  layoutCharacterMenu4,
  selectCharacterMenuAt,
} from '../src/render/rop4/charactermenu.js';
import {
  buildRoP4SystemMenuPage,
  hitRoP4SystemMenu,
  describeRoP4SystemMenuDraw,
  SYSTEM_MENU_SCENE0_BLOBS,
  SYSTEM_MENU_ROWS_ROP4,
  SYSTEM_MENU_SFX_ROP4,
  SYSTEM_MENU_TEXT_ROP4,
  SYSTEM_MENU_BACK_ROP4,
  ROP4_SYSTEM_MENU_STATE,
} from '../src/render/rop4/systemmenu.js';
import {
  createRoP4SystemMenuController,
  ROP4_SYSTEM_MENU_DISPATCH,
} from '../src/ui/rop4/systemmenu.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const BLOB = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* ------------------------- 1. state-3 outcome table ------------------------- */

test('system menu: comp 12 OPENS STATE 4 (SelectMenu(6,1) @0x97614 -> SetGFState(4) @0x97488) — not dismiss', () => {
  // The native arms, straight from the binary (the ingame-menu audit table).
  assert.equal(branchTarget(0x97610), 0x97614, 'release table slot @0x97610 -> comp-12 arm @0x97614');
  assert.equal(u32(0x97618), 0xe3a01006, 'mov r1,#6 @0x97618');
  assert.equal(u32(0x9761c), 0xe3a02001, 'mov r2,#1 @0x9761c (bypass the [0x94] check)');
  assert.equal(branchTarget(0x97620), 0x9727c, 'bl @0x9727c SelectMenu');
  assert.equal(branchTarget(0x972b8), 0x972bc, 'case 6 slot @0x972b8 -> @0x972bc');
  assert.equal(branchTarget(0x972c0), 0x97458, 'beq @0x97458 (the TAIL IS THE STATE-4 ENTRY)');
  assert.equal(branchTarget(0x97470), 0xc9570, 'bl StopSound @0x97470');
  assert.equal(branchTarget(0x9747c), 0x91d88, 'bl AllTimerPause @0x9747c');
  assert.equal(u32(0x97484), 0xe3a01004, 'mov r1,#4 @0x97484 (state 4)');
  assert.equal(branchTarget(0x97488), 0x96d00, 'bl SetGFState @0x97488');

  const layout = layoutCharacterMenu4();
  const e12 = layout.entries.find((e) => e.comp === 12);
  assert.deepEqual(e12.dest, { kind: 'system-menu' });
  assert.equal(e12.selectMenu, 6);
  const out = selectCharacterMenuAt(layout, 382, 226);
  assert.equal(out.outcome, 'system-menu');
  assert.equal(out.dispatch, CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4);
  assert.equal(out.dispatch, 'menu:system-menu-open');
  assert.deepEqual({ ...CHARMENU_SYSTEM_MENU_ROP4 }, {
    comp: 12, selectMenu: 6, r2: 1, selectAddr: 0x972bc, enterAddr: 0x97458,
    setState4Addr: 0x97484, setGFStateAddr: 0x96d00, releaseAddr: 0x97614,
  });
  // Move BACK means: the deleted CHARMENU_CLOSE_ROP4 ({kind:'close'}) made
  // comp 12 dismiss to play — the CRITICAL bug (ingame-menu.md §5): Save,
  // Option, Help and Title were unreachable in play.
});

test('system menu: the other state-3 rows land on their native outcomes (gates read from VM cells)', () => {
  const layout = layoutCharacterMenu4();
  const open = { menuFlags4: [0, 0, 0], mapId: 163, situDraw: 1 };
  const taps = [
    [4, 67, 218, 'icontalk', CHARMENU_ICONTALK_DISPATCH_ROP4, 5, 0x976a4],
    [6, 379, 25, 'cursor', CHARMENU_CURSOR_DISPATCH_ROP4, 0, 0x97690],
    [7, 379, 25, 'cursor', CHARMENU_CURSOR_DISPATCH_ROP4, 0, 0x97690],
    [8, 381, 78, 'inventory', CHARMENU_INVENTORY_OPEN_DISPATCH_ROP4, 1, 0x9767c],
    [9, 382, 118, 'collect', CHARMENU_COLLECT_OPEN_DISPATCH_ROP4, 2, 0x97668],
    [10, 381, 192, 'timeline', CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4, 3, 0x97654],
    [11, 380, 157, 'map', CHARMENU_MAP_OPEN_DISPATCH_ROP4, 4, 0x97640],
    [12, 382, 226, 'system-menu', CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4, 6, 0x97614],
  ];
  for (const [comp, x, y, outcome, dispatch, selMenu, addr] of taps) {
    const out = selectCharacterMenuAt(layout, x, y, open);
    assert.equal(out.outcome, outcome, `comp${comp} outcome`);
    assert.equal(out.dispatch, dispatch, `comp${comp} dispatch`);
    assert.equal(out.selectMenu, selMenu, `comp${comp} SelectMenu index`);
    const e = layout.entries.find((v) => v.comp === comp);
    assert.equal(e.releaseAddr, addr, `comp${comp} release arm`);
    assert.equal(e.dest.kind, outcome === 'icontalk' ? 'icontalk' : outcome, `comp${comp} dest kind`);
  }
  // Nothing fails closed anymore: every entry routes (or takes its lock arm).
  assert.deepEqual({ ...CHARMENU_FAIL_CLOSED_ROP4 }, {});
});

test('system menu: closed gates raise SetMenuLockPop @0x95228, never a silent open', () => {
  assert.equal(u32(0x9732c), 0xe2833038, 'add r3,#0x38 @0x9732c (gd+0x1878 CharMenu lock)');
  assert.equal(u32(0x9736c), 0xe283303a, 'add r3,#0x3a @0x9736c (gd+0x187a MiniMap lock)');
  assert.equal(branchTarget(0x9731c), 0x95228, 'comp8-arm fail @0x9731c -> SetMenuLockPop @0x95228');
  const layout = layoutCharacterMenu4();
  const closed9 = selectCharacterMenuAt(layout, 382, 118, { menuFlags4: [1, 0, 0], mapId: 163 });
  assert.equal(closed9.outcome, 'lock-popup');
  assert.equal(closed9.dispatch, CHARMENU_LOCK_POPUP_DISPATCH_ROP4);
  assert.equal(closed9.gate.cell, 'gd+0x1878');
  const closed11 = selectCharacterMenuAt(layout, 380, 157, { menuFlags4: [0, 0, 0], mapId: 0 });
  assert.equal(closed11.outcome, 'lock-popup', 'map row == 0 closes the minimap arm @0x973a8');
  const closed10 = selectCharacterMenuAt(layout, 381, 192, { menuFlags4: [0, 1, 0], mapId: 163 });
  assert.equal(closed10.outcome, 'lock-popup');
  // comp 4 refuses on a supplied CLOSED situ gate (native return 0 @0x972d0);
  // with NO cell supplied (the port has no [GF+0xd0] cell) the dispatch rides
  // the VM's own CheckAndDoEvent decision — never a baked open.
  assert.equal(selectCharacterMenuAt(layout, 67, 218, { menuFlags4: [0, 0, 0], mapId: 163, situDraw: 0 }).dispatch,
    CHARMENU_ICONTALK_REFUSED_DISPATCH_ROP4);
  assert.equal(selectCharacterMenuAt(layout, 67, 218, { menuFlags4: [0, 0, 0], mapId: 163 }).outcome, 'icontalk');
  assert.equal(u32(0x973c4), 0xe5d030d0, 'ldrb r3,[r0,#0xd0] @0x973c4 (the gate with no port cell)');
  assert.equal(branchTarget(0x973e4), 0x88eb8, 'bl CheckAndDoEvent @0x973e4');
});

/* ------------------- 2. the 06_system blob re-walk (live halves) ------------------- */

function walkComp(off) {
  const cl = BLOB.readUInt8(off);
  const label = BLOB.subarray(off + 1, off + 1 + cl).toString('latin1');
  let p = off + 1 + cl;
  const x = BLOB.readInt16LE(p); const y = BLOB.readInt16LE(p + 2);
  const wp = BLOB.readUInt8(p + 4); const hp = BLOB.readUInt8(p + 5);
  const art = BLOB.readUInt8(p + 6); const act = BLOB.readUInt8(p + 7);
  const nf = BLOB.readUInt8(p + 8); p += 9;
  const frames = [];
  for (let f = 0; f < nf; f += 1) {
    frames.push(Object.freeze({ dx: BLOB.readInt16LE(p + f * 8), dy: BLOB.readInt16LE(p + f * 8 + 2), w: BLOB.readInt16LE(p + f * 8 + 4), h: BLOB.readInt16LE(p + f * 8 + 6) }));
  }
  return { label: label.replace(/\0.*$/, ''), x, y, wp, hp, art, act, frames };
}

test('system menu: the state-4 blob cells re-walk from df1882_0 and the rects equal the committed controls.js rects at 400x240', () => {
  const sys = walkComp(0x18e);
  assert.equal(sys.label, '06_system');
  const b = SYSTEM_MENU_SCENE0_BLOBS.system;
  assert.equal(b.at, 0x18e);
  assert.deepEqual({ x: sys.x, y: sys.y, wp: sys.wp, hp: sys.hp, art: sys.art }, { x: b.x, y: b.y, wp: b.wp, hp: b.hp, art: b.art });
  assert.deepEqual(sys.frames.map((f) => ({ ...f })), b.frames.map((f) => ({ ...f })));
  const back = walkComp(0x220);
  assert.equal(back.label, '03_i_btn_back');
  const bb = SYSTEM_MENU_SCENE0_BLOBS.back;
  assert.deepEqual({ x: back.x, y: back.y, wp: back.wp, hp: back.hp, art: back.art }, { x: bb.x, y: bb.y, wp: bb.wp, hp: bb.hp, art: bb.art });
  const bg = walkComp(0x0a4);
  assert.equal(bg.label, '01_m_bg');
  assert.equal(bg.art, SYSTEM_MENU_SCENE0_BLOBS.bg.art);

  // 400x240 rows byte-equal the committed CONTROLS_ROP4 rects; back too.
  const plan = buildRoP4SystemMenuPage({ w: 400, h: 240 });
  const c13 = CONTROLS_ROP4.find((c) => c.control === 'submenu-open-13');
  assert.deepEqual(plan.rows.map((r) => ({ ...r.rect })),
    [c13.rect.state0, c13.rect.state1, c13.rect.state2, c13.rect.state3].map((r) => ({ ...r })));
  const c17 = CONTROLS_ROP4.find((c) => c.control === 'system-menu-17');
  assert.deepEqual({ ...plan.comps.back.rect }, { ...c17.rect });
});

test('system menu: header + rows shift (+200,+120) from 400x240 to 800x480 (LIVE halves, never baked)', () => {
  const small = buildRoP4SystemMenuPage({ w: 400, h: 240 });
  const big = buildRoP4SystemMenuPage({ w: 800, h: 480 });
  // comp 13/17 carry (wp,hp) = (50,50)/(100,50): X += wp*(800-400)/100 = +200,
  // Y += hp*(480-240)/100 = +120 — every 06_system row and the header.
  for (let i = 0; i < 4; i += 1) {
    assert.equal(big.rows[i].rect.x - small.rows[i].rect.x, 200, `row ${i} X shift`);
    assert.equal(big.rows[i].rect.y - small.rows[i].rect.y, 120, `row ${i} Y shift`);
    assert.deepEqual({ ...big.rows[i].rect }, { ...small.rows[i].rect, x: small.rows[i].rect.x + 200, y: small.rows[i].rect.y + 120 });
  }
  assert.equal(big.header.at.x - small.header.at.x, 200, 'header X shifts +200');
  assert.equal(big.header.at.y - small.header.at.y, 120, 'header Y shifts +120');
  // The header offset (X+0x2e, Y+0x32) is the native add-pair @0x96450/@0x96430.
  assert.equal(u32(0x96450), 0xe281102e, 'add r1,r1,#0x2e @0x96450');
  assert.equal(u32(0x96430), 0xe2899032, 'add r9,r9,#0x32 @0x96430');
  assert.equal(small.header.at.x - small.comps.system.pos.x, 0x2e);
  assert.equal(small.header.at.y - small.comps.system.pos.y, 0x32);
  // Colors + the missing-display refusal (never a default size).
  assert.equal(u32(0x965c4), 0x00222222, 'shadow literal @0x965c4');
  assert.equal(u32(0x965c8), 0x00948b7f, 'text literal @0x965c8');
  assert.equal(SYSTEM_MENU_TEXT_ROP4.shadow, 0x00222222);
  assert.equal(SYSTEM_MENU_TEXT_ROP4.fg, 0x00948b7f);
  assert.throws(() => buildRoP4SystemMenuPage({ gates: {} }), /LIVE display halves/);
});

/* ----------------------- 3. SelectSystemMenu arms ----------------------- */

test('system menu: each row lands on its target or its lock popup per gate (@0x97128 PC+8 arms)', () => {
  assert.equal(u32(0x97140), 0xe3510004, 'cmp r1,#4 @0x97140');
  assert.equal(u32(0x97144), 0x908ff101, 'addls pc,pc,r1,lsl#2 @0x97144 (base 0x9714c PC+8)');
  assert.equal(branchTarget(0x9714c), 0x971d0, 'case 0 (Save) @0x9714c -> @0x971d0');
  assert.equal(u32(0x971d8), 0xe283303b, 'add r3,#0x3b @0x971d8 (gd+0x187B Save lock)');
  assert.equal(branchTarget(0x971ec), 0x9724c, 'beq @0x9724c (unlocked -> open)');
  assert.equal(u32(0x97250), 0xe3a0101c, 'mov r1,#0x1c @0x97250 (frame 28)');
  assert.equal(branchTarget(0x97258), 0x97bc8, 'b ChangeFrame @0x97258 -> (2,28)');
  assert.equal(branchTarget(0x971f8), 0x95228, 'gate-fail tail @0x971f8 -> SetMenuLockPop @0x95228');
  assert.equal(branchTarget(0x97150), 0x971fc, 'case 1 (Option) @0x97150 -> @0x971fc');
  assert.equal(branchTarget(0x97204), 0x97bc8, 'bl ChangeFrame @0x97204 (2,27)');
  assert.equal(branchTarget(0x97154), 0x9721c, 'case 2 (Help) @0x97154 -> @0x9721c');
  assert.equal(branchTarget(0x97228), 0x97bc8, 'b ChangeFrame @0x97228 (2,25)');
  assert.equal(branchTarget(0x97158), 0x9722c, 'case 3 (Title) @0x97158 -> @0x9722c');
  assert.equal(branchTarget(0x97238), 0xc9570, 'bl StopSound @0x97238');
  assert.equal(branchTarget(0x97244), 0x97bc8, 'bl ChangeFrame @0x97244 (1,0)');
  assert.equal(branchTarget(0x9715c), 0x97160, 'case 4 (Back) @0x9715c -> @0x97160');
  assert.equal(u32(0x97184), 0xe3a01003, 'mov r1,#3 @0x97184');
  assert.equal(branchTarget(0x97190), 0x96d00, 'bl SetGFState(3) @0x97190');
  // The committed controls table agrees with the arms above.
  assert.deepEqual(SELECT_SYSTEM_MENU_ROP4.map((a) => a.changeFrame), [[2, 28], [2, 27], [2, 25], [1, 0], null]);
  assert.deepEqual(SYSTEM_MENU_ROWS_ROP4.map((r) => [...r.changeFrame]), [[2, 28], [2, 27], [2, 25], [1, 0]]);

  // Touch -> {save | options | help | title | back} with the gate on Save.
  const calls = [];
  const ctl = createRoP4SystemMenuController({
    gates: { menuByte4: 1 },
    sfx: (id) => calls.push(['sfx', id]),
    changeFrame: (v, s) => calls.push(['frame', v, s]),
  });
  const at = (x, y) => ctl.tap(x, y, { w: 400, h: 240 });
  const locked = at(141, 61); // row 0 centre (103,43,77,37)
  assert.equal(locked.action, 'lock-popup');
  assert.equal(locked.dispatch, ROP4_SYSTEM_MENU_DISPATCH.lock);
  assert.equal(locked.gate.cell, 'gd+0x187b');
  assert.equal(locked.gate.readAddr, 0x971e4);
  assert.equal(locked.textIds.save, 0x15, "lock text GetText(0x15) '저장 불가능' @0x9529c");
  assert.equal(u32(0x9529c), 0xe3a00015, 'mov r0,#0x15 @0x9529c');
  assert.equal(u32(0x952e8), 0xe3a0000c, 'mov r0,#0xc @0x952e8 (generic text)');
  assert.equal(branchTarget(0x952a8), 0x77748, 'tail b GetText @0x952a8');
  assert.equal(calls.filter((c) => c[0] === 'frame').length, 0, 'a locked row fires no ChangeFrame');
  assert.deepEqual(calls.at(-1), ['sfx', SYSTEM_MENU_SFX_ROP4.row], 'the row arm plays SFX 1618 @0x97578 even when locked');

  const openCtl = createRoP4SystemMenuController({
    gates: { menuByte4: 0 },
    sfx: (id) => calls.push(['sfx', id]),
    changeFrame: (v, s) => calls.push(['frame', v, s]),
  });
  const oSaved = openCtl.tap(141, 61, { w: 400, h: 240 });
  assert.equal(oSaved.action, 'save');
  assert.deepEqual([oSaved.verb, oSaved.frame], [2, 28]);
  assert.equal(oSaved.dispatch, 'system-menu:save');
  const opt = openCtl.tap(229, 66, { w: 400, h: 240 }); // row 1 (191,48,77,36)
  assert.equal(opt.action, 'options');
  assert.equal(opt.frame, 27);
  assert.equal(opt.optionsSource, 'ingame-menu', 'options routes to the committed in-game entry');
  assert.equal(ROP4_SYSTEM_MENU_DISPATCH.options, 'system-menu:options');
  const help = openCtl.tap(133, 108, { w: 400, h: 240 }); // row 2 (100,91,67,34)
  assert.equal(help.action, 'help');
  assert.deepEqual([help.verb, help.frame], [2, 25]);
  const title = openCtl.tap(221, 113, { w: 400, h: 240 }); // row 3 (174,95,95,37)
  assert.equal(title.action, 'title');
  assert.deepEqual([title.verb, title.frame], [1, 0]);
  assert.match(title.stopSound, /@0xc9570/, 'Title stops sound @0x97238 before the frame switch');
  const back = openCtl.tap(379, 220, { w: 400, h: 240 }); // comp 17 (357,203,45,34)
  assert.equal(back.action, 'back');
  assert.equal(back.comp, 17);
  assert.equal(back.sfx, 1622, 'back plays SFX 1622 @0x975b8');
  assert.equal(back.nativeState, 'SetGFState(3) @0x97190 (back to the in-game HUD strip)');
  assert.match(back.portHost, /CHARMENU_CLOSE_DISPATCH_ROP4/);
  assert.deepEqual(SUBMENU_COMP_ROP4.openButtons.system17, Object.freeze({ comp: 0x11, release: 0x975a0, systemMenu: 4, sound: 0x656 }));
  assert.equal(ROP4_SYSTEM_MENU_STATE.gfState, 4);
  assert.deepEqual(SYSTEM_MENU_BACK_ROP4.selIndex, 4);
  // A miss parks; no display size fails closed.
  assert.equal(openCtl.tap(60, 60, { w: 400, h: 240 }).action, 'miss', 'a point inside no row/back rect parks');
  assert.throws(() => openCtl.plan({}), /LIVE display halves/);
});

test('system menu: chrome draw records carry staged refs (0 composited), PreRender dimming is NOT inherited', () => {
  const plan = buildRoP4SystemMenuPage({ w: 400, h: 240 });
  const desc = describeRoP4SystemMenuDraw(plan);
  assert.deepEqual(desc.calls.map((c) => c.kind), [
    'system-menu-bg', 'system-menu-row', 'system-menu-row', 'system-menu-row', 'system-menu-row', 'system-menu-back', 'system-menu-header',
  ]);
  for (const c of desc.calls.filter((x) => x.staged)) assert.match(c.staged, /^STAGED:df\d{4}_0/);
  assert.match(desc.geometry, /LIVE 400x240 halves/);
  assert.match(desc.paint, /UNDIMMED/, 'PreRender @0x965d0 paints the room without dimming');
  assert.match(desc.transparency, /0x0000 stays opaque/);
  assert.match(SYSTEM_MENU_TEXT_ROP4.textSource, /FAILS CLOSED BY NAME/);
  // hit-test inclusive AABB on the live halves
  assert.equal(hitRoP4SystemMenu(plan, 103, 43).row, 0, 'top-left corner of row 0 hits');
  assert.equal(hitRoP4SystemMenu(plan, 102, 43), null);
});
