import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { hostContext } from './helpers/s07-host.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { createNativeNetworkMenu } from '../src/ui/native-network-menu.js';
import {
  backdropAlphaForCounter,
  BACKDROP_DIM_ALPHA,
  mainMenuPlan,
} from '../src/render/native-title-menu.js';
import { loadSprites } from '../src/resources/sprites.js';

const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const rcm = loadSprites(spritesJson).get('s/RCM');

// Approved ROP1-B289 (S08-03): MenuFrame_drawBack 0x5205c dims the backdrop
// to 150/255 only for the frame drawn at stored counter 11 or 13, and
// MenuFrame_Render 0x52170 then stores drawn+1 (SS_DrawSpriteFrame 0x5d290
// resets an out-of-range frame to 0 and returns it). The Options/Help leaf
// (OptionMenu_Render 0x5af2c..0x5af40, HelpMenu_Render 0x49d80..0x49d8c) and
// the ranking page (NetMenu_Render 0x58834..0x58840) draw only the notebook,
// so the dim frame they freeze was drawn at stored 11 or 13 while the stored
// counter already reads 12 or 1 when the page paints. The correction repaints
// the RETAINED plan at full alpha (1), decided from the retained plan's own
// backdrop alpha (titleMenu.lastPaintedPlan), never from the stored counter.
// Stored 1 follows both 0 and 13, so the counter cannot identify the dim frame.
function fixture() {
  const menu = createNativeTitleMenu({ endings: [] });
  menu.skipTitleGate();
  menu.pressKey('ok');
  const bases = [];
  const repaints = [];
  const events = [];
  const labels = [];
  const c = hostContext(['paintTitleMenuOverlay', 'buildTitleMenuPlan', 'paintRankingOverlay'], {
    GAME_PACK: { id: 1 }, screen: 'title', request: 7, rankingOverlay: null, exitOverlay: null,
    titleMenu: menu, titlePaintBusy: false, titlePaintWanted: false, secondary: null,
    gate: { isCurrent: () => true }, sprites: new Map([['s/RCM', rcm]]), mainMenuPlan,
    backdropAlphaForCounter,
    renderer: { font: { drawGlyph() {} }, present() {} },
    resolveTitleArt: async () => ({}),
    prepareAndPaintMenu: async (_renderer, _assets, plan) => {
      const sel = plan.ops.find((op) => op.op === 'sprite' && op.direction === 1);
      bases.push({ alpha: plan.ops[1].alpha, frame: sel.frame });
      return 'painted';
    },
    nogameNotebookOps: () => [{ op: 'notebook' }],
    paintMenuPlan(_renderer, _assets, plan) {
      if (plan.ops.length === 1 && plan.ops[0].op === 'notebook') return 'painted';
      const sel = plan.ops.find((op) => op.op === 'sprite' && op.direction === 1);
      repaints.push({ alpha: plan.ops[1].alpha, frame: sel ? sel.frame : null, view: plan.view });
      events.push(`repaint alpha=${plan.ops[1].alpha} frame=${sel ? sel.frame : null}`);
      return 'painted';
    },
    paintSecondaryOverlay: async () => ({ status: 'painted', point: null }),
    commitSecondaryRenderPoint() {}, refreshTitleMount() {}, syncChrome() {}, lastPanelSig: null,
    notify(error) { throw Error(error); }, handleTitleIntent() {}, reportError(error) { throw error; },
    networkMenuPlan: (state) => ({ ...state }), getNetworkText() {}, getRtcm() {},
    prepareAndPaintNetwork: async () => { events.push('network'); return 'painted'; },
    createTerminalReceipt: (value) => value, pushTerminalReceipt() {},
  });
  return { c, menu, bases, repaints, events, labels };
}

