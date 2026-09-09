/**
 * S22-05 — GameFrame_checkTouchPoint @0x4f808 reads the last stu act.
 *
 * MainFrame_PointPress @0x6e464 calls stuOnEvent @0x6e498 on every DOWN, then
 * MainFrame_setTouchPoint @0x6e0f4 keeps the coordinate only while X > 0
 * (cmp/bxgt @0x6e11c..0x6e120). Act 15002 is key 0x37 at @0x4f898 and act
 * 15003 is key 0x39 at @0x4f8a4. Shipped td/T_D_IG page 0: (140,380) is
 * Mission 15002 and (175,380) is Map 15003. The two DOWNs leave XY=(140,380)
 * and act 15003, so the Process injects key 57.
 *
 * ORIGINAL-BUG P3-S22-R2-05: the act and the coordinate come from different
 * presses. A correction would store the act only with the accepted point.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3HudAdapter } from '../src/ui/rop3/index.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { hostContext } from './helpers/host-input-source.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const LAYOUTS = loadTouchLayouts(readJson(path.join(A3, 'shell-records.json')));

function idleScene() {
  const scenario = loadRoP3Scenario(readJson(path.join(A3, 'maps.json')));
  const manifest = readJson(path.join(A3, 'manifest.json'));
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  const dims = new Map();
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const s = new RoP3GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(1);
  for (let n = 0; n <= 6000; n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') { if ((s.dialogue?.dwell ?? 0) > 0) s.tick(); else s.advanceDialogue(); continue; }
    if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === null && s.funcQueue.length === 0) return s;
    s.tick();
  }
  throw new Error(`settle stall (wait=${s.wait})`);
}

function hudKeySource() {
  const marker = '      hudKey(';
  const start = APP.indexOf(marker);
  assert.ok(start >= 0, 'app.js rop3Session.hudKey found');
  let depth = 0;
  let i = APP.indexOf('{', start);
  for (; i < APP.length; i += 1) {
    if (APP[i] === '{') depth += 1;
    else if (APP[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  return APP.slice(start, i + 1);
}

test('S22-05 Mission then Map keeps the first point and injects key 57', () => {
  const s = idleScene();
  s.world3Hooks = { ...(s.world3Hooks ?? {}), hudTouch: () => LAYOUTS['td/T_D_IG'] };
  const arms = [];
  s.world3Hooks.keyArm = (k) => arms.push(k);
  const context = hostContext(3, {
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    rop3: { session: s },
    rop3Session: { hudKeyArm: () => null },
    rop3RoomKeyGateOpen: () => true,
    rop3WorldNav: { mapId: s.mapId },
    rop3ResetWorldNav: () => {},
    rop3PublishIdleNav: () => {},
    rop3OpenLeaf() {},
    rop3CloseGameMenu() {},
    rop3NotebookKeyNative() {},
    performance: { now: () => 1000 },
    canvas: { dataset: {} },
  });
  vm.runInContext(`Object.assign(rop3Session, { ${hudKeySource()} });`, context);
  const hudKey = vm.runInContext('rop3Session.hudKey', context);
  const adapter = createRoP3HudAdapter({
    session: { hudKey: (k, pt) => hudKey(k, pt) },
    hudTouch: () => LAYOUTS['td/T_D_IG'],
  });
  adapter.mount();

  adapter.handlePointer(140, 380);
  adapter.handlePointer(175, 380);
  assert.equal(s._world3PendingAct, 15003);
  assert.deepEqual(s._world3PendingTouch, { x: 140, y: 380 });
  s.tick();
  assert.deepEqual(arms, [0x39]);
  assert.equal(s.world3LastTouch.x, 140);
  assert.equal(s.world3LastTouch.hudKey, 0x39);
});
