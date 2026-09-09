/** Terminal frame mission popup overlay painting (S17-06).
 *
 * Native binary: `.analysis/rop3/native/guest3.arm32`
 *  - GameData_setSwitchEndOn @0x4f458: ending in section 0 takes 0x4f4c8-0x4f4d4
 *    -> GameData_setMissionSwitch(4, 1). First completion pushes mission 4 to
 *    the mission popup queue.
 *  - MainFrame_Render @0x6e654: after rendering the current owner at 0x6e66c
 *    (EventMgr_drawGameOver / EventMgr_drawStaff), 0x6e674 unconditionally
 *    tail-calls MissionData_drawPop.
 *
 * The host rop3PaintFrame must paint any pending mission popup overlay during
 * active gameover and credits frames.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parse } from 'espree';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function extractAppFunctions(appSource) {
  const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  let fnPaintFrame = null;
  let fnOverlay = null;

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration') {
      if (node.id?.name === 'rop3PaintFrame') fnPaintFrame = appSource.slice(...node.range);
      if (node.id?.name === 'rop3PaintMissionPopupOverlay') fnOverlay = appSource.slice(...node.range);
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  }

  walk(ast);
  assert.ok(fnPaintFrame, 'rop3PaintFrame must be present in src/app.js');
  return { fnPaintFrame, fnOverlay };
}

test('S17-06: rop3PaintFrame paints mission popup overlay over active gameover frame', () => {
  const appSource = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const { fnPaintFrame, fnOverlay } = extractAppFunctions(appSource);

  assert.ok(
    fnOverlay,
    'rop3PaintMissionPopupOverlay must be declared in src/app.js to paint mission popups during terminal frames',
  );

  const canvas = { dataset: {} };
  let paintedGameOver = 0;
  let paintedMissionPop = 0;

  const context = {
    gate: { isCurrent: () => true },
    token: 1,
    rop3Host: {
      gameover: {
        status: () => ({ mounted: true, running: true }),
        paint: () => { paintedGameOver += 1; },
      },
      credits: { status: () => ({ mounted: false, running: false }) },
    },
    rop3WaitOverlayPop: [{ kind: 'text', role: 'title', missionId: 4 }],
    renderer: { ctx: {} },
    paintRoP3MissionPop: (ctx, ops) => {
      paintedMissionPop += 1;
      return { painted: ops.length, missing: [] };
    },
    canvas,
    rop3HostArt: null,
    getMissionTitle: null,
    rop3ShellCatalog: null,
    rop3ShellText: null,
  };

  const script = `${fnOverlay}\n${fnPaintFrame}\nrop3PaintFrame();`;
  vm.runInNewContext(script, context);

  assert.equal(paintedGameOver, 1, 'gameover adapter paint was called');
  assert.equal(
    paintedMissionPop,
    1,
    'native MainFrame_Render @0x6e674 tail-calls MissionData_drawPop over gameover frame',
  );
  assert.equal(
    canvas.dataset.rop3MissionPopPaint,
    '{"painted":1,"missing":[]}',
    'mission pop audit recorded in dataset.rop3MissionPopPaint',
  );
});

test('S17-06: rop3PaintFrame paints mission popup overlay over active credits frame', () => {
  const appSource = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const { fnPaintFrame, fnOverlay } = extractAppFunctions(appSource);

  assert.ok(fnOverlay, 'rop3PaintMissionPopupOverlay must be declared');

  const canvas = { dataset: {} };
  let paintedCredits = 0;
  let paintedMissionPop = 0;

  const context = {
    gate: { isCurrent: () => true },
    token: 1,
    rop3Host: {
      gameover: { status: () => ({ mounted: false, running: false }) },
      credits: {
        status: () => ({ mounted: true, running: true }),
        paint: () => { paintedCredits += 1; },
      },
    },
    rop3WaitOverlayPop: [{ kind: 'text', role: 'title', missionId: 4 }],
    renderer: { ctx: {} },
    paintRoP3MissionPop: (ctx, ops) => {
      paintedMissionPop += 1;
      return { painted: ops.length, missing: [] };
    },
    canvas,
    rop3HostArt: null,
    getMissionTitle: null,
    rop3ShellCatalog: null,
    rop3ShellText: null,
  };

  const script = `${fnOverlay}\n${fnPaintFrame}\nrop3PaintFrame();`;
  vm.runInNewContext(script, context);

  assert.equal(paintedCredits, 1, 'credits adapter paint was called');
  assert.equal(
    paintedMissionPop,
    1,
    'native MainFrame_Render @0x6e674 tail-calls MissionData_drawPop over credits frame',
  );
  assert.equal(
    canvas.dataset.rop3MissionPopPaint,
    '{"painted":1,"missing":[]}',
  );
});
