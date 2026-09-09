/** S22-V02: the quick-bag acts on the first key after '3'; its art is
 *  resident from the GameFrame load.
 *
 * NATIVE: GameFrame_loadRes @0x44cc8 calls GameMenu_LoadRes @0x4a17c at
 * 0x44cfc (three Gbm_CreateGbmData 0x4a198/0x4a1ac/0x4a1c0, SP_loadSpResS
 * 0x4a1dc, Text_loadText 0x4a1f0) BEFORE Map_loadMap @0x44d14.
 * QuickMenu_OnMsgOpen @0x7090c calls Item/Cursor/MenuFrame/QuickMenu_setState
 * and tail-calls MainFrame_ElementPointXY, never a loader; QuickMenu_KeyPressed
 * @0x70a84 dispatches straight on the state byte (jump table 0x70adc..0x70af8)
 * with no loading or loop-counter gate, so CLR closes at once.
 *
 * The test boots the real ?game=2 host through the production input owners,
 * then makes every later /assets2/ fetch hang. The fixed port preloaded the
 * menu art at run start, so the bag's keys, taps and ticks are never held.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { bootRoP2Host } from './helpers/rop2-s22-host.js';

function hangPack2Fetch() {
  const real = globalThis.fetch;
  const hanging = [];
  globalThis.fetch = (url, ...rest) => {
    const path = new URL(String(url), 'http://127.0.0.1/').pathname;
    if (path.startsWith('/assets2/')) {
      hanging.push(path);
      return new Promise(() => {}); // never resolves: the lazy art window
    }
    return real(url, ...rest);
  };
  return hanging;
}

test('S22-V02 the first quick-bag open acts on the next key, never a dropped one', async () => {
  const host = await bootRoP2Host();
  await host.startRunToIdle();
  hangPack2Fetch();
  host.key('3');
  await host.pump(2);
  const opened = JSON.parse(host.dataset().rop2QuickMenu ?? '{}');
  assert.equal(opened.open, true, "QuickMenu_OnMsgOpen @0x7090c installs the bag on the '3' KeyProc frame");
  // QuickMenu_KeyPressed @0x70a84 has no loading loop gate: CLR closes.
  host.key('Escape');
  await host.pump(3);
  const closed = JSON.parse(host.dataset().rop2QuickMenu ?? '{}');
  assert.equal(closed.open, false, 'the first key after the open reached QuickMenu_KeyPressed');
  assert.equal(host.dataset().rop2SoftkeyTap, 'key:Escape:quickmenu:close');
});
