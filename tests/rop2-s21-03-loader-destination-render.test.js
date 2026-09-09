/** S21-03 — The room loader runs the destination EventMgr Render step in its completion frame.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - timerCB @0x68c60:
 *     0x68c80: bl MainFrame_Process (@0x5bf9c)
 *     0x68c84: bl MainFrame_Render (@0x5b80c)
 *   - LoadFrame_Process @0x5b6f8:
 *     0x5b730: b @0x5b77c (loadWhat 4)
 *     0x5b7e0: bl changeLoadRes (@0x44c2c)
 *     0x5b7e4: b @0x5b748 -> b LoadFrame_Finalize @0x5b628
 *   - LoadFrame_Finalize @0x5b628:
 *     0x5b6d0: bl EventMgr_onMsgMapLoaded @0x3fe50
 *   - EventMgr_onMsgMapLoaded @0x3fe50:
 *     0x3fe54: bl EventMgr_onMsgMapEvent @0x3fe14 -> EventMgr_checkAndDoEvent @0x3f938
 *   - EventMgr_checkAndDoEvent @0x3f938:
 *     0x3f96c: bl EventMgr_tickEvent @0x3fa04 (executes entry chunk up to yield)
 *     0x3f980: installs EventMgr_OnMsgEvent (@0x39b9c)
 *   - MainFrame_Render @0x68c84:
 *     Calls the newly installed EventMgr_Render @0x3fb08 in the SAME timer callback
 *     0x3fb5c: bl EventMgr_tickEvent (@0x3fa04)
 *   - EventMgr_tickMovie @0x3dcf8:
 *     Opcode 54: 0x3dfe4: bl Map_isEffOn; 0x3dff0: bl Map_procCamera.
 *     For shipped SCR_M_01 function 0's 54[0,0,5], fade level is installed as 1
 *     in Process and becomes 21 during this same-callback Render.
 *     Opcode 48: 0x3df70-0x3df80 only tests bit 0x80 of the pre-draw banner
 *     byte [em+0x370] (tst r3,#0x80 @0x3df78).
 *   - GameFrame_drawTitle @0x43d44 (called from EventMgr_Render @0x3fc1c,
 *     after tickEvent @0x3fb5c): reads the banner byte @0x43dd4, paints that
 *     step (step 0 -> 20% @0x43ddc, wash @0x43e54), and increments only at
 *     its tail @0x4405c-0x44060. Entry step 25 frees to -1 @0x43e14-0x43e24
 *     without painting. So a destination entry parking on op48 paints steps
 *     0..24 on callbacks 1..25, stays busy while freeing on callback 26, and
 *     resumes on callback 27. The port painter consumes the live
 *     titleBannerStep after tick(), so the destination tick must hold step 0
 *     on the completion callback; the next tick applies the post-draw +1.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { setSwitchEvent } from '../src/game/state.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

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

const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));
const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

test('S21-03 ELF words: timerCB runs Process then Render; LoadFrame lw4 dispatches EventMgr whose Render runs in same callback', () => {
  const u32 = (va) => BIN.readUInt32LE(va);

  // timerCB @0x68c60: Process @0x68c80 then Render @0x68c84
  assert.equal(u32(0x68c80), 0xebffccc5, '0x68c80: bl MainFrame_Process (@0x5bf9c)');
  assert.equal(u32(0x68c84), 0xebffcae0, '0x68c84: bl MainFrame_Render (@0x5b80c)');

  // LoadFrame_Finalize @0x5b628: 0x5b6d0 calls EventMgr_onMsgMapLoaded @0x3fe50
  assert.equal(u32(0x5b6d0), 0xebff91de, '0x5b6d0: bl EventMgr_onMsgMapLoaded (@0x3fe50)');

  // EventMgr_Render @0x3fb08: 0x3fb5c calls EventMgr_tickEvent @0x3fa04
  assert.equal(u32(0x3fb5c), 0xebffffa8, '0x3fb5c: bl EventMgr_tickEvent (@0x3fa04)');

  // EventMgr_tickMovie @0x3dcf8: opcode 54 at 0x3dfe4 calls Map_isEffOn and 0x3dff0 calls Map_procCamera
  assert.equal(u32(0x3dfe4), 0xeb007bf7, '0x3dfe4: bl Map_isEffOn (@0x5cfc8)');
  assert.equal(u32(0x3dff0), 0xeb0089a8, '0x3dff0: bl Map_procCamera (@0x60698)');

  // EventMgr_tickMovie opcode-48 arm: tst r3, #0x80 @0x3df78 (pre-draw busy test)
  assert.equal(u32(0x3df78), 0xe3130080, '0x3df78: tst r3, #0x80 in EventMgr_tickMovie');

  // GameFrame_drawTitle @0x43d44: step 0 selects 20% @0x43ddc; +1 only at the
  // tail @0x4405c-0x44060 after painting; step 25 stores -1 @0x43e24.
  assert.equal(u32(0x43ddc), 0x03a08014, '0x43ddc: moveq r8, #0x14 (step 0 paints at 20%)');
  assert.equal(u32(0x4405c), 0xe2833001, '0x4405c: add r3, r3, #1 (post-draw increment)');
  assert.equal(u32(0x44060), 0xe5c23370, '0x44060: strb r3, [r2, #0x370]');
  assert.equal(u32(0x43e24), 0xe5c63370, '0x43e24: strb r3, [r6, #0x370] (step 25 frees to -1)');
});

test('S21-03: room load completion frame runs destination EventMgr Render phase, advancing entry fade level to 21', () => {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
  });
  session.loadMap(0);

  // Install loader kind 4 targeting map 1 (SCR_M_01 whose function 0 begins 33[1,0,3,1], 54[0,0,5])
  session.pendingLoader = { kind: 4, targetMapId: 1, originMapId: 0, reason: 'door' };
  session.wait = 'loader';

  const initialMainFrame = session.gameFrameCount;

  // Completion frame: LoadFrame_Process loads destination map and runs entry chunk,
  // then EventMgr_Render runs in the same frame, advancing the fade level from 1 to 21.
  session.tick(50);

  // MainFrame count must increment exactly once for this host callback
  assert.equal(session.gameFrameCount, initialMainFrame + 1, 'MainFrame stepped exactly once across loader completion');

  // Destination opcode 54 fade level must be 21 (1 initial + 20 from same-callback Render)
  assert.equal(session.mapFade?.level, 21, 'destination fade level is 21 on loader completion frame');

  // Following frame advances by 20 again
  session.tick(50);
  assert.equal(session.mapFade?.level, 41, 'following frame advances fade level to 41');
});

test('S21-03: destination entry parking on op48 title wait is preserved without spurious titleDone on the loader completion frame', () => {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
  });
  session.loadMap(0);

  // Simulate normal-play state: event switch 4 set (first branch of scene-0 entry).
  setSwitchEvent(session.game, 4, 1);

  // Re-enter scene 0 through the real loadWhat-4 loader path.
  session.pendingLoader = { kind: 4, targetMapId: 0, originMapId: 1, reason: 'door' };
  session.wait = 'loader';

  const fxBefore = session.effects.length;
  session.tick(50);

  const snap = session.snapshot();
  const newFx = session.effects.slice(fxBefore).map((e) => e.type);

  // Native: EventMgr_tickMovie @0x3df70 tests titleBannerStep @0x3df74 bit 0x80
  // before drawing; GameFrame_drawTitle @0x43dd4 paints the current step and
  // increments only afterwards @0x4405c-0x44060. The port painter consumes the
  // live step after tick(), so the destination tick holds the draw-facing
  // step at 0 on the completion callback (the next tick applies the +1).
  // Destination completion frame must keep wait === 'title', banner step 0,
  // and no titleDone effect.
  assert.equal(snap.wait, 'title', 'destination title wait must be preserved on loader completion frame');
  assert.equal(session.game.titleBannerStep, 0, 'draw-facing title banner step stays 0 so the completion paint is step 0 at 20%');
  assert.equal(newFx.filter((t) => t === 'titleDone').length, 0, 'no spurious titleDone effect emitted');
  assert.equal(newFx.filter((t) => t === 'titleImg').length, 1, 'titleImg effect emitted by opcode 48');
});

test('S21-03: destination title paints steps 0..24 through the real room painter, stays busy on callback 26, resumes on 27', async () => {
  const ctx = new Proxy({
    canvas: { width: 240, height: 400 },
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    measureText() { return { width: 0 }; },
  }, {
    get: (t, p) => (p in t ? t[p] : (() => {})),
    set: (t, p, v) => { t[p] = v; return true; },
  });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  const renderer = {
    canvas: ctx.canvas, ctx, worldCtx: ctx, uiCtx: ctx, bgCtx: ctx,
    present: () => true, dirty: () => {}, loadImage: async () => ({ width: 8, height: 8 }),
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (url) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', String(url).replace(/^\/+/, '')), 'utf8')),
    href: 'http://localhost/?game=2',
    setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(0);
  setSwitchEvent(s.game, 4, 1);
  s.pendingLoader = { kind: 4, targetMapId: 0, originMapId: 1, reason: 'door' };
  s.wait = 'loader';

  const records = [];
  for (let frame = 1; frame <= 28; frame += 1) {
    const fx = s.effects.length;
    s.tick(50);
    const r = await boot.renderRoom();
    records.push({
      frame,
      wait: s.wait,
      step: s.game.titleBannerStep,
      paintStep: r.title?.step ?? null,
      paintPct: r.title?.images?.[0]?.pct ?? null,
      newFx: s.effects.slice(fx).map((e) => e.type),
    });
  }

  assert.equal(records[0].paintStep, 0, 'callback 1 paints step 0 (GameFrame_drawTitle @0x43dd4)');
  assert.equal(records[0].paintPct, 20, 'callback 1 step 0 wash is 20% (moveq r8,#0x14 @0x43ddc)');
  assert.deepEqual(
    records.map((r) => r.paintStep).filter((x) => x !== null),
    Array.from({ length: 25 }, (_, i) => i),
    'all 25 frames 0..24 are painted before retiring',
  );
  assert.equal(records[25].wait, 'title', 'callback 26 frees the banner while still busy');
  assert.equal(records[25].paintStep, null, 'callback 26 paints no banner (step 25 frees @0x43e24)');
  assert.equal(records[25].step, -1, 'callback 26 freed banner to -1');
  assert.ok(records[25].newFx.includes('titleDone'), 'callback 26 emits titleDone');
  assert.equal(records[26].wait, null, 'callback 27 resumes the entry script (tickMovie sees bit 0x80 @0x3df78)');
});

