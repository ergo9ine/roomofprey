/** Pack-2 (검은방 2) QuickMenu host parity — QM-02: the first QuickMenu paint
 *  must carry its art and text, exactly like the original's first
 *  QuickMenu_Render @0x70bfc (which calls Map_drawMap, the inventory painter,
 *  the command/text painters and the command-cell painter in the same
 *  render). The port's menu banks/font load asynchronously; the host must
 *  hold the panel until they land and repaint immediately when ready — never
 *  a fills-only first frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { paintRoP2QuickMenu } from '../src/render/rop2/quickmenu.js';
import { makeSoftwareCanvas, LCD_W, LCD_H } from './rop2-pixel-oracle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const APP = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const panelBody = () => /function paintRoP2QuickMenuPanel\(\) \{([\s\S]*?)\n    \}\n/.exec(APP)?.[1] ?? '';

test('QM-02 guest words: one QuickMenu_Render paints the map, icons and text together', () => {
  const pins = [
    [0x70c50, 0xebffb914, 0x5f0a8, 'bl Map_drawMap'],
    [0x70c68, 0xea000057, 0x70dcc, 'the state-0 branch (drawMainBack/drawInven/drawCommandLine/drawMain follow)'],
    [0x70e30, 0xebfff975, 0x6f40c, 'bl QuickMenu_drawInven'],
    [0x70e68, 0xebfffda9, 0x70514, 'bl QuickMenu_drawCommandLine'],
    [0x70e70, 0xebfffc06, 0x6fe90, 'bl QuickMenu_drawMain'],
    [0x6f5c8, 0xebffa0f0, 0x57990, 'drawInven: bl Item_DrawItemIcon2'],
    [0x70708, 0xebff95fc, 0x55f00, 'drawCommandLine: bl HF_DrawTextAnchorH'],
  ];
  for (const [addr, w, target, why] of pins) {
    assert.equal(u32(addr), w, `${addr.toString(16)}: ${why}`);
    assert.equal(branchTarget(addr), target, `${addr.toString(16)} lands on ${target.toString(16)}`);
  }
});

test('QM-02 host: the panel holds its first paint until the menu art lands, then repaints at once', () => {
  const body = panelBody();
  assert.ok(body.length > 0, 'paintRoP2QuickMenuPanel present');
  assert.ok(body.indexOf('if (!art)') >= 0 && body.indexOf('if (!art)') < body.indexOf('paintRoP2QuickMenu('),
    'the !art gate runs before any paintRoP2QuickMenu call');
  assert.match(body, /if \(!art\) \{[\s\S]*?ensureRoP2MenuArt\(\)[\s\S]*?rop2RepaintAfterTap\(\)[\s\S]*?return;/,
    'starved: kick the loader, repaint when it lands, paint nothing yet');
  assert.match(body, /ensureRoP2MenuArt\(\)[\s\S]{0,200}if \(rop2Qm\.open\)/,
    'the loader completion repaints only while the element still owns the frame');
  assert.doesNotMatch(body, /art\?\.banks \?\? null/, 'never paints with null banks');
  assert.doesNotMatch(body, /art\?\.font \?\? null/, 'never paints with a null font');
});

/** First-frame draws of a native state-1 vector with a filled bag. */
function firstFrameDraws() {
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-items-menus', 'quickmenu-vectors.json'), 'utf8'));
  const qi = V.fields.indexOf('q');
  const di = V.fields.indexOf('draws');
  const c = V.cases.find((x) => x.steps[1][qi][5] === 1 && x.steps[1][di].some((d) => d[0] === 'icon2'));
  assert.ok(c, 'a state-1 first frame exists in the vectors');
  return c.steps[1][di];
}

