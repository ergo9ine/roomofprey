/** S06 host wiring pins for the two paths whose trigger state (a live
 *  mission queue / an EventMgr result popup over the bag) cannot be reached
 *  from the first room with a short deterministic input script. The real
 *  production slice functions are extracted from src/app.js and run in
 *  a vm sandbox, the repository's host-seam pattern (e.g. ending-clock-seam). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { describeRoP3MissionPopDraw, paintRoP3MissionPop } from '../src/render/rop3/missionpop.js';
import { makeCanvas } from './helpers/rop3-s06-assets.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const src = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');

function fnSource(name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const matches = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) matches.push(node);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk(ast);
  assert.equal(matches.length, 1, `exactly one ${name}`);
  return src.slice(matches[0].start, matches[0].end);
}

/** Find function declarations at ANY depth (the host helpers live inside
 *  startRoP3, so a top-level walk would miss them). */
function hostFunctions(names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module', ranges: true });
  const found = new Map();
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && names.has(node.id?.name)) {
      assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
      found.set(node.id.name, src.slice(...node.range));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  }(ast));
  return found;
}

/** Find a named method property at ANY depth (the host's input seams are
 *  object-literal methods inside startRoP3). */
function hostMethod(name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module', ranges: true });
  let hit = null;
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'Property' && node.method && node.key?.name === name) {
      assert.equal(hit, null, `duplicate ${name}`);
      hit = `function ${src.slice(...node.range)}`;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  }(ast));
  assert.ok(hit, `missing production method ${name}`);
  return hit;
}

async function macrotask() { await new Promise((done) => setTimeout(done, 0)); }

test('S06-03c: an idle HUD shortcut keydown only latches; the frame process runs the arm', () => {
  // GameFrame_KeyPressed @0x50554 stores the key in _world3Key and returns;
  // GameFrame_Process @0x51ed4 calls GameFrame_KeyProc @0x50ed8 on the next
  // process, which executes the HUD shortcut. The host must not run KeyProc
  // inside the DOM keydown.
  const hudKey = hostMethod('hudKey');
  const seen = { down: 0, proc: 0, arm: 0 };
  const ctx = {
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    rop3: {
      session: {
        wait: null, funcQueue: [], _world3PendingTouch: 0, _world3Key: null,
        world3KeyDown(k) { seen.down += 1; this._world3Key = k; return true; },
        _world3KeyProc() { seen.proc += 1; },
      },
    },
    performance: { now: () => 1000 },
    rop3RoomKeyGateOpen: () => true,
    rop3Session: { hudKeyArm() { seen.arm += 1; } },
  };
  vm.runInContext(`${hudKey}\nglobalThis.__hudKey = hudKey;`, vm.createContext(ctx), { timeout: 10000 });
  ctx.__hudKey(0x33);
  assert.equal(seen.down, 1, 'keydown latches through world3KeyDown');
  assert.equal(seen.proc, 0, 'no KeyProc inside the keydown: GameFrame_Process @0x51ed4 runs it');
  assert.equal(seen.arm, 0, 'the idle shortcut arm waits for the frame process');
  assert.equal(ctx.canvas.dataset.rop3MenuKey, 'hud:pending:0x33', 'the keydown publishes only the latch');
});

test('S06-05: MainFrame_Render order — the toast composites AFTER the active element render resolves', async () => {
  const order = [];
  const canvas = makeCanvas(240, 400);
  const baseDraw = canvas.drawImage.bind(canvas);
  canvas.drawImage = (img, ...args) => { order.push(img?.tag ?? 'untagged'); baseDraw(img, ...args); };
  const cm = { tag: 'mission-pop', width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4) };
  // MissionData_drawBase's Gbm child is 0x10; the bank is manifest order.
  const cmBank = Array.from({ length: 0x11 }, (_, i) => (i === 0x10 ? cm : null));
  const bag = { tag: 'bag-render', width: 1, height: 1, px: new Uint8ClampedArray(4) };
  let releaseActive = null;
  const activeTail = new Promise((resolve) => { releaseActive = resolve; })
    .then(() => { canvas.drawImage(bag, 0, 0); });
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: {}, leaf: null },
    rop3ActivePaintTail: activeTail,
    rop3: { session: { snapshot: () => ({ wait: null }) } },
    renderer: { ctx: canvas },
    rop3HostArt: { banks: { 'i/MGR_CM': cmBank }, font: null },
    describeRoP3MissionPopDraw,
    paintRoP3MissionPop,
    rop3ShellCatalog: () => '제목',
    getMissionTitle: 1,
    rop3ShellText: () => '달성',
  });
  vm.runInContext(`let rop3MissionPopBusy = false;\nlet rop3MissionPopShown = false;\n${fnSource('rop3MissionPopPaint')}\nglobalThis.run = rop3MissionPopPaint;`, context);
  // MainFrame_Render @0x6e654-@0x6e674: element Render first, then drawPop.
  context.run({ x: 240, y: 8, alpha: 0x32, alpha2: 0x32, id: 1 });
  assert.deepEqual(order, [], 'the toast waits for the in-flight active render');
  releaseActive();
  await macrotask();
  await macrotask();
  assert.deepEqual(order, ['bag-render', 'mission-pop'],
    'the bag render lands first, then the MissionData_drawPop composite');
});

