import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';

const ROOT = new URL('../', import.meta.url);
const appSrc = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8');

function extractFunction(src, name) {
  const asyncStart = src.indexOf(`async function ${name}(`);
  const start = asyncStart >= 0 ? asyncStart : src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `Function ${name} not found in app.js`);
  let depth = 0;
  for (let i = src.indexOf('{', start); i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Function ${name} body is not closed`);
}

function makeMenuHarness(customSrc = appSrc) {
  const dataset = {};
  const latch = createRoP2KeyLatch();
  const menu = createRoP2NativeMenu();
  let gameStarted = true;

  const sandbox = {
    canvas: { dataset, width: 240, height: 400 },
    rop2KeyLatch: latch,
    createRoP2KeyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Menu: menu,
    get rop2GameStarted() { return gameStarted; },
    set rop2GameStarted(v) { gameStarted = v; },
    rop2WorldSaveStep: 0,
    rop2Qm: { open: false },
    rop2Host: { audio: { noteGesture() {}, handle() {} } },
    executeRoP2MenuIntent: async () => {},
    renderRoP2MenuFrame: async () => {},
    document: { getElementById: () => null },
    rop2Hud: { eventZonesOf: () => ({}) },
    hitTestRoP2IdleBottom: (x, y) => (x >= 200 && y >= 384 && y <= 400
      ? { key: 'CLR', action: 'notebook' } : null),
    rop2MenuTouchBusy: false,
    rop2: { session: { snapshot: () => ({ wait: null, queue: [] }) } },
  };

  const fns = [
    extractFunction(customSrc, 'routeRoP2LogicalTap'),
  ];
  if (customSrc.includes('function rop2MenuTouchFrame')) {
    fns.push(extractFunction(customSrc, 'rop2MenuTouchFrame'));
  }

  vm.runInNewContext(
    `${fns.join('\n\n')}
    this.routeRoP2LogicalTap = routeRoP2LogicalTap;
    if (typeof rop2MenuTouchFrame === 'function') this.rop2MenuTouchFrame = rop2MenuTouchFrame;
    `,
    sandbox,
  );

  return {
    sandbox,
    latch,
    dataset,
    menu,
    async tap(x, y) {
      await sandbox.routeRoP2LogicalTap(x, y);
    },
    async stepMenuFrame() {
      if (typeof sandbox.rop2MenuTouchFrame === 'function') {
        const parked = sandbox.rop2TakeTouchPoint(sandbox.rop2KeyLatch);
        if (parked) await sandbox.rop2MenuTouchFrame(parked.x, parked.y);
      }
    },
  };
}

// KeywordMenu_checkTouchPoint @0x5a580:
// 0x5a5ac..0x5a5cc tests the full-width bottom band y = H - 9 .. H (391..400)
// via MainFrame_isPointInZone @0x5ba4c, then GameMenu_selectSubTitle @0x45d58.
// No corner softkey: (220, 384) is ignored and the keyword leaf stays open;
// (220, 391) is inside the bottom band and backs out to overview.
test('S22-06: keyword list excludes corner back zone via routeRoP2LogicalTap (x220,y384 inert, y391 cancels)', async () => {
  const h = makeMenuHarness();
  h.menu.open(2); // open tab 2 (KeywordMenu)
  assert.equal(h.menu.state.overview, false, 'keyword leaf is open');
  assert.equal(h.menu.state.installed, 2, 'installed tab is 2');

  // (220, 384) is in the world right softkey zone.
  // routeRoP2LogicalTap must NOT run hitTestRoP2IdleBottom or close the leaf.
  await h.tap(220, 384);
  assert.equal(h.menu.state.overview, false, 'tap does not immediately close keyword menu');
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, false, 'keyword leaf remains open after frame step: (220, 384) is inert');

  // (220, 391) is in the bottom band (y >= 391): KeywordMenu_KeyClear triggers and backs out to overview.
  await h.tap(220, 391);
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, true, 'y=391..399 band cancels and backs out to overview');
});

test('S22-06: other leaves (CharMenu) keep the corner cancel zone active via routeRoP2LogicalTap', async () => {
  const h = makeMenuHarness();
  h.menu.open(1); // open tab 1 (CharMenu)
  assert.equal(h.menu.state.overview, false, 'char leaf is open');

  // CharMenu uses MenuFrame_selectClear which tests the corner zone (x=220, y=384)
  await h.tap(220, 384);
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, true, '(220, 384) cancels on char leaf and backs out to overview');
});