test('QM-02 renderer: the native first-frame draws rasterise icons+text with art, fills-only without', () => {
  const draws = firstFrameDraws();
  const kinds = (k) => draws.filter((d) => d[0] === k).length;
  assert.deepEqual([kinds('icon2'), kinds('text'), kinds('dtext')], [9, 2, 1], 'frame 1 draws 9 icons + 3 text leaves');
  const starved = makeSoftwareCanvas(LCD_W, LCD_H);
  let starvedBlits = 0;
  let starvedPuts = 0;
  const starvedDraw = starved.ctx.drawImage;
  starved.ctx.drawImage = function drawImage(...args) { starvedBlits += 1; return starvedDraw.apply(this, args); };
  const starvedPut = starved.ctx.putImageData;
  starved.ctx.putImageData = function putImageData(...args) { starvedPuts += 1; return starvedPut.apply(this, args); };
  const audit0 = paintRoP2QuickMenu(starved.ctx, draws, {});
  assert.deepEqual([audit0.icons, audit0.images, audit0.text, starvedBlits], [0, 0, 0, 0], 'without art every image/text leaf is skipped');
  assert.ok(audit0.fills > 20 && audit0.cancel, 'the fills and the drawCancel band still land');
  const fed = makeSoftwareCanvas(LCD_W, LCD_H);
  let blits = 0;
  let puts = 0;
  const fedDraw = fed.ctx.drawImage;
  fed.ctx.drawImage = function drawImage(...args) { blits += 1; return fedDraw.apply(this, args); };
  const fedPut = fed.ctx.putImageData;
  fed.ctx.putImageData = function putImageData(...args) { puts += 1; return fedPut.apply(this, args); };
  const dot = () => ({ width: 20, height: 20, px: new Uint8ClampedArray(20 * 20 * 4).fill(255) });
  const art = {
    banks: {
      GUI: Array.from({ length: 16 }, dot),
      GMEM: Array.from({ length: 2 }, dot),
      CMENU: Array.from({ length: 8 }, dot),
      I: [dot()],
    },
    font: { font: {}, layout: () => ({ pages: [{}] }), drawPage: () => 1 },
    text: () => 'x',
    iconOf: () => 0,
  };
  const audit1 = paintRoP2QuickMenu(fed.ctx, draws, art);
  assert.equal(audit1.icons, 9, 'all 9 item icons blit');
  assert.equal(audit1.images, kinds('img') + kinds('effect'), 'every img/effect leaf blits');
  assert.equal(audit1.text, 3, 'all 3 text leaves draw');
  // Native QuickMenu_drawInven 0x6f40c composites icons via Item_DrawItemIcon2 / GM_DrawImageBlendingClip565
  assert.equal(puts - starvedPuts, audit1.icons, '9 icon leaves rasterized through the 565 image compositor');
  assert.equal(blits, audit1.images + 1, 'one drawImage per img leaf plus the cancel label');
  assert.equal(audit1.fills, audit0.fills, 'the fills are art-independent');
  assert.equal(audit1.cancel, true);
});

test('S06-V01: QuickMenu frame resets reach shared MainFrame counter per QuickMenu_initFrame @0x6ee78 -> MainFrame_InitFrame @0x5bf88 and GameFrame_checkSitu @0x4356c', () => {
  // QuickMenu_initFrame @0x6ee78 calls MainFrame_InitFrame @0x5bf88:
  assert.equal(u32(0x6ee80), 0xebffb440, 'bl MainFrame_InitFrame @0x6ee80');
  assert.equal(branchTarget(0x6ee80), 0x5bf88, 'targets 0x5bf88');

  // MainFrame_InitFrame @0x5bf88 resets _mainFrame[0] to 0:
  assert.equal(u32(0x5bf90), 0xe3a03000, 'mov r3, #0 @0x5bf90');
  assert.equal(u32(0x5bf94), 0xe5803000, 'str r3, [r0] @0x5bf94');

  // GameFrame_checkSitu @0x4356c reads _mainFrame[0] and tests & 7:
  assert.equal(u32(0x435d4), 0xe5903000, 'ldr r3, [r0] (_mainFrame[0]) @0x435d4');
  assert.equal(u32(0x435d8), 0xe3130007, 'tst r3, #7 @0x435d8');

  // App host asserts:
  assert.ok(APP.includes('rop2.session.gameFrameCount = 0'), 'rop2OpenQuickMenu resets shared gameFrameCount');
  assert.ok(APP.includes('rop2.session.gameFrameCount = rop2Qm.frame'), 'rop2QmTick updates shared gameFrameCount');

  // Boot tickGameFrameSitu reads session.gameFrameCount:
  const boot = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop2', 'boot.js'), 'utf8');
  assert.ok(boot.includes("Number.isInteger(session?.gameFrameCount)"), 'tickGameFrameSitu reads session.gameFrameCount');
});
