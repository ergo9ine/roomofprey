import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const nodes = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n);
const actual = name => source.slice(...nodes.find(n => n?.type === 'FunctionDeclaration' && n.id.name === name).range);
const config = nodes.flatMap(n => n?.declarations ?? []).find(n => n.id.name === 'minimapController').init.arguments[0];

function fixture(fps, gasRunning, packId = 1) {
  const c = vm.createContext({ GAME_PACK: { id: packId }, screen: 'game', appHidden: true,
    session: { gamePack: { id: packId } }, lastSnap: {}, lastTick: 0, lastPlaytimeTick: 0,
    gameTickMs: Math.trunc(1000 / fps), gameTouchClock: () => 1000, Date: { now: () => 1000 },
    frameLoop: Object.assign(() => {}, { nativeTimer: { period: Math.trunc(1000 / fps), deadline: 900, epoch: 0 } }),
    resumeTimerAfterAppShow() {}, resumeTimer() { gasRunning = true; },
  });
  vm.runInContext(actual('createMinimapController') + '\n' + actual('onAppVisible'), c);
  const callbacks = {};
  for (const name of ['onResumeTimer', 'onRestoreFrameRate']) {
    const property = config.properties.find(p => p.key.name === name);
    if (property) callbacks[name] = vm.runInContext(`(${source.slice(...property.value.range)})`, c);
  }
  const controller = c.createMinimapController({ ...callbacks,
    getSession: () => c.session, getSnapshot: () => ({}), buildPlan: () => ({ available: true }),
    getToken: () => 1, isCurrent: () => true, timerRunning: () => gasRunning,
    onPauseTimer() { gasRunning = false; }, syncChrome() {}, focusClose() {}, focusGame() {},
    repaintScene() {}, notify(message) { throw new Error(message); },
  });
  controller.open({ paint: false });
  return { c, controller, gasRunning: () => gasRunning };
}

test('S12-R2-03 minimap cancel restores every selected game period after Show, even without gas', () => {
  // MiniMap_KeyPressed 0x566d4..0x566e0 -> GameFrame_SetElementFunc
  // 0x3dbcc -> MyTimer_setFrameRateDefault 0x56740..0x56754.
  // MyTimer_setTimer 0x56848 schedules 30ms; 0x56864 selects 20fps.
  // OptionMenu_SetValue 0x5af84..0x5af94 reads bytes at 0x77f08.
  for (const [fps, period] of [[6, 166], [10, 100], [14, 71], [18, 55], [22, 45]]) {
    for (const running of [true, false]) {
      const { c, controller, gasRunning } = fixture(fps, running);
      c.onAppVisible();
      // Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B76 (S19-09) / ROP1-B79 (S21-02): Show preserves the selected minimap period instead of forcing 20fps.
      assert.equal(c.frameLoop.nativeTimer.period, period, 'ROP1-B79 preserves the minimap owner period');
      assert.equal(c.frameLoop.nativeTimer.deadline, 1030);
      assert.equal(controller.close(), true);
      assert.equal(c.frameLoop.nativeTimer.period, period, `fps${fps}/gas${running}`);
      assert.equal(c.frameLoop.nativeTimer.deadline, 1030, 'installing GameFrame does not reschedule the reserved callback');
      assert.equal(gasRunning(), false, 'Pack1 gas resumes in its next GameFrame_Process');
    }
  }
});

test('S12-R2-03 minimap lifecycle teardown does not reinstall a retiring GameFrame', () => {
  const { c, controller } = fixture(6, true);
  c.onAppVisible();
  controller.forceClose();
  // Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B76 (S19-09) / ROP1-B79 (S21-02): forceClose does not restore a rate, and Show leaves the selected 166ms tick in place.
  assert.equal(c.frameLoop.nativeTimer.period, 166);
});

test('S12-R2-03 other packs preserve their existing gas-timer close behavior', () => {
  for (const running of [true, false]) {
    const { c, controller, gasRunning } = fixture(6, running, 2);
    c.frameLoop.nativeTimer.period = 50;
    controller.close();
    assert.equal(c.frameLoop.nativeTimer.period, 50);
    assert.equal(gasRunning(), running);
  }
});