test('Approved ROP1-B289 (S08-03): the main menu itself still dims at counters 11 and 13', () => {
  assert.equal(backdropAlphaForCounter(0), 1);
  assert.equal(backdropAlphaForCounter(10), 1);
  assert.equal(backdropAlphaForCounter(11), BACKDROP_DIM_ALPHA);
  assert.equal(backdropAlphaForCounter(12), 1);
  assert.equal(backdropAlphaForCounter(13), BACKDROP_DIM_ALPHA);
  const state = (anim) => ({ view: 'main', owner: {}, revision: 0, generation: 0, anim, mainSelected: 0 });
  assert.equal(mainMenuPlan(state(11), { rcm }).ops[1].alpha, BACKDROP_DIM_ALPHA);
  assert.equal(mainMenuPlan(state(13), { rcm }).ops[1].alpha, BACKDROP_DIM_ALPHA);
  assert.equal(mainMenuPlan(state(0), { rcm }).ops[1].alpha, 1);
  assert.equal(mainMenuPlan(state(12), { rcm }).ops[1].alpha, 1);
});

test('Approved ROP1-B289 (S08-03): Options/Help leaves repaint the retained dim frame at full alpha with its label frame', async () => {
  for (const kind of ['options', 'help']) {
    for (let paintsBefore = 1; paintsBefore <= 27; paintsBefore++) {
      const h = fixture();
      for (let i = 0; i < paintsBefore; i++) await h.c.paintTitleMenuOverlay(7);
      const retained = h.bases.at(-1);
      const storedAtLeaf = h.menu.state.anim;
      const dim = retained.alpha !== 1;
      assert.equal(h.menu.lastPaintedPlan.ops[1].alpha, retained.alpha,
        `${kind}@paints${paintsBefore}: retained plan alpha is the drawn alpha`);
      assert.equal(h.menu.lastPaintedPlan.ops[2].frame, retained.frame,
        `${kind}@paints${paintsBefore}: retained plan label frame is the drawn frame`);
      h.c.secondary = { kind, phase: 'nogame' };
      await h.c.paintTitleMenuOverlay(7);
      await h.c.paintTitleMenuOverlay(7);
      assert.equal(h.bases.length, paintsBefore, `${kind}@paints${paintsBefore}: leaf paints no new base`);
      assert.equal(h.menu.state.anim, storedAtLeaf, `${kind}@paints${paintsBefore}: leaf freezes the counter`);
      assert.equal(h.repaints.length, dim ? 2 : 0,
        `${kind}@paints${paintsBefore}: repaint once per leaf paint only when retained is dim`);
      const underLeafAlpha = h.repaints.length ? h.repaints[0].alpha : retained.alpha;
      const underLeafFrame = h.repaints.length ? h.repaints[0].frame : retained.frame;
      assert.equal(underLeafAlpha, 1, `${kind}@paints${paintsBefore}: base under the page is full strength`);
      assert.equal(underLeafFrame, retained.frame,
        `${kind}@paints${paintsBefore}: retained label frame kept (frame ${retained.frame})`);
    }
  }
});

test('Approved ROP1-B289 (S08-03): spot rows for the two dim counter cases', async () => {
  {
    // Frame drawn at stored 11, stored counter 12 when the page paints.
    const h = fixture();
    for (let i = 0; i < 12; i++) await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.bases.at(-1), { alpha: 150 / 255, frame: 11 });
    assert.equal(h.menu.state.anim, 12);
    h.c.secondary = { kind: 'options', phase: 'nogame' };
    await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.repaints, [{ alpha: 1, frame: 11, view: 'main' }]);
  }
  {
    // Frame drawn at stored 13 (drawn frame 0), stored counter 1 when the page paints.
    const h = fixture();
    for (let i = 0; i < 14; i++) await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.bases.at(-1), { alpha: 150 / 255, frame: 0 });
    assert.equal(h.menu.state.anim, 1);
    h.c.secondary = { kind: 'help', phase: 'nogame' };
    await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.repaints, [{ alpha: 1, frame: 0, view: 'main' }]);
  }
  {
    // Frame drawn at stored 10 (already full), stored counter 11: no repaint.
    const h = fixture();
    for (let i = 0; i < 11; i++) await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.bases.at(-1), { alpha: 1, frame: 10 });
    assert.equal(h.menu.state.anim, 11);
    h.c.secondary = { kind: 'options', phase: 'nogame' };
    await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.repaints, []);
  }
  {
    // Frame drawn at stored 12 (already full), stored counter 13: no repaint.
    const h = fixture();
    for (let i = 0; i < 13; i++) await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.bases.at(-1), { alpha: 1, frame: 12 });
    assert.equal(h.menu.state.anim, 13);
    h.c.secondary = { kind: 'help', phase: 'nogame' };
    await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.repaints, []);
  }
});

