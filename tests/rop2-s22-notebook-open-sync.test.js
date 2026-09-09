/** S22-V01: the notebook owns input in the SAME frame it opens; its art is
 *  resident from the GameFrame load.
 *
 * NATIVE: GameFrame_loadRes @0x44cc8 calls GameMenu_LoadRes @0x4a17c at
 * 0x44cfc (three Gbm_CreateGbmData 0x4a198/0x4a1ac/0x4a1c0, SP_loadSpResS
 * 0x4a1dc, Text_loadText 0x4a1f0) BEFORE Map_loadMap @0x44d14.
 * GameFrame_KeyProc @0x44ec4 -> 0x45048 GameMenu_OnMsgOpen @0x49ff4 calls
 * only Cursor_setShow / EventMgr_isNtPopup / GameMenu_SetElementFunc: no
 * loader, so every key after the press is acted on by the installed element
 * (GameMenu_KeyPressed @0x49e50; a second CLR closes).
 *
 * The test boots the real ?game=2 host through the production input owners,
 * then makes every later /assets2/ fetch hang. A port that fetches the menu
 * art lazily on first open stays pending there; the fixed port already
 * preloaded it at run start, so the owner installs immediately.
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

test('S22-V01 the first notebook open installs GameMenu in the same frame', async () => {
  const host = await bootRoP2Host();
  await host.startRunToIdle();
  const hanging = hangPack2Fetch();
  // CLR is latched at the press and spent by the next GameFrame_KeyProc
  // (@0x44ec4 -> 0x45048) — the native owner install happens on that frame.
  host.key('Escape');
  await host.pump(2);
  assert.equal(host.dataset().rop2Menu, 'open',
    'GameMenu_OnMsgOpen @0x49ff4 installs the owner without waiting for art');
  assert.deepEqual(hanging, [],
    'GameMenu_LoadRes @0x4a17c already ran under GameFrame_loadRes @0x44cfc');
  // The next CLR belongs to GameMenu_KeyPressed: it closes (state 2 -> close).
  host.key('Escape');
  await host.pump(3);
  assert.equal(host.dataset().rop2Menu, 'closed', 'the second CLR toggles the notebook closed');
});
