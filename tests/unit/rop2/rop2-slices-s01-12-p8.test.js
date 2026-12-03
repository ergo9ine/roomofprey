// Consolidated unit suite (11 source files): tests/unit/rop2/rop2-slices-s01-12-p8.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { createGameState, getSwitchChar, getSwitchKeyword, initUseData, setSwitchKeyword } from '../../../src/game/state.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate, installRoP2MenuFrameRate, installRoP2NetFrameRate } from '../../../src/packs/rop2/core/cadence.js';
import { markKeywordReadOpen, markProfileReadOpen } from '../../../src/packs/rop2/core/collection.js';
import { ROP2_DIR } from '../../../src/packs/rop2/core/cursor.js';
import { createRoP2Options, ifChangeThenSave, synchOptions } from '../../../src/packs/rop2/core/options.js';
import { backgroundName, loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { getSwitchProfile } from '../../../src/packs/rop2/core/state.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { describeRoP2CollectionDraw, paintRoP2CollectionPlan } from '../../../src/packs/rop2/render/collection.js';
import { describeRoP2MenuDraw, paintRoP2Menu, ROP2_DRAW_BACK, ROP2_MENU_BOTTOM, ROP2_MENU_GEOMETRY, rop2DrawBackStep, roP2MenuBandAudit, roP2MenuText, validateRoP2MenuAssets } from '../../../src/packs/rop2/render/menu.js';
import { drawSpriteCell, parseSpriteRecord } from '../../../src/packs/rop2/render/sprite.js';
import { keywordSwitchEnabled, loadRoP2Content } from '../../../src/packs/rop2/resources/catalogs.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/ui/host/collection-hub.js';
import { createRoP2HostAdapters, resolveRoP2InstalledElementOwner } from '../../../src/packs/rop2/ui/host/index.js';
import { createRoP2SavesAdapter, importRoP2RunRecord, projectRoP2RunRecord } from '../../../src/packs/rop2/ui/host/saves.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/ui/host/title.js';
import { nativeBag } from '../../../src/packs/rop2/ui/item-menu.js';
import { createRoP2KeyLatch, ROP2_GF_DEFERRED_KEYS, ROP2_NOKEY, rop2GameFrameKeyGate, rop2GameFrameKeyPressed, rop2GameFrameKeyProcTail, rop2MiniGameKeyPressed, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { ROP2_KEY, rop2BrowserKeyIntent, rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/ui/keys.js';
import { createRoP2NativeMenu, resolveRoP2MenuAction, roP2ProfilePortraitAction } from '../../../src/packs/rop2/ui/menu.js';
import { createRoP2QuickMenu, openRoP2QuickMenu } from '../../../src/packs/rop2/ui/quick-menu.js';
import { ROP2_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { Renderer } from '../../../src/render/renderer.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { APP_SRC as __imp_0_APP_SRC, extractFunction } from '../../helpers/rop2-host-test-harness.js';
import { bootS08Host } from '../../helpers/rop2-s08-boot.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
import { inflateSync } from 'node:zlib';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');

function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      return res.finally(() => setActiveRoP2PatchPolicy(null));
    }
    setActiveRoP2PatchPolicy(null);
    return res;
  } catch (err) {
    setActiveRoP2PatchPolicy(null);
    throw err;
  }
}
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop2-s11-r3-02-menu-title-reopen-cell.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s11-r3-02-menu-title-reopen-cell", async () => {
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


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s11-transfer-cursor.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s11-transfer-cursor", async () => {
/** S11-01 — cancelling an item transfer must leave the quick inventory's
 *  cursor item index at -1, so the next QuickMenu open resets to bag slot 0.
 *
 *  Native rule:
 *   - `ItemPop_select @0x588d0` runs `GameData_initUseData @0x588e8` BEFORE the
 *     command dispatch; command 3 (전달) branches to `CharSelMenu_OnMsgOpen
 *     @0x2fef8` at 0x58990.
 *   - `GameData_initUseData @0x41fd0` calls `Cursor_setItemCursor(-1,-1)`
 *     @0x41ff8 only while `_useData[0] >= 0`; `Cursor_setItemCursor @0x30280`
 *     stores the item index at `strh r0,[cursor,#0x16]` @0x3029c (always,
 *     the -1 disarm included).
 *   - `CharSelMenu_OnMsgOpen @0x2ff00` calls `ItemPop_setUseItem @0x57284`,
 *     which writes `_useData` {type,slot} and never arms the cursor; the CLR
 *     arm @0x2ffbc-0x2ffd8 returns to `ItemMenu_OnMsgOpen(0)` @0x58b4c
 *     without clearing that tuple.
 *   - `QuickMenu_OnMsgOpen @0x70974` calls `Cursor_getCursorItemIdx @0x3052c`
 *     (`ldrsh r0,[cursor,#0x16]` @0x30540) and a -1 takes @0x70a2c: arm
 *     bag[0] through Cursor_setItemCursor and store quick slot [1] := 0.
 *
 *  The host must therefore feed the quick-menu world the cursor's OWN item
 *  cell, not `_useData[0]`, and `GameData_initUseData` must clear that cell
 *  only on its armed arm.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

function extractFunctions(names) {
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && names.includes(node.id?.name)) {
      if (found.has(node.id.name)) throw new Error(`duplicate ${node.id.name}`);
      found.set(node.id.name, SOURCE.slice(node.start, node.end));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) if (!found.has(name)) throw new Error(`missing ${name} in src/app.js`);
  return [...found.values()].join('\n');
}

function makeHost() {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.game.itemSlots = [0, 1]; // coin 0 at slot 0, small key 1 at slot 1
  session.game.heroChar = 0;
  const scope = {
    rop2: {
      session,
      content: {},
      roomCursorVisual: () => ({ type: session.game.cursorType }),
      roomCursorShown: () => true,
      routeCharRoster: () => [],
    },
    rop2Qm: createRoP2QuickMenu(),
    nativeBag,
    initUseData,
    rop2Host: { audio: { handle() {} } },
  };
  const code = extractFunctions(['rop2QmWorld', 'applyRoP2MenuItemEffects']);
  const factory = new Function('scope', `with (scope) {
    ${code}
    return { rop2QmWorld, applyRoP2MenuItemEffects };
  }`);
  return { session, scope, fn: factory(scope) };
}

test('guest words: the cursor item cell is independent of _useData', () => {
  assert.equal(branchTarget(0x588e8), 0x41fd0, 'ItemPop_select runs GameData_initUseData before dispatch');
  assert.equal(branchTarget(0x58990), 0x2fef8, 'command 3 (전달) branches to CharSelMenu_OnMsgOpen');
  assert.equal(branchTarget(0x41ff8), 0x30280, 'initUseData calls Cursor_setItemCursor on its armed arm');
  assert.equal(u32(0x3029c), 0xe1c301b6, 'Cursor_setItemCursor: strh r0,[r3,#0x16] (cursor item index)');
  assert.equal(branchTarget(0x2ff00), 0x57284, 'CharSelMenu_OnMsgOpen calls ItemPop_setUseItem (no cursor arm)');
  assert.equal(branchTarget(0x2ffd8), 0x58b4c, 'CLR returns to ItemMenu_OnMsgOpen without initUseData');
  assert.equal(branchTarget(0x70974), 0x3052c, 'QuickMenu_OnMsgOpen reads Cursor_getCursorItemIdx');
  assert.equal(u32(0x70980), 0x0a000029, 'cmp r0,#0x10000; beq 0x70a2c when the cursor item index is -1');
  assert.equal(branchTarget(0x70a40), 0x30280, 'the -1 arm sets the cursor to bag[0]');
  assert.equal(u32(0x70a50), 0xe5c32001, 'and stores quick slot [1] := 0');
});

test('S11-01: transfer-cancel leaves cursorItem -1 so QuickMenu reopens slot 0', () => {
  const { session, fn } = makeHost();
  session.game.useData = [1, 1, -1]; // the retained transfer tuple
  session.game.cursorType = 0;
  session.cursorItem = -1; // what GameData_initUseData left behind
  const world = fn.rop2QmWorld();
  assert.equal(world.cursor.itemType, -1, 'the world carries the CURSOR item cell, not _useData[0]');
  const qm = createRoP2QuickMenu();
  assert.equal(openRoP2QuickMenu(qm, world, 1), true);
  assert.equal(qm.cursor.itemType, 0, 'the -1 arm arms bag[0] (coin 0)');
  assert.equal(qm.q[1], 0, 'and rewinds the inventory cursor to slot 0');
});

test('S11-01: an armed cursor item is preserved (it is not _useData)', () => {
  const { session, fn } = makeHost();
  session.game.useData = [1, 1, -1];
  session.game.cursorType = 1;
  session.cursorItem = 1; // Cursor_setItemCursor left the key armed
  const world = fn.rop2QmWorld();
  assert.equal(world.cursor.itemType, 1, 'Cursor_getCursorItemIdx returns the armed key');
  const qm = createRoP2QuickMenu();
  assert.equal(openRoP2QuickMenu(qm, world, 1), true);
  assert.equal(qm.cursor.itemType, 1, 'a non -1 index takes the preserve arm @0x70984');
});

test('S11-01: GameData_initUseData clears the cursor item only on its armed arm', () => {
  const { session, fn } = makeHost();
  session.game.useData = [1, 1, -1];
  session.cursorItem = 1;
  fn.applyRoP2MenuItemEffects({ initUseData: true, type: 'enter-transfer-char', slot: 1, itemType: 1, sfx: 0 });
  assert.equal(session.cursorItem, -1, 'armed _useData -> Cursor_setItemCursor(-1,-1) @0x41ff8');
  assert.deepEqual(session.game.useData, [1, 1, -1], 'the transfer open then writes its own {type,slot} through setUseItem @0x572a8');

  const plain = makeHost();
  plain.session.game.useData = [-1, -1, -1];
  plain.session.cursorItem = 1;
  plain.fn.applyRoP2MenuItemEffects({ initUseData: true, type: 'combine-arm', sfx: 0 });
  assert.equal(plain.session.cursorItem, 1, 'an unarmed _useData skips the cursor write entirely');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s12-r2-collection-illustration-load.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s12-r2-collection-illustration-load", async () => {
/**
 * Surface S12 Round 2 — S12-03:
 *   - KeywordDscMenu_KeyPressed @0x5af10: calls KeywordDscMenu_loadKeywordImg
 *     @0x593b8 synchronously at 0x5afec; only after GM_LoadImage("ic/IMG_CU_%02d")
 *     @0x593f4 returns do 0x5aff0-0x5aff4 set _isKeyImgShow = 1.
 *   - KeywordDscMenu_Render @0x5980c: the shown-image arm 0x59984-0x59af4 draws
 *     the P80 black wash, centered loaded image at (64, 144), four #262e21
 *     119x3 / 3x119 border strips, and the open hint CMENU[13] together on the
 *     very first shown frame.
 */


const ROOT = new URL('../', __TESTS_URL);
const APP_SRC = fs.readFileSync(new URL('src/packs/rop2/index.js', ROOT), 'utf8');
const APP_AST = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });

const manifest = loadManifest(JSON.parse(fs.readFileSync(new URL('public/assets2/manifest.json', ROOT), 'utf8')));
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('public/assets2/content.json', ROOT), 'utf8')));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets2/sprites.json', ROOT), 'utf8'));

function loadSprite(name) {
  const rec = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(rec, `missing sprite ${name} in public/assets2/sprites.json`);
  return parseSpriteRecord(Buffer.from(rec.payloadHex, 'hex'), name);
}

const SPR_GM_T = loadSprite('s/SPR_GM_T');
const SPR_M_SUB = loadSprite('s/SPR_M_SUB');

function extractFunctions(names) {
  const wanted = new Set(names);
  const found = new Map();
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name && wanted.has(node.id.name) && !found.has(node.id.name)) {
      found.set(node.id.name, APP_SRC.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  }
  walk(APP_AST);
  for (const name of names) {
    assert.ok(found.has(name), `missing function ${name} in src/app.js`);
  }
  return names.map((n) => found.get(n)).join('\n\n');
}

function makeImg(w, h, tag = '') {
  return { width: w, height: h, tag, px: new Uint8ClampedArray(w * h * 4) };
}

function buildCollectionArt() {
  const CMENU = [];
  CMENU[0] = makeImg(123, 127);
  CMENU[1] = makeImg(125, 119);
  CMENU[2] = makeImg(19, 19);
  CMENU[3] = makeImg(21, 21);
  CMENU[4] = makeImg(6, 7);
  CMENU[6] = makeImg(18, 5);
  CMENU[7] = makeImg(5, 9);
  CMENU[8] = makeImg(5, 9);
  CMENU[9] = makeImg(17, 7);
  CMENU[10] = makeImg(17, 7);
  CMENU[11] = makeImg(9, 12, 'CMENU_11');
  CMENU[12] = makeImg(18, 12, 'CMENU_12_CLOSED');
  CMENU[13] = makeImg(18, 12, 'CMENU_13_OPEN');
  CMENU[14] = makeImg(12, 14);
  CMENU[15] = makeImg(13, 17);
  CMENU[16] = makeImg(9, 14);
  CMENU[17] = makeImg(9, 14);
  CMENU[18] = makeImg(14, 13);
  CMENU[19] = makeImg(16, 15);
  CMENU[20] = makeImg(9, 14);
  CMENU[21] = makeImg(8, 13);
  CMENU[22] = makeImg(8, 13);
  CMENU[23] = makeImg(5, 7);
  CMENU[24] = makeImg(5, 7);

  const GMEM = [];
  GMEM[0] = makeImg(5, 5);
  for (let i = 1; i <= 12; i += 1) GMEM[i] = makeImg(15, 13);
  GMEM[13] = makeImg(29, 5);
  GMEM[14] = makeImg(22, 5);
  GMEM[15] = makeImg(14, 5);
  GMEM[16] = makeImg(25, 5);
  GMEM[17] = makeImg(13, 5);
  GMEM[18] = makeImg(9, 11);
  GMEM[19] = makeImg(9, 11);

  return {
    banks: { CMENU, GMEM, I: [makeImg(16, 16)] },
    sprites: { GM_T: SPR_GM_T, M_SUB: SPR_M_SUB },
    spriteImages: {
      GM_T: Array.from({ length: 64 }, () => makeImg(64, 32)),
      M_SUB: Array.from({ length: 64 }, () => makeImg(64, 20)),
    },
    font: {
      font: {},
      layout: (text) => ({ pages: [{ lines: [{ items: [{ char: String(text ?? '') }] }] }] }),
      drawPage: () => {},
    },
    makeTemp: (w, h) => {
      const ctx = makeRecordingCtx(w, h);
      return { width: w, height: h, ctx, getContext: () => ctx };
    },
  };
}

