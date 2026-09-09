import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { parse } from 'espree';
import { makeS05Host } from './helpers/s05-input-host.js';
import { fnSource, loadFunctions } from './helpers/host-input-source.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const config = ast.body.flatMap(n => n.declarations ?? [])
  .find(n => n.id.name === 'minimapController').init.arguments[0];
const restore = config.properties.find(n => n.key.name === 'onRestoreFrameRate').value.range;
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;

// MiniMap_KeyPressed 0x566d4 -> GameFrame_SetElementFunc 0x3dbbc:
// SetFirstDraw 0x3dbb0, initTouchPoint 0x4df60..68, CheckObject 0x3ddb4.
test('S05-03 APK minimap return clears touch, preserves the raw key and checks narrower hover once', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-minimap-return-native.py'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    dashWidth: 18, hoverWidth: 14, dashTarget: 8,
    closes: [42, -16].map(key => ({ key, point: [-1, -1], firstDraw: 1, rawKey: 35, targetBeforeProcess: 8 })),
    targetAfterProcess: -999, checks: 1, firstDrawAfterProcess: 0,
  });
});

function fixture(pack = 1) {
  const h = makeS05Host({ w: 230, pack });
  const { c, session } = h;
  session.tick(); // consume initial room installation before the tested return
  const input = c.currentNativeCursorOwner(true)?.input;
  Object.assign(c, { gameTickMs: 100, frameLoop: { nativeTimer: { period: 50 } } });
  vm.runInContext(fnSource('createMinimapController'), c);
  const controller = c.createMinimapController({
    getSession: () => session, getSnapshot: () => session.snapshot(),
    buildPlan: () => ({ available: true }), getToken: () => c.request,
    isCurrent: () => true, timerRunning: () => false,
    onPauseTimer() {}, syncChrome() {}, focusClose() {}, focusGame() {}, repaintScene() {},
    onRestoreFrameRate: vm.runInContext(`(${source.slice(...restore)})`, c),
    notify(message) { throw new Error(message); },
  });
  return { ...h, input, controller };
}

test('S05-03 actual minimap close discards the pre-entry world point before returned Render', () => {
  const { c, session, input, controller } = fixture();
  loadFunctions(c, ['consumeNativeWorldPoint']);
  input.queuePoint({ x: 200, y: 150 });
  const before = { ...session.game.cursor };
  controller.open({ paint: false });
  controller.close();
  assert.equal(input.point, null);
  c.consumeNativeWorldPoint();
  assert.deepEqual(session.game.cursor, before);
  assert.equal(input.key, null, 'discarded point does not synthesize an OK');
  assert.equal(session.nativeCursorNeedsCheck, true);
});

test('S05-03 returned Process recomputes stationary dash contact after four minimap paints', () => {
  const { session, input, controller } = fixture();
  session.game.zones = [{ x: 114, y: 64, w: 13, h: 14, eventId: 8, enabled: true }];
  session.setCursorPos(100, 54);
  input.setMovement(3, 1, 'examine');
  session.refreshNativeCursorContact(session.game.cursor, false);
  assert.equal(input.contact.hit.eventId, 8);
  controller.open({ paint: false });
  for (let i = 0; i < 4; i++) input.movementPainted({ ...input.movement });
  assert.equal(input.movement, null);
  controller.close();
  assert.equal(input.contact.hit.eventId, 8, 'CheckObject belongs to Process, not close');
  session.tick();
  assert.equal(input.contact.hit, null);
  assert.equal(session.nativeCursorNeedsCheck, false);
});

test('S05-03 return preserves key history, the queued key and the OK latch', () => {
  const { input, controller } = fixture();
  input.queueKey({ kind: 'hash', nativeKey: 35, startedAt: 1000 });
  input.pressOk('examine', 4);
  input.queuePoint({ x: 200, y: 150 });
  const key = input.key, confirmation = input.confirmation;
  const history = { ...input.directionKeys };
  controller.open({ paint: false }); controller.close();
  assert.equal(input.point, null);
  assert.equal(input.key, key);
  assert.equal(input.confirmation, confirmation);
  assert.deepEqual({ ...input.directionKeys }, history);
});

test('S05-03 teardown does not install a retiring room; other packs retain the existing return', () => {
  const h = fixture();
  h.input.queuePoint({ x: 200, y: 150 });
  h.controller.open({ paint: false }); h.controller.forceClose();
  assert.deepEqual(h.input.point, { x: 200, y: 150 });
  assert.equal(h.session.nativeCursorNeedsCheck, false);
  for (const pack of [2, 3, 4, 5, 6]) {
    const { session, controller } = fixture(pack);
    const before = session.nativeCursorNeedsCheck;
    controller.open({ paint: false }); controller.close();
    assert.equal(session.nativeCursorNeedsCheck, before, `pack${pack}`);
  }
});
