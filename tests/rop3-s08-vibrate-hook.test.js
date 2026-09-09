/** S08-07: scripted shakes reach the device through SM_Vibrator's gate.
 *
 *  Native Map_SetEffShake @0x747b4, when the skip byte is clear, requests
 *  SM_Vibrator(500) at 0x747e0..0x747e4. SM_Vibrator @0x8a8b8 loads the gate
 *  written by SM_SetVibrator @0x8a048 (option cell 9): zero returns, otherwise
 *  it calls MC_mdaVibrator(100, 500) @0x9421c -> AndroidService::vibration.
 *
 *  The port's world3 endpoint (`w.env.vibrate`, vm-rop3.js hook('vibrate'))
 *  defaulted to a no-op; the host only previewed the option row. This test
 *  executes the REAL app.js hook body with the gate off/on and asserts the
 *  host installs that hook into session.world3Hooks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const APP = new URL('../src/app.js', import.meta.url);
const source = fs.readFileSync(APP, 'utf8');

function hookSource() {
  const start = source.indexOf('    function rop3WorldVibrate(ms) {');
  const end = source.indexOf('    function rop3ResetWorldNav() {', start);
  assert.ok(start >= 0 && end > start, 'app.js owns rop3WorldVibrate');
  return source.slice(start, end);
}

function runHook(cells) {
  const calls = [];
  const context = vm.createContext({
    rop3OptionCells: () => cells,
    navigator: { vibrate: (ms) => { calls.push(ms); return true; } },
  });
  vm.runInContext(`${hookSource()}\nrop3WorldVibrate;`, context);
  return { run: context.rop3WorldVibrate, calls };
}

test('scripted shakes emit navigator.vibrate only while option 9 is on', () => {
  const off = runHook([5, 1, 1, 4, 0, 1, 0, 0, 0, 0]);
  off.run(500);
  assert.deepEqual(off.calls, [], 'vibrate OFF suppresses the pulse');

  const on = runHook([5, 1, 1, 4, 0, 1, 0, 0, 0, 1]);
  on.run(500);
  assert.deepEqual(on.calls, [500], 'Map_SetEffShake requests 500 ms');

  assert.ok(source.includes('vibrate: rop3WorldVibrate'), 'the host installs the world3 endpoint');
  assert.ok(source.includes('rop3.session.world3Hooks = { ...(rop3.session.world3Hooks ?? {}), vibrate: rop3WorldVibrate };'),
    'the hook lands before the opening drains');
});