function makeRecordingCtx(w = 240, h = 400) {
  const ops = [];
  const ctx = {
    canvas: { width: w, height: h },
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    ops,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect(x, y, rw, rh) {
      ops.push({ type: 'fillRect', x, y, w: rw, h: rh, fillStyle: String(ctx.fillStyle), alpha: ctx.globalAlpha });
    },
    strokeRect() {},
    drawImage(img, x, y) {
      ops.push({ type: 'drawImage', tag: img?.tag ?? '', w: img?.width ?? 0, h: img?.height ?? 0, x, y });
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    roundRect() {},
    closePath() {},
    fill() {},
    stroke() {},
    putImageData() {},
    getImageData: (_x, _y, gw = w, gh = h) => ({ width: gw, height: gh, data: new Uint8ClampedArray(gw * gh * 4) }),
  };
  return ctx;
}

function openKeyword9Detail(hub, kw9) {
  assert.equal(hub.mount(), true);
  // Collection main rows: 0=endings, 1=chars, 2=keywords -> open keywords.
  hub.handleKey('down');
  hub.handleKey('down');
  hub.handleKey('OK');
  // Switch to keyword9's category if needed, then step to keyword9 and open detail.
  const catIds = content.keywords.filter((k) => k.category === kw9.category).map((k) => k.id);
  const idxInCat = catIds.indexOf(9);
  assert.ok(idxInCat >= 0, 'keyword 9 present in its category');
  if (kw9.category !== 0) {
    hub.handleKey('up'); // tab strip
    for (let c = 0; c < kw9.category; c += 1) hub.handleKey('right');
    hub.handleKey('OK');
  }
  for (let i = 0; i < idxInCat; i += 1) hub.handleKey('right');
  assert.equal(hub.handleKey('OK'), 'detail:open');
}

test('S12-03 Collection keyword9 illustration waits for cached loadImage Promise before setting shown flag or drawing wash (KeywordDscMenu_KeyPressed @0x5af10 & KeywordDscMenu_Render @0x5980c)', async () => {
  const kw9 = content.keywordById.get(9);
  assert.ok(kw9, 'shipped keyword 9 exists');
  assert.equal(kw9.imgIdx, 1, 'keyword 9 uses ic/IMG_CU_01');
  const cu01Rec = manifest.recordByName.get('ic/IMG_CU_01');
  assert.ok(cu01Rec, 'manifest contains ic/IMG_CU_01');
  const cu01Meta = manifest.imageById.get(cu01Rec.imageIds[0]);
  assert.equal(cu01Meta.width, 113);
  assert.equal(cu01Meta.height, 113);

  let loadCalls = 0;
  const loadedPic = makeImg(cu01Meta.width, cu01Meta.height, 'IMG_CU_01');
  const loaderSandbox = {
    Map, Promise, String,
    rop2HubKwImages: new Map(),
    rop2: { pack2: { manifest } },
    renderer: {
      loadImage: (src, format) => {
        loadCalls += 1;
        assert.ok(src, `expected image src, got ${String(src)} (${String(format)})`);
        return Promise.resolve(loadedPic);
      },
    },
  };
  vm.createContext(loaderSandbox);
  vm.runInContext(extractFunctions(['rop2HubKwImage']), loaderSandbox);

  const game = createGameState();
  setSwitchKeyword(game, 9, 2); // acquired via SCR_M_00 F16/F18 op72[9, 2]
  const recCtx = makeRecordingCtx();
  const art = buildCollectionArt();
  const dataset = {};
  const latch = createRoP2KeyLatch();

  const hub = createRoP2CollectionHubAdapter({
    ctx: recCtx,
    publish(k, v) { dataset[k] = String(v); },
    content: () => content,
    assets: () => art,
    kwImage: (idx) => loaderSandbox.rop2HubKwImage(idx),
    globalFrame: () => 20,
    session: {
      saveGameState: () => game,
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
      collectionMainFrame: () => 20,
    },
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
  });

  openKeyword9Detail(hub, kw9);

  // Tap the illustration corner (10, 393) -> KeywordDscMenu_KeyPressed('0') @0x5af10.
  assert.equal(hub.handlePointer(10, 393), 'kw-img:open');
  hub.clearTouchLatch?.();
  assert.equal(loadCalls, 1, 'KeywordDscMenu_loadKeywordImg @0x593b8 loads ic/IMG_CU_01 once');

  // Synchronously BEFORE the Promise microtask settles: _isKeyImgShow must still be 0!
  recCtx.ops.length = 0;
  hub.paint();
  const preResolvePicDraws = recCtx.ops.filter((op) => op.type === 'drawImage' && op.tag === 'IMG_CU_01');
  const preResolveOpenHints = recCtx.ops.filter((op) => op.type === 'drawImage' && op.tag === 'CMENU_13_OPEN');
  assert.equal(preResolvePicDraws.length, 0);
  assert.equal(preResolveOpenHints.length, 0, 'synchronous pre-resolve paint must not show open-illustration hint without picture');
  assert.equal(hub.status().kwImg, null, '_isKeyImgShow stays unset while loadKeywordImg is in flight (@0x5afec)');
  assert.equal(hub.status().artPending, true, 'artPending reports in-flight illustration load');
  // The closing CLR arrives while GM_LoadImage is still in flight. Native
  // queues it on the GL thread; it runs only after 0x5aff4 sets show=1.
  assert.equal(hub.handleKey('CLR'), 'kw-img:queued', 'the closing CLR waits behind the load');
  assert.equal(hub.status().view, 'detail', 'the queued CLR has not been applied yet');
  assert.equal(hub.status().kwImg, null);

  // Let the already-resolved loadImage Promise microtasks settle -> 0x5aff0-0x5aff4 sets _isKeyImgShow = 1,
  // then the GL FIFO delivers the queued CLR through the shown-image arm @0x5af48: show=0 + leave detail.
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(hub.status().artPending, false);
  assert.equal(hub.status().kwImg, null, 'the queued CLR closed the illustration after it was shown (@0x5af48/0x5af54)');
  assert.equal(hub.status().view, 'detail', 'the shown-image arm releases only the image, not the detail');

  // Re-open the cached illustration for the first-shown-frame paint checks.
  assert.equal(hub.handleKey('0'), 'kw-img:open');
  assert.equal(loadCalls, 1, 'cached ic/IMG_CU_01 is not reloaded');

  // First shown frame: P80 wash + centered 113x113 picture at (64, 144) + four #262e21 border strips + CMENU[13].
  recCtx.ops.length = 0;
  hub.paint();
  const firstShownPics = recCtx.ops.filter((op) => op.type === 'drawImage' && op.tag === 'IMG_CU_01');
  assert.equal(firstShownPics.length, 1, 'very first shown frame draws ic/IMG_CU_01');
  assert.equal(firstShownPics[0].x, 64, 'centered X = 120 - (113 >> 1) = 64 (@0x59a74)');
  assert.equal(firstShownPics[0].y, 144, 'centered Y = 200 - (113 >> 1) = 144 (@0x59a74)');
  const borders = recCtx.ops.filter(
    (op) => op.type === 'fillRect' && ((op.w === 119 && op.h === 3) || (op.w === 3 && op.h === 119)),
  );
  assert.deepEqual(
    borders.map(({ x, y, w, h }) => [x, y, w, h]),
    [
      [61, 141, 119, 3],
      [61, 141, 3, 119],
      [177, 141, 3, 119],
      [61, 257, 119, 3],
    ],
    'four 119x3 / 3x119 #262e21 frame strips drawn with the picture (@0x59a78-0x59af4)',
  );
  assert.equal(
    recCtx.ops.some((op) => op.type === 'drawImage' && op.tag === 'CMENU_13_OPEN'),
    true,
    'open hint CMENU[13] appears with the picture',
  );

  // Subsequent close + re-open uses the populated rop2HubKwImages cache synchronously with zero extra loads.
  assert.equal(hub.handleKey('CLR'), 'kw-img:close');
  assert.equal(hub.handleKey('0'), 'kw-img:open');
  assert.equal(loadCalls, 1, 'cached ic/IMG_CU_01 is not reloaded');
  assert.equal(hub.status().kwImg, 1, 'cached re-open sets kwImg synchronously');
});

test('S12-03 Host frame owner holds previous complete Collection frame while illustration load is pending', async () => {
  const kw9 = content.keywordById.get(9);
  const cu01Rec = manifest.recordByName.get('ic/IMG_CU_01');
  const cu01Meta = manifest.imageById.get(cu01Rec.imageIds[0]);

  let resolveLoad = null;
  let loadCalls = 0;
  const dataset = {};
  const latch = createRoP2KeyLatch();
  const recCtx = makeRecordingCtx();
  const art = buildCollectionArt();
  const game = createGameState();
  setSwitchKeyword(game, 9, 2);

  let frameCounter = 30;
  const session = {
    mapId: 0,
    rop2RoomId: 0,
    wait: null,
    funcQueue: [],
    effects: [],
    game,
    get gameFrameCount() { return frameCounter; },
    snapshot: () => ({ mapId: 0, wait: null, queue: [], inventory: [], error: null }),
    stepMainFrame: () => { frameCounter += 1; },
    saveGameState: () => game,
    saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
    collectionMainFrame: () => frameCounter,
  };

  const sandbox = {
    Map, Set, Array, String, Number, Boolean, JSON, Math, Date, Promise, Error, Uint8Array,
    gate: { isCurrent: () => true },
    token: 1,
    rop2HubKwImages: new Map(),
    rop2GameStarted: false,
    rop2KeyLatch: latch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2OptOverlay: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2SessionTickedThisSlice: false,
    ROP2_DRAW_BACK: { ...ROP2_DRAW_BACK },
    rop2DrawBackStep,
    getRoP2FrameSliceMs: () => 50,
    rop2VmFn: (fnName) => session[fnName] ?? (() => {}),
    rop2EventTouchFrameHead: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => {},
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    paintRoP2Overlays: () => {},
    rop2Hud: { eventZones: {}, eventZonesOf: () => ({}) },
    document: { getElementById: () => null },
    canvas: { width: 240, height: 400, dataset },
    renderer: {
      ctx: recCtx,
      loadImage: () => {
        loadCalls += 1;
        return new Promise((res) => { resolveLoad = res; });
      },
    },
    rop2Host: {
      audio: { noteGesture() {}, handle() {} },
      title: {
        status: () => ({ mounted: true, phase: 'menu' }),
        tick() {},
        paint() {},
        paintMenuFrameBack() {},
        handlePointer: () => 'none',
      },
      select: { tick() {}, paint() {}, invalidate() {} },
      acquisition: { tick() {}, paint() {} },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
    },
    rop2: {
      session,
      content,
      pack2: { manifest },
      dialogueInputBlocked: () => false,
    },
  };
  vm.createContext(sandbox);
  const hostFnNames = [
    'rop2HubKwImage',
    'rop2PreGameTouchFrameHead',
    'rop2CollectionTouchRenderTail',
    'rop2PaintFrame',
    'rop2GameSlice',
    'routeRoP2LogicalTap',
  ].filter((name) => APP_SRC.includes(`function ${name}`));
  vm.runInContext(extractFunctions(hostFnNames), sandbox);

  let hubPaints = 0;
  const rawHub = createRoP2CollectionHubAdapter({
    ctx: recCtx,
    publish(k, v) { dataset[k] = String(v); },
    content: () => content,
    assets: () => art,
    kwImage: (idx) => sandbox.rop2HubKwImage(idx),
    globalFrame: () => frameCounter,
    session,
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
  });
  sandbox.rop2CollectionHub = {
    ...rawHub,
    paint() {
      hubPaints += 1;
      return rawHub.paint();
    },
  };

  openKeyword9Detail(rawHub, kw9);

  // Store tap on illustration corner (10, 393), then step Owner Frame 1:
  // Frame 1 paints normal KeywordDsc detail first, then render-tail touch starts ic/IMG_CU_01 load.
  await sandbox.routeRoP2LogicalTap(10, 393);
  sandbox.rop2GameSlice(50);
  sandbox.rop2PaintFrame({ scheduled: true });
  assert.equal(hubPaints, 1, 'Frame 1 painted complete prior detail frame before starting load');
  assert.equal(loadCalls, 1);
  assert.equal(rawHub.status().artPending, true);
  assert.equal(rawHub.status().kwImg, null);

  // Owner Frame 2 arrives while loadImage is still pending: the previous
  // complete frame stands, and the press is stored in the MainFrame latch for
  // the first menu frame that can paint (native GL FIFO: delivered after the
  // synchronous KeywordDscMenu_loadKeywordImg @0x593b8 returns).
  await sandbox.routeRoP2LogicalTap(120, 200);
  assert.equal(dataset.rop2SoftkeyTap, '120,200:title:touch-pending');
  assert.deepEqual(latch.touch, { x: 120, y: 200 }, 'the tap waits in the latch, not dropped');
  sandbox.rop2GameSlice(50);
  sandbox.rop2PaintFrame({ scheduled: true });
  assert.equal(hubPaints, 1, 'no partial/wash-only Collection repaint while illustration load is pending');

  // Resolve loadImage -> next scheduled frame paints picture + border + wash
  // together, then its render tail delivers the stored tap to the shown image
  // (@0x5af28..0x5af58) and closes it.
  resolveLoad(makeImg(cu01Meta.width, cu01Meta.height, 'IMG_CU_01'));
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(rawHub.status().artPending, false);
  assert.equal(rawHub.status().kwImg, 1);

  recCtx.ops.length = 0;
  sandbox.rop2GameSlice(50);
  sandbox.rop2PaintFrame({ scheduled: true });
  assert.equal(hubPaints, 2);
  const shownPics = recCtx.ops.filter((op) => op.type === 'drawImage' && op.tag === 'IMG_CU_01');
  assert.equal(shownPics.length, 1, 'first shown owner frame draws ic/IMG_CU_01');
  assert.equal(shownPics[0].x, 64);
  assert.equal(shownPics[0].y, 144);
  assert.equal(latch.touch, null, 'the frame-tail consumed the stored tap');
  assert.equal(rawHub.status().kwImg, null, 'the stored tap closed the shown illustration');
  assert.equal(rawHub.status().view, 'detail', 'the shown-image arm keeps the detail open');
});

/** The production pack-2 keydown listener that owns the Collection hub. */
function collectionKeydownListenerCode() {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      const code = APP_SRC.slice(node.arguments[1].start, node.arguments[1].end);
      if (code.includes('rop2CollectionHub.handleKey')) found = code;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  APP_AST.body.forEach(walk);
  assert.ok(found, 'the pack-2 keydown listener with the Collection owner exists');
  return found;
}

test('S22-03 app.js keydown forwards the closing key while the illustration Promise is pending', () => {
  const calls = [];
  const dataset = {};
  const hub = {
    status: () => ({ mounted: true, artPending: true, kwImg: null }),
    handleKey: (key) => { calls.push(key); return 'kw-img:queued'; },
    handlePointer: () => 'none',
  };
  const scope = {
    rop2InputLive: () => true,
    gate: { isCurrent: () => true },
    token: 1,
    rop2Host: {
      audio: { noteGesture() {}, handle() {} },
      title: { handleKey: () => 'title:none' },
      acquisition: { handleKey: () => 'none' },
      select: { handleKey: () => 'none' },
      gameover: { handleKey: () => 'none' },
      credits: { handleKey: () => 'none' },
    },
    rop2MenuKeyConsumed: false,
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: false,
    rop2: { session: { snapshot: () => ({ error: null, wait: null, queue: [] }) } },
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2DeferInput: () => {},
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2Mini: null,
    ROP2_GF_DEFERRED_KEYS: new Set(),
    ROP2_KEY: {},
    rop2KeyLatch: createRoP2KeyLatch(),
    rop2GameFrameOwnsKeys: () => false,
    rop2GameFrameKeyPressed: () => false,
    rop2WorldQuikSave: () => 'none',
    rop2WorldInputOpenAtIdle: () => false,
    rop2IdleCursorReset: () => 'none',
    rop2OpenQuickMenu: () => 'none',
    rop2SituOn: () => false,
    rop2IdleSituEvent: async () => 'none',
    rop2MovieSkipArm: async () => 'none',
    rop2CollectionHub: hub,
    rop2OptOverlay: null,
    rop2Hud: { eventZonesOf: () => ({}) },
    rop2SetTouchPoint: () => false,
    rop2EventOwnsTouch: () => false,
    rop2RepaintAfterTap: async () => {},
    rop2Status: () => {},
    canvas: { width: 240, height: 400, dataset },
  };
  const listener = new Function('scope', `with (scope) { return (${collectionKeydownListenerCode()}); }`)(scope);
  let prevented = 0;
  listener({ key: '0', target: null, preventDefault: () => { prevented += 1; }, stopPropagation: () => {} });
  assert.deepEqual(calls, ['0'], 'the closing key reaches the Collection adapter during art loading');
  assert.equal(prevented, 1, 'the key is consumed by the pack-2 owner');
  assert.equal(dataset.rop2SoftkeyTap, 'key:null:kw-img:queued');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s12-r2-keyword-key-focus.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s12-r2-keyword-key-focus", async () => {
/**
 * Surface S12 Round 2 — S12-02 (reproduce-original):
 *   - KeywordMenu_Render @0x5a830: 0x5a84c-0x5a858 unconditionally clears
 *     nonzero _keyWordTab before KeywordMenu_drawBg @0x5a87c on every render.
 *   - MainFrame_KeyPressed @0x5b834: dispatches nBASE_KeyPressed @0x5b84c and
 *     returns @0x5b850 without calling Render.
 *
 * Therefore pressing UP on row 0 of KeywordMenu sets _keyWordTab = 1 in the
 * between-frame window, performs no immediate key-triggered paint, and the
 * next scheduled owner frame resets _keyWordTab = 0 before drawing — never
 * exposing kw-tab-cursor or the category-focused footer on screen.
 */


const ROOT = new URL('../', __TESTS_URL);
const APP_SRC = fs.readFileSync(new URL('src/packs/rop2/index.js', ROOT), 'utf8');
const APP_AST = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('public/assets2/content.json', ROOT), 'utf8')));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets2/sprites.json', ROOT), 'utf8'));

function loadSprite(name) {
  const rec = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(rec, `missing sprite ${name} in public/assets2/sprites.json`);
  return parseSpriteRecord(Buffer.from(rec.payloadHex, 'hex'), name);
}

const SPR_GM_T = loadSprite('s/SPR_GM_T');
const SPR_M_SUB = loadSprite('s/SPR_M_SUB');
const SPR_MAP_0 = loadSprite('s/SPR_MAP_0');

function extractFunctions(names) {
  const wanted = new Set(names);
  const found = new Map();
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id && wanted.has(node.id.name) && !found.has(node.id.name)) {
      found.set(node.id.name, APP_SRC.slice(node.start, node.end));
    }
    for (const key of Object.keys(node)) {
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) walk(item);
      } else if (child && typeof child.type === 'string') {
        walk(child);
      }
    }
  }
  walk(APP_AST);
  for (const name of names) {
    assert.ok(found.has(name), `missing function ${name} in src/app.js`);
  }
  return names.map((n) => found.get(n)).join('\n\n');
}

function extractMenuKeyListenerSource() {
  let listenerSrc = null;
  function walk(node) {
    if (!node || typeof node !== 'object' || listenerSrc) return;
    if (
      node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown'
    ) {
      const raw = APP_SRC.slice(node.arguments[1].start, node.arguments[1].end);
      if (raw.includes('rop2MenuTapQueue.push')) {
        listenerSrc = raw;
        return;
      }
    }
    for (const key of Object.keys(node)) {
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) walk(item);
      } else if (child && typeof child.type === 'string') {
        walk(child);
      }
    }
  }
  walk(APP_AST);
  assert.ok(listenerSrc, 'missing menu keydown listener in src/app.js');
  return listenerSrc;
}

function makeImg(w, h) {
  return { width: w, height: h, px: new Uint8ClampedArray(w * h * 4) };
}

function buildMenuArt() {
  const CMENU = [];
  CMENU[0] = makeImg(123, 127);
  CMENU[1] = makeImg(125, 119);
  CMENU[2] = makeImg(19, 19);
  CMENU[3] = makeImg(21, 21);
  CMENU[4] = makeImg(6, 7);
  CMENU[6] = makeImg(18, 5);
  CMENU[7] = makeImg(5, 9);
  CMENU[8] = makeImg(5, 9);
  CMENU[9] = makeImg(17, 7);
  CMENU[10] = makeImg(17, 7);
  CMENU[11] = makeImg(9, 12);
  CMENU[12] = makeImg(18, 12);
  CMENU[13] = makeImg(18, 12);
  CMENU[14] = makeImg(12, 14);
  CMENU[15] = makeImg(13, 17);
  CMENU[16] = makeImg(9, 14);
  CMENU[17] = makeImg(9, 14);
  CMENU[18] = makeImg(14, 13);
  CMENU[19] = makeImg(16, 15);
  CMENU[20] = makeImg(9, 14);
  CMENU[21] = makeImg(8, 13);
  CMENU[22] = makeImg(8, 13);
  CMENU[23] = makeImg(5, 7);
  CMENU[24] = makeImg(5, 7);

  const GMEM = [];
  GMEM[0] = makeImg(5, 5);
  for (let i = 1; i <= 12; i += 1) GMEM[i] = makeImg(15, 13);
  GMEM[13] = makeImg(29, 5);
  GMEM[14] = makeImg(22, 5);
  GMEM[15] = makeImg(14, 5);
  GMEM[16] = makeImg(25, 5);
  GMEM[17] = makeImg(13, 5);
  GMEM[18] = makeImg(9, 11);
  GMEM[19] = makeImg(9, 11);

  return {
    banks: { CMENU, GMEM, I: [makeImg(16, 16)] },
    sprites: { GM_T: SPR_GM_T, M_SUB: SPR_M_SUB, MAP_0: SPR_MAP_0 },
    spriteImages: {
      GM_T: Array.from({ length: 64 }, () => makeImg(64, 32)),
      M_SUB: Array.from({ length: 64 }, () => makeImg(64, 20)),
      MAP_0: Array.from({ length: 64 }, () => makeImg(120, 120)),
    },
    font: {
      font: {},
      layout: (text) => ({ pages: [{ lines: [{ items: [{ char: String(text ?? '') }] }] }] }),
      drawPage: () => {},
    },
    makeTemp: (w, h) => {
      const ctx = makeDummyCtx(w, h);
      return { width: w, height: h, ctx, getContext: () => ctx };
    },
  };
}

function makeDummyCtx(w = 240, h = 400) {
  return {
    canvas: { width: w, height: h },
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    roundRect() {},
    closePath() {},
    fill() {},
    stroke() {},
    putImageData() {},
    getImageData: (_x, _y, gw = w, gh = h) => ({ width: gw, height: gh, data: new Uint8ClampedArray(gw * gh * 4) }),
  };
}

