/** S14-02: pack-3 Release minigame touch admission must follow MainFrame.
 *
 * MainFrame_setTouchPointTime @0x6e3b8 gates the Release (ids 8/9) press
 * callback on the signed _tPointX latch (0x6e3dc-0x6e3ec returns while > 0,
 * only the first admitted DOWN stores x/y and reaches the act==15000
 * MiniGame_KeyPressed(-5) at 0x6e42c-0x6e448). MainFrame_setTouchReleaseTime
 * @0x6e32c does the same for the first admitted UP (0x6e348-0x6e358) before
 * MiniGame_KeyReleased @0x78ce8. GameFrame_checkTouchPoint @0x4f808 clears
 * both latches through MainFrame_initTouchPoint @0x6e1d8 (0x6e218-0x6e224)
 * once per frame.
 *
 * The harness executes the ACTUAL host source extracted from src/app.js
 * (the same shape tests/app-rop3-minigame-host.test.js uses) and the real
 * minigame reducers, not a copy of their logic.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../src/game/rop3/minigames/index.js';
import * as T from '../src/game/rop3/minigames/touch.js';
import { ACT_BASE, loadTouchLayouts, createRoP3Stu, TOUCH_PRESS } from '../src/resources/rop3/touch-layout.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const APP = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));

function cut(first, next) {
  const a = APP.indexOf(first);
  const b = APP.indexOf(next, a + first.length);
  assert.ok(a >= 0 && b > a, `extract ${first}`);
  return APP.slice(a, b);
}

function hostHarness(slot) {
  const mountSrc = cut('    function mountRoP3Minigame() {', '    function publishRoP3MiniState() {');
  const stepSrc = cut('    function rop3MiniStep(input) {', '    async function resolveRoP3Minigame(s) {');
  const upSrc = cut('    function rop3DeliverTouchUp(entry) {', '    function rop3ReleaseTrackedTouchHold(event = null) {');
  const route = APP.indexOf('    async function routeRoP3LogicalTap(');
  const ta = APP.indexOf('          const act = rop3Mini.stu ?', route);
  const tb = APP.indexOf('\n        }', ta);
  assert.ok(ta > route && tb > ta, 'the pack-3 minigame touch leg');
  const touchSrc = APP.slice(ta, tb);
  const fns = {
    canvas: { dataset: {} }, rop3: { session: { pendingRequest: { type: 'minigame', slot, backImgIdx: -1 } } },
    rop3Session: { minigameCreateCtx: () => ({ nowMs: 1000, touch: 1 }), minigameBankClock() {}, pauseRoP3Timers() {} },
    rop3WorldNav: null, rop3TouchLayouts: layouts, rop3MiniRoomEnv: () => ({}), rop3Host: { audio: { handle() {} } },
    ensureRoP3MiniArt: () => Promise.resolve({}), warmRoP3MinigameArt: () => {},
    createRoP3MiniGame: M.createMiniGame, createRoP3Stu, rop3MiniStuPages: T.stuPagesForSlot,
    rop3MiniPointTimeKey: T.pointTimePressKey, TOUCH_PRESS, ROP3_MG_KEY: M.KEY,
    rop3MiniKeyPressed: M.miniKeyPressed, rop3MiniKeyReleased: M.miniKeyReleased, rop3MiniFrame: M.miniFrame, rop3MiniTouch: M.miniTouch,
    rop3MiniTextFn: () => '', publishRoP3MiniState() {}, publishRoP3VmState() {}, resolveRoP3Minigame() {},
  };
  return new Function(...Object.keys(fns), `let rop3Mini = null;\n${mountSrc}\n${stepSrc}\n${upSrc}\nreturn {
    mount: mountRoP3Minigame, step: rop3MiniStep, get: () => rop3Mini, touchup: rop3DeliverTouchUp,
    touch: (lx, ly) => { let verdict; ${touchSrc}; return verdict; },
    tick: () => { if (!rop3Mini.loading) { rop3Mini.clockMs += 50; rop3MiniStep({ type: 'tick', nowMs: rop3Mini.clockMs, wallMs: 50 }); } },
  };`)(...Object.values(fns));
}

function outsidePoint(page) {
  for (let y = 1; y < 399; y += 11) {
    for (let x = 1; x < 239; x += 11) {
      const hit = page.zones.some((z) => x >= page.originX + z.x1 && x <= page.originX + z.x2
        && y >= page.originY + z.y1 && y <= page.originY + z.y2);
      if (!hit) return { x, y };
    }
  }
  throw new Error('no point outside the page-4 zones');
}

test('[S14-02] Release ids 8/9 admit only the first DOWN/UP per frame (_tPointX/_tReleaseX guards)', async () => {
  for (const slot of [8, 9]) {
    const host = hostHarness(slot);
    host.mount();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(host.get().loading, false, `slot ${slot} mounted`);
    // Close the INTRO with the native tap preamble.
    host.step({ type: 'key', key: -5 });
    host.tick();
    host.step({ type: 'keyup', key: -5 });
    assert.equal(host.get().state.popup, 'play');

    const page = host.get().stu.page(4);
    const zone = page.zones.find((z) => z.act === ACT_BASE && z.y1 > 0);
    assert.ok(zone, `slot ${slot}: the hold-button zone exists`);
    const lx = page.originX + (zone.x1 + zone.x2) / 2;
    const ly = page.originY + (zone.y1 + zone.y2) / 2;
    const outside = outsidePoint(page);

    // TWO admitted DOWNs before the next frame: the first (outside every
    // zone) stores x, so the second returns before KeyPressed(-5) and the
    // gauge stays 0 (ARM: key=-9999, mouse=0, gauge=0).
    assert.equal(host.touch(outside.x, outside.y), 'minigame:touch');
    assert.equal(host.touch(lx, ly), 'minigame:touch', `slot ${slot}: second DOWN is gated`);
    host.tick();
    assert.equal(host.get().state.mouseCTime, 0, `slot ${slot}: no _lMouseCTime stamp`);
    assert.equal(host.get().state.gauge, 0, `slot ${slot}: no gauge`);

    // UP -> keyboard OK -> second UP in one frame: the first UP stores
    // _tReleaseX, so the second returns; the keyboard -5 survives to the
    // frame and grants 3 (ARM: key=-5, mouse=1150, gauge=3).
    assert.equal(host.touch(lx, ly), 'minigame:touch:press');
    assert.equal(host.touchup({ id: 1, x: lx, y: ly }), true);
    host.step({ type: 'key', key: -5 });
    assert.equal(host.touchup({ id: 2, x: lx, y: ly }), true);
    host.tick();
    assert.notEqual(host.get().state.mouseCTime, 0, `slot ${slot}: the second UP did not clear the keyboard hold`);
    assert.equal(host.get().state.gauge, 3, `slot ${slot}: the keyboard hold was rendered`);
    host.step({ type: 'keyup', key: -5 });
  }
});
