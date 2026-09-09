/** P2L5b-INT-01 — finite one-image delay on cold GameMenu art at the first
 *  shipped choice must still install GameMenu synchronously on the first CLR
 *  and close it on the second CLR without reopening when the image resolves.
 *
 *  Native libroomofprey2.arm32:
 *   - GameFrame_loadRes @0x44cc8 calls GameMenu_LoadRes @0x4a17c (@0x44cfc)
 *     before Map_loadMap @0x44d14 so GameMenu banks are resident before play.
 *   - EventMgr_KeyPressed @0x3d29c over a live select (@0x3d438-0x3d464) calls
 *     EventMgr_STimerPause(1) @0x3a25c and GameFrame_TimerPause(1) @0x430c0,
 *     then branches synchronously to GameMenu_OnMsgOpen(-1) @0x49ff4 (@0x3d464),
 *     which tail-calls GameMenu_SetElementFunc @0x45ce4 (@0x4a070).
 *   - The next CLR (-16) enters GameMenu_KeyPressed @0x49e50 and branches at
 *     @0x49fd4 to GameMenu_Close @0x49940, returning input to EventMgr.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootRoP2Host } from './helpers/rop2-s22-host.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifestJson = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'),
);
const gmTitleRecord = manifestJson.records.find((r) => r.name === 'i/IMG_GM_T');
const gmTitleFirstImage = manifestJson.images.find((i) => i.id === gmTitleRecord.imageIds[0]);
const DELAYED_MENU_IMAGE_SRC = gmTitleFirstImage.src;

function delaySingleImageLoad(targetPathname) {
  const RealImage = globalThis.Image;
  const pending = [];
  let delayedOnce = false;

  globalThis.Image = class extends RealImage {
    set src(value) {
      const pathname = new URL(String(value), 'http://127.0.0.1/').pathname;
      if (!delayedOnce && pathname === targetPathname) {
        delayedOnce = true;
        pending.push(() => {
          this.onload?.();
        });
        return;
      }
      super.src = value;
    }
  };

  return {
    pendingCount: () => pending.length,
    releaseAll: () => {
      while (pending.length > 0) {
        const finish = pending.shift();
        finish();
      }
    },
  };
}

async function startRunToFirstChoice(host) {
  await host.toTitleMenu();
  if (host.dataset().rop2TitlePhase === 'menu') {
    for (let i = 0; i < 6 && (host.dataset().rop2TitleSel ?? '').startsWith('menu:')
      && host.dataset().rop2TitleSel !== 'menu:0'; i += 1) {
      host.key('ArrowUp');
      await host.pump(2);
    }
  }
  for (let i = 0; i < 20 && host.dataset().rop2TitlePhase !== 'start'; i += 1) {
    host.key('Enter');
    await host.pump(3);
  }
  for (let i = 0; i < 8 && host.dataset().rop2TitlePhase === 'start'; i += 1) {
    host.key('Enter');
    await host.pump(5);
  }
  await host.waitFor((d) => d.rop2TitlePhase === 'unmounted', 'run start');
  for (let i = 0; i < 2000; i += 1) {
    const state = host.dataset().rop2State ?? '';
    if (state === 'wait:select') {
      await host.pump(2);
      return host.dataset();
    }
    if (state === 'wait:popup' || state === 'wait:dialogue' || state === 'wait:delay') {
      host.key('Enter');
    } else {
      host.key('#');
    }
    await host.pump(1);
  }
  throw new Error(`opening never reached first choice: ${JSON.stringify(host.dataset()).slice(0, 600)}`);
}

test('P2L5b-INT-01: finite one-image delay at the first shipped choice opens on first CLR and closes on second CLR', async () => {
  const host = await bootRoP2Host();
  const delayed = delaySingleImageLoad(DELAYED_MENU_IMAGE_SRC);

  await startRunToFirstChoice(host);
  assert.equal(host.dataset().rop2State, 'wait:select', 'reached first shipped choice in scene 0');
  assert.equal(delayed.pendingCount(), 1, 'one GameMenu image is still in flight at the first choice');

  // 1st CLR: EventMgr_KeyPressed @0x3d464 -> GameMenu_OnMsgOpen @0x49ff4 installs GameMenu synchronously.
  host.key('Escape');
  await host.pump(2);
  const menuAfterFirstClr = host.dataset().rop2Menu;

  // 2nd CLR: GameMenu_KeyPressed @0x49fd4 -> GameMenu_Close @0x49940 closes GameMenu immediately.
  host.key('Escape');
  await host.pump(1);

  // Release the finite one-image delay and pump frames: notebook must remain closed.
  delayed.releaseAll();
  await host.pump(4);
  assert.equal(host.dataset().rop2Menu, 'closed', 'second CLR closes the notebook and late image load keeps it closed');
  assert.equal(menuAfterFirstClr, 'open', 'first CLR installs GameMenu synchronously while menu image is delayed');
  assert.equal(host.dataset().rop2State, 'wait:select', 'choice remains standing after notebook closes');
});