function buildMenuKeyHarness() {
  const dataset = {};
  const latch = createRoP2KeyLatch();
  const dummyCtx = makeDummyCtx();
  const art = buildMenuArt();
  const capturedOps = [];
  const menuPaintedSnaps = [];

  // Shipped SCR_M_00 F25 op73 grants tutorial keywords 0..6 (category 3) at switch 2.
  const game = Object.assign(createGameState(), {
    collSwitch: 0,
    showHero: 0x0101,
    keywordAccess: [0, 0, 0, 2],
    useDataChar: 0,
    heroChar: 0,
  });
  for (const id of [0, 1, 2, 3, 4, 5, 6]) {
    setSwitchKeyword(game, id, 2);
  }

  let frameCounter = 10;
  const session = {
    mapId: 0,
    rop2RoomId: 0,
    wait: null,
    funcQueue: [],
    effects: [],
    game,
    get gameFrameCount() { return frameCounter; },
    snapshot: () => ({ mapId: 0, wait: null, queue: [], inventory: [], error: null }),
    tick: () => { frameCounter += 1; },
    stepMainFrame: () => { frameCounter += 1; },
    accruePlayTime: () => {},
    accrueChapterTime: () => {},
    getRoP2Options: () => [1, 1, 1, 4, 0, 1, 0, 0],
  };

  const menu = createRoP2NativeMenu({
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
    getSnapshot: () => session.snapshot(),
    getCharRoster: () => [0],
    getContent: () => content,
    getKeywordSwitch: (id) => getSwitchKeyword(game, id),
    isKeywordEnabled: (id) => keywordSwitchEnabled(getSwitchKeyword(game, id)),
    getKeywordAccess: () => [...game.keywordAccess],
  });

  let repaintChain = Promise.resolve();
  const enqueueRepaint = (fn) => {
    repaintChain = repaintChain.then(fn, fn);
    return repaintChain;
  };

  const rop2MenuTapQueue = [];
  let tapQueueDraining = false;
  let tapQueueIdle = Promise.resolve();
  function drainRoP2MenuTapQueue() {
    if (tapQueueDraining) return;
    tapQueueDraining = true;
    tapQueueIdle = (async () => {
      try {
        while (rop2MenuTapQueue.length > 0) {
          const step = rop2MenuTapQueue.shift();
          await step();
        }
      } finally {
        tapQueueDraining = false;
      }
    })();
  }

  const sandbox = {
    Set, Map, Array, String, Number, Boolean, JSON, Math, Date, Promise, Error, Uint8Array,
    INSPECT: false,
    gate: { isCurrent: () => true },
    token: 1,
    rop2InputLive: () => true,
    rop2SoftkeyStarted: true,
    rop2MenuKeyConsumed: false,
    rop2BrowserKeyIntent,
    rop2MenuTapQueue,
    drainRoP2MenuTapQueue,
    canvas: {
      width: 240,
      height: 400,
      dataset: new Proxy(dataset, {
        set(target, prop, value) {
          target[prop] = String(value);
          if (prop === 'rop2MenuPaint' && value) {
            menuPaintedSnaps.push(JSON.parse(String(value)));
          }
          return true;
        },
      }),
    },
    document: { getElementById: () => null },
    renderer: { ctx: dummyCtx },
    rop2GameStarted: true,
    rop2KeyLatch: latch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Menu: menu,
    rop2MenuOpt: null,
    rop2MenuSaveRunner: null,
    rop2MenuLastResolvedCell: null,
    rop2MenuAnimPending: false,
    rop2MenuTouchBusy: false,
    rop2MenuOpenLast: false,
    rop2MenuClosedRepaintPending: false,
    rop2FirstDrawPending: false,
    rop2PrevWait: null,
    rop2SessionTickedThisSlice: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2Mini: null,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldOkDue: false,
    rop2OptOverlay: null,
    rop2Qm: { open: false },
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2CollectionHub: { status: () => ({ mounted: false, artPending: false }), tick() {} },
    rop2Session: session,
    rop2Hud: { eventZones: {}, eventZonesOf: () => ({}) },
    ROP2_DRAW_BACK: { ...ROP2_DRAW_BACK },
    ROP2_MENU_BOTTOM,
    ROP2_MENU_GEOMETRY,
    rop2DrawBackStep,
    describeRoP2MenuDraw: (...args) => {
      const ops = describeRoP2MenuDraw(...args);
      capturedOps.push(ops);
      return ops;
    },
    validateRoP2MenuAssets,
    paintRoP2Menu,
    roP2MenuBandAudit,
    roP2MenuText,
    roP2ProfilePortraitAction,
    resolveRoP2MenuAction,
    getSwitchKeyword,
    getSwitchChar,
    keywordSwitchEnabled,
    markKeywordReadOpen,
    markProfileReadOpen,
    initUseData,
    createRoP2Options,
    synchOptions,
    ifChangeThenSave,
    persistRoP2Profile: () => {},
    ensureRoP2MenuArt: async () => art,
    ensureRoP2KeywordImage: async () => null,
    getRoP2FrameSliceMs: () => 50,
    installRoP2DefaultFrameRate: () => {},
    rop2VmFn: (fnName) => session[fnName] ?? (() => {}),
    rop2EventTouchFrameHead: () => {},
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2QuickMenuArtBlocked: () => false,
    rop2WorldNavStale: () => false,
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2PollRoomTimerAfterInput: () => false,
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => {},
    rop2PublishWaitState: () => {},
    publishRoP2BandAudit: () => {},
    syncRoP2DialoguePaging: () => {},
    drainRoP2Audio: () => {},
    rop2MenuOptValues: () => [1, 1, 1, 4, 0, 1, 0, 0],
    rop2KeywordAccessBytes: () => [...game.keywordAccess],
    rop2ProfileSwitchOf: () => 0,
    rop2EventOwnsTouch: () => false,
    rop2QuickMenuTap: () => false,
    rop2QmPublish: () => {},
    paintRoP2Overlays: () => {},
    rop2RepaintAfterTap: () => enqueueRepaint(() => sandbox.rop2RepaintNow({ scheduled: false })),
    rop2RepaintScheduled: () => enqueueRepaint(() => sandbox.rop2RepaintNow({ scheduled: true })),
    rop2Host: {
      audio: { noteGesture() {}, handle() {} },
      title: { status: () => ({ mounted: false, phase: 'menu' }), tick() {}, paint() {}, paintMenuFrameBack() {} },
      select: { tick() {}, paint() {}, invalidate() {} },
      acquisition: { tick() {}, paint() {} },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      saves: { markMustRead() {}, reloadTitleRun() {} },
    },
    rop2: {
      session,
      content,
      pack2: { manifest: {}, scenario: { byScene: new Map([[0, { header: { b7: 5, scene: 0 } }]]) } },
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
      tickGameFrameSitu: () => false,
      advanceRoomTick: () => false,
      primeFrameArt: () => {},
      noteDialogueArt: () => {},
      takeRoomCursorOkDone: () => false,
      roomCursorOkBusy: () => false,
      renderRoom: async () => ({
        mapId: 0, spritesDrawn: 0, partsDrawn: 0, bgW: 240, bgH: 400,
        mapDeleted: false, mapFade: 0, camFx: null, fx: null, cellsAdvanced: 0,
      }),
      routeGameMenuCharRoster: () => [0],
      notebookModel: () => null,
    },
  };

  const fnNames = [
    'rop2MiniMapExtras',
    'syncRoP2MenuChrome',
    'rop2MenuScheduledStep',
    'rop2SyncMenuOptLeaf',
    'applyRoP2MenuItemEffects',
    'writeRoP2MenuBag',
    'executeRoP2MenuIntent',
    'renderRoP2MenuFrame',
    'rop2MenuRenderTailTouch',
    'rop2MenuTouchFrame',
    'rop2PreGameTouchFrameHead',
    'rop2CollectionTouchRenderTail',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2RepaintNow',
    'rop2GameSlice',
  ].filter((name) => APP_SRC.includes(`function ${name}`));
  vm.createContext(sandbox);
  vm.runInContext(extractFunctions(fnNames), sandbox);
  const keyListener = vm.runInContext(`(${extractMenuKeyListenerSource()})`, sandbox);

  async function pressKey(key) {
    keyListener({ key, preventDefault() {} });
    await tapQueueIdle;
    await repaintChain;
  }

  async function stepOwnerFrame(dtMs = 50) {
    sandbox.rop2GameSlice(dtMs);
    await repaintChain;
  }

  return {
    sandbox,
    dataset,
    menu,
    capturedOps,
    menuPaintedSnaps,
    pressKey,
    stepOwnerFrame,
  };
}

test('S12-02 UP on first KeywordMenu row never triggers a key-only paint exposing kw-tab-cursor (MainFrame_KeyPressed @0x5b834 & KeywordMenu_Render @0x5a830)', () => withStrictOriginalRoP2(async () => {
  const h = buildMenuKeyHarness();
  h.menu.syncExternal({ inGame: true, kwAccess: [0, 0, 0, 2] });
  h.menu.open(2);

  // Move to accessible tutorial category 3 via between-frame UP + LEFT, then scheduled frame.
  await h.pressKey('ArrowUp');
  await h.pressKey('ArrowLeft');
  assert.equal(h.menu.snapshot().cat, 3);
  await h.stepOwnerFrame();
  assert.equal(h.menu.snapshot().kwTab, 0);
  assert.equal(h.menu.snapshot().sel, 0);

  h.capturedOps.length = 0;
  h.menuPaintedSnaps.length = 0;

  // Press UP on row 0 of tutorial category 3: KeywordMenu_KeyPressed @0x5ae34 sets _keyWordTab = 1,
  // while MainFrame_KeyPressed @0x5b834 performs no render.
  await h.pressKey('ArrowUp');
  assert.equal(h.dataset.rop2SoftkeyTap, 'key:up:move');
  assert.equal(h.menu.snapshot().kwTab, 1, 'UP sets internal _keyWordTab = 1 before the next owner frame');
  assert.equal(h.capturedOps.length, 0, 'MainFrame_KeyPressed @0x5b834 must not trigger an immediate menu render');
  assert.equal(h.menuPaintedSnaps.length, 0, 'no unscheduled rop2MenuPaint emitted on keydown');

  // Next scheduled menu frame: KeywordMenu_Render @0x5a84c-0x5a858 resets _keyWordTab = 0 before KeywordMenu_drawBg @0x5a87c.
  await h.stepOwnerFrame();
  assert.equal(h.capturedOps.length, 1, 'next scheduled menu frame renders once');
  const ops = h.capturedOps[0];
  assert.equal(h.menuPaintedSnaps[0].meta.kwTab, 0, 'rendered KeywordMenu frame has kwTab === 0');
  assert.equal(
    ops.draws.some((d) => d.kind === 'kw-tab-cursor'),
    false,
    'KeywordMenu_drawBg @0x5a87c never draws kw-tab-cursor after UP',
  );
  // Selected keyword 6 subject stands in the footer instead of the category-focused caption.
  const kw6Subject = content.keywords.find((k) => k.id === 6)?.subject;
  assert.ok(kw6Subject, 'shipped tutorial keyword 6 has a subject');
  assert.equal(
    ops.draws.some((d) => d.kind === 'num-title' && d.text === kw6Subject),
    true,
    'ordinary selected-keyword footer stands instead of category-focus footer',
  );
}));

test('S12-02 beginRender unconditionally clears _keyWordTab even on unscheduled render calls (KeywordMenu_Render @0x5a84c-0x5a858)', () => withStrictOriginalRoP2(async () => {
  const h = buildMenuKeyHarness();
  h.menu.syncExternal({ inGame: true, kwAccess: [0, 0, 0, 2] });
  h.menu.open(2);
  h.menu.key('up');
  h.menu.key('left');
  h.menu.key('OK');
  assert.equal(h.menu.snapshot().cat, 3);

  h.menu.key('up');
  assert.equal(h.menu.snapshot().kwTab, 1);

  h.capturedOps.length = 0;
  await h.sandbox.renderRoP2MenuFrame({ scheduled: false });
  assert.equal(h.menu.snapshot().kwTab, 0, 'KeywordMenu_Render @0x5a84c-0x5a858 clears kwTab unconditionally');
  assert.equal(h.capturedOps.length, 1);
  assert.equal(
    h.capturedOps[0].draws.some((d) => d.kind === 'kw-tab-cursor'),
    false,
    'even an unscheduled renderRoP2MenuFrame never draws kw-tab-cursor',
  );
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s12-r2-touch-render-phase.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s12-r2-touch-render-phase", async () => {
/** S12-01 (round 2) — Notebook and Collection owners consume stored touch at
 *  their exact native Render phase rather than at the host frame head.
 *
 *  Native ARM32 (libroomofprey2.arm32):
 *   - EndMenu_Render @0x73944: calls EndMenu_drawBg @0x73a44 with the prior
 *     cursor before testing MainFrame_isTouchState @0x73a4c and calling
 *     EndMenu_checkTouchPoint @0x73a68 (clearing via MainFrame_initTouchPoint
 *     @0x5be94 at @0x73454). A tap on cell 1 therefore paints cursor 0 on the
 *     tap-consumption frame and cursor 1 on the next frame.
 *   - KeywordMenu_Render @0x5a830: clears nonzero _keyWordTab at 0x5a84c-0x5a858
 *     before KeywordMenu_drawBg @0x5a87c, and only then tests/consumes touch at
 *     0x5a894-0x5a8b0 (KeywordMenu_checkTouchPoint @0x5a580). After UP on the
 *     first row sets _keyWordTab=1, a selected-cell tap parked before the next
 *     frame sees _keyWordTab=0 and opens KeywordDscMenu @0x59410.
 *   - MiniMap_Render @0x495a8: draws backdrop/header/pill/frame/title/floors and
 *     GameMenu_drawCancel @0x497ec before testing touch @0x497f0 -> @0x498e0
 *     (MiniMap_checkTouchPoint @0x47704). Returning to @0x497fc-0x49810 checks
 *     _cSprMiniMap[0] != 0 (zeroed on cancel/tab-away by MiniMap_FreeRes @0x46f18
 *     -> SP_releaseSpResS @0x72424 -> Gbm_ReleaseImage @0x4a3cc -> UM_knlFree
 *     @0x75f84) before drawing the room highlight @0x49894 and MAP sprite @0x498d8.
 */


const ROOT = new URL('../', __TESTS_URL);
const appSrc = fs.readFileSync(new URL('src/packs/rop2/index.js', ROOT), 'utf8');
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('public/assets2/content.json', ROOT), 'utf8')));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets2/sprites.json', ROOT), 'utf8'));

function loadSprite(name) {
  const rec = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(rec, `missing sprite ${name} in public/assets2/sprites.json`);
  return parseSpriteRecord(Buffer.from(rec.payloadHex, 'hex'), name);
}

const SPR_GM_T = loadSprite('s/SPR_GM_T');
const SPR_M_SUB = loadSprite('s/SPR_M_SUB');
const SPR_MAP_0 = loadSprite('s/SPR_MAP_0');

