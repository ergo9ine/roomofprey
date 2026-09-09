/** Pack-2 title chain by CLIENT pixels (phone-profile touch math, no browser).
 *
 * The headless drivers tap logical 240x400 points through the CURRENT canvas
 * box (`tapCanvasLogical`: cx = box.x + lx*box.w/240); the app inverts with
 * multiply-first floor (`hostCtx.toLogical` + `clampTouchToFrame` in
 * src/app.js — read-only for this job). This suite pins the CONTRACT from the
 * adapter side, which this job owns: the full title -> menu -> start ->
 * confirm chain stays live through a non-uniform 320x480 client box, and
 * every logical pixel's screen-span centre round-trips back onto itself at
 * both the 320x480 QA box and the 390x650 phone-normal box (390x844 viewport,
 * 240:400 aspect, (844-650)/2 = 97px letterbox bars top/bottom).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/index.js';
import {
  ROP2_MAIN_MENU_ROWS, ROP2_START_MENU, ROP2_CONFIRM_POPUP,
} from '../src/render/rop2/title.js';

/** The app-side inverse (src/app.js hostCtx.toLogical shape): multiply-first,
 *  floor, null on a zero rect. */
function appMapper(box) {
  return {
    box,
    toLogical(cx, cy) {
      const rect = box;
      if (!rect || !rect.width || !rect.height) return null;
      return {
        x: Math.floor(((cx - rect.x) * 240) / rect.width),
        y: Math.floor(((cy - rect.y) * 400) / rect.height),
      };
    },
  };
}

/** The headless tap math (tests/headless/mobile-touch.mjs tapCanvasLogical):
 *  project a logical point through the CURRENT box, no rounding. */
function tapMath(box, lx, ly) {
  return { x: box.x + (lx * box.width) / 240, y: box.y + (ly * box.height) / 400 };
}

const BOX_320 = Object.freeze({ x: 0, y: 0, width: 320, height: 480 });
const BOX_PHONE = Object.freeze({ x: 0, y: 97, width: 390, height: 650 });

function harness(box = BOX_320, { hasSave = false } = {}) {
  const calls = [];
  const adapter = createRoP2TitleAdapter({
    publish: () => {},
    gameTickMs: 50,
    mapper: appMapper(box),
    session: {
      titleActivate: (target, row) => calls.push([target, row]),
      titleHasSave: () => hasSave,
    },
  });
  adapter.mount();
  const tap = (lx, ly) => {
    const c = tapMath(box, lx, ly);
    return adapter.handleClientPointer(c.x, c.y);
  };
  const toMenu = () => {
    for (let k = 0; k < 6 && adapter.status().phase !== 'menu'; k += 1) tap(120, 200);
    if (adapter.status().phase !== 'menu') adapter.tick(50);
    assert.equal(adapter.status().phase, 'menu');
  };
  return { adapter, calls, tap, toMenu };
}

test('title -> menu -> no-save new game starts directly through a 320x480 client box', () => {
  const { adapter, calls, tap, toMenu } = harness();
  toMenu();
  const r0 = ROP2_MAIN_MENU_ROWS[0].origin;
  assert.equal(tap(r0.x, r0.y), 'activate-start-menu'); // row 0 is the cursor: one tap
  assert.equal(adapter.status().phase, 'start');
  assert.equal(tap(120, ROP2_START_MENU.rowYs[0] + 8), 'activate:new-game'); // cursor 0, no save
  assert.deepEqual(calls.at(-1), ['confirm:newGame:yes', 0]);
  assert.equal(adapter.status().phase, 'start');
});

test('start move-tap + confirm NO resolve through a 320x480 client box', () => {
  // The restart popup exists only over a save (Restart_OnMsgOpen @0x74de0:
  // no file -> setLoadWhat(3) directly), so this chain runs with one.
  const { adapter, calls, tap, toMenu } = harness(BOX_320, { hasSave: true });
  toMenu();
  const r0 = ROP2_MAIN_MENU_ROWS[0].origin;
  tap(r0.x, r0.y);
  assert.equal(tap(120, ROP2_START_MENU.rowYs[2] + 8), 'move'); // restart is not the cursor
  adapter.tick(50);
  assert.equal(tap(120, ROP2_START_MENU.rowYs[2] + 8), 'confirm:restart');
  const rows = ROP2_CONFIRM_POPUP.rows;
  assert.equal(tap(rows.entry1x + 33, rows.y + 8), 'confirm-no'); // restart cursor 1: one tap
  assert.deepEqual(calls.at(-1), ['confirm:restart:no', 1]);
});

test('title any-tap reaches the menu from every canvas corner through the mapper', () => {
  for (const [lx, ly] of [[0, 0], [239, 0], [0, 399], [239, 399], [120, 200]]) {
    const { adapter, tap } = harness();
    for (let k = 0; k < 6 && adapter.status().phase !== 'menu'; k += 1) tap(lx, ly);
    if (adapter.status().phase !== 'menu') adapter.tick(50);
    assert.equal(adapter.status().phase, 'menu', `corner (${lx},${ly}) advances the title`);
  }
});

function roundTripSweep(box, label) {
  // Every logical pixel's screen-span CENTRE must decode back onto itself:
  // floor((((lx+0.5)*W/240))*240/W) == lx. Centres, not left edges: a
  // left-edge tap on a fractional span can quantise into the neighbour cell
  // (a resolution limit, not a mapping bug — all drivers tap zone centres).
  for (let lx = 0; lx < 240; lx += 1) {
    const cx = box.x + ((lx + 0.5) * box.width) / 240;
    const back = Math.floor(((cx - box.x) * 240) / box.width);
    assert.equal(back, lx, `${label}: x centre ${lx} round-trips (client ${cx})`);
  }
  for (let ly = 0; ly < 400; ly += 1) {
    const cy = box.y + ((ly + 0.5) * box.height) / 400;
    const back = Math.floor(((cy - box.y) * 400) / box.height);
    assert.equal(back, ly, `${label}: y centre ${ly} round-trips (client ${cy})`);
  }
}

test('tap centres round-trip exactly at the 320x480 QA box (all 240+400 spans)', () => {
  roundTripSweep(BOX_320, '320x480');
});

test('tap centres round-trip exactly at the 390x650 phone-normal box (all 240+400 spans)', () => {
  roundTripSweep(BOX_PHONE, 'phone 390x650');
});

test('zone-centre taps land inside their own zones at both boxes (no neighbour graze)', () => {
  const points = [
    ...ROP2_MAIN_MENU_ROWS.map((r) => [r.origin.x, r.origin.y]),
    ...ROP2_START_MENU.rowYs.map((y) => [120, y + 8]),
    [ROP2_CONFIRM_POPUP.rows.entry0x + 33, ROP2_CONFIRM_POPUP.rows.y + 8],
    [ROP2_CONFIRM_POPUP.rows.entry1x + 33, ROP2_CONFIRM_POPUP.rows.y + 8],
    [87 + 33, 275 + 8], // delete-notice OK
  ];
  for (const box of [BOX_320, BOX_PHONE]) {
    const m = appMapper(box);
    for (const [lx, ly] of points) {
      const c = tapMath(box, lx, ly);
      const back = m.toLogical(c.x, c.y);
      assert.deepEqual(back, { x: Math.floor(lx), y: Math.floor(ly) }, `box ${box.width}x${box.height} point (${lx},${ly})`);
    }
  }
});
