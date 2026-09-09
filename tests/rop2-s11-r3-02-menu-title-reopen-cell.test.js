/** S11-R3-02 — Closing and reopening the notebook must not replay the
 *  preceding GM_T title/subtitle animation cell.
 *
 *  Native (`libroomofprey2.arm32`):
 *  - `GameMenu_drawTitleIcon @0x47a9c`: loads signed `_cSprGMenu+0x40` at
 *    `0x47ad0`, calls `SP_drawSprite @0x71fc4` at `0x47b0c` (clamping `<0` or
 *    `>maxFrame` 15 to 0 at `0x7202c..0x72058` and returning the resolved cell),
 *    adds 1 at `0x47b18`, and immediately stores it back to `_cSprGMenu+0x40`
 *    at `0x47b20`.
 *  - `GameMenu_drawSubMenuTitle @0x46e28`: loads signed `_cSprGMenu+0x40` at
 *    `0x46ed4`, calls `SP_drawSprite @0x71fc4` at `0x46ea8`, adds 1 at
 *    `0x46eac`, and immediately stores it back to `_cSprGMenu+0x40` at `0x46eb0`.
 *  - `GameMenu_Close @0x49940` and `GameMenu_OnMsgOpen @0x49ff4..0x4a094` never
 *    write `_cSprGMenu+0x40`; only `SP_loadSprite @0x72440` (`0x72a20` zeroing
 *    `sprite+0x38` = `_cSprGMenu+0x40` during `GameMenu_LoadRes @0x4a17c`)
 *    resets the counter on resource load.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { Renderer } from '../src/render/renderer.js';
import { describeRoP2MenuDraw, paintRoP2Menu } from '../src/render/rop2/menu.js';
import { drawSpriteCell, parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { bootS08Host } from './helpers/rop2-s08-boot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const SPRITES_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'sprites.json'), 'utf8'));

const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

function extractFunctionSource(name) {
  const ast = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = APP_SRC.slice(node.start, node.end);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, `${name} declaration must exist in src/app.js`);
  return found;
}

test('S11-R3-02 guest words: drawTitleIcon and drawSubMenuTitle store return+1 immediately while Close/OnMsgOpen preserve _cSprGMenu+0x40', () => {
  // GameMenu_drawTitleIcon @0x47a9c
  assert.equal(u32(0x47ad0), 0xe1d614d0, 'ldrsb r1, [r6, #0x40] @0x47ad0 reads _cSprGMenu+0x40');
  assert.equal(branchTarget(0x47b0c), 0x71fc4, 'bl SP_drawSprite @0x47b0c');
  assert.equal(u32(0x47b18), 0xe2800001, 'add r0, r0, #1 @0x47b18');
  assert.equal(u32(0x47b20), 0xe5c60040, 'strb r0, [r6, #0x40] @0x47b20 commits next cell immediately');

  // GameMenu_drawSubMenuTitle @0x46e28
  assert.equal(u32(0x46ed4), 0xe1d434d0, 'ldrsb r3, [r4, #0x40] @0x46ed4 reads _cSprGMenu+0x40');
  assert.equal(branchTarget(0x46ea8), 0x71fc4, 'bl SP_drawSprite @0x46ea8');
  assert.equal(u32(0x46eac), 0xe2800001, 'add r0, r0, #1 @0x46eac');
  assert.equal(u32(0x46eb0), 0xe5c40040, 'strb r0, [r4, #0x40] @0x46eb0 commits next cell immediately');

  // GameMenu_Close @0x49940..0x49988 and GameMenu_OnMsgOpen @0x49ff4..0x4a094 never reference _cSprGMenu (GOT+0x7f8)
  for (let va = 0x49940; va < 0x49988; va += 4) {
    assert.notEqual(u32(va), 0x000007f8, `GameMenu_Close word @0x${va.toString(16)} must not reference _cSprGMenu`);
  }
  for (let va = 0x49ff4; va < 0x4a094; va += 4) {
    assert.notEqual(u32(va), 0x000007f8, `GameMenu_OnMsgOpen word @0x${va.toString(16)} must not reference _cSprGMenu`);
  }

  // SP_loadSprite @0x72440 zeroes sprite+0x38 (_cSprGMenu+0x40) at resource load
  assert.equal(u32(0x72a18), 0xe59d0028, 'SP_loadSprite reads sprite struct pointer @0x72a18');
  assert.equal(u32(0x72a20), 0xe5c03038, 'SP_loadSprite zeroes sprite+0x38 @0x72a20');
});

test('S11-R3-02: unscheduled open and key working paints do not advance GM_T or double-step on the next timer frame', async () => {
  const gmtEntry = SPRITES_JSON.sprites.find((s) => s.name === 's/SPR_GM_T');
  const gmtRec = parseSpriteRecord(Buffer.from(gmtEntry.payloadHex, 'hex'), 's/SPR_GM_T');
  const art = { banks: { GMEM: [], CMENU: [] }, sprites: { GM_T: gmtRec }, spriteImages: { GM_T: [] } };

  const menu = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => ({ items: [], characters: [], keywords: [] }),
  });

  const dummyCtx = {
    globalAlpha: 1,
    save() {}, restore() {}, fillRect() {}, drawImage() {}, beginPath() {}, fill() {},
    roundRect() {}, putImageData() {}, getImageData: () => ({ data: new Uint8ClampedArray(16) }),
  };

  let frameCount = 200;
  let rop2MenuLastResolvedCell = null;
  const drawn = [];

  const rawRop2 = {
    session: {
      snapshot: () => ({ wait: null, queue: [] }),
      get gameFrameCount() { return frameCount; },
    },
    renderRoom: async () => ({}),
    routeGameMenuCharRoster: () => [0],
    content: { items: [], characters: [], keywords: [] },
    pack2: { manifest: {} },
  };
  const rop2Proxy = new Proxy(rawRop2, {
    get(target, prop) {
      return prop in target ? target[prop] : () => {};
    },
  });

  const rawSandbox = {
    Set, Map, Array, String, Number, Boolean, JSON, Math,
    rop2: rop2Proxy,
    rop2Menu: menu,
    rop2MenuOpt: null,
    rop2MenuSaveRunner: null,
    get rop2MenuLastResolvedCell() { return rop2MenuLastResolvedCell; },
    set rop2MenuLastResolvedCell(v) { rop2MenuLastResolvedCell = v; },
    rop2Host: { audio: { handle() {} }, saves: { saveRun: () => true } },
    ensureRoP2MenuArt: async () => art,
    describeRoP2MenuDraw,
    validateRoP2MenuAssets: () => {},
    paintRoP2Menu: (ctx, ops, assets) => {
      const audit = paintRoP2Menu(ctx, ops, assets);
      drawn.push(audit.title?.cell ?? audit.subTitle?.cell);
      return audit;
    },
    publishRoP2BandAudit() {},
    syncRoP2MenuChrome() {},
    renderer: { ctx: dummyCtx },
    canvas: { dataset: {} },
    ROP2_MENU_BOTTOM: { eraseBottom: { x: 0, y: 0, w: 240, h: 50 } },
  };
  const context = vm.createContext(new Proxy(rawSandbox, {
    get(target, prop) {
      return prop in target ? target[prop] : () => {};
    },
  }));
  vm.runInContext(extractFunctionSource('renderRoP2MenuFrame'), context);
  vm.runInContext(extractFunctionSource('rop2MenuScheduledStep'), context);

  // Open with an eager unscheduled working paint + key working paint before the first timer slice:
  menu.open();
  rop2MenuLastResolvedCell = null;
  await vm.runInContext('renderRoP2MenuFrame({ scheduled: false });', context);
  menu.key('right');
  await vm.runInContext('renderRoP2MenuFrame({ scheduled: false });', context);
  assert.equal(menu.snapshot().anim, 0, 'unscheduled working paints before first timer slice must not advance _cSprGMenu+0x40');

  // Four admitted scheduled frames draw 0, 1, 2, 3 and leave anim = 4:
  for (let i = 0; i < 4; i += 1) {
    frameCount += 1;
    vm.runInContext('rop2MenuScheduledStep();', context);
    await vm.runInContext('renderRoP2MenuFrame({ scheduled: true });', context);
  }
  assert.deepEqual(drawn.slice(-4), [0, 1, 2, 3], 'four admitted scheduled frames draw cells 0..3');
  assert.equal(menu.snapshot().anim, 4, 'after drawing cell 3, _cSprGMenu+0x40 already holds 4');

  // Input-only working paint after scheduled cell 3 reuses cell 3 without advancing anim from 4:
  menu.key('left');
  await vm.runInContext('renderRoP2MenuFrame({ scheduled: false });', context);
  assert.equal(drawn.at(-1), 3, 'input-only working paint reuses displayed cell 3');
  assert.equal(menu.snapshot().anim, 4, 'input-only working paint keeps next request at 4');

  // Close and reopen with an unscheduled working paint, then run the next admitted scheduled frame:
  menu.close();
  await vm.runInContext('renderRoP2MenuFrame({ scheduled: false });', context);
  assert.equal(rop2MenuLastResolvedCell, null, 'closed render clears displayed-cell cache');
  assert.equal(menu.snapshot().anim, 4, 'close preserves _cSprGMenu+0x40 = 4');

  menu.open();
  rop2MenuLastResolvedCell = null;
  await vm.runInContext('renderRoP2MenuFrame({ scheduled: false });', context);
  frameCount += 1;
  vm.runInContext('rop2MenuScheduledStep();', context);
  await vm.runInContext('renderRoP2MenuFrame({ scheduled: true });', context);
  assert.equal(drawn.at(-1), 4, 'first admitted scheduled frame after reopen draws cell 4 without repeating 3 or skipping to 5');
  assert.equal(menu.snapshot().anim, 5, 'scheduled draw of cell 4 immediately stores 5');
});

test('S11-R3-02: production ?game=2 host advances GM_T across notebook close/reopen and overview-to-item transitions', { timeout: 180000 }, async () => {
  const gmtEntry = SPRITES_JSON.sprites.find((s) => s.name === 's/SPR_GM_T');
  const gmtRec = parseSpriteRecord(Buffer.from(gmtEntry.payloadHex, 'hex'), 's/SPR_GM_T');
  const gmtContainers = [{ children: Array.from({ length: 64 }, () => ({ width: 16, height: 16 })) }];
  const cell3Parts = drawSpriteCell(gmtRec, gmtContainers, { action: 0, dir: 0, cell: 3, x: 120, y: 200, flags: 0x11 }).parts;
  const cell4Parts = drawSpriteCell(gmtRec, gmtContainers, { action: 0, dir: 0, cell: 4, x: 120, y: 200, flags: 0x11 }).parts;
  assert.deepEqual(cell3Parts.map((p) => p.child), [0, 1, 2, 3, 24], 'shipped GM_T action 0 cell 3 has 5 parts (glow child 24)');
  assert.deepEqual(cell4Parts.map((p) => p.child), [0, 1, 2, 3], 'shipped GM_T action 0 cell 4 has 4 parts');

  const presentedMenuFrames = [];
  let hostCanvas = null;
  let lastPresentedPaint = null;
  const origPresent = Renderer.prototype.present;
  Renderer.prototype.present = function patchedPresent(...args) {
    if (hostCanvas && this.canvas === hostCanvas) {
      const rawPaint = hostCanvas.dataset.rop2MenuPaint ?? null;
      if (rawPaint && (hostCanvas.dataset.rop2Menu === 'open' || rawPaint !== lastPresentedPaint)) {
        lastPresentedPaint = rawPaint;
        const paint = JSON.parse(rawPaint);
        const gm = paint.title ?? paint.subTitle ?? null;
        if (gm) {
          presentedMenuFrames.push({
            kind: paint.title ? 'title' : 'subTitle',
            sprite: gm.sprite,
            action: gm.action,
            cell: gm.cell,
            parts: gm.parts,
          });
        }
      }
    }
    return origPresent.apply(this, args);
  };

  try {
    const host = await bootS08Host({ stepMs: 60 });
    hostCanvas = host.canvas;
    await host.toTitleMenu();
    await host.openStartMenu();
    await host.subMenuTo('start', 0);
    host.key('Enter');
    await host.waitFor((d) => d.rop2TitlePhase === 'unmounted', 'run start');
    for (let i = 0; i < 2000; i += 1) {
      const state = host.dataset().rop2State ?? '';
      if (state === 'idle') {
        await host.pump(30);
        break;
      }
      if (state === 'wait:select' || state === 'wait:popup'
        || state === 'wait:dialogue' || state === 'wait:delay') host.key('Enter');
      else host.key('#');
      await host.pump(1);
    }
    assert.equal(host.dataset().rop2State, 'idle', 'reached idle room');
    presentedMenuFrames.length = 0;

    // 1. Open notebook in idle room (item tab 0 selected in overview) and run 4 scheduled frames -> cells 0, 1, 2, 3:
    host.key('Escape');
    await host.pump(4);
    assert.equal(host.dataset().rop2Menu, 'open');
    assert.deepEqual(
      presentedMenuFrames.map((f) => f.cell),
      [0, 1, 2, 3],
      'first four presented notebook frames upload cells 0, 1, 2, 3',
    );
    assert.equal(presentedMenuFrames[3].parts, 5, 'cell 3 uploads 5 parts including glow child 24');

    // 2. Close with CLR before another scheduled menu frame, then reopen:
    host.key('Escape');
    await host.waitFor((d) => d.rop2Menu === 'closed', 'notebook keyboard close');
    const countBeforeReopen = presentedMenuFrames.length;
    assert.equal(countBeforeReopen, 4, 'no extra menu frame presented while closing');

    host.key('Escape');
    await host.pump(1);
    assert.equal(host.dataset().rop2Menu, 'open');
    assert.equal(presentedMenuFrames.length, 5, 'first scheduled frame after reopen presented');
    assert.equal(
      presentedMenuFrames[4].cell,
      4,
      'first visible upload after reopening must draw cell 4 (not replay cell 3)',
    );
    assert.equal(presentedMenuFrames[4].parts, 4, 'reopened frame draws cell 4 with 4 parts');

    // 3. Enter the inventory (ItemMenu) leaf: shared _cSprGMenu+0x40 advances to cell 5 via drawSubMenuTitle @0x46ea8:
    host.key('Enter');
    await host.pump(1);
    assert.equal(presentedMenuFrames.length, 6);
    assert.equal(presentedMenuFrames[5].kind, 'subTitle');
    assert.equal(presentedMenuFrames[5].cell, 5, 'inventory leaf subtitle draws cell 5 from shared GM_T counter');

    // Return to overview with CLR, then touch BACK (215, 385) on the next scheduled frame (cell 6) to close at render tail:
    host.key('Escape');
    await new Promise((resolve) => setTimeout(resolve, 0));
    lastPresentedPaint = host.dataset().rop2MenuPaint ?? null;
    host.tap(215, 385);
    await host.pump(1);
    assert.equal(host.dataset().rop2Menu, 'closed', 'BACK touch closed notebook at render tail');
    assert.equal(presentedMenuFrames.at(-1).cell, 6, 'closing frame drew cell 6');
    await host.pump(1); // closed room frame settles before reopen

    // Reopen after render-tail touch close: must draw cell 7 (not replay cell 6), then wrap cleanly past maxFrame 15 -> 0:
    host.key('Escape');
    await host.pump(9); // cells 7, 8, 9, 10, 11, 12, 13, 14, 15 (9 frames)
    assert.deepEqual(
      presentedMenuFrames.slice(7).map((f) => f.cell),
      [7, 8, 9, 10, 11, 12, 13, 14, 15],
      'reopen after touch close continues from cell 7 through maxFrame 15',
    );

    // Close immediately after cell 15 (stored next byte = 16) and reopen: SP_drawSprite clamps 16 > 15 to 0, then 1:
    host.key('Escape');
    await host.waitFor((d) => d.rop2Menu === 'closed', 'close at cell 15');
    host.key('Escape');
    await host.pump(2);
    assert.deepEqual(
      presentedMenuFrames.slice(-2).map((f) => f.cell),
      [0, 1],
      'reopening when _cSprGMenu+0x40 == 16 clamps to cell 0 then advances to cell 1',
    );
  } finally {
    Renderer.prototype.present = origPresent;
  }
});