function extractFunctions(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name && wanted.has(node.id.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(ast);
  return names.map((n) => found.get(n)).filter(Boolean);
}

function makeImg(w, h) {
  return { width: w, height: h, px: new Uint8ClampedArray(w * h * 4) };
}

function buildMenuArt() {
  const CMENU = [];
  CMENU[0] = makeImg(123, 127);
  CMENU[1] = makeImg(125, 119);
  CMENU[2] = makeImg(19, 19);
  CMENU[3] = makeImg(21, 21);
  CMENU[4] = makeImg(6, 7);
  CMENU[6] = makeImg(18, 5);
  CMENU[7] = makeImg(5, 9);
  CMENU[8] = makeImg(5, 9);
  CMENU[9] = makeImg(17, 7);
  CMENU[10] = makeImg(17, 7);
  CMENU[11] = makeImg(9, 12);
  CMENU[12] = makeImg(18, 12);
  CMENU[13] = makeImg(18, 12);
  CMENU[14] = makeImg(12, 14);
  CMENU[15] = makeImg(13, 17);
  CMENU[16] = makeImg(9, 14);
  CMENU[17] = makeImg(9, 14);
  CMENU[18] = makeImg(14, 13);
  CMENU[19] = makeImg(16, 15);
  CMENU[20] = makeImg(9, 14);
  CMENU[21] = makeImg(8, 13);
  CMENU[22] = makeImg(8, 13);
  CMENU[23] = makeImg(5, 7);
  CMENU[24] = makeImg(5, 7);

  const GMEM = [];
  GMEM[0] = makeImg(5, 5);
  for (let i = 1; i <= 12; i += 1) GMEM[i] = makeImg(15, 13);
  GMEM[13] = makeImg(29, 5);
  GMEM[14] = makeImg(22, 5);
  GMEM[15] = makeImg(14, 5);
  GMEM[16] = makeImg(25, 5);
  GMEM[17] = makeImg(13, 5);
  GMEM[18] = makeImg(9, 11);
  GMEM[19] = makeImg(9, 11);

  return {
    banks: { CMENU, GMEM, I: [makeImg(16, 16)] },
    sprites: { GM_T: SPR_GM_T, M_SUB: SPR_M_SUB, MAP_0: SPR_MAP_0 },
    spriteImages: {
      GM_T: Array.from({ length: 64 }, () => makeImg(64, 32)),
      M_SUB: Array.from({ length: 64 }, () => makeImg(64, 20)),
      MAP_0: Array.from({ length: 64 }, () => makeImg(120, 120)),
    },
    font: {
      font: {},
      layout: (text) => ({ pages: [{ lines: [{ items: [{ char: String(text ?? '') }] }] }] }),
      drawPage: () => {},
    },
    makeTemp: (w, h) => {
      const ctx = makeDummyCtx(w, h);
      return { width: w, height: h, ctx, getContext: () => ctx };
    },
  };
}

function makeDummyCtx(w = 240, h = 400) {
  return {
    canvas: { width: w, height: h },
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    roundRect() {},
    closePath() {},
    fill() {},
    stroke() {},
    putImageData() {},
    getImageData: (_x, _y, gw = w, gh = h) => ({ width: gw, height: gh, data: new Uint8ClampedArray(gw * gh * 4) }),
  };
}

function buildHostHarness({ gameStarted = false, kwAccess = [0, 0, 0, 2], grantedKeywords = [] } = {}) {
  const dataset = {};
  const latch = createRoP2KeyLatch();
  const dummyCtx = makeDummyCtx();
  const art = buildMenuArt();
  const timeline = [];
  const collectionPaintedCursors = [];
  const menuPaintedSnaps = [];

  const game = Object.assign(createGameState(), {
    collSwitch: 0,
    showHero: 0x0101,
    keywordBytes: new Array(64).fill(0),
    charBytes: new Array(16).fill(0),
    listUpCharBytes: new Array(16).fill(0),
    profileBytes: new Array(32).fill(0),
    keywordAccess: [...kwAccess],
    useDataChar: 0,
    heroChar: 0,
  });
  for (const id of grantedKeywords) {
    setSwitchKeyword(game, id, 2);
  }

  let frameCounter = 10;
  const session = {
    mapId: 0,
    rop2RoomId: 0,
    wait: null,
    funcQueue: [],
    effects: [],
    game,
    get gameFrameCount() { return frameCounter; },
    snapshot: () => ({ mapId: 0, wait: null, queue: [], inventory: [], error: null }),
    tick: () => { frameCounter += 1; },
    stepMainFrame: () => { frameCounter += 1; },
    accruePlayTime: () => {},
    accrueChapterTime: () => {},
    getRoP2Options: () => [1, 1, 1, 4, 0, 1, 0, 0],
    saveGameState: () => game,
    saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
    collectionMainFrame: () => frameCounter,
  };

  const hostCtx = {
    ctx: dummyCtx,
    publish(k, v) {
      dataset[k] = String(v);
    },
    gameTickMs: 50,
    gameplayCadence: () => 50,
    content: () => content,
    assets: () => art,
    kwImage: () => null,
    globalFrame: () => frameCounter,
    session,
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
  };
  const rawCollectionHub = createRoP2CollectionHubAdapter(hostCtx);
  const collectionHub = {
    ...rawCollectionHub,
    paint() {
      const composed = rawCollectionHub.paint();
      assert.ok(composed, `collectionHub.paint failed: ${dataset.rop2CollectionError ?? 'unknown'}`);
      const cur = Array.isArray(composed?.icons) ? composed.icons.find((ic) => ic.kind === 'kw-cursor') : null;
      collectionPaintedCursors.push(Number.isInteger(cur?.cell) ? cur.cell : -1);
      return composed;
    },
  };

  const menu = createRoP2NativeMenu({
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
    getSnapshot: () => session.snapshot(),
    getCharRoster: () => [0],
    getContent: () => content,
    getKeywordSwitch: (id) => getSwitchKeyword(game, id),
    isKeywordEnabled: (id) => keywordSwitchEnabled(getSwitchKeyword(game, id)),
    getKeywordAccess: () => [...game.keywordAccess],
  });
  const origMenuTouch = menu.touch.bind(menu);
  menu.touch = (x, y) => {
    timeline.push(`touch:${x},${y}`);
    return origMenuTouch(x, y);
  };

  let repaintChain = Promise.resolve();
  const enqueueRepaint = (fn) => {
    repaintChain = repaintChain.then(fn, fn);
    return repaintChain;
  };

  let started = gameStarted;
  const sandbox = {
    Set, Map, Array, String, Number, Boolean, JSON, Math, Date, Promise, Error, Uint8Array,
    INSPECT: false,
    gate: { isCurrent: () => true },
    token: 1,
    canvas: {
      width: 240,
      height: 400,
      dataset: new Proxy(dataset, {
        set(target, prop, value) {
          target[prop] = String(value);
          if (prop === 'rop2MenuPaint' && value) {
            menuPaintedSnaps.push(JSON.parse(String(value)));
          }
          return true;
        },
      }),
    },
    document: { getElementById: () => null },
    renderer: { ctx: dummyCtx },
    get rop2GameStarted() { return started; },
    set rop2GameStarted(v) { started = v; },
    rop2KeyLatch: latch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Menu: menu,
    rop2MenuOpt: null,
    rop2MenuSaveRunner: null,
    rop2MenuLastResolvedCell: null,
    rop2MenuAnimPending: false,
    rop2MenuTouchBusy: false,
    rop2MenuOpenLast: false,
    rop2MenuClosedRepaintPending: false,
    rop2FirstDrawPending: false,
    rop2PrevWait: null,
    rop2SessionTickedThisSlice: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2Mini: null,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldOkDue: false,
    rop2OptOverlay: null,
    rop2Qm: { open: false },
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2CollectionHub: collectionHub,
    rop2Session: session,
    rop2Hud: { eventZones: {}, eventZonesOf: () => ({}) },
    ROP2_DRAW_BACK: { ...ROP2_DRAW_BACK },
    ROP2_MENU_BOTTOM,
    ROP2_MENU_GEOMETRY,
    rop2DrawBackStep,
    describeRoP2MenuDraw,
    validateRoP2MenuAssets,
    paintRoP2Menu: (ctxArg, opsArg, assetsArg) => {
      for (const d of opsArg.draws) {
        if (d.kind === 'cancel-band' || d.kind === 'cancel-label' || d.kind === 'rect' || d.kind === 'sprite-anchor') {
          timeline.push(`draw:${d.kind}`);
        }
      }
      return paintRoP2Menu(ctxArg, opsArg, assetsArg);
    },
    roP2MenuBandAudit,
    roP2MenuText,
    roP2ProfilePortraitAction,
    resolveRoP2MenuAction,
    getSwitchKeyword,
    getSwitchChar,
    keywordSwitchEnabled,
    markKeywordReadOpen,
    markProfileReadOpen,
    initUseData,
    createRoP2Options,
    synchOptions,
    ifChangeThenSave,
    persistRoP2Profile: () => {},
    ensureRoP2MenuArt: async () => art,
    ensureRoP2KeywordImage: async () => null,
    getRoP2FrameSliceMs: () => 50,
    installRoP2DefaultFrameRate: () => {},
    rop2VmFn: (fnName) => session[fnName] ?? (() => {}),
    rop2EventTouchFrameHead: () => {},
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2QuickMenuArtBlocked: () => false,
    rop2WorldNavStale: () => false,
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2PollRoomTimerAfterInput: () => false,
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => {},
    rop2PublishWaitState: () => {},
    publishRoP2BandAudit: () => {},
    syncRoP2DialoguePaging: () => {},
    drainRoP2Audio: () => {},
    rop2MenuOptValues: () => [1, 1, 1, 4, 0, 1, 0, 0],
    rop2KeywordAccessBytes: () => [...game.keywordAccess],
    rop2ProfileSwitchOf: () => 0,
    rop2EventOwnsTouch: () => false,
    rop2QuickMenuTap: () => false,
    rop2QmPublish: () => {},
    paintRoP2Overlays: () => {},
    rop2RepaintAfterTap: () => enqueueRepaint(() => sandbox.rop2RepaintNow({ scheduled: false })),
    rop2RepaintScheduled: () => enqueueRepaint(() => sandbox.rop2RepaintNow({ scheduled: true })),
    rop2Host: {
      audio: { noteGesture() {}, handle() {} },
      title: {
        status: () => ({ mounted: true, phase: 'menu' }),
        tick() {},
        paint() {},
        paintMenuFrameBack() {},
        handlePointer: () => 'none',
      },
      select: { tick() {}, paint() {}, invalidate() {} },
      acquisition: { tick() {}, paint() {} },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      saves: { markMustRead() {}, reloadTitleRun() {} },
    },
    rop2: {
      session,
      content,
      pack2: {
        manifest: {},
        scenario: {
          byScene: new Map([[0, { header: { b7: 5, scene: 0 } }]]),
        },
      },
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
      tickGameFrameSitu: () => false,
      advanceRoomTick: () => false,
      primeFrameArt: () => {},
      noteDialogueArt: () => {},
      takeRoomCursorOkDone: () => false,
      roomCursorOkBusy: () => false,
      renderRoom: async () => ({
        mapId: 0, spritesDrawn: 0, partsDrawn: 0, bgW: 240, bgH: 400,
        mapDeleted: false, mapFade: 0, camFx: null, fx: null, cellsAdvanced: 0,
      }),
      routeGameMenuCharRoster: () => [0],
      notebookModel: () => null,
    },
  };

  const fnNames = [
    'rop2MiniMapExtras',
    'syncRoP2MenuChrome',
    'rop2MenuScheduledStep',
    'applyRoP2MenuItemEffects',
    'executeRoP2MenuIntent',
    'renderRoP2MenuFrame',
    'rop2RepaintNow',
    'rop2MenuRenderTailTouch',
    'rop2MenuTouchFrame',
    'rop2PreGameTouchFrameHead',
    'rop2CollectionTouchRenderTail',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2GameSlice',
    'routeRoP2LogicalTap',
  ];
  const extracted = extractFunctions(appSrc, fnNames);
  vm.runInNewContext(
    `${extracted.join('\n\n')}
    this.routeRoP2LogicalTap = routeRoP2LogicalTap;
    this.rop2GameSlice = rop2GameSlice;
    this.rop2PaintFrame = rop2PaintFrame;
    this.rop2RepaintNow = rop2RepaintNow;
    this.renderRoP2MenuFrame = renderRoP2MenuFrame;`,
    sandbox,
  );

  return {
    sandbox,
    dataset,
    latch,
    game,
    menu,
    collectionHub,
    timeline,
    collectionPaintedCursors,
    menuPaintedSnaps,
    async tap(x, y) {
      await sandbox.routeRoP2LogicalTap(x, y);
    },
    async stepOwnerFrame() {
      sandbox.rop2GameSlice(50);
      sandbox.rop2PaintFrame({ scheduled: true });
      await repaintChain;
    },
  };
}

test('S12-01 Collection EndMenu_Render @0x73944 draws old cursor at @0x73a44 before consuming cell-1 tap at @0x73a4c-0x73a68', async () => {
  const h = buildHostHarness({ gameStarted: false });
  assert.equal(h.collectionHub.mount(), true);
  assert.equal(h.collectionHub.handleKey('OK'), 'endmenu:open');
  assert.equal(h.collectionHub.status().view, 'endmenu');
  assert.equal(h.collectionHub.status().sel, 0);

  // Store tap on cell 1 at (52, 174) while cell 0 is selected.
  await h.tap(52, 174);
  assert.equal(h.dataset.rop2SoftkeyTap, '52,174:title:touch-pending');
  assert.equal(h.collectionHub.status().sel, 0, 'selection stays 0 before the owner frame');

  // Frame 1 (tap-consumption frame): EndMenu_drawBg paints cursor 0 first, then EndMenu_checkTouchPoint moves sel -> 1.
  await h.stepOwnerFrame();
  assert.deepEqual(h.collectionPaintedCursors, [0], 'tap-consumption frame must paint prior cursor 0');
  assert.equal(h.collectionHub.status().sel, 1, 'EndMenu_checkTouchPoint updates cursor to 1 after painting');
  assert.equal(h.dataset.rop2SoftkeyTap, '52,174:collection:move');
  assert.equal(h.collectionHub.status().touchPending, false, 'MainFrame_initTouchPoint @0x5be94 clears latch after touch');

  // Frame 2: next scheduled render paints the updated cursor 1.
  await h.stepOwnerFrame();
  assert.deepEqual(h.collectionPaintedCursors, [0, 1], 'painted_cursors=[0, 1] across the tap frame and next frame');
});

test('S12-01 KeywordMenu_Render @0x5a830 resets _keyWordTab at @0x5a84c-0x5a858 before consuming equal-cell tap at @0x5a894-0x5a8b0', () => withStrictOriginalRoP2(async () => {
  // Shipped SCR_M_00 F25 op73 grants tutorial keywords 0..6 (category 3) at switch 2.
  const h = buildHostHarness({
    gameStarted: true,
    kwAccess: [0, 0, 0, 2],
    grantedKeywords: [0, 1, 2, 3, 4, 5, 6],
  });
  h.menu.syncExternal({ inGame: true, kwAccess: [0, 0, 0, 2] });
  h.menu.open(2);
  // Enter accessible tutorial category 3 via the real category strip (0 -> left -> 3 -> OK).
  h.menu.key('up');
  h.menu.key('left');
  h.menu.key('OK');
  assert.equal(h.menu.snapshot().cat, 3);
  assert.equal(h.menu.snapshot().kwTab, 0);
  assert.equal(h.menu.snapshot().sel, 0);

  // UP on first row sets _keyWordTab = 1 (@0x5ae34).
  const upRes = h.menu.key('up');
  assert.equal(upRes.verdict, 'move');
  assert.equal(h.menu.snapshot().kwTab, 1);

  // Before the next owner frame, tap the selected cell 0 at (30, 174).
  await h.tap(30, 174);
  assert.equal(h.dataset.rop2SoftkeyTap, '30,174:menu:touch-pending');

  // Scheduled owner frame: KeywordMenu_Render clears kwTab=0 before drawing and before checkTouchPoint,
  // so the equal-cell tap opens KeywordDscMenu instead of merely clearing focus.
  await h.stepOwnerFrame();
  assert.equal(h.menuPaintedSnaps.length, 1);
  assert.equal(h.menuPaintedSnaps[0].tabKey, 'keyword', 'frame draws KeywordMenu before touch opens KeywordDscMenu');
  assert.equal(h.menuPaintedSnaps[0].meta.kwTab, 0, 'prologue cleared kwTab before KeywordMenu_drawBg');
  assert.equal(h.menu.snapshot().sub, 'keyword-dsc', 'post-prologue equal-cell tap opens KeywordDscMenu (@0x59410)');
  assert.equal(h.dataset.rop2SoftkeyTap, '30,174:menu-kw-cell');
  // In-game KeywordMenu orders switch-2 entries descending ([6, 5, 4, 3, 2, 1, 0]), so cell 0 is keyword 6.
  assert.equal(getSwitchKeyword(h.game, 6), 3, 'KeywordDscMenu_selectKeyword @0x58ebc marks cell-0 keyword 6 read');
}));

test('S12-01 MiniMap_Render @0x495a8 draws cancel (@0x497ec) before touch (@0x497f0/0x498e0) and MAP overlay (@0x49894/@0x498d8) after touch', async () => {
  const h = buildHostHarness({ gameStarted: true });
  h.menu.open(3);
  assert.equal(h.menu.snapshot().overview, false);
  assert.equal(h.menu.snapshot().tab, 3);

  // 1) Non-leaving tap on MiniMap body (120, 220): cancel precedes touch; highlight rect + MAP sprite follow touch.
  h.timeline.length = 0;
  await h.tap(120, 220);
  await h.stepOwnerFrame();
  assert.deepEqual(
    h.timeline,
    ['draw:cancel-band', 'draw:cancel-label', 'touch:120,220', 'draw:rect', 'draw:sprite-anchor'],
    'MiniMap_Render @0x497ec..0x498d8: drawCancel -> checkTouchPoint -> highlight rect -> SP_drawSprite(MAP)',
  );
  assert.equal(h.menu.snapshot().overview, false);

  // 2) Cancel tap (120, 395): drawCancel precedes touch; MiniMap_KeyPressed(-16) @0x47a64 installs GameMenu
  //    and MiniMap_FreeRes @0x46f18 zeros _cSprMiniMap[0] (UM_knlFree @0x75f84), skipping post-touch MAP draw.
  h.timeline.length = 0;
  h.menuPaintedSnaps.length = 0;
  await h.tap(120, 395);
  await h.stepOwnerFrame();
  assert.deepEqual(
    h.timeline,
    ['draw:cancel-band', 'draw:cancel-label', 'touch:120,395'],
    'cancel tap runs after drawCancel and frees _cSprMiniMap (@0x497fc-0x49810 skips @0x49894/@0x498d8)',
  );
  assert.equal(h.menuPaintedSnaps[0].tabKey, 'map', 'cancel-consumption frame still painted MiniMap pre-touch body');
  assert.equal(h.menu.snapshot().overview, true, 'owner after MiniMap cancel touch is GameMenu overview');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s12-r3-charinfo-subtitle-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s12-r3-charinfo-subtitle-order", async () => {
/**
 * S12-01 (round 3): In-game CharInfoMenu profile portraits must draw before
 * the CHARACTER subtitle sprite so tall portraits do not cover the subtitle.
 *
 * Native ground truth (libroomofprey2.arm32):
 *   - CharInfoMenu_Render @0x2f438:
 *       0x2f43c bl GameMenu_drawBack        (@0x47fd4)
 *       0x2f440 bl CharInfoMenu_drawBg      (@0x2ee84 -> portrait SP_drawSprite @0x2ef94 at (120,206), flags 0x12)
 *       0x2f444 bl GameMenu_drawSubMenuTitle (@0x46e28 -> SPR_GM_T SP_drawSprite @0x46ea8 at (120,122), flags 0x11)
 *       0x2f448 bl GameMenu_drawCancel      (@0x4738c)
 *   - Other leaves (e.g. CharMenu_Render @0x2fd0c: 0x2fd14 drawBack -> 0x2fd18 drawSubMenuTitle -> drawBg;
 *     CharDscMenu_Render @0x2ebd8: 0x2ebdc drawBack -> 0x2ebe0 drawSubMenuTitle -> 0x2ebe4 drawBg)
 *     keep drawSubMenuTitle before drawBg.
 */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));

function decodePng(url) {
  const buf = fs.readFileSync(url);
  let pos = 8;
  let w = 0;
  let h = 0;
  let depth = 0;
  let color = 0;
  let plte = null;
  let trns = null;
  const idats = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      depth = data[8];
      color = data[9];
    } else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idats.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idats));
  const bpp = color === 6 ? 4 : (color === 2 ? 3 : 1);
  const stride = color === 3 && depth === 4 ? Math.ceil(w / 2) : w * bpp;
  const rows = [];
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y += 1) {
    const f = raw[y * (stride + 1)];
    const cur = new Uint8Array(stride);
    for (let i = 0; i < stride; i += 1) {
      const x = raw[y * (stride + 1) + 1 + i];
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      if (f === 0) cur[i] = x;
      else if (f === 1) cur[i] = (x + a) & 255;
      else if (f === 2) cur[i] = (x + b) & 255;
      else if (f === 3) cur[i] = (x + ((a + b) >> 1)) & 255;
      else {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        cur[i] = (x + (pa <= pb && pa <= pc ? a : (pb <= pc ? b : c))) & 255;
      }
    }
    rows.push(cur);
    prev = cur;
  }
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const row = rows[y];
    for (let x = 0; x < w; x += 1) {
      const o = (y * w + x) * 4;
      if (color === 6) {
        const s = x * 4;
        px[o] = row[s];
        px[o + 1] = row[s + 1];
        px[o + 2] = row[s + 2];
        px[o + 3] = row[s + 3];
      } else if (color === 2) {
        const s = x * 3;
        px[o] = row[s];
        px[o + 1] = row[s + 1];
        px[o + 2] = row[s + 2];
        px[o + 3] = 255;
      } else if (color === 3) {
        const idx = depth === 4 ? ((x & 1) ? (row[x >> 1] & 15) : (row[x >> 1] >> 4)) : row[x];
        px[o] = plte[idx * 3];
        px[o + 1] = plte[idx * 3 + 1];
        px[o + 2] = plte[idx * 3 + 2];
        px[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
      }
    }
  }
  return { width: w, height: h, px };
}

function loadBank(name) {
  const rec = manifest.records.find((r) => r.name === name);
  assert.ok(rec, `missing manifest bank ${name}`);
  return rec.imageIds.map((id) => decodePng(new URL(`../public/assets2/images/${id}.png`, __TESTS_URL)));
}

function loadSprite(name) {
  const entry = spritesJson.sprites.find((x) => x.name === name);
  assert.ok(entry?.payloadHex, `missing sprite ${name}`);
  return parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}

class PixelCanvasCtx {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.fb = new Uint8ClampedArray(w * h * 4);
    for (let i = 3; i < this.fb.length; i += 4) this.fb[i] = 255;
    this.globalAlpha = 1;
    this.fillStyle = '#000000';
    this._stack = [];
    this._ctm = [1, 0, 0, 1, 0, 0];
  }

  get canvas() {
    return { width: this.w, height: this.h };
  }

  save() {
    this._stack.push([this.globalAlpha, this.fillStyle, [...this._ctm]]);
  }

  restore() {
    const s = this._stack.pop();
    if (s) [this.globalAlpha, this.fillStyle, this._ctm] = s;
  }

  translate(x, y) {
    const [a, b, c, d, e, f] = this._ctm;
    this._ctm = [a, b, c, d, e + a * x + c * y, f + b * x + d * y];
  }

  scale(sx, sy) {
    const [a, b, c, d, e, f] = this._ctm;
    this._ctm = [a * sx, b * sx, c * sy, d * sy, e, f];
  }

  getTransform() {
    const [a, b, c, d, e, f] = this._ctm;
    return { a, b, c, d, e, f };
  }

  fillRect() {}

  getImageData(x, y, w, h) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let yy = 0; yy < h; yy += 1) {
      for (let xx = 0; xx < w; xx += 1) {
        const sx = Math.floor(x) + xx;
        const sy = Math.floor(y) + yy;
        if (sx < 0 || sx >= this.w || sy < 0 || sy >= this.h) continue;
        const si = (sy * this.w + sx) * 4;
        const di = (yy * w + xx) * 4;
        data.set(this.fb.subarray(si, si + 4), di);
      }
    }
    return { width: w, height: h, data };
  }

  putImageData(img, x, y) {
    for (let yy = 0; yy < img.height; yy += 1) {
      for (let xx = 0; xx < img.width; xx += 1) {
        const dx = Math.floor(x) + xx;
        const dy = Math.floor(y) + yy;
        if (dx < 0 || dx >= this.w || dy < 0 || dy >= this.h) continue;
        const si = (yy * img.width + xx) * 4;
        const di = (dy * this.w + dx) * 4;
        this.fb.set(img.data.subarray(si, si + 4), di);
      }
    }
  }

  drawImage(img, dx = 0, dy = 0) {
    const [a, , , d, e, f] = this._ctm;
    for (let sy = 0; sy < img.height; sy += 1) {
      for (let sx = 0; sx < img.width; sx += 1) {
        const si = (sy * img.width + sx) * 4;
        const sa = (img.px[si + 3] / 255) * this.globalAlpha;
        if (sa <= 0) continue;
        const tx = Math.round((dx + sx) * a + e - (a < 0 ? 1 : 0));
        const ty = Math.round((dy + sy) * d + f - (d < 0 ? 1 : 0));
        if (tx < 0 || tx >= this.w || ty < 0 || ty >= this.h) continue;
        const di = (ty * this.w + tx) * 4;
        this.fb[di] = Math.round(img.px[si] * sa + this.fb[di] * (1 - sa));
        this.fb[di + 1] = Math.round(img.px[si + 1] * sa + this.fb[di + 1] * (1 - sa));
        this.fb[di + 2] = Math.round(img.px[si + 2] * sa + this.fb[di + 2] * (1 - sa));
        this.fb[di + 3] = 255;
      }
    }
  }
}

function rgbAt(fb, x, y) {
  const i = (y * 240 + x) * 4;
  return [fb[i], fb[i + 1], fb[i + 2]];
}

