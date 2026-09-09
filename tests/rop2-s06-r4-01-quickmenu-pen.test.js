/** S06-01 (round 4, reproduce-original): QuickMenu painting leaves the shared
 *  HF pen set to 0xcea32d (#cea32d), leaking to later unpainted menus (e.g. NetMenu state 4).
 *
 *  Native libroomofprey2.arm32:
 *   - QuickMenu_drawItemName @0x6f368:
 *       0x6f37c ldr r0, [pc, #0x80] -> 0x6f404 (0xcea32d)
 *       0x6f380 bl HF_SetColor @0x52c50
 *       No subsequent HF_SetColor follows in QuickMenu_Render @0x70bfc.
 *   - GameMenu_Render @0x49918: calls drawBack, drawTitleIcon, drawClrMenu; none sets HF pen.
 *   - NetMenu_drawBox @0x6abb8:
 *       0x6ac4c bl HF_DrawTextAnchorH2 @0x55188 directly with NO HF_SetColor before or after,
 *       inheriting whatever global HF pen is active.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { createRoP2QuickMenu, openRoP2QuickMenu, rop2QuickMenuKey, rop2QuickMenuRender } from '../src/ui/rop2/quickmenu.js';
import { paintRoP2QuickMenu } from '../src/render/rop2/quickmenu.js';
import { describeRoP2AcquisitionDraw, paintRoP2Acquisition, ROP2_ACQ } from '../src/render/rop2/acquisition.js';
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
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.readFileSync(BIN_PATH);
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));

test('S06-01 native words: QuickMenu_drawItemName @0x6f368 sets 0xcea32d and NetMenu_drawBox @0x6abb8 inherits it', () => {
  // 0x6f37c loads literal 0xcea32d from 0x6f404
  const pc = 0x6f37c + 8;
  const ldrInstr = BIN.readUInt32LE(vaOff(BIN, 0x6f37c));
  assert.equal((ldrInstr & 0xfffff000) >>> 0, 0xe59f0000, 'ldr r0, [pc, #imm]');
  const offset = ldrInstr & 0xfff;
  const literalVa = pc + offset;
  assert.equal(literalVa, 0x6f404, 'literal VA is 0x6f404');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, literalVa)), 0x00cea32d, 'literal word is 0xcea32d');

  // 0x6f380 bl HF_SetColor @0x52c50
  assert.equal(branchTarget(BIN, 0x6f380), 0x52c50, 'bl HF_SetColor @0x6f380');

  // NetMenu_drawBox @0x6abb8 draws text directly without HF_SetColor
  assert.equal(branchTarget(BIN, 0x6ac4c), 0x55188, 'bl HF_DrawTextAnchorH2 @0x6ac4c in NetMenu_drawBox');
});

test('S06-01 unit: paintRoP2QuickMenu returns penColor and updates assets.pen', () => {
  const qm = createRoP2QuickMenu({ bag: new Int8Array(32).fill(-1) });
  qm.open = true;
  const { draws } = rop2QuickMenuRender(qm);
  assert.ok(draws.some((d) => d[0] === 'color' && d[1] === 0xcea32d), 'draws contain 0xcea32d');

  const pen = { color: '#ffffff' };
  const dummyCtx = {
    save() {}, restore() {}, fillRect() {}, clearRect() {},
    beginPath() {}, stroke() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {},
    drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  };
  const audit = paintRoP2QuickMenu(dummyCtx, draws, { pen });
  assert.equal(audit.penColor, '#cea32d', 'audit.penColor is #cea32d');
  assert.equal(pen.color, '#cea32d', 'assets.pen.color updated to #cea32d');
});

test('S06-01 host production route: QuickMenu paint updates rop2HfPen and is inherited by unpainted NetMenu state 4', () => {
  const hfPen = { color: '#ffffff' };
  const qm = createRoP2QuickMenu({ bag: new Int8Array(32).fill(-1) });
  qm.open = true;
  const { draws: qmDraws } = rop2QuickMenuRender(qm);

  const scope = {
    rop2Qm: { open: true, notifyItem: null, q: qm.q, frame: 0 },
    rop2QmDraws: qmDraws,
    rop2MenuArt: {
      banks: { GUI: [], GMEM: [], CMENU: [], I: [] },
      font: null,
    },
    rop2HfPen: hfPen,
    renderer: {
      ctx: {
        save() {}, restore() {}, fillRect() {}, clearRect() {},
        beginPath() {}, stroke() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {},
        drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      },
    },
    rop2: { content },
    roP2Text: () => '',
    describeRoP2AcquisitionDraw: () => ({ draws: [] }),
    paintRoP2Acquisition: () => {},
    paintRoP2QuickMenu,
    canvas: { dataset: {} },
    ensureRoP2MenuArt: async () => {},
    rop2RepaintAfterTap: async () => {},
  };

  const fnSrc = extractFunction(APP_SRC, 'paintRoP2QuickMenuPanel');
  const paintPanel = new Function(...Object.keys(scope), `${fnSrc}; return paintRoP2QuickMenuPanel;`)(...Object.values(scope));

  // 1. Paint QuickMenu panel
  paintPanel();
  assert.equal(hfPen.color, '#cea32d', 'host rop2HfPen.color retains gold pen #cea32d from QuickMenu');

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
  assert.equal(snap.netmanage.fontColor, '#cea32d', 'NetMenu state 4 inherits gold pen from QuickMenu');
  assert.equal(menu.netManagePaintPen(), '#cea32d', 'NetMenu paint pen is gold (#cea32d)');

  const draw = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const label = draw.draws.find((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(label, 'found data management body label');
  assert.equal(label.color, '#cea32d', 'data management body label emitted in gold (#cea32d)');
});

test('S06-01 native words: EventMgr_drawEvtPopup @0x39f58 sets 0xffffff and QuickMenu_Render leaves it', () => {
  // 0x3a068 mvn r0, #0xff000000 -> 0x00ffffff
  const mvnInstr = BIN.readUInt32LE(vaOff(BIN, 0x3a068));
  assert.equal(mvnInstr, 0xe3e004ff, 'mvn r0, #0xff000000 @0x3a068');

  // 0x3a06c bl HF_SetColor @0x52c50
  assert.equal(branchTarget(BIN, 0x3a06c), 0x52c50, 'bl HF_SetColor @0x3a06c in EventMgr_drawEvtPopup');

  // QuickMenu_Render @0x70bfc calls EventMgr_drawEvtPopup at 0x70ff0 and exits without color reset
  assert.equal(branchTarget(BIN, 0x70ff0), 0x39f58, 'bl EventMgr_drawEvtPopup @0x70ff0 in QuickMenu_Render');
  assert.equal(branchTarget(BIN, 0x70ff4), 0x70c9c, 'b 0x70c9c @0x70ff4 exits QuickMenu_Render without resetting HF pen');
});

test('S06-01 unit: paintRoP2Acquisition returns penColor #ffffff and updates assets.pen', () => {
  const contentForDraw = {
    ...content,
    itemById: (id) => content?.itemById?.get(id) ?? null,
  };
  const plan = describeRoP2AcquisitionDraw({ type: 0, itemId: 3 }, contentForDraw, 0);
  const img = (size) => ({ width: size.w, height: size.h });
  const assets = {
    banks: {
      I: { 3: img(ROP2_ACQ.sizes.itemIcon) },
      GUI: { 11: img(ROP2_ACQ.sizes.gui11), 13: img(ROP2_ACQ.sizes.gui13), 14: img(ROP2_ACQ.sizes.gui14) },
      CMENU: { 15: img(ROP2_ACQ.sizes.cmenu15) },
    },
    pen: { color: '#cea32d' },
  };
  const dummyCtx = {
    save() {}, restore() {}, fillRect() {}, clearRect() {},
    beginPath() {}, stroke() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {},
    drawImage() {}, fillText() {}, strokeRect() {},
  };
  const audit = paintRoP2Acquisition(dummyCtx, plan, assets);
  assert.equal(audit.penColor, '#ffffff', 'audit.penColor is #ffffff');
  assert.equal(assets.pen.color, '#ffffff', 'assets.pen.color updated to #ffffff');
});

test('S06-01 host production route: QuickMenu notification paint leaves white pen #ffffff inherited by NetMenu state 4', () => {
  const hfPen = { color: '#ffffff' };
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));
  const qm = createRoP2QuickMenu();
  openRoP2QuickMenu(qm, {
    bag: [1, 2],
    roster: [],
    cursor: { shown: 1, type: 0, itemType: -1 },
    useData: [-1, -1, 0],
    content,
  }, 1);

  rop2QuickMenuKey(qm, -1); // inventory -> command row
  rop2QuickMenuKey(qm, -5); // select combine
  rop2QuickMenuRender(qm); // command applied at render
  rop2QuickMenuKey(qm, -4); // partner: item2
  rop2QuickMenuKey(qm, -5); // recipe0: item1 + item2 -> item3
  assert.equal(qm.notifyItem, 3, 'combination produced item 3 notification');

  const { draws: qmDraws } = rop2QuickMenuRender(qm);
  assert.ok(qmDraws.some((d) => d[0] === 'evt'), 'draws include evt notification');

  const img = (size) => ({ width: size.w, height: size.h });
  const art = {
    banks: {
      GUI: { 13: img(ROP2_ACQ.sizes.gui13), 14: img(ROP2_ACQ.sizes.gui14) },
      GMEM: [],
      CMENU: [],
      I: { 3: img(ROP2_ACQ.sizes.itemIcon) },
    },
    font: null,
  };

  const scope = {
    rop2Qm: qm,
    rop2QmDraws: qmDraws,
    rop2MenuArt: art,
    rop2HfPen: hfPen,
    renderer: {
      ctx: {
        save() {}, restore() {}, fillRect() {}, clearRect() {},
        beginPath() {}, stroke() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {},
        drawImage() {}, fillText() {}, strokeRect() {},
        getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      },
    },
    rop2: { content },
    roP2Text: (_c, _bank, id) => raw.textBanks['t/T_GM'].entries[id],
    describeRoP2AcquisitionDraw,
    paintRoP2Acquisition,
    paintRoP2QuickMenu,
    canvas: { dataset: {} },
    ensureRoP2MenuArt: async () => {},
    rop2RepaintAfterTap: async () => {},
  };

  const fnSrc = extractFunction(APP_SRC, 'paintRoP2QuickMenuPanel');
  const paintPanel = new Function(...Object.keys(scope), `${fnSrc}; return paintRoP2QuickMenuPanel;`)(...Object.values(scope));

  // 1. Paint QuickMenu panel with notification
  paintPanel();
  assert.equal(hfPen.color, '#ffffff', 'host rop2HfPen.color updated to white #ffffff from notification');

  // 2. Dismiss notification with OK (closes QuickMenu synchronously)
  rop2QuickMenuKey(qm, -5);
  assert.equal(qm.open, false, 'QuickMenu closed after notification OK');

  // 3. Fast path: open menu, switch to Options tab, key UP to row 7, key OK to enter NetMenu state 4 without render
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
  assert.equal(menu.netManagePaintPen(), '#ffffff', 'NetMenu paint pen is white (#ffffff)');

  const draw = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const label = draw.draws.find((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(label, 'found data management body label');
  assert.equal(label.color, '#ffffff', 'data management body label emitted in white (#ffffff)');
});