test('S06-05: the active element painter is the production tail (no synchronous toast overwrite)', () => {
  const body = fnSource('rop3MissionPopPaint');
  assert.match(body, /void rop3ActivePaintTail\.then\(/, 'the active-owner arm chains on the last started element paint');
  assert.ok(!/if \(rop3Mini \|\| rop3Shell\.menu \|\| rop3Shell\.leaf\) \{\s*try \{ paintOverActive\(\); \}/.test(body),
    'the toast is never painted synchronously over a pending element render');
});

test('S06-05: paintRoP3MiniFrame composites retained rop3WaitOverlayPop over minigame repaint', () => {
  const order = [];
  const canvas = makeCanvas(240, 400);
  const baseDraw = canvas.drawImage.bind(canvas);
  canvas.drawImage = (img, ...args) => { order.push(img?.tag ?? 'untagged'); baseDraw(img, ...args); };
  const cm = { tag: 'mission-pop', width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4) };
  const cmBank = Array.from({ length: 0x11 }, (_, i) => (i === 0x10 ? cm : null));
  const miniImg = { tag: 'minigame-render', width: 1, height: 1, px: new Uint8ClampedArray(4) };
  const popOps = describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 0x32, alpha2: 0x32, id: 1 });
  const context = vm.createContext({
    canvas: { dataset: {}, width: 240, height: 400 },
    rop3Mini: {
      state: { family: 'Digi' },
      env: {},
      art: { texts: true, images: [miniImg] },
    },
    rop3WaitOverlayPop: popOps,
    renderer: { ctx: canvas },
    describeChapterClock: () => null,
    describeRoP3MinigameDraw: () => ({ ops: [] }),
    validateRoP3MinigameArt: () => {},
    paintRoP3Minigame: () => { canvas.drawImage(miniImg, 0, 0); return { painted: 1 }; },
    paintRoP3MissionPop,
    rop3HostArt: { banks: { 'i/MGR_CM': cmBank }, font: null },
    rop3ShellCatalog: () => '제목',
    getMissionTitle: 1,
    rop3ShellText: () => '달성',
    rop3: { session: { game: {} } },
  });
  vm.runInContext(`${fnSource('paintRoP3MiniFrame')}\nglobalThis.run = paintRoP3MiniFrame;`, context);
  context.run();
  assert.deepEqual(order, ['minigame-render', 'mission-pop'],
    'MainFrame_Render 0x6e66c-0x6e674: minigame renders first, then retained MissionData_drawPop');
});

test('S06-05: paintRoP3MiniFrame does not throw ReferenceError when extracted into clean harness scope', () => {
  const canvas = makeCanvas(240, 400);
  const context = vm.createContext({
    canvas: { dataset: {}, width: 240, height: 400 },
    rop3Mini: {
      state: { family: 'Digi' },
      env: {},
      art: { texts: true, images: [] },
    },
    renderer: { ctx: canvas },
    describeChapterClock: () => null,
    describeRoP3MinigameDraw: () => ({ ops: [] }),
    validateRoP3MinigameArt: () => {},
    paintRoP3Minigame: () => ({ painted: 1 }),
  });
  vm.runInContext(`${fnSource('paintRoP3MiniFrame')}\nglobalThis.run = paintRoP3MiniFrame;`, context);
  context.run();
  assert.equal(context.canvas.dataset.rop3MiniArt, 'painted');
  assert.equal(context.canvas.dataset.rop3MiniError, undefined);
});

test('S06-07: a raw tap on a result notice reaches rop3QmTap with act -1', () => {
  assert.match(src, /const ctx = rop3QmCtx\(q\);\s*\n\s*if \(ctx\.nt\) return rop3QmExec\(rop3QmTap\(q, -1, ctx\), 'tap:notice'\);/,
    'QuickMenu_checkTouchPoint @0x87b48/0x87c04 tests the notice before the act range');
});