test('S12-01: CharInfoMenu_Render @0x2f438 draws profile portrait (@0x2ef94) before GameMenu_drawSubMenuTitle (@0x46e28)', () => {
  const roster = [5, 7, 8];
  const menu = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [], mapId: 6 }),
    getRoster: () => roster,
    getContent: () => content,
    getProfileSwitch: () => 1,
    isProfileEnabled: () => true,
  });

  menu.open();
  menu.key('right');
  menu.key('OK');
  // CharMenu_Render @0x2fd0c keeps drawSubMenuTitle @0x2fd18 before drawBg.
  const charListPlan = describeRoP2MenuDraw(menu.snapshot(), { inventory: [], mapId: 6 }, content, {
    inGame: true,
    rosterIds: roster,
  });
  const charSubIdx = charListPlan.draws.findIndex((d) => d.kind === 'sub-title');
  const charRowIdx = charListPlan.draws.findIndex((d) => d.kind === 'char-row');
  assert.ok(charSubIdx >= 0 && charRowIdx > charSubIdx, 'CharMenu_Render @0x2fd0c draws sub-title before char rows');

  const assets = {
    banks: {
      GMEM: loadBank('i/IMG_GMENU'),
      CMENU: loadBank('i/IMG_CMENU'),
    },
    sprites: {
      GM_T: loadSprite('s/SPR_GM_T'),
      CH_05: loadSprite('s/SPR_CH_05'),
      CH_07: loadSprite('s/SPR_CH_07'),
      CH_08: loadSprite('s/SPR_CH_08'),
    },
    spriteImages: {
      GM_T: loadBank('i/IMG_GM_T'),
      CH_05: loadBank('i/IMG_CH_05'),
      CH_07: loadBank('i/IMG_CH_07'),
      CH_08: loadBank('i/IMG_CH_08'),
    },
  };

  for (let idx = 0; idx < roster.length; idx += 1) {
    if (idx > 0) menu.key('down');
    menu.key('OK');
    const snap = { ...menu.snapshot(), anim: 15 };
    assert.equal(snap.sub, 'char-info');
    assert.equal(snap.charId, roster[idx]);

    const extra = {
      inGame: true,
      rosterIds: roster,
      profileEnabled: () => true,
      profileSwitch: () => 1,
      globalFrame: 0,
      back: { slowLineY: -361, lineFrm: 0, prevFrame: 0 },
    };
    const plan = describeRoP2MenuDraw(snap, { inventory: [], mapId: 6 }, content, extra);
    const portraitIdx = plan.draws.findIndex((d) => d.kind === 'ci-portrait');
    const subTitleIdx = plan.draws.findIndex((d) => d.kind === 'sub-title');
    const cancelIdx = plan.draws.findIndex((d) => d.kind === 'cancel-band');
    assert.ok(portraitIdx >= 0, `CH_0${roster[idx]} emits ci-portrait`);
    assert.ok(
      subTitleIdx > portraitIdx,
      `CH_0${roster[idx]}: sub-title (${subTitleIdx}) must follow ci-portrait (${portraitIdx}) per CharInfoMenu_Render @0x2f440->0x2f444`,
    );
    assert.ok(cancelIdx > subTitleIdx, `CH_0${roster[idx]}: cancel-band follows sub-title (@0x2f448)`);

    // Paint actual pixels at subtitle cell 15 and compare against a subtitle-only
    // canvas (no portrait) in the subtitle band: no subtitle pixel may be
    // overwritten by the portrait's dark top outline.
    const actualCtx = new PixelCanvasCtx(240, 400);
    paintRoP2Menu(actualCtx, plan, assets);

    const subOnlyCtx = new PixelCanvasCtx(240, 400);
    const subOnlyOps = {
      ...plan,
      draws: plan.draws.filter((d) => d.kind !== 'ci-portrait'),
    };
    paintRoP2Menu(subOnlyCtx, subOnlyOps, assets);

    // Paint ONLY the subtitle onto black vs white backdrops to identify opaque
    // subtitle pixels (paintWidePartOp writes dst alpha=255 across the part box
    // even for transparent source pixels, so black-vs-white equality isolates
    // opaque subtitle pixels).
    const maskBlack = new PixelCanvasCtx(240, 400);
    const maskWhite = new PixelCanvasCtx(240, 400);
    maskWhite.fb.fill(255);
    const subDrawsOnly = { ...plan, draws: plan.draws.filter((d) => d.kind === 'sub-title') };
    paintRoP2Menu(maskBlack, subDrawsOnly, assets);
    paintRoP2Menu(maskWhite, subDrawsOnly, assets);

    let subtitleOverwritten = 0;
    for (let y = 100; y < 145; y += 1) {
      for (let x = 0; x < 240; x += 1) {
        const [br, bg, bb] = rgbAt(maskBlack.fb, x, y);
        const [wr, wg, wb] = rgbAt(maskWhite.fb, x, y);
        if (br !== wr || bg !== wg || bb !== wb) continue;
        const [ar, ag, ab] = rgbAt(actualCtx.fb, x, y);
        const [sr, sg, sb] = rgbAt(subOnlyCtx.fb, x, y);
        if (ar !== sr || ag !== sg || ab !== sb) subtitleOverwritten += 1;
      }
    }
    assert.equal(subtitleOverwritten, 0, `CH_0${roster[idx]}: portrait must not overwrite any opaque subtitle pixel`);

    if (roster[idx] === 7) {
      assert.notDeepEqual(rgbAt(actualCtx.fb, 150, 119), [8, 8, 8], 'CH_07 (150,119) keeps subtitle pixel, not portrait outline');
    }
    if (roster[idx] === 8) {
      assert.notDeepEqual(rgbAt(actualCtx.fb, 148, 112), [8, 8, 8], 'CH_08 (148,112) keeps subtitle pixel, not portrait outline');
    }

    menu.key('CLR');
    assert.equal(menu.snapshot().sub, null);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s12-r3-locked-keyword-footer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s12-r3-locked-keyword-footer", async () => {
/**
 * Surface S12 Round 3 — S12-03:
 *   Locked keyword tabs must not reveal a retained keyword title or location
 *   after restart.
 *
 * Native ARM32 (libroomofprey2.arm32):
 *   - GameData_initForRestart @0x42098: 0x42230..0x42244 resets
 *     _iKeywordAccessStatus to [0, 0, 0, 2] while preserving _switchKeyword.
 *   - GameData_LoadGame @0x42298: arg-zero restart (@0x4239c..0x423a0 ->
 *     @0x42798) calls GameData_initForRestart, restores the saved 42 keyword
 *     bytes (@0x427b4..0x427cc), and state 2 calls GameData_initForRestart
 *     again at @0x426f8 before auto-save.
 *   - KeywordMenu_drawBg @0x59d58: 0x59e00..0x59e18 skips the grid when
 *     _bInGame != 0 and _iKeywordAccessStatus[cat] == 0; after all footer
 *     prep arms join at @0x5a0a4 -> @0x5a114 (MenuFrame_drawItemDscBox),
 *     0x5a140..0x5a14c tests _iKeywordAccessStatus[cat] == 0 and branches to
 *     the epilogue @0x5a0b0 before drawing any title frame, subject, room or
 *     category footer.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const branchTarget = (buf, va) => {
  let off = buf.readUInt32LE(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'sprites.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const manifest = loadManifest(manifestJson, 'assets2/');
const imageDimensions = new Map();
for (const room of scenario.byRoom.values()) {
  const rec = manifest.recordByName.get(backgroundName(room.imageId));
  const img = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
  if (img) imageDimensions.set(room.imageId, { w: img.width, h: img.height });
}
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));

function loadSprite(name) {
  const rec = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(rec, `missing sprite ${name} in public/assets2/sprites.json`);
  return parseSpriteRecord(Buffer.from(rec.payloadHex, 'hex'), name);
}

const SPR_GM_T = loadSprite('s/SPR_GM_T');
const SPR_M_SUB = loadSprite('s/SPR_M_SUB');

function makeImg(w, h) {
  return { width: w, height: h, px: new Uint8ClampedArray(w * h * 4) };
}

function makeDummyCtx(w = 240, h = 400) {
  return {
    canvas: { width: w, height: h },
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    roundRect() {},
    closePath() {},
    fill() {},
    stroke() {},
    putImageData() {},
    getImageData: (_x, _y, gw = w, gh = h) => ({ width: gw, height: gh, data: new Uint8ClampedArray(gw * gh * 4) }),
  };
}

function buildMenuArt(drawnStrings) {
  const CMENU = [];
  CMENU[0] = makeImg(123, 127);
  CMENU[1] = makeImg(125, 119);
  CMENU[2] = makeImg(19, 19);
  CMENU[3] = makeImg(21, 21);
  CMENU[4] = makeImg(6, 7);
  CMENU[6] = makeImg(18, 5);
  CMENU[7] = makeImg(5, 9);
  CMENU[8] = makeImg(5, 9);
  CMENU[9] = makeImg(17, 7);
  CMENU[10] = makeImg(17, 7);
  CMENU[11] = makeImg(9, 12);
  CMENU[12] = makeImg(18, 12);
  CMENU[13] = makeImg(18, 12);
  CMENU[14] = makeImg(12, 14);
  CMENU[15] = makeImg(13, 17);
  CMENU[16] = makeImg(9, 14);
  CMENU[17] = makeImg(9, 14);
  CMENU[18] = makeImg(14, 13);
  CMENU[19] = makeImg(16, 15);
  CMENU[20] = makeImg(9, 14);
  CMENU[21] = makeImg(8, 13);
  CMENU[22] = makeImg(8, 13);
  CMENU[23] = makeImg(5, 7);
  CMENU[24] = makeImg(5, 7);

  const GMEM = [];
  GMEM[0] = makeImg(5, 5);
  for (let i = 1; i <= 12; i += 1) GMEM[i] = makeImg(15, 13);
  GMEM[13] = makeImg(29, 5);
  GMEM[14] = makeImg(22, 5);
  GMEM[15] = makeImg(14, 5);
  GMEM[16] = makeImg(25, 5);
  GMEM[17] = makeImg(13, 5);
  GMEM[18] = makeImg(9, 11);
  GMEM[19] = makeImg(9, 11);

  return {
    banks: { CMENU, GMEM, I: [makeImg(16, 16)] },
    sprites: { GM_T: SPR_GM_T, M_SUB: SPR_M_SUB },
    spriteImages: {
      GM_T: Array.from({ length: 64 }, () => makeImg(64, 32)),
      M_SUB: Array.from({ length: 64 }, () => makeImg(64, 20)),
    },
    font: {
      font: {},
      layout: (text) => ({ text: String(text ?? ''), pages: [{ lines: [{ items: [{ char: String(text ?? '') }] }] }] }),
      drawPage: (_ctx, page) => {
        const lineText = (page?.lines ?? [])
          .map((l) => (l.items ?? []).map((it) => it.char ?? '').join(''))
          .join('\n');
        drawnStrings.push(lineText);
      },
    },
    makeTemp: (w, h) => {
      const ctx = makeDummyCtx(w, h);
      return { width: w, height: h, ctx, getContext: () => ctx };
    },
  };
}

function drainSessionToIdle(session, maxSteps = 3000) {
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < maxSteps) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'session drained to idle');
  assert.equal(session.funcQueue?.length ?? 0, 0, 'function queue drained');
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('S12-03 native ELF words: KeywordMenu_drawBg returns at @0x5a14c when access byte is zero; restart resets access to [0,0,0,2]', (t) => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return t.skip('Pack-2 ELF not available');
  const buf = fs.readFileSync(elfPath);

  // KeywordMenu_drawBg @0x59e10..0x59e18: cmp r3, #0; beq 0x5a048 (skip grid when access == 0)
  assert.equal(buf.readUInt32LE(0x59e10), 0xe3530000, '0x59e10: cmp r3, #0');
  assert.equal(branchTarget(buf, 0x59e18), 0x5a048, '0x59e18: beq 0x5a048');
  // KeywordMenu_drawBg @0x5a114: bl MenuFrame_drawItemDscBox @0x628cc
  assert.equal(branchTarget(buf, 0x5a114), 0x628cc, '0x5a114: bl MenuFrame_drawItemDscBox');
  // KeywordMenu_drawBg @0x5a140..0x5a14c: ldrb r3,[r2,r3]; cmp r3,#0; beq 0x5a0b0 (return before title/footer)
  assert.equal(buf.readUInt32LE(0x5a140), 0xe7d23003, '0x5a140: ldrb r3, [r2, r3]');
  assert.equal(buf.readUInt32LE(0x5a148), 0xe3530000, '0x5a148: cmp r3, #0');
  assert.equal(branchTarget(buf, 0x5a14c), 0x5a0b0, '0x5a14c: beq 0x5a0b0');
  // GameData_initForRestart @0x42234..0x42244: [3]=2, [1]=0, [2]=0, [0]=0
  assert.equal(buf.readUInt32LE(0x42234), 0xe3a00002, '0x42234: mov r0, #2');
  assert.equal(buf.readUInt32LE(0x42238), 0xe5c30003, '0x42238: strb r0, [r3, #3]');
  // GameData_LoadGame @0x423a0 -> 0x42798 bl GameData_initForRestart @0x42098, and @0x426f8 bl GameData_initForRestart
  assert.equal(branchTarget(buf, 0x423a0), 0x42798, '0x423a0: beq 0x42798');
  assert.equal(branchTarget(buf, 0x42798), 0x42098, '0x42798: bl GameData_initForRestart');
  assert.equal(branchTarget(buf, 0x426f8), 0x42098, '0x426f8: bl GameData_initForRestart');
});

test('S12-03: after restart, touching locked category-1 tab (108,136) hides retained keyword 31 title, frame, room and category footer', () => {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });

  const storage = makeMemoryStorage();
  const saves = createRoP2SavesAdapter({
    storage,
    publish: () => {},
    session: {
      saveGameState: () => session.game,
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveItemState: () => ({
        itemSlots: [...(session.game.itemSlots ?? [])],
        collSwitch: session.game.collSwitch ?? 0,
      }),
      installRunSave: (decoded, { full }) => {
        importRoP2RunRecord(session, decoded.run, { full });
      },
    },
  });

  // 1) Normal scene-6 entry (ms/SCR_M_06 function 0 offset 489: op72(31, 2)) acquires keyword 31 ("이전의 사건").
  session.enterMap(6);
  drainSessionToIdle(session);
  assert.equal(getSwitchKeyword(session.game, 31), 2, 'scene 6 entry acquires keyword 31 at switch 2');
  const kw31 = content.keywordById.get(31);
  assert.equal(kw31?.category, 1);
  assert.equal(kw31?.subject, '이전의 사건');

  // Save the run and perform restart (GameData_LoadGame(0) -> full: false), then start in first room (scene 0).
  assert.equal(saves.saveRun(), true);
  assert.ok(saves.loadRun({ full: false }), 'restart loadRun({ full: false }) succeeds');
  assert.deepEqual(session.game.keywordAccessStatus, [0, 0, 0, 2], 'restart resets access bytes to [0, 0, 0, 2]');
  session.enterMap(0);
  drainSessionToIdle(session);

  // Restart retains keyword 31 while SCR_M_00 keeps category-1 access closed (keywordAccessStatus[1] === 0).
  assert.equal(getSwitchKeyword(session.game, 31), 2, 'restart preserves acquired keyword 31');
  assert.equal(session.game.keywordAccessStatus[1], 0, 'first room keeps category-1 access zero');

  const menu = createRoP2NativeMenu({
    getSnapshot: () => session.snapshot(),
    getRoster: () => session.charMenuRoster(),
    getCharRoster: (inGame = true) => session.gameMenuCharRoster({ inGame }),
    getContent: () => content,
    getKeywordCountByCat: (cat) => content.keywords.filter((k) => k.category === cat && keywordSwitchEnabled(getSwitchKeyword(session.game, k.id))).length,
    getKeywordSwitch: (id) => getSwitchKeyword(session.game, id),
    isKeywordEnabled: (id) => keywordSwitchEnabled(getSwitchKeyword(session.game, id)),
    getKeywordAccess: () => [...session.game.keywordAccessStatus],
  });

  menu.open(2);
  menu.syncExternal({ inGame: true, kwAccess: [...session.game.keywordAccessStatus] });
  menu.beginRender({ scheduled: true });

  // Touch second keyword-category tab at (108, 136): selects category 1 with gridFocus (kwTab === 0).
  const touchRes = menu.touch(108, 136);
  assert.equal(touchRes.verdict, 'kw-cat');
  menu.beginRender({ scheduled: true });
  const msnap = menu.snapshot();
  assert.equal(msnap.cat, 1, 'category 1 selected');
  assert.equal(msnap.kwTab, 0, 'grid focus active after KeywordMenu_Render prologue');

  const kwSwitches = new Map();
  for (const kw of content.keywords) {
    kwSwitches.set(kw.id, getSwitchKeyword(session.game, kw.id));
  }

  const buildExtra = (inGame, kwAccess) => ({
    rosterIds: session.gameMenuCharRoster({ inGame }),
    seen: new Set(),
    kwSwitch: kwSwitches,
    kwEnabled: (id) => keywordSwitchEnabled(kwSwitches.get(id)),
    inGame,
    charSwitch: (id) => getSwitchChar(session.game, id),
    kwAccess,
    mapIndex: session.rop2RoomId ?? session.mapId,
  });

  // 2) Locked category 1 (kwAccess[1] === 0): grid AND footer must be empty (only dsc-box).
  const lockedPlan = describeRoP2MenuDraw(msnap, session.snapshot(), content, buildExtra(true, [...session.game.keywordAccessStatus]));
  assert.equal(lockedPlan.tabKey, 'keyword');
  assert.equal(lockedPlan.draws.filter((d) => d.kind === 'kw-rect').length, 0, 'locked tab hides grid cells (@0x59e18)');
  assert.equal(lockedPlan.draws.filter((d) => d.kind === 'kw-icon').length, 0, 'locked tab hides grid icons (@0x59e18)');
  assert.equal(lockedPlan.draws.filter((d) => d.kind === 'dsc-box').length, 1, 'draws empty description box (@0x5a114)');
  assert.equal(lockedPlan.draws.filter((d) => d.kind === 'edge-box').length, 0, 'locked tab suppresses title frame (@0x5a14c)');
  assert.equal(lockedPlan.draws.filter((d) => d.kind === 'num-title').length, 0, 'locked tab suppresses retained keyword title (@0x5a14c)');
  assert.equal(lockedPlan.draws.filter((d) => d.kind === 'text').length, 0, 'locked tab suppresses room and category footer (@0x5a14c)');

  const drawnStrings = [];
  const art = buildMenuArt(drawnStrings);
  paintRoP2Menu(makeDummyCtx(), lockedPlan, art);
  assert.deepEqual(drawnStrings, [], 'paintRoP2Menu draws no text in the locked category panel');

  // 3) Positive controls: opening category 1 (kwAccess[1] === 2) or out-of-game Collection reveals retained entries normally.
  const unlockedPlan = describeRoP2MenuDraw(msnap, session.snapshot(), content, buildExtra(true, [0, 2, 0, 2]));
  assert.equal(unlockedPlan.draws.filter((d) => d.kind === 'kw-rect').length, 4, 'unlocked category 1 shows all 4 retained scene-6 cells (ids 34..31)');
  assert.equal(unlockedPlan.draws.some((d) => d.kind === 'edge-box'), true);
  assert.equal(unlockedPlan.draws.some((d) => d.kind === 'num-title' && d.text === '여승아'), true);
  assert.equal(unlockedPlan.draws.some((d) => d.kind === 'text' && d.text === '사다리의 방'), true);
  assert.equal(unlockedPlan.draws.some((d) => d.kind === 'text' && d.text === '류태현 루트'), true);
  const unlockedKw31Plan = describeRoP2MenuDraw({ ...msnap, sel: 3 }, session.snapshot(), content, buildExtra(true, [0, 2, 0, 2]));
  assert.equal(unlockedKw31Plan.draws.some((d) => d.kind === 'num-title' && d.text === '이전의 사건'), true);

  const collectionPlan = describeRoP2MenuDraw(msnap, session.snapshot(), content, buildExtra(false, [0, 0, 0, 2]));
  assert.equal(collectionPlan.draws.some((d) => d.kind === 'edge-box'), true, 'out-of-game Collection is unaffected');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s12-r3-menu-render-phase.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s12-r3-menu-render-phase", async () => {
/**
 * Surface S12 Round 3 — S12-02:
 *   Notebook navigation and menu entry over a choice must not render between
 *   timer frames, while ordinary room opening preserves its single-callback
 *   KeyProc -> Render turn.
 *
 * Native ARM32 (libroomofprey2.arm32):
 *   - onHandleEvent @0x2e644: event type 2 (@0x2e654 -> @0x2e670) tail-calls
 *     MainFrame_KeyPressed @0x5b834 and never invokes Render.
 *   - MainFrame_KeyPressed @0x5b834: dispatches nBASE_KeyPressed @0x5b84c and
 *     returns @0x5b850; timerCB @0x68c60 separately calls MainFrame_Process
 *     @0x68c80 and MainFrame_Render @0x68c84.
 *   - CharMenu_KeyPressed @0x2fbf0 (@0x2fc40 b MenuFrame_keyUpDown @0x616e0),
 *     GameMenu_KeyPressed @0x49e50 (@0x49f9c..0x49fb8 choice toggle, @0x49fe8 b
 *     MenuFrame_keyLeftRight @0x612f4), and MiniMap_KeyPressed @0x47a64
 *     (@0x47a84 bl GameMenu_SetElementFunc @0x45ce4, @0x47a8c b MiniMap_FreeRes
 *     @0x46f18) mutate selection/owner only without rendering.
 *   - Over an unanswered choice, EventMgr_KeyPressed @0x3d29c ('7'/'9' @0x3d348
 *     b GameMenu_OpenShortMenu @0x4a0a8; CLR @0x3d464 b GameMenu_OnMsgOpen
 *     @0x49ff4) and MenuFrame_selectClear @0x61c28 install GameMenu / CharMenu /
 *     KeywordMenu without calling Render until the next timerCB.
 *   - Ordinary room opening: GameFrame_KeyPressed @0x43430 latches MENU/'7'/'9';
 *     the next timerCB runs GameFrame_Process @0x458b4 -> GameFrame_KeyProc
 *     @0x44d3c (@0x458e4), which installs the menu (@0x44ec4..0x4504c) so
 *     MainFrame_Render @0x68c84 renders that menu in the SAME timer callback.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const branchTarget = (buf, va) => {
  let off = buf.readUInt32LE(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const manifest = loadManifest(manifestJson, 'assets2/');
const imageDimensions = new Map();
for (const room of scenario.byRoom.values()) {
  const rec = manifest.recordByName.get(backgroundName(room.imageId));
  const img = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
  if (img) imageDimensions.set(room.imageId, { w: img.width, h: img.height });
}
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) {
    if (!found.has(name)) throw new Error(`missing function ${name} in src/app.js`);
  }
  return found;
}

function extractPack2KeydownHandlers(src) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      handlers.push(src.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  const menuHandler = handlers.find((code) => code.includes('rop2MenuTapQueue.push'));
  const mainHandler = handlers.find((code) => code.includes('rop2GameFrameKeyPressed'));
  if (!menuHandler || !mainHandler) throw new Error('missing pack-2 keydown handlers in src/app.js');
  return { menuHandler, mainHandler };
}

function drainSessionToIdle(session, maxSteps = 2000) {
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < maxSteps) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'session drained to room idle');
  assert.equal(session.funcQueue?.length ?? 0, 0, 'function queue drained');
}

function drainSessionToSelect(session, maxSteps = 500) {
  let guard = 0;
  while (session.wait !== 'select' && guard < maxSteps) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === null && (session.funcQueue?.length ?? 0) === 0) break;
    else session.tick(50);
  }
  assert.equal(session.wait, 'select', 'session reached select wait');
}

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function createPhaseHarness({ warmArt = true } = {}) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(0);

  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const menuPaints = [];
  const roomPaints = [];

  const fnNames = [
    'rop2InstalledElementOwner',
    'rop2GameFrameOwnsKeys',
    'rop2PollRoomTimerAfterInput',
    'rop2GameFrameKeyProcFrame',
    'rop2GameFrameKeyArm',
    'rop2EventTouchFrameHead',
    'rop2WorldTouchFrameHead',
    'rop2MenuInheritsPlaytime',
    'rop2AccrueInheritedMenuPlaytime',
    'syncRoP2MenuChrome',
    'drainRoP2MenuTapQueue',
    'applyRoP2MenuItemEffects',
    'executeRoP2MenuIntent',
    'openRoP2NativeMenu',
    'openRoP2ShortMenu',
    'openRoP2SelectMenuOverSelect',
    'rop2RepaintNow',
    'rop2GameSlice',
    'syncRoP2SurfaceTransitions',
    'rop2MenuTouchFrame',
    'rop2MenuRenderTailTouch',
    'routeRoP2LogicalTap',
    'rop2DeferInput',
    'rop2PendingLoadGate',
    'rop2FlushDeferredInputs',
  ];
  const decls = extractDeclarations(appSrc, fnNames);
  const { menuHandler, mainHandler } = extractPack2KeydownHandlers(appSrc);

  let scope;
  const menu = createRoP2NativeMenu({
    getSnapshot: () => session.snapshot(),
    getRoster: () => session.charMenuRoster(),
    getCharRoster: (inGame = true) => session.gameMenuCharRoster({ inGame }),
    getContent: () => content,
    getKeywordSwitch: (id) => getSwitchKeyword(session.game, id),
    isKeywordEnabled: (id) => keywordSwitchEnabled(getSwitchKeyword(session.game, id)),
    getKeywordAccess: () => [...(session.game?.keywordAccessStatus ?? [0, 0, 0, 2])],
    getCharSwitch: (id) => getSwitchChar(session.game, id),
    getProfileSwitch: (id) => getSwitchProfile(session.game, id),
    onOpen: () => scope?.syncRoP2MenuChrome?.(),
    onClose: () => {
      if (scope?.rop2?.menuLoading) {
        scope.rop2.menuLoading = null;
        scope.rop2FlushDeferredInputs?.();
      }
      scope?.syncRoP2MenuChrome?.();
    },
    onChange: () => scope?.syncRoP2MenuChrome?.(),
    keyLatch,
    onClearTouchPoint: () => rop2TakeTouchPoint(keyLatch),
  });

  const rop2 = {
    session,
    content,
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    lastSliceMs: 50,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    renderRoom: async () => {
      roomPaints.push(1);
      return {
        mapId: session.mapId,
        spritesDrawn: 0,
        partsDrawn: 0,
        bgW: 240,
        bgH: 400,
        mapDeleted: false,
        mapFade: null,
        camFx: null,
        fx: null,
        cellsAdvanced: false,
      };
    },
    ensureDialogueArt: async () => {},
    paintDialogue: () => ({ drawn: true, flag: 0, pageIndex: 0, pageCount: 1, hasMore: false }),
    paintPTone: () => {},
  };

  let repaintChain = Promise.resolve();
  const enqueueRepaint = (fn) => {
    repaintChain = repaintChain.then(fn, fn);
    return repaintChain;
  };

  const hostSessionSeam = {
    selectState: () => (session.wait === 'select' && session.select ? { ...session.select } : null),
    selectMove: (row) => session.pickSelectRow(row),
    selectShift: (delta) => session.moveSelectCursor(delta),
    selectShowY: () => 0,
    selectConfirm: (row, id) => session.beginSelectConfirm(row, id),
    selectBack: () => {
      session.setSelectTimerPaused(true);
      void scope.openRoP2SelectMenuOverSelect();
    },
    popupState: () => null,
    popupDismiss: () => {},
    gameoverId: () => null,
    gameoverResolve: () => {},
    gameoverFlushEndings: () => true,
    gameoverPlayFrame: (ms) => session.accruePlayTime(ms),
    gameoverChapterFrame: (ms) => session.accrueChapterTime(ms),
    gameoverStepMainFrame: () => session.stepMainFrame(),
    gameoverFrameCount: () => session.gameFrameCount | 0,
    gameoverFinish: () => {},
    creditsPlayFrame: (ms) => session.accruePlayTime(ms),
    creditsChapterFrame: (ms) => session.accrueChapterTime(ms),
    creditsFinished: () => {},
    resetMainFrame: () => { session.gameFrameCount = 0; },
    collectionMainFrame: () => session.gameFrameCount | 0,
    titleActivate: () => {},
    titleHasSave: () => false,
    titleOnPhase: () => {},
  };

  scope = {
    Date,
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Array,
    ROP2_NOKEY,
    ROP2_DIR,
    ROP2_KEY,
    ROP2_GF_DEFERRED_KEYS,
    ROP2_DRAW_BACK: {},
    KW_ACCESS_NEW_RUN: [0, 0, 0, 2],
    INSPECT: false,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    resolveRoP2InstalledElementOwner,
    resolveRoP2MenuAction,
    initUseData,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2BrowserKeyIntent,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2GameFrameKeyGate,
    rop2GameFrameKeyPressed,
    rop2GameFrameKeyProcTail,
    rop2MiniGameKeyPressed,
    getRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    installRoP2MenuFrameRate,
    installRoP2NetFrameRate,
    gate: { isCurrent: () => true },
    token: 's12-02',
    document: {
      getElementById: () => null,
      dispatchEvent: (evt) => scope.keydown(evt),
    },
    canvas,
    rop2,
    rop2Status: () => {},
    rop2VmFn: (name) => {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing session method ${name}`);
      return fn;
    },
    rop2GameStarted: true,
    rop2SoftkeyStarted: true,
    rop2Menu: menu,
    rop2MenuArt: warmArt ? { ready: true } : null,
    rop2MenuLoading: null,
    rop2MenuLoadSeq: 0,
    rop2MenuLastResolvedCell: null,
    rop2MenuAnimPending: false,
    rop2MenuTouchBusy: false,
    rop2MenuKeyConsumed: false,
    rop2MenuTapQueue: [],
    rop2MenuTapDraining: false,
    rop2MenuOpenLast: false,
    rop2MenuClosedRepaintPending: false,
    rop2DeferredInputs: [],
    rop2InDeferredReplay: false,
    rop2DeferredRedeferred: false,
    rop2OptOverlay: null,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldOkDue: false,
    rop2PrevWait: null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2KeyLatch: keyLatch,
    rop2InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop2WorldInputOpenAtIdle: () => true,
    rop2WorldSaveModalInput: () => false,
    rop2WorldCameraState: () => 0,
    rop2QuickMenuArtBlocked: () => false,
    rop2EventOwnsTouch: (snap) => Boolean(snap && (snap.wait !== null || (snap.queue?.length ?? 0) > 0)),
    rop2KeywordAccessBytes: () => [...(session.game?.keywordAccessStatus ?? [0, 0, 0, 2])],
    rop2DrawBackOpen: () => {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    ensureRoP2MenuArt: async () => {
      if (!scope.rop2MenuArt) scope.rop2MenuArt = { ready: true };
      return scope.rop2MenuArt;
    },
    renderRoP2MenuFrame: async ({ scheduled = false } = {}) => {
      if (!menu.isOpen()) return;
      menu.beginRender({ scheduled });
      const snap = menu.snapshot();
      menuPaints.push({
        scheduled: Boolean(scheduled),
        overview: snap.overview,
        tab: snap.tab,
        installed: snap.installed ?? snap.tab,
        sel: snap.sel,
        sub: snap.sub ?? null,
        selectPopup: snap.selectPopup === true,
      });
    },
    rop2RepaintAfterTap: () => enqueueRepaint(() => scope.rop2RepaintNow({ scheduled: false })),
    rop2RepaintScheduled: () => enqueueRepaint(() => scope.rop2RepaintNow({ scheduled: true })),
    publishRoP2BandAudit: () => {},
    syncRoP2DialoguePaging: () => {},
    paintRoP2Overlays: () => {},
    paintRoP2RoomTimerHud: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (c) => ({ cursor: c, hover: null, edgeDir: 100 }),
    rop2WorldData: () => ({}),
    rop2ReplayLatchedWorldOk: () => {},
    rop2RunWorldOkDone: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap.wait === null ? 'idle' : `wait:${snap.wait}`;
    },
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    drainRoP2Audio: () => {},
    rop2CollectionHub: {
      status: () => ({ mounted: false }),
      tick: () => {},
      handlePointer: () => 'none',
      handleKey: () => null,
    },
    rop2Host: null,
  };

  scope.rop2Host = createRoP2HostAdapters({
    ctx: { save() {}, restore() {}, fillRect() {}, drawImage() {}, fillText() {} },
    canvas,
    publish: (k, v) => { canvas.dataset[k] = String(v); },
    mapper: { toLogical: (x, y) => ({ x, y }) },
    gameTickMs: 50,
    gameplayCadence: () => 50,
    now: () => 1000,
    content: () => content,
    assets: () => ({ banks: {}, sprites: {}, spriteImages: {}, font: null }),
    kwImage: () => null,
    createPlayer: () => ({ play: () => Promise.resolve(), pause() {} }),
    globalFrame: () => session.gameFrameCount | 0,
    session: hostSessionSeam,
    inGame: () => true,
    elementOwner: () => scope.rop2InstalledElementOwner(),
    keyLatch,
    onClearTouchPoint: () => rop2TakeTouchPoint(keyLatch),
  });

  const factory = new Function('scope', `with (scope) {
    ${[...decls.values()].join('\n')}
    const menuKeydown = ${menuHandler};
    const mainKeydown = ${mainHandler};
    const keydown = (event) => {
      menuKeydown(event);
      mainKeydown(event);
    };
    return {
      rop2InstalledElementOwner,
      syncRoP2MenuChrome,
      openRoP2NativeMenu,
      openRoP2ShortMenu,
      openRoP2SelectMenuOverSelect,
      rop2RepaintNow,
      rop2GameSlice,
      keydown,
    };
  }`);
  const fns = factory(scope);
  Object.assign(scope, fns);

  const pressKey = async (key) => {
    fns.keydown({
      key,
      target: null,
      preventDefault() {},
      stopPropagation() {},
    });
    await flushMicrotasks();
    await repaintChain;
  };

  const stepTimerTick = async (ms = 50) => {
    fns.rop2GameSlice(ms);
    await flushMicrotasks();
    await repaintChain;
  };

  return {
    session,
    menu,
    scope,
    fns,
    menuPaints,
    roomPaints,
    pressKey,
    stepTimerTick,
    hostSessionSeam,
  };
}

test('S12-02 native ELF words: KeyPressed and choice-menu openers never render; room KeyProc renders on the same timerCB', (t) => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return t.skip('Pack-2 ELF not available');
  const buf = fs.readFileSync(elfPath);

  // onHandleEvent @0x2e644 -> @0x2e670 tail-calls MainFrame_KeyPressed @0x5b834
  assert.equal(branchTarget(buf, 0x2e670), 0x5b834, '0x2e670: b MainFrame_KeyPressed');
  // MainFrame_KeyPressed @0x5b834 calls nBASE_KeyPressed @0x5b84c and pops {r4, pc} @0x5b850
  assert.equal(buf.readUInt32LE(0x5b850), 0xe8bd8010, '0x5b850: pop {r4, pc} without MainFrame_Render');
  // timerCB @0x68c60 -> MainFrame_Process @0x68c80 + MainFrame_Render @0x68c84
  assert.equal(branchTarget(buf, 0x68c80), 0x5bf9c, '0x68c80: bl MainFrame_Process');
  assert.equal(branchTarget(buf, 0x68c84), 0x5b80c, '0x68c84: bl MainFrame_Render');
  // CharMenu_KeyPressed @0x2fbf0 -> @0x2fc40 b MenuFrame_keyUpDown @0x616e0
  assert.equal(branchTarget(buf, 0x2fc40), 0x616e0, '0x2fc40: b MenuFrame_keyUpDown');
  // GameMenu_KeyPressed @0x49e50 -> @0x49fb8 pop {r4,r5,r6,pc} (select toggle) & @0x49fe8 b MenuFrame_keyLeftRight @0x612f4
  assert.equal(buf.readUInt32LE(0x49fb8), 0xe8bd8070, '0x49fb8: pop {r4, r5, r6, pc}');
  assert.equal(branchTarget(buf, 0x49fe8), 0x612f4, '0x49fe8: b MenuFrame_keyLeftRight');
  // MiniMap_KeyPressed @0x47a64 -> @0x47a84 bl GameMenu_SetElementFunc @0x45ce4 + @0x47a8c b MiniMap_FreeRes @0x46f18
  assert.equal(branchTarget(buf, 0x47a84), 0x45ce4, '0x47a84: bl GameMenu_SetElementFunc');
  assert.equal(branchTarget(buf, 0x47a8c), 0x46f18, '0x47a8c: b MiniMap_FreeRes');
  // EventMgr_KeyPressed over choice: '7'/'9' @0x3d348 -> GameMenu_OpenShortMenu @0x4a0a8; CLR @0x3d464 -> GameMenu_OnMsgOpen @0x49ff4
  assert.equal(branchTarget(buf, 0x3d348), 0x4a0a8, '0x3d348: b GameMenu_OpenShortMenu');
  assert.equal(branchTarget(buf, 0x3d464), 0x49ff4, '0x3d464: b GameMenu_OnMsgOpen');
  // GameFrame_Process @0x458b4 -> @0x458e4 bl GameFrame_KeyProc @0x44d3c
  assert.equal(branchTarget(buf, 0x458e4), 0x44d3c, '0x458e4: bl GameFrame_KeyProc');
});

test('S12-02: notebook keyboard navigation (root, CharMenu, CharInfo, CharDsc, KeywordDsc, MiniMap CLR) defers painting until timerCB', () => withStrictOriginalRoP2(async () => {
  const h = createPhaseHarness({ warmArt: true });
  drainSessionToIdle(h.session);

  // Shipped scene 0 functions 25/26 list characters 0 and 1 and unlock tutorial keywords 0..6.
  assert.deepEqual(
    h.session.gameMenuCharRoster({ inGame: true }),
    [0, 1],
    'shipped scene 0 unlocks characters 0 and 1',
  );

  // Ordinary room MENU key: latches on keydown (0 paints), opens and renders on the first timer callback.
  await h.pressKey('Escape');
  assert.equal(h.menu.isOpen(), false, 'GameFrame_KeyPressed @0x43430 only latches MENU');
  assert.equal(h.menuPaints.length, 0);

  await h.stepTimerTick();
  assert.equal(h.menu.isOpen(), true, 'GameFrame_Process -> GameFrame_KeyProc installs GameMenu');
  assert.equal(h.menuPaints.length, 1, 'same-callback MainFrame_Render draws the opened menu exactly once');

  // 1) Root strip RIGHT (GameMenu_KeyPressed @0x49fe8 -> MenuFrame_keyLeftRight)
  h.menuPaints.length = 0;
  await h.pressKey('ArrowRight');
  assert.equal(h.menu.snapshot().tab, 1, 'root cursor moved to CHARACTER');
  assert.equal(h.menuPaints.length, 0, 'root keydown must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1, 'next timerCB renders updated root cursor once');
  assert.equal(h.menuPaints[0].scheduled, true);
  assert.equal(h.menuPaints[0].overview, true);
  assert.equal(h.menuPaints[0].tab, 1);

  // 2) Root OK -> CharMenu, then DOWN (CharMenu_KeyPressed @0x2fbf0 -> @0x2fc40)
  h.menuPaints.length = 0;
  await h.pressKey('Enter');
  assert.equal(h.menu.snapshot().overview, false);
  assert.equal(h.menuPaints.length, 0, 'entering CharMenu via OK must not paint before timerCB');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].sel, 0);

  h.menuPaints.length = 0;
  await h.pressKey('ArrowDown');
  assert.equal(h.menu.snapshot().sel, 1, 'CharMenu_KeyPressed updates _charMenu[0] immediately');
  assert.equal(h.menuPaints.length, 0, 'CharMenu DOWN must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].sel, 1);

  // 3) CharInfo and CharDsc navigation (CharInfoMenu_KeyPressed @0x2fb48, CharDscMenu_KeyPressed @0x2ecec)
  await h.pressKey('ArrowUp');
  await h.stepTimerTick();
  h.menuPaints.length = 0;
  await h.pressKey('Enter'); // open CharInfo for character 0 (profile 0 unlocked in scene 0)
  assert.equal(h.menu.snapshot().sub, 'char-info');
  assert.equal(h.menuPaints.length, 0, 'opening CharInfo must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].sub, 'char-info');

  h.menuPaints.length = 0;
  await h.pressKey('Enter'); // open CharDsc for unlocked profile slot 0
  assert.equal(h.menu.snapshot().sub, 'char-dsc');
  assert.equal(h.menuPaints.length, 0, 'opening CharDsc must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].sub, 'char-dsc');

  h.menuPaints.length = 0;
  await h.pressKey('Escape'); // CLR back to CharInfo
  assert.equal(h.menu.snapshot().sub, 'char-info');
  assert.equal(h.menuPaints.length, 0, 'CharDsc CLR must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].sub, 'char-info');

  // Return to root and enter KeywordMenu -> KeywordDsc
  await h.pressKey('Escape'); // CharInfo -> CharMenu
  await h.pressKey('3');      // CharMenu '3' -> KeywordMenu
  await h.stepTimerTick();
  assert.equal(h.menu.snapshot().installed ?? h.menu.snapshot().tab, 2);

  await h.pressKey('ArrowUp');
  await h.pressKey('ArrowLeft');
  await h.stepTimerTick(); // category 3 selected, kwTab cleared by KeywordMenu_Render prologue
  assert.equal(h.menu.snapshot().cat, 3);

  h.menuPaints.length = 0;
  await h.pressKey('Enter'); // open KeywordDsc
  assert.equal(h.menu.snapshot().sub, 'keyword-dsc');
  assert.equal(h.menuPaints.length, 0, 'opening KeywordDsc must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].sub, 'keyword-dsc');

  h.menuPaints.length = 0;
  await h.pressKey('Escape'); // KeywordDsc CLR -> KeywordMenu
  assert.equal(h.menu.snapshot().sub, null);
  assert.equal(h.menuPaints.length, 0, 'KeywordDsc CLR must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);

  // 4) Switch to MiniMap ('3') and press CLR (MiniMap_KeyPressed @0x47a64 -> GameMenu_SetElementFunc @0x45ce4)
  h.menuPaints.length = 0;
  await h.pressKey('3');
  assert.equal(h.menu.snapshot().installed ?? h.menu.snapshot().tab, 3);
  assert.equal(h.menuPaints.length, 0, 'tab switch into MiniMap must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);

  h.menuPaints.length = 0;
  await h.pressKey('Escape');
  assert.equal(h.menu.snapshot().overview, true, 'MiniMap CLR installs GameMenu root immediately');
  assert.equal(h.menuPaints.length, 0, 'MiniMap CLR must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].overview, true);
}));

test('S12-02: warm and cold notebook entry over a live unanswered choice (CLR, 7, 9, touch back) defers painting until timerCB', async () => {
  const h = createPhaseHarness({ warmArt: true });
  drainSessionToIdle(h.session);

  // Trigger shipped scene-0 event 1 (person at room 0) and advance to its unanswered select choice.
  assert.equal(h.session.inspect(1), true);
  drainSessionToSelect(h.session);
  h.scope.rop2Host.select.mount();
  assert.equal(h.session.wait, 'select');

  // 1) Warm CLR over choice (EventMgr_KeyPressed @0x3d464 -> GameMenu_OnMsgOpen(-1) @0x49ff4)
  h.menuPaints.length = 0;
  await h.pressKey('Escape');
  assert.equal(h.menu.isOpen(), true, 'CLR over choice installs GameMenu synchronously');
  assert.equal(h.menu.snapshot().selectPopup, true);
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.menuPaints.length, 0, 'warm CLR over choice must not render before timerCB');

  // Root horizontal toggle over choice (GameMenu_KeyPressed @0x49f9c..0x49fb8) also stays unrendered until timerCB
  await h.pressKey('ArrowRight');
  assert.equal(h.menu.snapshot().tab, 2);
  assert.equal(h.menuPaints.length, 0, 'choice-root toggle must not render before timerCB');

  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1, 'next timerCB renders choice-root notebook once');
  assert.equal(h.menuPaints[0].scheduled, true);
  assert.equal(h.menuPaints[0].selectPopup, true);
  assert.equal(h.menuPaints[0].tab, 2);

  // Close back to live choice
  await h.pressKey('Escape');
  assert.equal(h.menu.isOpen(), false);
  await h.stepTimerTick();

  // 2) Warm '7' and '9' shortcuts over choice (EventMgr_KeyPressed @0x3d348 -> GameMenu_OpenShortMenu @0x4a0a8)
  for (const [key, expectedTab] of [['7', 1], ['9', 2]]) {
    h.menuPaints.length = 0;
    await h.pressKey(key);
    assert.equal(h.menu.isOpen(), true, `shortcut ${key} over choice installs leaf synchronously`);
    assert.equal(h.menu.snapshot().overview, false);
    assert.equal(h.menu.snapshot().tab, expectedTab);
    assert.equal(h.menuPaints.length, 0, `warm shortcut '${key}' over choice must not render before timerCB`);

    await h.stepTimerTick();
    assert.equal(h.menuPaints.length, 1, `timerCB renders shortcut '${key}' leaf once`);
    assert.equal(h.menuPaints[0].scheduled, true);
    assert.equal(h.menuPaints[0].tab, expectedTab);

    await h.pressKey('Escape'); // close short menu back to choice
    assert.equal(h.menu.isOpen(), false);
    await h.stepTimerTick();
  }

  // 3) Touch selectBack seam (MenuFrame_selectClear @0x61c28) and cold-art completion over choice
  for (const warm of [true, false]) {
    h.scope.rop2MenuArt = warm ? { ready: true } : null;
    h.menuPaints.length = 0;
    h.hostSessionSeam.selectBack();
    await flushMicrotasks();
    assert.equal(h.menu.isOpen(), true);
    assert.equal(h.menuPaints.length, 0, `${warm ? 'warm' : 'cold'} selectBack must not render before timerCB`);

    await h.stepTimerTick();
    assert.equal(h.menuPaints.length, 1, `${warm ? 'warm' : 'cold'} selectBack renders on next timerCB`);
    assert.equal(h.menuPaints[0].scheduled, true);

    await h.pressKey('Escape');
    assert.equal(h.menu.isOpen(), false);
    await h.stepTimerTick();
  }
});

test('S12-02: ordinary room 7 / 9 shortcuts still open and render in the single KeyProc timerCB', async () => {
  const h = createPhaseHarness({ warmArt: true });
  drainSessionToIdle(h.session);

  for (const [key, expectedTab] of [['7', 1], ['9', 2]]) {
    h.menuPaints.length = 0;
    await h.pressKey(key);
    assert.equal(h.menu.isOpen(), false, `room '${key}' is latched only in GameFrame_KeyPressed`);
    assert.equal(h.menuPaints.length, 0);

    await h.stepTimerTick();
    assert.equal(h.menu.isOpen(), true, `single timerCB opens short menu '${key}' via GameFrame_KeyProc`);
    assert.equal(h.menu.snapshot().overview, false);
    assert.equal(h.menu.snapshot().tab, expectedTab);
    assert.equal(h.menuPaints.length, 1, `single timerCB renders short menu '${key}' in the same callback`);

    await h.pressKey('Escape');
    assert.equal(h.menu.isOpen(), false);
    await h.stepTimerTick();
  }
});

test('S12-02: closing the room notebook paints nothing in the key callback and one room frame on the next timerCB', async () => {
  const h = createPhaseHarness({ warmArt: true });
  drainSessionToIdle(h.session);

  // Ordinary room MENU: GameFrame_KeyPressed @0x43430 only latches the key;
  // the first admitted timerCB runs GameFrame_Process @0x458b4 -> KeyProc
  // @0x44d3c (@0x44ec4 GameMenu_OnMsgOpen) and its MainFrame_Render @0x68c84
  // draws the opened notebook once.
  await h.pressKey('Escape');
  assert.equal(h.menu.isOpen(), false, 'the room MENU key is latched only');
  await h.stepTimerTick();
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menuPaints.length, 1, 'the first admitted timerCB renders the opened menu once');
  h.menuPaints.length = 0;
  h.roomPaints.length = 0;

  // CLR on the GameMenu root: GameMenu_KeyPressed @0x49fd4 -> GameMenu_Close
  // @0x49940 -> GameFrame_SetElementFunc @0x432f4 (0x4997c) installs the room
  // owner. onHandleEvent @0x2e644 -> MainFrame_KeyPressed @0x5b834 returns at
  // 0x5b850 without rendering, so the last notebook framebuffer stands.
  await h.pressKey('Escape');
  assert.equal(h.menu.isOpen(), false, 'the root CLR closes the notebook');
  assert.equal(h.menuPaints.length, 0, 'the close key does not paint a menu frame');
  assert.equal(h.roomPaints.length, 0, 'the close key does not paint the room either');

  // The next timerCB's MainFrame_Render @0x68c84 is the first room frame.
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 0, 'the timer does not paint a closed menu');
  assert.equal(h.roomPaints.length, 1, 'the next timerCB paints the room exactly once');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s12-r4-01-empty-profile-footer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s12-r4-01-empty-profile-footer", async () => {
/** S12-R4-01: An empty character profile list gains a numbered unknown title.
 *
 * Native rules in libroomofprey2.arm32:
 *  - CharInfoMenu_drawBg @0x2ee84:
 *    0x2f38c bl #0x62c28 draws the footer edge-box.
 *    0x2f3a0 ldrsb r3, [r6, #1] loads signed _charInfoMenu[1] (enabled profile count).
 *    0x2f3a4 cmp r3, #0
 *    0x2f3a8 ble #0x2f3f4 branches to epilogue when count <= 0.
 *    0x2f3f0 bl #0x594e8 (KeywordMenu_drawTitle) is therefore never called when count <= 0.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S12-R4-01: ELF pins CharInfoMenu_drawBg count <= 0 branch skipping KeywordMenu_drawTitle', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // 0x2f3a0: ldrsb r3, [r6, #1] (loads count of enabled profiles from _charInfoMenu[1])
  assert.equal(u32(0x2f3a0), 0xe1d630d1, '0x2f3a0: ldrsb r3, [r6, #1]');

  // 0x2f3a4: cmp r3, #0
  assert.equal(u32(0x2f3a4), 0xe3530000, '0x2f3a4: cmp r3, #0');

  // 0x2f3a8: ble #0x2f3f4 (branch to epilogue if count <= 0)
  const bInsn = u32(0x2f3a8);
  assert.equal((bInsn >>> 28) & 0x0f, 0x0d, '0x2f3a8 must be BLE condition');
  const bImm24 = (bInsn & 0x00ffffff) << 8 >> 6;
  const bTarget = (0x2f3a8 + 8 + bImm24) >>> 0;
  assert.equal(bTarget, 0x2f3f4, '0x2f3a8: ble #0x2f3f4');

  // 0x2f3f0: bl KeywordMenu_drawTitle (@0x594e8)
  assert.equal(blTarget(0x2f3f0), 0x594e8, '0x2f3f0: bl KeywordMenu_drawTitle');
});

test('S12-R4-01: describeRoP2CollectionDraw profile view emits no footer title when profile count is 0', () => {
  const content = {
    profiles: [
      { id: 0, char: 0, subject: '신분' },
      { id: 1, char: 0, subject: '행동' },
    ],
    profileById: new Map([
      [0, { id: 0, char: 0, subject: '신분' }],
      [1, { id: 1, char: 0, subject: '행동' }],
    ]),
    charById: new Map([
      [0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }],
    ]),
    textBanks: {
      't/T_GM': {
        entries: {
          30: '세',
          31: 'cm',
          33: '? ? ?',
        },
      },
    },
  };

  // When profileSwitch returns 0 for all profiles, enabled profile count is 0
  const planEmpty = describeRoP2CollectionDraw({
    view: 'profile',
    charId: 0,
    sel: 0,
    content,
    profileSwitch: () => 0,
  });

  const edgeBox = planEmpty.draws.find((d) => d.kind === 'edge-box');
  assert.ok(edgeBox, 'footer edge box is still drawn when empty');

  const titleOpEmpty = planEmpty.draws.find((d) => d.kind === 'num-title');
  assert.equal(titleOpEmpty, undefined, 'empty profile list must NOT emit num-title');

  // When profile count > 0, num-title IS emitted
  const planNonEmpty = describeRoP2CollectionDraw({
    view: 'profile',
    charId: 0,
    sel: 0,
    content,
    profileSwitch: () => 1,
  });
  const titleOpNonEmpty = planNonEmpty.draws.find((d) => d.kind === 'num-title');
  assert.ok(titleOpNonEmpty, 'non-empty profile list must emit num-title');
});

test('S12-R4-01: describeRoP2MenuDraw in-game profile view emits no footer title when enabled profile count is 0', () => {
  const content = {
    profiles: [
      { id: 0, char: 0, subject: '신분' },
    ],
    profileById: new Map([
      [0, { id: 0, char: 0, subject: '신분' }],
    ]),
    charById: new Map([
      [0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }],
    ]),
  };

  // When profileEnabled returns false, enabled profile count is 0
  const planEmpty = describeRoP2MenuDraw(
    { open: true, tab: 1, sel: 0, sub: 'char-info', charId: 0, subSel: 0 },
    {},
    content,
    { profileEnabled: () => false },
  );

  const edgeBox = planEmpty.draws.find((d) => d.kind === 'edge-box');
  assert.ok(edgeBox, 'footer edge box is still drawn when empty');

  const titleOpEmpty = planEmpty.draws.find((d) => d.kind === 'num-title');
  assert.equal(titleOpEmpty, undefined, 'empty in-game profile list must NOT emit num-title');

  // When enabled profile count > 0, num-title IS emitted
  const planNonEmpty = describeRoP2MenuDraw(
    { open: true, tab: 1, sel: 0, sub: 'char-info', charId: 0, subSel: 0 },
    {},
    content,
    { profileEnabled: () => true },
  );
  const titleOpNonEmpty = planNonEmpty.draws.find((d) => d.kind === 'num-title');
  assert.ok(titleOpNonEmpty, 'non-empty in-game profile list must emit num-title');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s12-r4-02-collection-shared-hf-pen.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s12-r4-02-collection-shared-hf-pen", async () => {
/** S12-R4-02: Collection and every notebook child omit the shared HF pen written by the native renderer.
 *
 * Native rules in libroomofprey2.arm32:
 *  - Collection_Render @0x744c0:
 *    0x7462c loads literal 0x4c4c4c (#4c4c4c) for unselected row.
 *    0x74644 changes to white (#ffffff) only for selected row.
 *    0x74678-0x7467c calls HF_SetColor. Cursor 0 leaves row 2 unselected (0x4c4c4c).
 *  - CharMenu_drawBg @0x2f874:
 *    0x2f99c loads 0x888888 and 0x2f9a8 calls HF_SetColor. With roster [0,1] and sel 0, row 1 leaves #888888.
 *  - KeywordMenu_Render @0x5a830:
 *    0x5a8b4 sets 0xfdff9a (#fdff9a) for the final achievement header after drawBg, leaving yellow globally.
 *  - EndMenu_drawBg @0x73624:
 *    0x738d8 sets 0x959595 (#959595) before the outline/subject text.
 *  - CharInfoMenu_drawBg @0x2ee84:
 *    0x2f030 loads white and 0x2f034 calls HF_SetColor. KeywordMenu_drawTitle does not set color. Leaves #ffffff.
 *  - CharDscMenu_drawText @0x2e90c:
 *    0x2e960 calls KeywordMenu_drawTitle before HF_SetColor(0xffffff) at 0x2e968. Title inherits active pen.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S12-R4-02: ELF pins Collection and child view HF_SetColor writes and literals', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // Collection_Render @0x7462c loads literal 0x4c4c4c @0x7490c
  assert.equal(u32(0x7490c), 0x4c4c4c, '0x7490c: literal 0x4c4c4c');
  assert.equal(blTarget(0x7467c), 0x52c50, '0x7467c: bl HF_SetColor');

  // CharMenu_drawBg literal @0x2fab0 is 0x888888
  assert.equal(u32(0x2fab0), 0x888888, '0x2fab0: literal 0x888888');
  assert.equal(blTarget(0x2f9a8), 0x52c50, '0x2f9a8: bl HF_SetColor');

  // KeywordMenu_Render @0x5a8b4: mov r0, #0xfe0000; sub r0, r0, #0x66 -> 0xfdff9a
  assert.equal(u32(0x5a8b4), 0xe3a008fe, '0x5a8b4: mov r0, #0xfe0000');
  assert.equal(u32(0x5a8b8), 0xe2400066, '0x5a8b8: sub r0, r0, #0x66');
  assert.equal(blTarget(0x5a8bc), 0x52c50, '0x5a8bc: bl HF_SetColor');

  // EndMenu_drawBg literal @0x73940 is 0x959595
  assert.equal(u32(0x73940), 0x959595, '0x73940: literal 0x959595');
  assert.equal(blTarget(0x738dc), 0x52c50, '0x738dc: bl HF_SetColor');

  // CharInfoMenu_drawBg @0x2f030: mvn r0, #0xff000000 (0xffffff)
  assert.equal(u32(0x2f030), 0xe3e004ff, '0x2f030: mvn r0, #0xff000000');
  assert.equal(blTarget(0x2f034), 0x52c50, '0x2f034: bl HF_SetColor');

  // CharDscMenu_drawText @0x2e960 bl KeywordMenu_drawTitle before HF_SetColor(0xffffff)
  assert.equal(blTarget(0x2e960), 0x594e8, '0x2e960: bl KeywordMenu_drawTitle');
  assert.equal(u32(0x2e964), 0xe3e004ff, '0x2e964: mvn r0, #0xff000000');
  assert.equal(blTarget(0x2e968), 0x52c50, '0x2e968: bl HF_SetColor');
});

test('S12-R4-02: paintRoP2CollectionPlan publishes final native HF pen across all Collection views', () => {
  const ctx = {
    fillRect() {}, fillText() {}, save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, clip() {}, translate() {}, scale() {},
    measureText: () => ({ width: 0 }),
    set fillStyle(v) {}, set globalAlpha(v) {}, set strokeStyle(v) {}, set font(v) {},
  };

  // 1. Hub with cursor 0: row 2 is unselected -> #4c4c4c
  const planHub0 = describeRoP2CollectionDraw({
    view: 'main',
    heading: '컬렉션',
    rows: ['등장인물', '키워드', '엔딩'],
    sel: 0,
    percent: 0,
  });
  const auditHub0 = paintRoP2CollectionPlan(ctx, planHub0);
  assert.equal(auditHub0.pen, '#4c4c4c', 'hub cursor 0 leaves #4c4c4c');

  // 2. Hub with cursor 2: row 2 is selected -> #ffffff
  const planHub2 = describeRoP2CollectionDraw({
    view: 'main',
    heading: '컬렉션',
    rows: ['등장인물', '키워드', '엔딩'],
    sel: 2,
    percent: 0,
  });
  const auditHub2 = paintRoP2CollectionPlan(ctx, planHub2);
  assert.equal(auditHub2.pen, '#ffffff', 'hub cursor 2 leaves #ffffff');

  // 3. Char view with 2 rows and cursor 0: last row (1) is unselected -> #888888
  const planChar = describeRoP2CollectionDraw({
    view: 'char',
    heading: '등장인물',
    openTotal: 2,
    cells: [{ name: '하태성', job: '경찰' }, { name: '서재호', job: '신문기자' }],
    sel: 0,
  });
  const auditChar = paintRoP2CollectionPlan(ctx, planChar);
  assert.equal(auditChar.pen, '#888888', 'char list with cursor 0 leaves #888888');

  // 4. Keyword view: final header text leaves #fdff9a
  const content = {
    keywords: [{ id: 0, category: 0, subject: '강성중' }],
    keywordById: new Map([[0, { id: 0, category: 0, subject: '강성중', roomIdx: 0 }]]),
    textBanks: {
      't/T_GM': { entries: { 25: '단서', 32: '?', 33: '?' } },
      't/T_MAINM': { entries: { 19: '미입수 키워드' } },
    },
  };
  const planKeyword = describeRoP2CollectionDraw({
    view: 'keyword',
    heading: '키워드',
    openTotal: 1,
    cat: 0,
    sel: 0,
    content,
    kwSwitch: () => 3,
    kwAccess: () => 1,
  });
  const auditKeyword = paintRoP2CollectionPlan(ctx, planKeyword);
  assert.equal(auditKeyword.pen, '#fdff9a', 'keyword list leaves #fdff9a');

  // 5. Endmenu view: EndMenu_drawBg leaves #959595
  const planEnd = describeRoP2CollectionDraw({
    view: 'endmenu',
    heading: '엔딩',
    cells: Array.from({ length: 30 }, (_, i) => ({ open: false, title: `엔딩 ${i + 1}`, subject: '' })),
    sel: 0,
    openTotal: 0,
  });
  const auditEnd = paintRoP2CollectionPlan(ctx, planEnd);
  assert.equal(auditEnd.pen, '#959595', 'endmenu leaves #959595');

  // 6. Profile view: CharInfoMenu_drawBg leaves #ffffff
  const profileContent = {
    profiles: [{ id: 0, char: 0, subject: '신분' }],
    profileById: new Map([[0, { id: 0, char: 0, subject: '신분' }]]),
    charById: new Map([[0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }]]),
    textBanks: { 't/T_GM': { entries: { 30: '세', 31: 'cm', 33: '? ? ?' } } },
  };
  const planProfile = describeRoP2CollectionDraw({
    view: 'profile',
    charId: 0,
    sel: 0,
    content: profileContent,
    profileSwitch: () => 1,
  });
  const auditProfile = paintRoP2CollectionPlan(ctx, planProfile);
  assert.equal(auditProfile.pen, '#ffffff', 'profile leaves #ffffff');

  // 7. Detail view: leaves #ffffff
  const planDetail = describeRoP2CollectionDraw({
    view: 'detail',
    dscKind: 'profile',
    listTotal: 1,
    detail: { number: 0, title: '01.신분', subject: '신분', body: '경찰관이다.', sw: 1 },
    page: 0,
    pages: 1,
  });
  const auditDetail = paintRoP2CollectionPlan(ctx, planDetail);
  assert.equal(auditDetail.pen, '#ffffff', 'detail leaves #ffffff');
});

test('S12-R4-02: collection hub propagates final pen to shared ctx.hfPen and profile detail inherits it', () => withStrictOriginalRoP2(() => {
  const hfPen = { color: '#6e6e6e' };
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, fillRect() {}, fillText() {}, drawImage() {},
    measureText: () => ({ width: 0 }),
    set fillStyle(v) {}, set globalAlpha(v) {}, set strokeStyle(v) {}, set font(v) {},
  };

  const content = {
    chars: [
      { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 },
      { id: 1, name: '서재호', job: '신문기자', age: 29, height: 175, sex: 0 },
    ],
    charById: new Map([
      [0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }],
      [1, { id: 1, name: '서재호', job: '신문기자', age: 29, height: 175, sex: 0 }],
    ]),
    profiles: [
      { id: 0, char: 0, subject: '신분', body: '경찰관이다.' },
    ],
    profileById: new Map([
      [0, { id: 0, char: 0, subject: '신분', body: '경찰관이다.' }],
    ]),
    keywords: [
      { id: 0, category: 0, subject: '강성중', dsc: '강성중' },
    ],
    keywordById: new Map([
      [0, { id: 0, category: 0, subject: '강성중', dsc: '강성중' }],
    ]),
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `엔딩 ${id + 1}`, outline: `엔딩 ${id + 1}`, dsc: `설명 ${id + 1}` })),
    textBanks: {
      't/T_MAINM': { entries: { 13: '컬렉션', 16: '등장인물', 17: '키워드', 18: '엔딩', 19: '미입수 키워드', 20: '미확인 엔딩', 36: '저장했습니다.' } },
      't/T_GM': { entries: { 30: '세', 31: 'cm', 33: '? ? ?' } },
    },
  };

  const session = {
    game: {
      charListUp: [0, 1],
      keywordAccessStatus: [1, 0, 0, 0],
    },
    exportProfile: () => ({}),
    snapshot: () => ({}),
  };

  const hostCtx = {
    ctx,
    canvas,
    hfPen,
    content: () => content,
    session,
    assets: () => ({ banks: {}, sprites: {} }),
    publish() {},
  };

  const hub = createRoP2CollectionHubAdapter(hostCtx);
  hub.mount();

  // 1. Initial hub frame with cursor 0 updates shared hfPen.color to #4c4c4c
  hub.paint();
  assert.equal(hfPen.color, '#4c4c4c', 'hub frame updates shared hfPen to #4c4c4c');

  // 2. Open Characters view (move to cursor 1 -> CharMenu)
  hub.handleKey('down');
  assert.equal(hub.status().cursor, 1);
  hub.handleKey('OK'); // enters char list
  assert.equal(hub.status().view, 'char');
  hub.paint();
  assert.equal(hfPen.color, '#888888', 'char list frame updates shared hfPen to #888888');

  // 3. Fast entry to profile detail: char 0 -> profile 0 -> detail
  hub.handleKey('OK'); // enters profile grid
  assert.equal(hub.status().view, 'profile');
  hub.handleKey('OK'); // enters profile detail
  assert.equal(hub.status().view, 'detail');
  // First detail frame: num-title heading inherits incoming pen (#888888)
  const detailPaint = hub.paint();
  const titleText = detailPaint.texts.find((t) => t.kind === 'num-title');
  assert.ok(titleText, 'must have num-title');
  assert.equal(titleText.color, '#888888', 'num-title heading inherits incoming pen #888888');
  // At HEAD, after body text paints with #ffffff, hfPen becomes #ffffff
  assert.equal(hfPen.color, '#ffffff', 'profile detail leaves #ffffff after body text');
}));

test('S12-R4-02: fast restart after Collection inherits #4c4c4c into ResReQ state 1', () => withStrictOriginalRoP2(() => {
  const hfPen = { color: '#ffffff' };
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, fillRect() {}, fillText() {}, drawImage() {},
    measureText: () => ({ width: 0 }),
    set fillStyle(v) {}, set globalAlpha(v) {}, set strokeStyle(v) {}, set font(v) {},
  };

  const content = {
    chars: [{ id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }],
    charById: new Map([[0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }]]),
    profiles: [{ id: 0, char: 0, subject: '신분', body: '경찰관이다.' }],
    profileById: new Map([[0, { id: 0, char: 0, subject: '신분', body: '경찰관이다.' }]]),
    keywords: [{ id: 0, category: 0, subject: '강성중', dsc: '강성중' }],
    keywordById: new Map([[0, { id: 0, category: 0, subject: '강성중', dsc: '강성중' }]]),
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `엔딩 ${id + 1}`, outline: `엔딩 ${id + 1}`, dsc: `설명 ${id + 1}` })),
    textBanks: {
      't/T_MAINM': {
        entries: {
          0: '처음부터', 1: '이어하기', 2: '옵션', 3: '컬렉션',
          4: '새로 시작하시겠습니까?', 5: '예', 6: '아니오', 7: '게임을 재시작하시겠습니까?', 8: '기존의 세이브데이터는 지워집니다.',
          13: '컬렉션', 16: '등장인물', 17: '키워드', 18: '엔딩', 36: '저장했습니다.',
        },
      },
    },
  };

  const session = {
    game: { charListUp: [] },
    titleHasSave: () => true,
    titleConfirmInfo: () => ({}),
    titleActivate: () => true,
    titleOnPhase: () => {},
    exportProfile: () => ({}),
    snapshot: () => ({}),
  };

  const hostCtx = {
    ctx,
    canvas,
    hfPen,
    content: () => content,
    session,
    assets: () => ({ banks: {}, sprites: {} }),
    publish() {},
  };

  const title = createRoP2TitleAdapter(hostCtx);
  title.mount({ splash: false });

  // Advance title through logo/title to menu
  for (let i = 0; i < 6 && title.status().phase !== 'menu'; i += 1) title.handlePointer(120, 200);
  if (title.status().phase !== 'menu') title.tick(50);
  assert.equal(title.status().phase, 'menu');

  // Enter StartMenu (cursor 0: '게임시작')
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');

  // Mount Collection and paint it: leaves #4c4c4c in hfPen
  const hub = createRoP2CollectionHubAdapter(hostCtx);
  hub.mount();
  hub.paint(); // leaves #4c4c4c in hfPen
  assert.equal(hfPen.color, '#4c4c4c');
  hub.dismiss();

  // Now back in Title StartMenu. Select row 2 (Restart / 다시하기)
  // With save, default startSel is 1 (Continue), so one 'down' moves to 2 (Restart)
  title.handleKey('down');
  assert.equal(title.status().startSel, 2);
  title.handleKey('OK'); // opens restart confirm
  assert.equal(title.status().phase, 'confirm');

  // Fast keyboard restart: select Yes, confirm -> ResReQ
  title.handleKey('left'); // select Yes
  title.handleKey('OK'); // confirms Yes -> opens ResReQ state 0
  assert.equal(title.status().phase, 'resreq');
  title.handleKey('left'); // select Yes in ResReQ
  title.handleKey('OK'); // confirms Yes in ResReQ -> state 1 ('저장했습니다.')

  const titleStatus = title.status();
  assert.equal(titleStatus.phase, 'resreq');
  assert.equal(titleStatus.resreq?.penColor, '#4c4c4c', 'ResReQ state 1 must inherit #4c4c4c from Collection');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s12-r4-03-touch-notebook-hide-choice-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s12-r4-03-touch-notebook-hide-choice-clock", async () => {
      const APP_SRC = __imp_0_APP_SRC;
/** S12-R4-03: Hiding a notebook opened by touch over a timed choice discards its outstanding timer correction.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_drawSelect @0x3d8fc:
 *    The entered choice Render continues after its touch callback changes ownership:
 *    0x3dc54-0x3dc58 resumes STimer, then 0x3db2c calls drawSTimer.
 *  - EventMgr_drawSTimer @0x3d484:
 *    0x3d77c-0x3d7e0 computes remaining time from limit + stored start - accumulated - current time,
 *    with two current-time samples (0x3d798 and 0x3d7c8). It never changes the stored start/accumulator
 *    during a draw.
 *  - MainFrame_GameHideNotifySM @0x5c01c:
 *    The notebook hide callback tests _bInGame and only calls SM_StopSound at 0x5c038;
 *    the show callback 0x5bfe8 only calls SM_PlayBg. Neither changes STimer.
 *
 * Port fix:
 *  - vm-rop2.js advanceSelectClock({ commit: false }):
 *    Consume _selectMidFrameOffsetMs and _selectRenderPrechargedMs when advancing choice clock during notebook dwell.
 *  - app.js rop2OnAppHide():
 *    Clear precharges after menu accruals rather than before, so fractional pre-hide dwell consumes outstanding correction credits.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function makeSession() {
  return new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
}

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

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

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
  throw new Error(`VA 0x${va.toString(16)} not in any PT_LOAD segment`);
}

const u32 = (va) => BIN.readUInt32LE(vaOff(BIN, va));
const branchTarget = (va) => {
  const insn = u32(va);
  const op = (insn >>> 24) & 0x0e;
  assert.ok(op === 0x0a, `expected B or BL at 0x${va.toString(16)}`);
  let imm24 = insn & 0x00ffffff;
  if (imm24 & 0x00800000) imm24 -= 0x01000000;
  return (va + 8 + (imm24 << 2)) >>> 0;
};

test('S12-R4-03: ELF pins EventMgr_drawSelect resume and MainFrame_GameHideNotifySM sound-only hide', { skip: !BIN && 'guest binary not staged' }, () => {
  // EventMgr_drawSelect @0x3d8fc sets r0=0 at 0x3dc54 and calls EventMgr_STimerPause(0) @0x3dc58 to resume
  assert.equal(u32(0x3dc54), 0xe3a00000, '0x3dc54: mov r0, #0');
  assert.equal(branchTarget(0x3dc58), 0x3a25c, '0x3dc58: bl EventMgr_STimerPause');
  // and calls EventMgr_drawSTimer @0x3db2c
  assert.equal(branchTarget(0x3db2c), 0x3d484, '0x3db2c: bl EventMgr_drawSTimer');

  // EventMgr_drawSTimer @0x3d484 samples MC_knlCurrentTime @0x3d798 and @0x3d7c8
  assert.equal(branchTarget(0x3d798), 0x79b6c, '0x3d798: bl MC_knlCurrentTime');
  assert.equal(branchTarget(0x3d7c8), 0x79b6c, '0x3d7c8: bl MC_knlCurrentTime');

  // MainFrame_GameHideNotifySM @0x5c01c calls SM_StopSound @0x5c038 (0x714f4 is SM_StopSound)
  assert.equal(branchTarget(0x5c038), 0x714f4, '0x5c038: b SM_StopSound');
});

test('S12-R4-03: advanceSelectClock commit:false consumes mid-frame offset and render precharge', () => {
  const session = makeSession();
  session.wait = 'select';
  session.select = {
    timerTotalSec: 15,
    timerElapsedMs: 12887,
    timerPaused: false,
    displaySeconds: 2,
    closePhase: 0,
  };
  session.noteSelectMidFrameOffset(8);
  session._selectRenderPrechargedMs = 2;

  // Advance clock by 10ms during notebook dwell (commit: false, consumePrecharge: true)
  session.advanceSelectClock(10, { commit: false, consumePrecharge: true });

  // 8ms offset is skipped, 2ms precharge is consumed -> net delta added to timerElapsedMs is 0ms
  assert.equal(session._selectMidFrameOffsetMs, 0, 'mid-frame offset consumed');
  assert.equal(session._selectRenderPrechargedMs, 0, 'render precharge consumed');
  assert.equal(session.select.timerElapsedMs, 12887, 'timerElapsedMs retains 12887 without phantom +10ms charge');
  assert.equal(session.select.displaySeconds, 2);

  // Subsequent advance of 40ms adds full 40ms since corrections are now settled
  session.advanceSelectClock(40, { commit: false, consumePrecharge: true });
  assert.equal(session.select.timerElapsedMs, 12927, 'subsequent advance adds full delta');
});

test('S12-R4-03: host rop2OnAppHide preserves precharge credits across fractional menu accrual', () => {
  const session = makeSession();
  session.wait = 'select';
  session.select = {
    timerTotalSec: 15,
    timerElapsedMs: 12887,
    timerPaused: false,
    displaySeconds: 2,
    closePhase: 0,
  };
  session.noteSelectMidFrameOffset(8);
  session._selectRenderPrechargedMs = 2;

  let currentNow = 100050;
  const rop2 = {
    session,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100050,
    selectClockSampleAt: 100050,
    chapterClockSampleAt: 0,
  };

  const sandbox = {
    performance: { now: () => currentNow },
    Date: { now: () => currentNow },
    gate: { isCurrent: () => true },
    token: 1,
    canvas: { dataset: {} },
    rop2HostBoundary: { flush: () => {} },
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2FrameBusy: false,
    rop2GameSlice: () => true,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2OptOverlay: null,
    renderer: {},
    rop2WorldSaveStep: 0,
    rop2Qm: { open: false },
    rop2Menu: { isOpen: () => true },
    rop2MenuInheritsPlaytime: () => true,
    rop2VmFn: (name) => {
      if (name === 'accruePlayTime') return function accruePlayTime() {};
      if (name === 'accrueChapterTime') return function accrueChapterTime() {};
      if (name === 'pauseGameTimer') return function pauseGameTimer() {};
      return () => {};
    },
    rop2Host: { title: {} },
    getRoP2FrameSliceMs: () => 50,
    rop2,
  };

  vm.createContext(sandbox);

  const fnAccrue = extractFunction(APP_SRC, 'rop2AccrueInheritedMenuPlaytime');
  const fnHide = extractFunction(APP_SRC, 'rop2OnAppHide');
  vm.runInContext(`${fnAccrue}\n\n${fnHide}`, sandbox);

  // Advance time by 10ms and trigger app hide at 100060
  currentNow = 100060;
  sandbox.rop2OnAppHide();

  // rop2OnAppHide must accrue 10ms into inherited menu playtime:
  // With corrections preserved, 8ms offset + 2ms precharge are consumed, leaving timerElapsedMs at 12887
  // (At base, clearHostClockPrecharges wiped corrections first, causing timerElapsedMs to jump to 12897)
  assert.equal(session.select.timerElapsedMs, 12887, 'timerElapsedMs retains 12887 after hide');
  assert.equal(session._selectMidFrameOffsetMs, 0);
  assert.equal(session._selectRenderPrechargedMs, 0);
});

test('S12-R4-03: end-to-end trace with hide retains 1003ms remaining and display 1 without timeout', async () => {
  const session = makeSession();
  session.wait = 'select';
  session.select = {
    timerTotalSec: 15,
    timerElapsedMs: 12885,
    timerPaused: false,
    displaySeconds: 2,
    closePhase: 0,
    options: ['1', '2'],
    cursor: 0,
  };

  // Retiring choice render at frame 100000:
  // Resume at 100008, samples at 100009/100010
  // renderExtra2 = 10, offset = 8 -> precharge = 2ms, baseElapsed = 12885 + 2 = 12887
  session.setWallClockNow(() => currentNow);
  session.noteSelectMidFrameOffset(8);
  session._selectRenderPrechargedMs = 2;
  session.select.timerElapsedMs = 12887;

  let currentNow = 100050;
  const rop2 = {
    session,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100050,
    selectClockSampleAt: 100050,
    chapterClockSampleAt: 0,
  };

  const sandbox = {
    performance: { now: () => currentNow },
    Date: { now: () => currentNow },
    gate: { isCurrent: () => true },
    token: 1,
    canvas: { dataset: {} },
    rop2HostBoundary: { flush: () => {} },
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2FrameBusy: false,
    rop2GameSlice: () => true,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2OptOverlay: null,
    renderer: {},
    rop2WorldSaveStep: 0,
    rop2Qm: { open: false },
    rop2Menu: { isOpen: () => true },
    rop2MenuInheritsPlaytime: () => true,
    rop2VmFn: (name) => {
      if (name === 'accruePlayTime') return function accruePlayTime() {};
      if (name === 'accrueChapterTime') return function accrueChapterTime() {};
      if (name === 'pauseGameTimer') return function pauseGameTimer() {};
      return () => {};
    },
    rop2Host: { title: {} },
    getRoP2FrameSliceMs: () => 50,
    rop2,
  };

  vm.createContext(sandbox);
  const fnAccrue = extractFunction(APP_SRC, 'rop2AccrueInheritedMenuPlaytime');
  const fnHide = extractFunction(APP_SRC, 'rop2OnAppHide');
  const fnShow = extractFunction(APP_SRC, 'rop2OnAppShow');
  const fnDone = extractFunction(APP_SRC, 'rop2ResumeInputFrameDone');
  const fnFrame = extractFunction(APP_SRC, 'rop2FrameOwnerOnce');
  vm.runInContext(`${fnAccrue}\n\n${fnHide}\n\n${fnShow}\n\n${fnDone}\n\n${fnFrame}`, sandbox);

  // Hide at 100060 (10ms into frame 100050)
  currentNow = 100060;
  sandbox.rop2OnAppHide();
  assert.equal(session.select.timerElapsedMs, 12887, 'precharge/offset consumed on hide accrual');

  // Show at 101060: P2L9-NAT-01 accrues the 1000ms hidden wall gap on the first resumed host frame
  currentNow = 101060;
  sandbox.rop2OnAppShow();
  await sandbox.rop2FrameOwnerOnce(currentNow);
  assert.equal(session.select.timerElapsedMs, 12887 + 1000); // 13887

  // Next frame callback at 101100 (40ms elapsed since show)
  currentNow = 101100;
  sandbox.rop2AccrueInheritedMenuPlaytime(40);
  assert.equal(session.select.timerElapsedMs, 13887 + 40); // 13927

  // Return to choice at frame 101120:
  // Post-show frame head at 101100 (50ms delta since show/menu tick at 101050).
  // Return render at 101120 has sample 101120 (renderExtra = 20ms).
  // Total wall time from resume (100008 to 100060: 52ms; 101060 to 101120: 60ms; total 1112ms).
  // 12885 + 1112 = 13997ms elapsed. Remaining = 15000 - 13997 = 1003ms.
  // 1003ms > 0 -> displaySeconds = 1, timeout NOT expired.
  currentNow = 101120;
  session.advanceSelectClock(50, { commit: true, frameHeadAt: 101100, renderMs: 20 });
  assert.equal(session.select.timerElapsedMs, 13997, 'concrete trace elapsed matches native 13997ms');
  assert.equal(session.select.displaySeconds, 1, 'remaining 1003ms displays 1 second');
  assert.equal(session.wait, 'select', 'choice has not timed out');
  assert.equal(session.select.closePhase, 0, 'closePhase remains 0');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
