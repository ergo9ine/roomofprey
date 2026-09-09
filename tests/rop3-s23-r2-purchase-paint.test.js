/** [P3-S23-01] A late i/MGR_I load must not paint a retired purchase popup.
 *
 *  CashMain_OnMsgOpen @0x6fbe4 calls CollMain_loadRes @0x8dc98 at @0x6fbfc
 *  (Gbm_CreateGbmData i/MGR_I @0x8dcb4) BEFORE MainFrame_ElementAt @0x6fc8c.
 *  NetMenu_Render states 12-14 @0x81df4 then draw child 0xa6 synchronously,
 *  so a key cannot land between the load and the paint. The browser load is
 *  the only window: paintFrontFrame re-checks the live owner after that await
 *  and writes nothing when the owner has changed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { bootPack3 } from './helpers/rop3-boot-fixture.js';
import { fnSource } from './helpers/host-input-source.js';
import { createNetMenu } from '../src/render/rop3/netmenu.js';
import { describeRoP3NetMenuCalls } from '../src/render/rop3/netmenu-draw.js';
import { nbCmEffState } from '../src/render/rop3/notebook.js';
import { createRoP3FrontAdapter } from '../src/ui/rop3/index.js';
import { createPaperMachine } from '../src/render/rop3/menu.js';

function purchaseDescribe(env) {
  const calls = describeRoP3NetMenuCalls(
    createNetMenu({ state: 12, connType: 2 }),
    {
      records: [], rankCount: 0, rankFlag: 0, cashSel: 1, isTouchPhone: 1,
      year: 0, month: 0, textOf: () => '',
    },
    { cm: nbCmEffState(), connRect: 0 },
    { paperMot: 0x11, maxFrame: () => 3, lcd: env.lcd, gui16: env.gui16 ?? [120, 30], frameNo: 0 },
  );
  const icon = calls.find((c) => c[0] === 'Item_drawItemIcon');
  assert.equal(icon?.[3], 0xa6, 'state 12 cashSel 1 draws CollMain popup item 0xa6 (NetMenu_Render @0x81df4)');
  return calls;
}

test('paintFrontFrame drops a state-12 popup whose owner changed during the i/MGR_I load', async () => {
  const { boot, renderer } = await bootPack3();
  const realLoad = renderer.loadImage.bind(renderer);
  let phase = 'art';
  let held = 0;
  let releaseHold = null;
  renderer.loadImage = (src, format) => {
    if (phase !== 'icon') return realLoad(src, format);
    held += 1;
    phase = 'art';
    return new Promise((resolve) => {
      releaseHold = () => resolve(realLoad(src, format));
    });
  };
  let token = 1;
  let consumed = 0;
  const describe = (env) => {
    const calls = purchaseDescribe(env);
    phase = 'icon';
    calls.consume = () => { consumed += 1; };
    return calls;
  };

  renderer.ops.length = 0;
  const pending = boot.paintFrontFrame({ describe, mode: 'calls', text: () => '', ownerToken: () => token });
  for (let i = 0; i < 30 && held === 0; i += 1) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(held, 1, 'the first i/MGR_I child 0xa6 load must yield before the paint');
  token = 2;
  releaseHold();
  const stale = await pending;
  assert.equal(stale.retired, true);
  assert.equal(stale.dropped, true);
  assert.equal(consumed, 0, 'a retired frame must not consume the touch tail');
  assert.equal(renderer.ops.length, 0, 'a completed purchase must not be painted after the owner left');

  renderer.ops.length = 0;
  const live = await boot.paintFrontFrame({ describe, mode: 'calls', text: () => '', ownerToken: () => token });
  assert.equal(live.retired, undefined);
  assert.equal(live.dropped, undefined);
  assert.equal(consumed, 1);
  assert.ok(renderer.ops.length > 0, 'the same popup still paints while the owner is current');
});

test('an ignored key during the state-12 i/MGR_I load keeps the live popup frame', async () => {
  const { boot, renderer } = await bootPack3();
  const front = createRoP3FrontAdapter({
    publish() {},
    session: { frontPaper: () => boot.frontPaper(), frontExit() {}, frontMainSel: () => 4 },
    now: () => 0,
  }, {});
  front.mount();
  front.open('cash', 1);
  front.handleKey(-2); // CashMain_KeyPressed @0x7025c: row 0 -> row 1, the profile key
  assert.equal(front.status().surface, 'cash');
  front.enterNet({ conn: 2, init: 1, state: 12 });
  assert.equal(front.status().netState, 12);
  assert.equal(front.status().menuSel, 1);
  const token = front.frameToken();
  const plan = front.frame();
  assert.equal(plan.mode, 'calls');

  const realLoad = renderer.loadImage.bind(renderer);
  let phase = 'art';
  let held = 0;
  let releaseHold = null;
  renderer.loadImage = (src, format) => {
    if (phase !== 'icon') return realLoad(src, format);
    held += 1;
    phase = 'art';
    return new Promise((resolve) => { releaseHold = () => resolve(realLoad(src, format)); });
  };
  let consumed = 0;
  const describe = (env) => {
    const calls = plan.describe(env);
    const tail = calls.consume;
    calls.consume = () => { consumed += 1; tail(); };
    phase = 'icon';
    return calls;
  };

  renderer.ops.length = 0;
  const pending = boot.paintFrontFrame({ describe, mode: plan.mode, text: () => '', ownerToken: () => front.frameToken() });
  for (let i = 0; i < 30 && held === 0; i += 1) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(held, 1, 'the state-12 popup must await the shipped i/MGR_I child load');

  const ignored = front.handleKey(-1); // NetMenu_KeyPressed state 12 @0x83150: ArrowUp -> return @0x82f04
  assert.equal(ignored, 'ignore');
  assert.equal(front.status().surface, 'net');
  assert.equal(front.status().netState, 12);
  const tokenAfter = front.frameToken();

  releaseHold();
  const frame = await pending;
  assert.equal(frame.dropped, undefined, 'an ignored key must not drop the unchanged state-12 frame');
  assert.equal(frame.retired, undefined);
  assert.equal(consumed, 1, 'the unchanged frame still consumes its own touch tail');
  assert.ok(renderer.ops.length > 0, 'the unchanged state-12 popup paints');
  assert.equal(tokenAfter, token, 'an ignored key leaves the in-flight frame token unchanged');
});

test('front frameToken retires a changed frame, ignores a no-op key, and rop3FrontSlice reads it', async () => {
  const paper = createPaperMachine({ inGame: () => false });
  const front = createRoP3FrontAdapter({
    publish() {},
    session: { frontPaper: () => paper, frontExit() {} },
    now: () => 0,
  }, {});
  front.mount();
  front.enterNet({ conn: 2, init: 0, state: 12 });
  assert.equal(front.status().netState, 12);
  const beforeLeave = front.frameToken();
  assert.equal(typeof beforeLeave, 'number');
  // State 12 @0x83150: OK (and 0x35) with cashSel <= 2 returns to CashMain.
  front.handleKey(-5);
  assert.equal(front.status().surface, 'cash');
  assert.notEqual(front.frameToken(), beforeLeave);

  front.enterNet({ conn: 7, init: 1, state: 0x1e });
  const beforeIgnore = front.frameToken();
  front.handleKey(0x35); // NetMenu_KeyPressed state 30 @0x83234 ignores 0x35
  assert.equal(front.status().netState, 30);
  assert.equal(front.frameToken(), beforeIgnore, 'an ignored key must not retire the in-flight call list');
  front.handleKey(-5); // state 30 OK: GameData_isExistKGData absent -> changeNetState(0,32) @0x8332c
  assert.equal(front.status().netState, 32);
  assert.notEqual(front.frameToken(), beforeIgnore, 'a state-changing key retires the in-flight call list');

  const shellFront = { from: null };
  let read = null;
  const context = vm.createContext({
    rop3Shell: { front: shellFront },
    rop3Host: { front, title: { status: () => ({ menuSel: 0 }) } },
    rop3FrontPending: null,
    rop3NotebookTextOf: () => '',
    rop3Catalogs: {},
    canvas: { dataset: {} },
    rop3: {
      paintFrontFrame: async (opts) => {
        read = opts.ownerToken;
        return { dropped: true };
      },
    },
  });
  vm.runInContext(fnSource('rop3FrontSlice'), context);
  await context.rop3FrontSlice();
  assert.equal(typeof read, 'function', 'rop3FrontSlice passes the production ownerToken');
  const live = read();
  assert.equal(live, front.frameToken());
  context.rop3Shell.front = { other: true };
  assert.equal(read(), null, 'a replaced shell owner is not the frame that built the calls');
  context.rop3Shell.front = shellFront;
  assert.equal(read(), live);
  front.handleKey(-16); // state 30 CLR @0x83248 -> NetMenu_dspClear, surface leaves
  assert.notEqual(read(), live);
});
