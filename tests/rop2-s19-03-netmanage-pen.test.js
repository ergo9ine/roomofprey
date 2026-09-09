/** Pack 2 S19-03 (round 3, reproduce-original):
 *  Unpainted Options re-entry loses the previously rendered gray HF pen.
 *
 *  Native libroomofprey2.arm32:
 *   - OptMenu_Render @0x49110: unselected row path loads literal 0x004c4c4c
 *     at @0x495a4 and calls HF_SetColor @0x49250 (0x52c50); row 7 is unselected
 *     when row 0 is selected, leaving _fontColor @0xa18ac = RGB565 0x4a69 (19049).
 *   - GameMenu_LeftRight @0x47784: '1' and '3' switch Options -> MiniMap -> Options
 *     without an intervening render or HF_SetColor call.
 *   - OptMenu_OnMsgOpen @0x46d60: reinitializes selection to 0 but retains _fontColor.
 *   - NetMenu_drawBox @0x6abb8: calls HF_DrawTextAnchorH2 @0x6ac4c (0x55188)
 *     without calling HF_SetColor, inheriting whatever _fontColor was in effect.
 *   - MC_grpGetPixelFromRGB @0x77eb8..0x77ec8: converts RGB to 16-bit 565 pixel.
 *
 *  Three key reachable cases:
 *   (1) Audit case: cold Options entry from overview, UP (row 0 -> row 7) and OK
 *       before any Options render: data-management body retains WHITE pen (0xffff).
 *   (2) Reviewer case 1: Options row 0 renders (leaving gray 0x4a69), then '1' -> '3'
 *       -> UP -> OK without a scheduled render in between: NetMenu state 4 draws
 *       with that GRAY pen (0x4a69).
 *   (3) Reviewer case 2: Options row 7 renders, '1' (MiniMap renders on floor 1, leaving
 *       #374430, 0x3226), then '3' -> UP -> OK without a scheduled render: NetMenu state 4
 *       draws with that MiniMap floor-label pen (#374430, 0x3226).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { describeRoP2MenuDraw } from '../src/render/rop2/menu.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { rop2GlyphInk } from '../src/render/rop2/text.js';
import { bootS08Host } from './helpers/rop2-s08-boot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

function rgbTo565(hexColor) {
  const rgb = Number.parseInt(hexColor.replace(/^#/, ''), 16);
  return (((rgb >>> 16) >>> 3) << 11) | ((((rgb >>> 8) & 255) >>> 2) << 5) | ((rgb & 255) >>> 3);
}

test('S19-03 native words: OptMenu_Render unselected literal 0x4c4c4c, MiniMap_Render floor label 0x374430, HF_SetColor calls, and NetMenu_drawBox uncoloured draw', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // OptMenu_Render unselected row literal 0x004c4c4c @0x495a4
  assert.equal(bin.readUInt32LE(0x495a4), 0x004c4c4c, 'OptMenu unselected colour literal @0x495a4 == 0x004c4c4c');
  // OptMenu_Render calls HF_SetColor @0x49250
  assert.equal(branchTarget(bin, 0x49250), 0x52c50, 'bl HF_SetColor @0x49250');
  // MiniMap_Render builds floor-label RGB 0x374430 @0x496d0..0x496d4
  assert.equal(bin.readUInt32LE(0x496d0), 0xe3a039dd, 'mov r3, #0x374000 @0x496d0');
  assert.equal(bin.readUInt32LE(0x496d4), 0xe2833e43, 'add r3, r3, #0x430 @0x496d4');
  // MiniMap_Render calls HF_SetColor @0x49788
  assert.equal(branchTarget(bin, 0x49788), 0x52c50, 'bl HF_SetColor @0x49788');
  // NetMenu_drawBox calls HF_DrawTextAnchorH2 @0x6ac4c without HF_SetColor
  assert.equal(branchTarget(bin, 0x6ac4c), 0x55188, 'bl HF_DrawTextAnchorH2 @0x6ac4c');
  // OptMenu row 7 OK calls NetMenu_OnStateMsgOpen(1, 4) @0x47a4c
  assert.equal(branchTarget(bin, 0x47a4c), 0x6c934, 'bl NetMenu_OnStateMsgOpen @0x47a4c');
  // GameFrame_drawUIBack kind 3 checks GameData_getCurUserIsHero @0x444d0 and calls HF_SetColor only on non-hero badge @0x44500
  assert.equal(branchTarget(bin, 0x444d0), 0x40054, 'bl GameData_getCurUserIsHero @0x444d0');
  assert.equal(branchTarget(bin, 0x44500), 0x52c50, 'bl HF_SetColor @0x44500 (non-hero badge only)');
});

test('S19-03 audit case: cold in-game Options entry UP+OK before first render preserves inherited white pen', () => {
  // Cold entry from overview: previous owner left white pen (0xffff / #ffffff)
  const sharedPen = { color: '#ffffff' };
  const menu = createRoP2NativeMenu({
    getContent: () => content,
    hfPen: sharedPen,
    getActivePen: () => sharedPen.color,
  });
  menu.syncExternal({ inGame: true });
  menu.open(4); // Options tab
  // Immediate UP and OK before any scheduled render runs
  menu.key('up');
  menu.key('OK');

  const snap = menu.snapshot();
  assert.ok(snap.netmanage, 'NetMenu data-management opened');
  assert.equal(snap.netmanage.fontColor ?? '#ffffff', '#ffffff', 'NetMenu state 4 inherits white pen on cold unpainted entry');

  const draw = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const label = draw.draws.find((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(label, 'found data management body label');
  assert.equal(label.color, '#ffffff', 'data management body label emitted in white (#ffffff)');
  assert.equal(rgbTo565(label.color), 0xffff, 'emitted pixel is RGB565 0xffff');
});

test('S19-03 reviewer case: Options row 0 render leaves gray pen, unpainted 1 -> 3 -> UP -> OK preserves gray', () => {
  // Options row 0 paints, leaving _fontColor = RGB565 0x4a69 (#4c4c4c)
  const sharedPen = { color: '#ffffff' };
  const menu = createRoP2NativeMenu({
    getContent: () => content,
    hfPen: sharedPen,
    getActivePen: () => sharedPen.color,
  });
  menu.syncExternal({ inGame: true });
  menu.open(4);

  // Scheduled render at row 0: leaves gray pen from unselected row 7
  menu.beginRender({ scheduled: true });
  const draw0 = describeRoP2MenuDraw(menu.snapshot(), { inventory: [] }, content);
  assert.ok(draw0.draws.length > 0);
  assert.equal(sharedPen.color, '#4c4c4c', 'Options render at row 0 updates global pen to #4c4c4c');

  // Key dispatch: '1' (MiniMap) -> '3' (Options) -> 'up' (row 7) -> 'OK' without an intervening render
  for (const k of ['1', '3', 'up', 'OK']) menu.key(k);

  const snap = menu.snapshot();
  assert.ok(snap.netmanage, 'NetMenu data-management opened');
  assert.equal(snap.netmanage.fontColor, '#4c4c4c', 'NetMenu state 4 inherits gray pen after unpainted 1->3 re-entry');

  const draw = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const label = draw.draws.find((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(label, 'found data management body label');
  assert.equal(label.color, '#4c4c4c', 'data management body label emitted in gray (#4c4c4c)');
  assert.equal(rgbTo565(label.color), 0x4a69, 'emitted pixel is RGB565 0x4a69 (19049)');
});

test('S19-03 reviewer case 2: Options row 7 render, MiniMap floor 1 render leaves #374430, unpainted 3 -> UP -> OK preserves #374430', () => {
  // MiniMap_Render @0x496d0..0x497c8 calls HF_SetColor @0x49788 for floor labels.
  // On floor 1 the last label leaves _fontColor = RGB565 0x3226 (#374430).
  const sharedPen = { color: '#ffffff' };
  const menu = createRoP2NativeMenu({
    getContent: () => content,
    hfPen: sharedPen,
    getActivePen: () => sharedPen.color,
  });
  menu.syncExternal({ inGame: true });
  menu.open(4);
  menu.key('up'); // row 7
  menu.beginRender({ scheduled: true });
  assert.equal(sharedPen.color, '#ffffff', 'Options row 7 render updates global pen to white');

  // Switch to MiniMap tab ('1') and let MiniMap render floor 1
  menu.key('1');
  const mapOps = describeRoP2MenuDraw(menu.snapshot(), { inventory: [], mapId: 0 }, content);
  const lastMapText = mapOps.draws.filter((op) => op.kind === 'text').at(-1);
  assert.ok(lastMapText, 'found MiniMap text draw');
  assert.equal(lastMapText.color, '#374430', 'MiniMap floor 1 last label color is #374430');
  sharedPen.color = lastMapText.color;

  // Unpainted 3 -> up -> OK
  for (const k of ['3', 'up', 'OK']) menu.key(k);

  const snap = menu.snapshot();
  assert.ok(snap.netmanage, 'NetMenu data-management opened');
  assert.equal(snap.netmanage.fontColor, '#374430', 'NetMenu state 4 inherits MiniMap floor 1 pen (#374430)');

  const draw = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const label = draw.draws.find((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(label, 'found data management body label');
  assert.equal(label.color, '#374430', 'data management body label emitted in #374430');
  assert.equal(rgbTo565(label.color), 0x3226, 'emitted pixel is RGB565 0x3226 (12838)');
});

test('S19-03 control cases: row 7 scheduled render leaves white pen; cold gray inherits gray', () => {
  // Case A: Options row 7 rendered with selection -> pen is white
  {
    const sharedPen = { color: '#4c4c4c' };
    const menu = createRoP2NativeMenu({
      getContent: () => content,
      hfPen: sharedPen,
      getActivePen: () => sharedPen.color,
    });
    menu.syncExternal({ inGame: true });
    menu.open(4);
    menu.key('up'); // row 7
    menu.beginRender({ scheduled: true }); // row 7 paints selected in white
    assert.equal(sharedPen.color, '#ffffff', 'Options render at row 7 updates global pen to white');
    // Tab out and back without paint: retains white
    for (const k of ['1', '3', 'up', 'OK']) menu.key(k);
    const snap = menu.snapshot();
    assert.equal(snap.netmanage.fontColor ?? '#ffffff', '#ffffff', 'NetMenu state 4 inherits white after row 7 paint');
  }

  // Case B: Previous owner left gray pen (#4c4c4c), cold unpainted entry retains gray
  {
    const sharedPen = { color: '#4c4c4c' };
    const menu = createRoP2NativeMenu({
      getContent: () => content,
      hfPen: sharedPen,
      getActivePen: () => sharedPen.color,
    });
    menu.syncExternal({ inGame: true });
    menu.open(4);
    menu.key('up');
    menu.key('OK');
    const snap = menu.snapshot();
    assert.equal(snap.netmanage.fontColor, '#4c4c4c', 'cold entry inherits previous owner gray pen');
  }
});

test('S19-03 production host route: cold Options UP+OK draws white, row 0 render then 1->3->UP->OK draws grey, row 7 render + MiniMap paint then 3->UP->OK draws #374430', { timeout: 120000 }, async () => {
  const host = await bootS08Host({ stepMs: 50 });
  const { dataset: d, key, pump } = host;

  // Boot to title -> New Game -> skip prologue to idle room
  await host.toTitleMenu();
  await host.openStartMenu();
  await pump(2);
  key('Enter');
  await pump(2);
  key('#');
  for (let i = 0; i < 1600 && d().rop2State !== 'idle'; i += 1) {
    if (['wait:dialogue', 'wait:select', 'wait:popup'].includes(d().rop2State)) key('Enter');
    await pump(2);
  }
  assert.equal(d().rop2State, 'idle');

  // Case 1 (audit cold-white): open notebook, fast Left->Left->Enter->Up->Enter before Options renders
  key('Escape');
  await pump(1);
  key('ArrowLeft');
  await pump(1);
  key('ArrowLeft');
  await pump(1);
  // Enter Options, move up to row 7, and press OK before the next scheduled frame renders Options
  key('Enter');
  key('ArrowUp');
  key('Enter');

  const ctx = host.canvas.getContext('2d');
  let fills = new Set();
  const orig = ctx.fillRect;
  ctx.fillRect = function recordFills(x, y, w, h) {
    if (w === 1 && h === 1 && y >= 190 && y <= 210) fills.add(String(this.fillStyle));
    return orig.apply(this, arguments);
  };

  try {
    await pump(1);
  } finally {
    ctx.fillRect = orig;
  }

  const p1 = JSON.parse(d().rop2MenuPaint);
  assert.equal(p1.tabKey, 'opt');
  assert.equal(p1.pen, '#ffffff', 'production host cold entry NetMenu state 4 renders in white (#ffffff)');
  assert.ok(fills.has('#ffffff'), 'cold entry glyph pixels are rendered in white (#ffffff)');

  // Case 2 (reviewer reenter-after-gray): CLR back to Options, let row 0 render (gray), then 1->3->up->enter
  key('Escape'); // NetMenu state 4 cancel back to Options row 7
  await pump(1);
  for (let i = 0; i < 7; i += 1) key('ArrowUp'); // move cursor to row 0
  await pump(1); // row 0 renders and updates global pen to #4c4c4c
  assert.equal(JSON.parse(d().rop2MenuPaint).pen, '#4c4c4c', 'Options row 0 render leaves gray pen');

  // Fast key sequence without scheduled render: 1 (MiniMap) -> 3 (Options) -> Up (row 7) -> Enter (NetMenu)
  key('1');
  key('3');
  key('ArrowUp');
  key('Enter');

  fills = new Set();
  ctx.fillRect = function recordFills2(x, y, w, h) {
    if (w === 1 && h === 1 && y >= 190 && y <= 210) fills.add(String(this.fillStyle));
    return orig.apply(this, arguments);
  };

  try {
    await pump(1);
  } finally {
    ctx.fillRect = orig;
  }

  const p2 = JSON.parse(d().rop2MenuPaint);
  assert.equal(p2.tabKey, 'opt');
  assert.equal(p2.pen, '#4c4c4c', 'production host unpainted 1->3 re-entry NetMenu state 4 retains gray pen (#4c4c4c)');
  assert.ok(fills.has(rop2GlyphInk('#4c4c4c')), 're-entry glyph pixels are rendered in quantized #4c4c4c');

  // Case 3 (reviewer reenter-after-minimap): cancel back to Options row 7, let row 7 render, switch to MiniMap, let MiniMap paint floor 1 (#374430), then 3->up->enter without scheduled render
  key('Escape'); // NetMenu state 4 cancel back to Options row 7
  await pump(1); // row 7 renders white
  assert.equal(JSON.parse(d().rop2MenuPaint).pen, '#ffffff', 'Options row 7 render leaves white pen');

  key('1');
  await pump(1); // MiniMap paints floor 1, leaves #374430
  assert.equal(JSON.parse(d().rop2MenuPaint).pen, '#374430', 'MiniMap floor 1 render leaves #374430');

  // Fast key sequence without scheduled render: 3 (Options) -> Up (row 7) -> Enter (NetMenu)
  key('3');
  key('ArrowUp');
  key('Enter');

  fills = new Set();
  ctx.fillRect = function recordFills3(x, y, w, h) {
    if (w === 1 && h === 1 && y >= 190 && y <= 210) fills.add(String(this.fillStyle));
    return orig.apply(this, arguments);
  };

  try {
    await pump(1);
  } finally {
    ctx.fillRect = orig;
  }

  const p3 = JSON.parse(d().rop2MenuPaint);
  assert.equal(p3.tabKey, 'opt');
  assert.equal(p3.pen, '#374430', 'production host row 7 -> painted MiniMap -> unpainted Options re-entry NetMenu state 4 retains MiniMap pen (#374430)');
  assert.equal(rgbTo565(p3.pen), 0x3226, 'NetMenu state 4 draws with RGB565 0x3226');
  assert.ok(fills.has(rop2GlyphInk('#374430')), 're-entry glyph pixels are rendered in quantized #374430');

  // Case 4 (P2L6g-REV-03): Options row 0 render (leaves gray), close notebook to idle room (hero actor, no title), reopen Options and take unrendered 1->3->up->enter: NetMenu retains gray pen
  key('Escape');
  await pump(1);
  for (let i = 0; i < 7; i += 1) key('ArrowUp');
  await pump(1);
  assert.equal(JSON.parse(d().rop2MenuPaint).pen, '#4c4c4c', 'Options row 0 render leaves gray pen');

  // Close notebook back to idle room
  key('Escape');
  await pump(1);
  key('Escape');
  await pump(3);
  assert.equal(d().rop2Menu, 'closed');

  // Idle room frame without non-hero badge or room title preserves the global HF pen
  key('Escape');
  await pump(1);
  key('ArrowLeft');
  await pump(1);
  key('ArrowLeft');
  await pump(1);

  // Fast unrendered tab switch 1->3, UP to row 7, OK to NetMenu
  key('Enter');
  key('1');
  key('3');
  key('ArrowUp');
  key('Enter');
  await pump(1);

  const p4 = JSON.parse(d().rop2MenuPaint);
  assert.equal(p4.tabKey, 'opt');
  assert.equal(p4.pen, '#4c4c4c', 'idle room without text draw preserves inherited grey pen (#4c4c4c)');
  assert.equal(rgbTo565(p4.pen), 0x4a69, 'NetMenu state 4 draws with RGB565 0x4a69');
});
