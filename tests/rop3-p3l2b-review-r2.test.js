/** P3L2b review round 2 — the title confirmation frames, the collection
 *  keyword auto-repeat clock and the particle clock over hide/show.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - timerCB @0x7ea68 calls MainFrame_Process @0x6e4d8 (counter + 1, back to
 *     0 once the old value passed 1000) and then MainFrame_Render @0x7ea6c:
 *     ONE counter step per timer delivery. The confirmation Renders
 *     (StartMenu_RenderCommon @0x8e9e0 -> GameMenu_drawBg @0x55adc) only read
 *     it; the s/SPR_TITLE action-6 backdrop cell advances on even values.
 *   - MainMenu_drawOkPop @0x6f294: `ldr r8,[pc,#0x114]` @0x6f2b4 loads the
 *     body colour 0x37322a (literal @0x6f3d0); HF_SetColor(r8) @0x6f2e0, the
 *     white pen @0x6f334, then `stm sp,{r8,sl}` @0x6f34c passes r8 as the 5th
 *     (outline) argument of HF_DrawTextOutline @0x6f350. The OK label's
 *     outline is the brown body colour, not a Text_getTextSize byte length.
 *   - KeywordMenu_KeyPressed @0x6b958 stamps MC_knlCurrentTime (bl 0x938e4
 *     @0x6b994, strd @0x6b9a8); KeywordMenu_KeyProc @0x6cdfc samples the same
 *     clock (bl 0x938e4 @0x6cfc4), subtracts the stamp (@0x6cfcc/@0x6cfd0)
 *     and repeats only past 0x1f4 ms (cmp @0x6d058).
 *   - ParticleOnIdle @0x85a78 ages a set by MC_knlCurrentTime (bl 0x938e4
 *     @0x85f40) minus its stored 64-bit stamp (@0x85f50-@0x85f5c): one real
 *     clock difference between two draws, whatever happened in between.
 *
 *  Every test drives the production path: the extracted src/app.js host
 *  functions, the real boot painters, the real title adapter and the real VM.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { rop3Css565 } from '../src/render/rop3/prim565.js';
import { nbKeywordKey, nbKeywordLatchAfterPress, nbKeywordHoldFrame, nbKeywordOpen } from '../src/render/rop3/notebook.js';
import { loadRoP3Catalogs, getKeywordCategory } from '../src/resources/rop3/catalogs3.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3 } from '../src/game/rop3/saves3.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const CONTENT = readJson(path.join(A3, 'content.json'));
const LAYOUTS = loadTouchLayouts(readJson(path.join(A3, 'shell-records.json')));

/* ---- production functions, extracted from src/app.js ---- */
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const FUNCS = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && node.id?.name?.startsWith('rop3')) {
    if (!FUNCS.has(node.id.name)) FUNCS.set(node.id.name, SOURCE.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
}(parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module', range: true })));
function prod(...names) {
  for (const n of names) assert.ok(FUNCS.has(n), `production function ${n} exists in src/app.js`);
  return names.map((n) => FUNCS.get(n)).join('\n');
}

function bootHarness() {
  const dims = new Map(readJson(path.join(A3, 'manifest.json')).images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', textBaseline: '', globalCompositeOperation: 'source-over',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect(x, y, w, h) { ops.push({ op: 'fillRect', x, y, w, h, style: this.fillStyle }); },
    drawImage: (img, x, y) => ops.push({ op: 'drawImage', id: img?.__id ?? null, x, y }),
    fillText: (t, x, y) => ops.push({ op: 'fillText', t, x, y }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push({ op: 'putImageData', x, y, w: data.width, h: data.height }),
  };
  const renderer = {
    ctx, ops,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return { renderer, ops };
}
const newBoot = (renderer) => createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/?game=3', setStatus: () => {} });

/* ===================== R01: one MainFrame step per frame ===================== */

test('R01 host rop3GameSlice + boot.paintStartConfirm: one MainFrame_Process per timer delivery (cells 0,0,1,1,2,2)', async () => {
  const { renderer } = bootHarness();
  const boot = await newBoot(renderer);
  const audits = [];
  const adapter = createRoP3TitleAdapter({
    ctx: { canvas: { width: 240, height: 400 } },
    touch: () => LAYOUTS,
    content: () => CONTENT,
    assets: () => ({}),
    publish: () => {},
    titleNative: {
      paint: () => boot.paintTitle(),
      key: () => 'menu', // the title phase is not under test
      paintMenu: (curSel) => boot.paintMainMenu(curSel),
      resetMenu: (full) => boot.resetMainMenu(full),
      paintStart: (curSel, mainSel, labels) => boot.paintStartMenu(curSel, mainSel, labels),
      openStart: (fresh = true) => boot.openStartMenu(fresh),
      startMoved: () => boot.startMenuMoved(),
      startReady: () => true,
      openConfirm: (kind) => boot.openStartConfirm(kind),
      // the app.js wiring (`paintConfirm: (options) => rop3.paintStartConfirm(options)`), observed
      paintConfirm: async (options) => { const a = await boot.paintStartConfirm(options); audits.push(a); return a; },
    },
    session: {
      titleHasSave: () => true, titleActivate: () => {}, titleReadData: () => ({ hasKg: false }),
      titleOnPhase: () => {}, titleTouchSfx: () => {},
    },
  });
  adapter.mount();
  adapter.handleKey('OK'); adapter.handleKey('OK'); adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(boot.mainFrameNo(), 0);

  const c = {
    rop3SliceBusy: false,
    rop3: { stepMainFrame: () => boot.stepMainFrame(), mainFrameNo: () => boot.mainFrameNo() },
    rop3RoomWallPendingMs: undefined, rop3RoomWallFracMs: 0,
    rop3GameStarted: false,
    rop3Shell: { front: null, collection: null, titleLeaf: null },
    rop3Host: { title: adapter, audio: { poll: () => {} } },
  };
  vm.runInContext(`${prod('rop3GameSlice')}\nglobalThis.__slice = rop3GameSlice;`, vm.createContext(c));

  const counters = [];
  const cells = [];
  for (let frame = 1; frame <= 6; frame += 1) {
    const before = audits.length;
    await c.__slice(); // timerCB: MainFrame_Process then the confirm Render
    for (let i = 0; i < 200 && audits.length === before; i += 1) await new Promise((r) => setTimeout(r, 1));
    assert.equal(audits.length, before + 1, `frame ${frame} painted one confirmation frame`);
    // the adapter's paint chain releases its busy latch after publishing; the
    // next timer delivery comes 50 ms later
    await new Promise((r) => setTimeout(r, 5));
    counters.push(boot.mainFrameNo());
    cells.push(audits.at(-1).audit.find((a) => a.kind === 'sprite' && a.sprite === 'TITLE' && a.action === 6).cell);
  }
  assert.deepEqual(counters, [1, 2, 3, 4, 5, 6], 'MainFrame_Process @0x6e4d8 runs once per timer delivery');
  assert.deepEqual(cells, [0, 0, 1, 1, 2, 2], 'GameMenu_drawBg @0x55adc: the backdrop cell steps on even counters only');
});

/* ===================== R05: OK-only outline colour ===================== */

for (const [kind, bodyY] of [['restartSaved', 193], ['initComp', 185]]) {
  test(`R05 boot.paintStartConfirm(${kind}): drawOkPop outlines the OK label in 0x37322a (@0x6f2b4/@0x6f34c)`, async () => {
    const { renderer, ops } = bootHarness();
    const boot = await newBoot(renderer);
    boot.openStartMenu(false);
    boot.openStartConfirm(kind);
    const out = await boot.paintStartConfirm({ kind, mainSel: 0 });
    assert.ok(out.audit.some((a) => a.kind === 'hfwrap' && a.y === bodyY), 'drawOkPop body row');
    const ok = out.audit.find((a) => a.kind === 'hftext' && a.x === 120 && a.y === 265);
    assert.ok(ok, 'the OK label at (CX, CY+0x41)');
    assert.equal(ok.outline, 0x37322a, 'HF_DrawTextOutline 5th argument = r8 = 0x37322a, not the label byte length');
    // The outline pen reaches the canvas as the 565 brown, never black.
    const brown = rop3Css565(0x37322a);
    const black = rop3Css565(0);
    const labelPx = ops.filter((o) => o.op === 'fillRect' && o.w === 1 && o.h === 1 && o.y >= 264 && o.y <= 282 && o.x >= 96 && o.x <= 144);
    assert.ok(labelPx.some((o) => o.style === brown), 'outline pixels drawn in RGB565 0x3185');
    assert.ok(!labelPx.some((o) => o.style === black), 'no black (byte-length) outline pixels');
  });
}

/* ===================== R02: collection keyword auto-repeat clock ===================== */

test('R02 collection KeywordMenu: the KeyPressed stamp and the KeyProc frame read the same wall clock (50/500/501 ms)', async () => {
  const cats = loadRoP3Catalogs(readJson(path.join(A3, 'catalogs.json')));
  const kc = { getSwitchKeyword: () => 0, categoryOf: (id) => getKeywordCategory(cats, id) };
  const kw = nbKeywordOpen({ inGame: false, ...kc });
  assert.equal(kw.ids.length, 148, 'shipped category 0 has 148 keywords');
  const cs = { view: 'KeywordMenu', kw, coll: { cnt: {} }, char: null, gen: 1 };
  const PERF0 = 5_000; // performance.now origin (page load)
  const WALL0 = 1_730_000_000_000; // Date.now origin (epoch)
  const c = {
    t: 0,
    performance: { now: () => PERF0 + c.t },
    Date: { now: () => WALL0 + c.t },
    Math,
    canvas: { dataset: {} },
    rop3Shell: { collection: cs },
    rop3CollPending: null, rop3CollTapPending: null,
    rop3: {
      session: { game: {} },
      startPaperMot: () => 0x11,
      paintCollectionFrame: async () => ({ paperMot: 0x11, calls: [] }),
    },
    rop3Host: { title: { status: () => ({ menuSel: 0 }) } },
    rop3CollPublish: () => {},
    rop3NbKwCtx: () => kc,
    rop3NotebookTextOf: () => '', rop3Catalogs: cats,
    isMovingPaperMot: () => false,
    nbKeywordKey, nbKeywordLatchAfterPress, nbKeywordHoldFrame,
  };
  vm.runInContext(`let rop3CollHold = null;\n${prod('rop3WallNow', 'rop3CollHoldStep', 'rop3CollKey', 'rop3CollectionSlice')}
    globalThis.__key = rop3CollKey; globalThis.__slice = rop3CollectionSlice;`, vm.createContext(c));
  assert.equal(c.__key(-4, 'key'), 'move', 'RIGHT is one KeywordMenu_KeyPressed step');
  assert.equal(kw.mm.cur, 1, 'index 0 -> 1 at the press');
  const at = async (ms) => {
    c.t = ms;
    await c.__slice(); // CollMain frame: the hold step, then the collection paint
    assert.equal(c.canvas.dataset.rop3CollectionError, undefined, 'the collection frame painted');
    return kw.mm.cur;
  };
  assert.equal(await at(50), 1, '50 ms: no repeat (elapsed <= 0x1f4)');
  assert.equal(await at(500), 1, '500 ms: still no repeat (cmp #0x1f4 @0x6d058)');
  assert.equal(await at(501), 2, '501 ms: the first auto-repeat step');
});

/* ===================== R03: particle clock over hide/show ===================== */

test('R03 rop3OnAppHide/rop3OnAppShow with the live particle draw clock: hidden interval aged once', () => {
  const hex = '5a0a0101020300';
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 1, entries: [{ id: 1, text: '열 초 안에 골라라' }] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]), gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  const c = {
    nowMs: 50,
    gate: { isCurrent: () => true }, token: 1,
    rop3AppHidden: false, rop3PumpLastTs: 0, rop3FramePeriodMs: 50,
    rop3GameStarted: true, rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3Host: { audio: { suspend: () => {}, resume: () => {} }, saves: { quickSavePopup: null }, front: {} },
    rop3HostBoundary: { flush: () => {} },
    canvas: { dataset: {} },
    rop3: { session: s },
    rop3PlayClock: createRoP3PlayClock(),
    rop3RoomWallPendingMs: 0, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3HiddenWallMs: 0, rop3PumpWallLastMs: 0, rop3PumpPerfLastMs: 0, rop3ShowRoomAnchorMs: 0,
    playtimePauseRoP3, playtimeAdvanceRoP3,
    rop3WallNow: () => Math.trunc(c.nowMs),
    rop3MonotonicNow: () => Math.trunc(c.nowMs),
    performance: { now: () => c.nowMs },
  };
  vm.runInContext(`${prod('rop3OnAppHide', 'rop3OnAppShow')}\nglobalThis.__hide = rop3OnAppHide; globalThis.__show = rop3OnAppShow;`, vm.createContext(c));
  // app.js boot: `rop3.session.setParticleWallClock(() => performance.now())`
  s.setParticleWallClock(() => c.performance.now());
  s.tick(50); // first real draw anchors MC_knlCurrentTime at 50
  c.nowMs = 100;
  s.tick(50); // last visible draw at t=100 (the slice consumed its wall ms)
  c.rop3PumpWallLastMs = 100;
  const before = s._particleClockMs;
  c.nowMs = 150; c.__hide();
  c.nowMs = 1150; c.__show();
  c.nowMs = 1200; s.tick(50); // returning draw
  assert.equal(s._particleClockMs - before, 1100,
    'ParticleOnIdle @0x85f40-@0x85f5c: the sets age by 1200 - 100 = 1100 ms, the hidden interval counted once');
});

test('R03 delayed first-room QuickMenu draw (pump 1000, bag draw 1017, hide 1020, show 2020, return draw 2030) ages 1013 ms to 2120', async () => {
  // Native: QuickMenu_Render @0x89b6c -> Map_drawMap(0) @0x89b80 ->
  // Objects_drawObject @0x83e8c -> ParticleOnIdle @0x85a78 samples
  // MC_knlCurrentTime (@0x85f40 -> @0x938e4), subtracts [set+0x38]
  // (@0x85f50-@0x85f58) and writes the new stamp (@0x85ac4). Neither
  // MainFrame_HideNotify @0x6e5f4 nor MainFrame_ShowNotify @0x6e594 touches
  // ParticleMgr, so a draw at 1017 followed by hide 1020, show 2020 and the
  // returning 10 ms ShowNotify draw (@0x6e5c4 -> @0x7ea1c) at 2030 ages the
  // first-room po/PAR_PO_00 particles by 2030 - 1017 = 1013 ms (1107 -> 2120),
  // never by the pump-derived 1020 - 1000 + 1000 = 1020 ms (2127).
  const { renderer } = bootHarness();
  const baseLoadImage = renderer.loadImage;
  let delayNextBagArt = null;
  renderer.loadImage = async (src) => {
    if (delayNextBagArt) {
      const gate = delayNextBagArt;
      delayNextBagArt = null;
      await gate;
    }
    return baseLoadImage(src);
  };
  const boot = await newBoot(renderer);
  const s = boot.session;
  boot.enterScene(1);
  for (let guard = 0; guard < 8000; guard += 1) {
    if (s.wait === 'dialogue' && !((s.dialogue?.dwell ?? 0) > 0)) { s.advanceDialogue(); continue; }
    if (s.wait === 'closeUp') { s.releaseCloseUp(); s.tick(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === null && s.funcQueue.length === 0) break;
    s.tick(50);
  }
  s.tick(50);
  assert.equal(s.wait, null, 'first room idle');
  const par = s._parSets?.[0];
  assert.ok(par?.set, 'shipped first room carries live po/PAR_PO_00 set');
  const partAge = () => new DataView(par.set.parts.buffer, par.set.parts.byteOffset).getInt32(8, true);

  const q = {
    bag: Array(16).fill(-1), state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1,
    mergeItem: -1, partner: -1, menuCur: 0, chars: 0, passCur: 0, frame: 0, loop: 0, cursorItem: -1,
    cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [],
  };
  const PERF0 = 5_000;
  const WALL0 = 1_730_000_000_000;
  const c = {
    t: 910,
    Math,
    Date: { now: () => WALL0 + c.t },
    performance: { now: () => PERF0 + c.t },
    gate: { isCurrent: () => true }, token: 1,
    rop3AppHidden: false, rop3SliceBusy: false,
    rop3PumpLastTs: PERF0 + 910, rop3FramePeriodMs: 50,
    rop3GameStarted: true, rop3Mini: null,
    rop3Shell: { front: null, collection: null, titleLeaf: null, menu: null, leaf: { kind: 'item', qm: q, qmSnapshot: {} } },
    rop3Host: {
      audio: { suspend: () => {}, resume: () => {}, poll: () => {}, handle: () => {} },
      saves: { quickSavePopup: null, advanceSave: () => {}, consumePendingTouch: () => {} },
      gameover: { status: () => ({ mounted: false, running: false }) },
      credits: { status: () => ({ mounted: false, running: false }) },
      front: {},
    },
    rop3HostBoundary: { flush: () => {} },
    canvas: { dataset: {} },
    rop3: { session: s, stepMainFrame: () => boot.stepMainFrame(), paintQuickMenu: boot.paintQuickMenu },
    rop3PlayClock: createRoP3PlayClock(),
    rop3RoomWallPendingMs: 0, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3HiddenWallMs: 0, rop3PumpWallLastMs: WALL0 + 910, rop3PumpPerfLastMs: PERF0 + 910, rop3ShowRoomAnchorMs: null,
    playtimePauseRoP3, playtimeAdvanceRoP3,
    rop3GameMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3PaintFrame: () => {},
    requestAnimationFrame: () => {},
    rop3OwnerPaintStart: () => {},
    rop3OwnerPaintDone: () => {},
    rop3QmBusy: false,
    rop3QmExec: () => {},
    rop3SelectFrameNo: 0,
    rop3Content: CONTENT,
    rop3ShellText: () => '',
    rop3ShellCatalog: () => '',
    getRoP3ItemName: () => 0,
    getRoP3ItemDsc: () => 0,
    getCharName: () => 0,
    getCharJob: () => 0,
    getKeywordSubect: () => 0,
    getProfileSubect: () => 0,
    syncRoP3SelectMount: () => {},
    rop3PublishWorld3Dispatch: () => {},
    drainRoP3Audio: () => {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: () => {},
    rop3Fx: {},
    publishRoP3VmState: () => {},
    rop3PaintWaitOverlays: () => {},
  };
  vm.runInContext(
    `${prod('rop3WallNow', 'rop3MonotonicNow', 'rop3PlaytimeSlice', 'rop3QuickMenuSlice', 'rop3GameSlice', 'rop3Pump', 'rop3OnAppHide', 'rop3OnAppShow')}\n` +
    'globalThis.__pump = rop3Pump; globalThis.__hide = rop3OnAppHide; globalThis.__show = rop3OnAppShow;',
    vm.createContext(c),
  );

  s.setParticleWallClock(() => c.performance.now());
  s.tick(50); // anchor live draw clock at t=910 (initial first-room particle age = 1000)
  assert.equal(partAge(), 1000);
  s._hostPumpDeadline = PERF0 + 1000;

  let releaseBagArt;
  delayNextBagArt = new Promise((r) => { releaseBagArt = r; });
  c.t = 1000;
  c.__pump(PERF0 + 1000);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(c.rop3QmBusy, true, 'QuickMenu paint is in flight past the 1000 ms pump');

  c.t = 1017;
  releaseBagArt();
  for (let i = 0; i < 200 && c.rop3QmBusy; i += 1) await new Promise((r) => setTimeout(r, 1));
  assert.equal(c.canvas.dataset.rop3MenuError, undefined);
  const clockAt1017 = s._particleClockMs;
  const ageAt1017 = partAge();
  assert.equal(ageAt1017, 1107, 'bag draw at 1017 aged the particle by 1017 - 910 = 107 ms');

  c.t = 1020; c.__hide();
  c.t = 2020; c.__show();
  c.t = 2030;
  c.__pump(PERF0 + 2030);
  for (let i = 0; i < 200 && c.rop3QmBusy; i += 1) await new Promise((r) => setTimeout(r, 1));
  assert.equal(c.canvas.dataset.rop3MenuError, undefined);

  assert.equal(s._particleClockMs - clockAt1017, 1013,
    'ParticleOnIdle @0x85f40-@0x85f5c: returning draw at 2030 charges 2030 - 1017 = 1013 ms, not 1020 ms');
  assert.equal(partAge(), 2120,
    'first-room particle age reaches 1107 + 1013 = 2120 ms, not 2127 ms');
});
