import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';
import { getSwitchQuest } from '../src/game/state.js';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { loadFunctions } from './helpers/host-input-source.js';

class InputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [key, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(key)) Object.defineProperty(this, key, { value });
    }
  }
}

// FixedRenderGeometry.touchX DEX 0x3c516..0x3c530: (346.25-290.5)/1.75
// truncates to31 in the APK. S22-01: the port projects from the truncated
// integer margin 290, so (345.25-290)/1.75 = 31.57 truncates to the same
// x31. onTouchEvent projects before queueTouch at0x3c9d0.
// EventMgr_checkTouchSelect 0x3572c uses MainFrame_isPointInZone0x4db3c;
// same-row OK0x3575c -> EventMgr_KeyPressed0x37960..0x37988 writes quest
// and phase8 only for x>=32. Display-fit0x1a9eb8 truncates drawX to290.
test('S10-R3-01: the APK ignores projected x31 and confirms inclusive x32', () => {
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-menu-projection-native.py', 'choice'], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr);
  const native = JSON.parse(child.stdout);
  assert.deepEqual(native.point, [31, 154]);
  assert.equal(native.display.drawX, 290);
  assert.deepEqual(native.cases, [
    { point: [31, 154], phase: 9, quest: 0 },
    { point: [32, 154], phase: 8, quest: 1 },
  ]);
});

test('S10-R3-01: busy-frame replay keeps the outside choice unconfirmed through resize', () => {
  const h = makeS05TouchHost({ choice: true });
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['eventLogicalPoint']);
  const owner = new EventTarget();
  owner.tagName = 'MAIN';
  owner.defaultView = { PointerEvent: InputEvent, KeyboardEvent: InputEvent };
  const canvas = new EventTarget();
  canvas.getBoundingClientRect = () => ({ left: 290, top: 0, width: 420, height: 700 });
  const geometry = rop1DisplayGeometry(1001, 700);
  const adapter = event => rop1DisplayPoint(event, geometry, { left: 0, top: 0, width: 1001, height: 700 });
  canvas.rop1DisplayPoint = adapter;
  const frame = createBusyFrame();
  installBusyFrameInput({ owner, frame, isGuestKey: () => false, pointerTarget: () => canvas });
  const delivered = [];
  canvas.addEventListener('pointerdown', event => {
    const point = h.c.eventLogicalPoint(event);
    delivered.push({ x: point.x, y: point.y });
    h.c.routeCanvasPointer(point, event);
  });
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('pointerdown', {
    clientX: 345.25, clientY: 269.5, pointerType: 'touch', pointerId: 1, button: 0,
  }));
  assert.deepEqual(delivered, []);
  canvas.rop1DisplayPoint = () => assert.fail('queued touch must not be reprojected after resize');
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 400 });
  frame.finish(token);
  assert.deepEqual(delivered, [{ x: 31, y: 154 }]);
  h.renderPoint();
  assert.equal(h.session.select.confirmed, false);
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, 9);
  assert.equal(getSwitchQuest(h.session.game, 3), 0);

  canvas.rop1DisplayPoint = adapter;
  const inside = frame.begin();
  owner.dispatchEvent(new InputEvent('pointerdown', {
    clientX: 347, clientY: 269.5, pointerType: 'touch', pointerId: 2, button: 0,
  }));
  frame.finish(inside);
  h.renderPoint();
  assert.deepEqual(delivered.at(-1), { x: 32, y: 154 });
  assert.equal(h.session.select.confirmed, true);
  assert.equal(getSwitchQuest(h.session.game, 3), 1);
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, 8);
});
