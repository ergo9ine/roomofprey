import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { parse } from 'espree';
import { viewportGeometry } from '../src/render/viewport.js';
import { overlayForSnapshot } from '../src/render/scene.js';
import { planHudForSnapshot } from '../src/render/native-hud.js';
import { flashlightRadiusFor } from '../src/render/renderer.js';
import { makeS05Host } from './helpers/s05-input-host.js';

// Native evidence (libroomofprey1.arm32):
// - MainFrame_Process 0x4e3f8: 0x4e400 ldr r3,[r0]; 0x4e408 cmp r3,#0x3e8;
//   0x4e40c add r3,#1; 0x4e410 str; 0x4e418 ble skips; 0x4e41c samples again
//   and 0x4e420/0x4e424 stores 0 after the old value was 1001. The counter
//   therefore cycles 0..1001 (1002 frames).
// - drawMap 0x4f71c: 0x4fbe4 MainFrame_Get, 0x4fbec ands r6,r6,#3; the
//   branches use radius 60 (0x4fc88), 59 (0x50310), 58 (0x50354) and 59
//   (0x4fc5c), i.e. counter & 3.
// - EventMgr_drawDnArrow 0x36138/0x36144 uses the same counter % 6 and
//   EventMgr_drawText 0x371c8..0x371d4 uses it % 3; EventMgr_initTextBox
//   0x360b4 and HandsOnFrame_Finalize 0x490ac reset the counter.
//
// Approved ROP1-B234 (S18-V03): because 1002 is not a multiple of 4 the APK
// restarts the light ping-pong two frames early at every wrap (0 -> 60 where
// 58 was due). The corrected port keeps a separate 0..3 light phase next to
// the frame counter: it advances with every frame and resets with the
// counter, so the radius stays 60/59/58/59 across the wrap while the counter
// itself and its mod-6 arrow / mod-3 text readers stay unchanged.

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const builderNode = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'buildSceneState');
const builder = source.slice(...builderNode.range);

function fixture() {
  const h = makeS05Host({ w: 275, h: 206, pack: 1 });
  const c = h.c;
  Object.assign(c, {
    resolveInitialBg: () => ({ raw: 0, flipH: false, flipV: false }), bgRecordName: () => 'room',
    manifest: { recordByName: new Map([['room', { imageIds: [0] }]]),
      imageById: new Map([[0, { src: 'room.png', format: 'png' }]]) },
    viewportGeometry, planHudForSnapshot, ROP1_HUD_DESCRIPTOR: {}, childItems: () => [],
    placedDrawsForScene: () => ({ draws: [], placedAdvances: [] }), INSPECT: false,
    cursorForSnapshot: () => null, overlayForSnapshot, invertCountForSnapshot: () => 0,
    flashlightRadiusFor, iconItems: null, pagesCache: {}, dialogueLayout: () => null,
    placedSprites: {}, timerRun: {}, isRoomIdle: () => true, gameTickMs: 55,
  });
  vm.runInContext(builder, c);
  h.session.game.flashlight = true;
  h.session.moveCursorImmediate(250, 103, 'test');
  return {
    h, c,
    step() { h.step(); },
    radius() {
      const scene = c.buildSceneState(h.session.snapshot());
      return scene.map?.flashlight?.radius ?? null;
    },
  };
}

test('Approved ROP1-B234 (S18-V03): flashlight radius stays continuous across the counter wrap', () => {
  const f = fixture();
  f.c.gameFrame = 1000;
  f.c.flashlightPhase = 0;
  const rows = [];
  for (let i = 0; i < 8; i += 1) {
    f.step();
    rows.push({ gameFrame: f.c.gameFrame, phase: f.c.flashlightPhase, radius: f.radius() });
  }
  // 1000:60 1001:59 0:58 1:59 2:60 3:59 4:58 5:59 (the APK would give
  // 0:60 1:59 2:58 3:59).
  assert.deepEqual(rows.map(r => r.radius), [59, 58, 59, 60, 59, 58, 59, 60]);
  // The 1002-frame counter itself is unchanged (the arrow uses this value).
  assert.deepEqual(rows.map(r => r.gameFrame), [1001, 0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(rows.map(r => r.phase), [1, 2, 3, 0, 1, 2, 3, 0]);
});

test('Approved ROP1-B234 (S18-V03): the second wrap keeps the same phase progression', () => {
  const f = fixture();
  // Two counter wraps have elapsed: gameFrame 1000 with the true phase 2
  // (1002 frames add 2 to the phase each wrap).
  f.c.gameFrame = 1000;
  f.c.flashlightPhase = 2;
  const rows = [];
  for (let i = 0; i < 6; i += 1) {
    f.step();
    rows.push({ gameFrame: f.c.gameFrame, radius: f.radius() });
  }
  assert.deepEqual(rows.map(r => r.gameFrame), [1001, 0, 1, 2, 3, 4]);
  assert.deepEqual(rows.map(r => r.radius), [59, 60, 59, 58, 59, 60]);
});

test('Approved ROP1-B234 (S18-V03): a text-box reset starts the cycle at phase 0 like the APK', () => {
  const f = fixture();
  f.c.gameFrame = 6;
  f.c.flashlightPhase = 2;
  const originalTick = f.h.session.tick.bind(f.h.session);
  f.h.session.tick = () => { f.h.session.dialogue = null; return originalTick(); };
  f.h.session.dialogue = { mode: 0, text: 'X', textId: 7, closeup: null, face: null };
  f.step();
  assert.equal(f.c.gameFrame, 0, 'EventMgr_initTextBox 0x360b4 resets the counter');
  assert.equal(f.c.flashlightPhase, 0, 'the light phase resets with the counter');
  assert.equal(f.radius(), 60);
  f.step();
  assert.equal(f.c.gameFrame, 1);
  assert.equal(f.radius(), 59);
});
