/** S01-01 (round 4, reproduce-original): Dialogue colour escapes do not reset
 *  the shared HF pen, leaking to later unpainted menus (e.g. data management).
 *
 *  Native libroomofprey2.arm32:
 *   - EventMgr_drawTextFrame @0x3c830: 0x3c878-0x3c87c sets white (mvn r0, #0xff000000;
 *     bl #0x52c50 HF_SetColor) BEFORE calling HF_DrawTextAnchorH2 at 0x3c98c;
 *     the return path 0x3c990-0x3c9c8 has no later colour reset.
 *   - HF_GetColorBy @0x52a78: converts CTT escape RGB and writes _fontColor at
 *     0xa18ac. Shipped '}' maps to RGB(198,159,89), RGB565 0xc4eb (#c69f59).
 *   - GameFrame_drawUIBack @0x44424: 0x444d0-0x444d8 returns before HF_SetColor
 *     when the selected actor is the hero. Idle room frames preserve the pen.
 *   - NetMenu_drawBox @0x6abb8: 0x6ac4c calls HF_DrawTextAnchorH2 directly with
 *     NO HF_SetColor before or after, inheriting whatever global HF pen is active.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { rop2DrawWalk, rop2TextBoxDrawPlan, rop2OpenTextBox } from '../src/render/rop2/textbox.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { describeRoP2MenuDraw } from '../src/render/rop2/menu.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { extractFunction, APP_SRC } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  if ((instr & 0x0f000000) === 0x0b000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.readFileSync(BIN_PATH);
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));

test('S01-01 native words: EventMgr_drawTextFrame @0x3c830 has no post-draw HF_SetColor and NetMenu_drawBox @0x6abb8 inherits pen', () => {
  // EventMgr_drawTextFrame sets white before draw
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x3c878)), 0xe3e004ff, 'mvn r0, #0xff000000 @0x3c878');
  assert.equal(branchTarget(BIN, 0x3c87c), 0x52c50, 'bl HF_SetColor @0x3c87c');
  // HF_DrawTextAnchorH2 @0x3c98c
  assert.equal(branchTarget(BIN, 0x3c98c), 0x55188, 'bl HF_DrawTextAnchorH2 @0x3c98c');
  // Return path 0x3c990-0x3c9c8 has no HF_SetColor (0x52c50) calls
  for (let va = 0x3c990; va <= 0x3c9c8; va += 4) {
    const target = branchTarget(BIN, va);
    assert.notEqual(target, 0x52c50, `unexpected HF_SetColor at 0x${va.toString(16)}`);
  }
  // NetMenu_drawBox @0x6abb8 draws text directly without HF_SetColor
  assert.equal(branchTarget(BIN, 0x6ac4c), 0x55188, 'bl HF_DrawTextAnchorH2 @0x6ac4c in NetMenu_drawBox');
});

test('S01-01 unit: rop2DrawWalk and rop2TextBoxDrawPlan propagate final HF pen color from escapes', () => {
  // Shipped scene 3 function 5 string: '}잠긴 철문이다.' (gold door line, no trailing &)
  const goldDoor = '}잠긴 철문이다.';
  const walkGold = rop2DrawWalk(goldDoor, { width: 220, pauseSkip: Infinity });
  assert.equal(walkGold.color, '#c69f59', 'rop2DrawWalk color is gold');
  assert.equal(walkGold.penColor, '#c69f59', 'rop2DrawWalk penColor is gold');

  // Trailing reset '&' resets to white
  const walkReset = rop2DrawWalk(goldDoor + '&', { width: 220, pauseSkip: Infinity });
  assert.equal(walkReset.color, '#ffffff', 'trailing & resets walk color to white');
  assert.equal(walkReset.penColor, '#ffffff', 'trailing & resets walk penColor to white');

  // Draw plan propagates penColor
  const tb = rop2OpenTextBox({ raw: goldDoor, width: 220, maxLines: 3 });
  tb.cursor = tb.total;
  const plan = rop2TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400 });
  assert.equal(plan.color, '#c69f59', 'plan color is gold');
  assert.equal(plan.penColor, '#c69f59', 'plan penColor is gold');
});

test('S01-01 boot unit: paintDialogue returns penColor from textbox plan', async () => {
  const dummyCtx = {
    save() {}, restore() {}, fillRect() {}, clearRect() {},
    beginPath() {}, stroke() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {},
    drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    measureText: () => ({ width: 10 }),
  };
  const renderer = {
    canvas: { width: 240, height: 400 },
    ctx: dummyCtx,
    worldCtx: dummyCtx,
    uiCtx: dummyCtx,
    bgCtx: dummyCtx,
    present: () => true,
    dirty: () => {},
    loadImage: async () => ({ width: 8, height: 8 }),
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (url) => {
      const p = path.join(ROOT, 'public', 'assets2', String(url).replace(/^\/+/, ''));
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    },
    href: 'http://localhost/?game=2',
    setStatus: () => {},
  });

  const painted = boot.paintDialogue('}잠긴 철문이다.');
  assert.equal(painted.penColor, '#c69f59', 'paintDialogue returns gold penColor');
});

test('S01-01 host production route: dialogue gold escape updates rop2HfPen and is inherited by unpainted NetMenu state 4', async () => {
  const hfPen = { color: '#ffffff' };
  const dialogueText = '}잠긴 철문이다.';

  const scope = {
    rop2: {
      paintingEnteredEventBeforeMenu: false,
      menuLoading: false,
      session: {
        snapshot: () => ({
          wait: 'dialogue',
          dialogue: { rawText: dialogueText },
          error: false,
          queue: [],
          mapId: 3,
        }),
      },
      renderRoom: async () => ({ spritesDrawn: 0, partsDrawn: 0, actorBadge: false, title: null }),
      ensureDialogueArt: async () => {},
      paintDialogue: () => ({ drawn: 8, penColor: '#c69f59' }),
    },
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2HfPen: hfPen,
    rop2Host: null,
    canvas: { dataset: {} },
    syncRoP2DialoguePaging: () => {},
    rop2DialoguePaging: { pageIndex: 0 },
    publishRoP2BandAudit: () => {},
    paintRoP2Overlays: () => {},
    rop2GameStarted: true,
    rop2Mini: null,
  };

  const fnSrc = extractFunction(APP_SRC, 'rop2RepaintNow');
  const repaint = new Function(...Object.keys(scope), `${fnSrc}; return rop2RepaintNow;`)(...Object.values(scope));

  // 1. Repaint dialogue line with '}' escape
  await repaint();
  assert.equal(hfPen.color, '#c69f59', 'host rop2HfPen.color retains gold pen from dialogue colour escape');

  // 2. Open menu, switch to Options tab, key UP to row 7, key OK to enter NetMenu state 4 without render
  const menu = createRoP2NativeMenu({
    getContent: () => content,
    hfPen,
    getActivePen: () => hfPen.color,
  });
  menu.syncExternal({ inGame: true });
  menu.open(4); // Options tab
  menu.key('up'); // row 7
  menu.key('OK'); // enters NetMenu state 4

  const snap = menu.snapshot();
  assert.ok(snap.netmanage, 'NetMenu data-management opened');
  assert.equal(snap.netmanage.fontColor, '#c69f59', 'NetMenu state 4 inherits gold pen from dialogue');
  assert.equal(menu.netManagePaintPen(), '#c69f59', 'NetMenu paint pen is gold (#c69f59)');

  const draw = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const label = draw.draws.find((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(label, 'found data management body label');
  assert.equal(label.color, '#c69f59', 'data management body label emitted in gold (#c69f59)');
});