test('S06-05b: mission toast animation steps during wait:minigame and wait:popup retain the latest ops', () => {
  // MainFrame_Render @0x6e654 calls the active element's render and then
  // tail-calls MissionData_drawPop @0x349e0 every frame. During a minigame
  // (wait:minigame) or popup (wait:popup), the toast continues animating and
  // re-lays the latest logical frame's ops over the owner surface.
  const names = new Set([
    'rop3MissionPopSlice', 'rop3MissionPopPaint',
    'rop3PaintMissionPopOps', 'rop3MissionPopOverOwner', 'rop3OwnerPaintStart', 'rop3OwnerPaintDone',
  ]);
  const found = hostFunctions(names);
  for (const name of names) {
    assert.ok(found.has(name), `missing production function ${name}`);
  }
  const code = [...found.values()].join('\n');

  for (const waitMode of ['minigame', 'popup']) {
    let currentDraw = null;
    const paints = [];
    const ctx = {
      rop3GameStarted: true,
      rop3MissionPopBusy: false,
      rop3MissionPopShown: false,
      rop3MissionPopOps: null,
      rop3MissionPopOwnerPaints: 0,
      rop3WaitOverlayPop: null,
      rop3Mini: waitMode === 'minigame' ? {} : null,
      rop3Shell: { menu: null, leaf: null },
      canvas: { width: 240, dataset: {} },
      renderer: { ctx: {} },
      rop3HostArt: null,
      rop3ShellCatalog: () => '',
      rop3ShellText: () => '',
      getMissionTitle: () => 0,
      rop3MissionPopDrain: () => {},
      rop3MissionPop: {},
      rop3RenderRoomWithBand: async () => {},
      rop3: {
        session: {
          snapshot: () => ({ wait: waitMode }),
        },
      },
      describeRoP3MissionPopDraw: (d) => (d ? [{ kind: 'toast', step: d.step, x: d.x }] : []),
      stepRoP3MissionPop: () => currentDraw,
      paintRoP3MissionPop: (c, ops) => { paints.push(ops); return { painted: ops.length }; },
    };

    vm.runInContext(code, vm.createContext(ctx), { timeout: 10000 });

    // Step 1
    currentDraw = { step: 1, x: 200 };
    if (waitMode !== 'minigame') ctx.rop3OwnerPaintStart();
    ctx.rop3MissionPopSlice();
    if (waitMode === 'minigame') ctx.rop3MissionPopOverOwner();
    else ctx.rop3OwnerPaintDone();

    // Step 2
    currentDraw = { step: 2, x: 190 };
    if (waitMode !== 'minigame') ctx.rop3OwnerPaintStart();
    ctx.rop3MissionPopSlice();
    if (waitMode === 'minigame') ctx.rop3MissionPopOverOwner();
    else ctx.rop3OwnerPaintDone();

    assert.equal(paints.length, 2, `${waitMode}: both steps must paint over owner`);
    assert.equal(paints[0][0]?.step, 1, `${waitMode}: step 1 painted initial ops`);
    assert.equal(paints[1][0]?.step, 2, `${waitMode}: step 2 painted latest ops`);
  }
});

test('S12-05: collection rewards paint mission achievement toasts outside gameplay (CollMain_Proc @0x8da30, MainFrame_Render @0x6e674)', async () => {
  const names = new Set([
    'rop3MissionPopSlice', 'rop3MissionPopPaint',
    'rop3PaintMissionPopOps', 'rop3MissionPopOverOwner', 'rop3OwnerPaintStart', 'rop3OwnerPaintDone',
  ]);
  const found = hostFunctions(names);
  const code = [...found.values()].join('\n');
  const paints = [];
  let currentDraw = null;
  const ctx = {
    rop3GameStarted: false,
    rop3MissionPopBusy: false,
    rop3MissionPopShown: false,
    rop3MissionPopOps: null,
    rop3MissionPopOwnerPaints: 0,
    rop3WaitOverlayPop: null,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null, collection: { view: 'main' } },
    canvas: { width: 240, dataset: {} },
    renderer: { ctx: {} },
    rop3HostArt: null,
    rop3ShellCatalog: () => '조합의 기본',
    rop3ShellText: () => '달성',
    getMissionTitle: () => 0,
    rop3MissionPopDrain: () => {},
    rop3MissionPop: {},
    rop3ActivePaintTail: Promise.resolve(),
    rop3RenderRoomWithBand: async () => {},
    describeRoP3MissionPopDraw: (d) => (d ? [{ kind: 'toast', step: d.step, x: d.x }] : []),
    stepRoP3MissionPop: () => currentDraw,
    paintRoP3MissionPop: (c, ops) => { paints.push(ops); return { painted: ops.length }; },
  };

  vm.runInContext(code, vm.createContext(ctx), { timeout: 10000 });

  // Simulate mission 16 achievement toast step 1 while on the collection hub (rop3GameStarted = false)
  currentDraw = { step: 1, x: 200, id: 16 };
  ctx.rop3MissionPopSlice();
  await new Promise((r) => setTimeout(r, 10));

  assert.equal(paints.length, 1, 'toast must paint over active collection element even when rop3GameStarted is false');
  assert.equal(paints[0][0]?.step, 1, 'step 1 painted ops');

  // Re-laying over an owner frame completing (e.g. collection re-render)
  ctx.rop3OwnerPaintStart();
  ctx.rop3OwnerPaintDone();
  assert.equal(paints.length, 2, 'toast re-laid over owner after collection paint completes');
});

