/** S14-01: an idle Release frame keeps the touch-up latch.
 *
 * MiniGame_Process @0x7dd74 calls stuExistActCode then MainFrame_isTouchState
 * @0x6e198 (_tPointX >= 0 only, @0x6e1bc-0x6e1c4). checkTouchPoint @0x7d0f0,
 * which tails to MainFrame_initTouchPoint @0x7d1d4, runs only on that branch.
 * MainFrame_setTouchReleaseTime @0x6e350 returns while the previous signed
 * _tReleaseX is > 0, so a later short tap's UP never reaches MiniGame_KeyReleased
 * @0x78ce8. ORIGINAL-BUG P3-S14-R2-01: the hold then sticks after the finger lifts.
 *
 * The harness runs the real rop3MiniStep / rop3DeliverTouchUp extracted from
 * src/app.js and the real minigame reducers.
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

test('[S14-01] an idle frame keeps _tReleaseX, so the next short tap sticks the Release hold', async () => {
  const host = hostHarness(8);
  host.mount();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(host.get().loading, false);
  host.step({ type: 'key', key: -5 });
  host.tick();
  host.step({ type: 'keyup', key: -5 });
  assert.equal(host.get().state.popup, 'play');

  const page = host.get().stu.page(4);
  const zone = page.zones.find((z) => z.act === ACT_BASE && z.y1 > 0);
  assert.ok(zone, 'the hold-button zone exists');
  const lx = page.originX + Math.trunc((zone.x1 + zone.x2) / 2);
  const ly = page.originY + Math.trunc((zone.y1 + zone.y2) / 2);

  host.touch(lx, ly);
  host.tick();
  assert.equal(host.get().state.gauge, 3, 'the admitted DOWN frame starts the hold');
  assert.notEqual(host.get().state.mouseCTime, 0);
  assert.equal(host.touchup({ id: 1, x: lx, y: ly }), true);
  assert.equal(host.get().state.mouseCTime, 0, 'the UP after the consuming frame reaches KeyReleased');
  assert.ok((host.get().touchReleaseX | 0) > 0, 'that UP stores _tReleaseX');

  host.tick();
  assert.ok((host.get().touchReleaseX | 0) > 0, 'MiniGame_Process skips initTouchPoint on an idle frame');
  assert.equal(host.get().state.gauge, 3, 'the idle frame does not keep charging');
  assert.equal(host.get().state.mouseCTime, 0);

  host.touch(lx, ly);
  assert.equal(host.touchup({ id: 2, x: lx, y: ly }), true);
  assert.equal(host.get().state.keyCode, -5, 'the second UP is dropped while _tReleaseX stays positive');
  host.tick();
  assert.equal(host.get().state.mouseCTime, 1200, 'the following frame stamps the stuck OK');
  assert.equal(host.get().state.gauge, 6, 'the gauge keeps rising after the finger has lifted');
});