test('Approved ROP1-B289 (S08-03): ranking repaints the retained dim frame at full alpha before its own paint', async () => {
  for (let paintsBefore = 1; paintsBefore <= 27; paintsBefore++) {
    const h = fixture();
    for (let i = 0; i < paintsBefore; i++) await h.c.paintTitleMenuOverlay(7);
    const retained = h.bases.at(-1);
    const dim = retained.alpha !== 1;
    const controller = createNativeNetworkMenu({ packId: 1, deferTouch: true });
    h.c.rankingOverlay = { controller, mount: { refresh() {} }, token: 7, painted: false, paintPending: false, paintSerial: 0 };
    const status = await h.c.paintRankingOverlay(7);
    assert.equal(status, 'painted', `ranking paints at paints${paintsBefore}`);
    assert.equal(h.repaints.length, dim ? 1 : 0,
      `ranking@paints${paintsBefore}: repaint only when retained is dim`);
    if (dim) {
      assert.deepEqual(h.repaints[0], { alpha: 1, frame: retained.frame, view: 'main' });
      const repaintAt = h.events.findIndex((e) => e.startsWith('repaint'));
      const networkAt = h.events.indexOf('network');
      assert.ok(repaintAt !== -1 && networkAt !== -1 && repaintAt < networkAt,
        `ranking@paints${paintsBefore}: repaint lands before the ranking paint`);
    }
    const underLeafAlpha = h.repaints.length ? h.repaints[0].alpha : retained.alpha;
    assert.equal(underLeafAlpha, 1, `ranking@paints${paintsBefore}: base under the page is full strength`);
  }
});

test('Approved ROP1-B289 (S08-03): ranking paintPending guards the retained-frame await', async () => {
  const h = fixture();
  for (let i = 0; i < 12; i++) await h.c.paintTitleMenuOverlay(7);
  const controller = createNativeNetworkMenu({ packId: 1, deferTouch: true });
  h.c.rankingOverlay = { controller, mount: { refresh() {} }, token: 7, painted: false, paintPending: false, paintSerial: 0 };
  let release;
  h.c.resolveTitleArt = () => new Promise((resolve) => { release = () => resolve({}); });
  const first = h.c.paintRankingOverlay(7);
  // The retained frame is dim (drawn at 11), so the repaint awaits assets;
  // a second paint must wait instead of entering the same window.
  assert.equal(typeof release, 'function', 'the retained-dim repaint awaits assets before its paint');
  assert.equal(await h.c.paintRankingOverlay(7), 'pending');
  release();
  assert.equal(await first, 'painted');
  assert.equal(h.c.rankingOverlay.paintPending, false, 'guard released after the paint');
  assert.deepEqual(h.repaints, [{ alpha: 1, frame: 11, view: 'main' }]);
});

test('Approved ROP1-B289 (S08-03): both host sites keep their markers and never key off the stored counter', () => {
  const appSrc = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.ok(appSrc.split('Approved ROP1-B289 (S08-03)').length - 1 >= 2,
    'app.js keeps both Approved ROP1-B289 (S08-03) sites');
  assert.ok(!appSrc.includes('backdropAlphaForCounter'),
    'app.js no longer decides the correction from the stored counter (the old repaint tested the post-commit counter)');
  const menuSrc = readFileSync(new URL('../src/ui/native-title-menu.js', import.meta.url), 'utf8');
  assert.ok(menuSrc.includes('lastPaintedPlan'), 'controller records the retained plan at commitPaint');
});
