// ID0 raw pointer observations: mini0-pointer-master-731b607-20261003-v1/native.json
// SHA256 33bc2002e01c35b986ddbc51fa6ad01a353280e3363ec0d56e347bf3f4ab3673.
// Seven saved callbacks/renders, not fresh-story or physical browser proof.
// Extra mixed-key/lifecycle/threshold tests below are ASM-derived unit contracts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { groupChildren, loadManifest } from '../src/resources/assets.js';
import { createRasterMiniEnvironment } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url))));
const sprites = new Map(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url))).sprites.map(sprite => [sprite.name, sprite]));
const key = digit => ({ key: String(digit), code: `Digit${digit}`, repeat: false });
function clock() {
  let now = 100050, next = 0;
  const pending = new Map();
  return { now: () => now,
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; }, cancelFrame(id) { pending.delete(id); } },
    frame(dt = 55) { now += dt; const due = [...pending.values()]; pending.clear(); for (const fn of due) fn(now); } };
}
function unit({ id = 0, nativeKeyRender = true, popup = -1, index = 2 } = {}) {
  const session = new MiniGameSession({ id });
  if (popup === -1) session.dispatch({ type: 'confirm' });
  const time = clock(), points = [], paints = [], hits = [], exits = [];
  const controller = createMiniGameController(session, { nativeKeyRender, now: time.now, scheduler: time.scheduler,
    onNativeWallPoint(point) { points.push({ ...point }); return index; },
    onNativeWallHit(hit) { hits.push(hit); }, onPaint(snap) { paints.push(snap); }, onExit(result) { exits.push(result); } });
  time.frame(0);
  return { session, time, controller, points, paints, hits, exits };
}
const values = session => {
  const s = session.snapshot(); return { popup: s.popup, selected: s.selected, counters: s.counters };
};
async function mounted({ nativeKeyRender = true } = {}) {
  const env = createRasterMiniEnvironment(ROOT), time = clock();
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, { id: 0, nativeKeyRender, now: time.now, scheduler: time.scheduler,
    assets: { groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.get(name); } } });
  await env.raster.settle(); time.frame(0);
  const find = predicate => env.support.walk(parent, predicate);
  const canvas = find(e => e.tagName === 'CANVAS' && (e.className ?? '').split(' ').includes('mg-wall'))[0];
  const confirm = find(e => e.tagName === 'BUTTON' && e.textContent === '확인')[0];
  assert.ok(canvas, 'persistent wall canvas exists during the instruction popup');
  assert.ok(confirm, 'instruction confirm control exists');
  assert.equal(find(e => (e.className ?? '').split(' ').includes('mg-wall-grid')).length, 0,
    'wall overlay grid is not attached until the instruction popup closes');
  const paints = [], originalPaint = handle.controller._paint.bind(handle.controller);
  handle.controller._paint = advance => { paints.push(advance === true); return originalPaint(advance); };
  const emit = (target, type, x, y, detail) => target.dispatchEvent({ type, pointerId: 7, bubbles: true,
    clientX: x, clientY: y, ...(detail === undefined ? {} : { detail }),
    preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.bubbles = false; } });
  return { ...handle, env, time, canvas, confirm, paints,
    get grid() {
      const grids = find(e => (e.className ?? '').split(' ').includes('mg-wall-grid'));
      assert.equal(grids.length, 1, 'one wall overlay grid is attached during active play');
      return grids[0];
    },
    point(type, x, y, target = canvas) { emit(target, type, x, y); },
    tap(x, y, target = canvas) { emit(target, 'pointerdown', x, y); emit(target, 'pointerup', x, y); },
    click(target, detail = 0) { emit(target, 'click', undefined, undefined, detail); },
    close() { handle.destroy(); env.restore(); } };
}

test('native wall point is first-positive-X, copied and consumed once at scheduled Render', () => {
  const h = unit();
  try {
    const before = values(h.session), paints = h.paints.length, p = { x: 90, y: 151 };
    assert.equal(h.controller.queueNativeWallPoint(p), true); p.x = 150;
    assert.equal(h.controller.queueNativeWallPoint({ x: 150, y: 199 }), false);
    assert.deepEqual(values(h.session), before); assert.equal(h.paints.length, paints);
    h.time.frame(); assert.deepEqual(h.points, [{ x: 90, y: 151 }]);
    assert.equal(h.session.snapshot().counters[2], 1); assert.equal(h.hits.length, 1);
    h.time.frame(); assert.equal(h.hits.length, 1);
  } finally { h.controller.destroy(); }
});

// Approved ROP1-B20 (S06-07): queueNativeWallPoint keeps pending X>=0.
// Negative X is still not consumed (MainFrame_isTouchState 0x4e028).
test('Approved ROP1-B20 (S06-07): X0 locks the wall slot; negative X is not consumed', () => {
  const h = unit({ index: null });
  try {
    h.controller.queueNativeWallPoint({ x: -1, y: 10 }); h.time.frame(); assert.deepEqual(h.points, []);
    assert.equal(h.controller.queueNativeWallPoint({ x: 0, y: 10 }), true);
    assert.equal(h.controller.queueNativeWallPoint({ x: 10, y: 10 }), false);
    assert.equal(h.controller.queueNativeWallPoint({ x: 90, y: 151 }), false);
    h.time.frame(); assert.deepEqual(h.points, [{ x: 0, y: 10 }]); assert.equal(h.hits.length, 0);
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B130 (S14-01): touch on popup acknowledges even with key latched; active direction uses touch-selected region', () => {
  const h = unit({ popup: 0 });
  try {
    h.controller.routeKeyEvent(key(6)); h.controller.queueNativeWallPoint({ x: 90, y: 151 }); h.time.frame();
    assert.equal(h.session.snapshot().popup, -1); assert.equal(h.hits.length, 0);
    h.controller.routeKeyUp(key(6));
    h.controller.routeKeyEvent(key(6)); h.controller.queueNativeWallPoint({ x: 90, y: 199 }); h.time.frame();
    assert.equal(h.session.snapshot().selected, 3); assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
  } finally { h.controller.destroy(); }
});

test('pending wall touch is discarded by pause/destroy and unavailable in other families or legacy mode', () => {
  for (const retire of ['pause', 'destroy']) {
    const h = unit();
    try {
      h.controller.queueNativeWallPoint({ x: 90, y: 151 }); h.controller[retire](); h.time.frame();
      if (retire === 'pause') { h.controller.resume(); h.time.frame(); }
      assert.deepEqual(h.points, []); assert.equal(h.hits.length, 0);
    } finally { h.controller.destroy(); }
  }
  for (const spec of [{ nativeKeyRender: false }, ...[1, 2, 3, 4, 5, 6].map(id => ({ id }))]) {
    const h = unit(spec);
    try { assert.equal(h.controller.queueNativeWallPoint({ x: 90, y: 151 }), false); }
    finally { h.controller.destroy(); }
  }
});

test('last touch hit reaches success through the same Render internal Process, never the callback', () => {
  const h = unit({ index: 5 });
  try {
    // Controlled precondition, not a newly earned original route.
    for (let index = 0; index < 6; index++) for (let n = 0; n < (index === 5 ? 14 : 15); n++)
      h.session.dispatch({ type: 'hit', index, deferSuccessToProcess: true });
    h.session.drainEffects();
    h.controller.queueNativeWallPoint({ x: 150, y: 247 });
    assert.equal(h.session.snapshot().popup, -1); assert.equal(h.session.snapshot().counters[5], 14);
    h.time.frame(); assert.equal(h.session.snapshot().counters[5], 15); assert.equal(h.session.snapshot().popup, 2);
    assert.equal(h.paints.at(-1).popup, 2); assert.equal(h.exits.length, 0);
  } finally { h.controller.destroy(); }
});

test('mounted canvas matches the seven literal native pointer states without callback paints', async () => {
  const h = await mounted();
  try {
    const zero = [0, 0, 0, 0, 0, 0];
    h.tap(10, 10); assert.deepEqual(values(h.session), { popup: 0, selected: 0, counters: zero });
    assert.equal(h.paints.length, 0); h.time.frame(); assert.equal(h.session.snapshot().popup, -1);
    h.tap(90, 151); assert.deepEqual(h.session.snapshot().counters, zero); assert.equal(h.paints.length, 1);
    h.time.frame(); assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    h.tap(150, 151); h.tap(90, 199);
    assert.deepEqual(values(h.session), { popup: -1, selected: 0, counters: [1, 0, 0, 0, 0, 0] });
    assert.equal(h.paints.length, 2); h.time.frame();
    assert.deepEqual(values(h.session), { popup: -1, selected: 1, counters: [1, 1, 0, 0, 0, 0] });
    assert.deepEqual(h.paints, [true, true, true]);
  } finally { h.close(); }
});

test('Pack1 wall pointer truncates fractional coordinates before the strict 120x146 picture gate', async () => {
  const h = await mounted();
  try {
    h.click(h.confirm); h.time.frame();
    // Approved ROP1-B131 (S14-02): MiniGame_checkTouchRegion 0x52cbc..0x52cf4
    // includes x=origin+w. The port rejects x>=180 after Math.trunc, so the
    // truncated edge misses and the last interior pixel still hits region 1.
    h.tap(180.5, 151); h.time.frame();
    assert.equal(h.session.snapshot().counters[1], 0,
      'truncating x=180.5 to 180 misses the strict picture gate');
    h.tap(179.5, 151); h.time.frame();
    assert.equal(h.session.snapshot().counters[1], 1,
      'truncating x=179.5 to 179 hits region 1');
  } finally { h.close(); }
});

test('Pack1 wall pointer clamps scaled points to the native logical frame', async () => {
  const h = await mounted();
  try {
    const points = [];
    const queue = h.controller.queueNativeWallPoint.bind(h.controller);
    h.controller.queueNativeWallPoint = point => {
      points.push({ ...point });
      return queue(point);
    };
    h.point('pointerdown', 240.5, 400.5);
    assert.deepEqual(points, [{ x: 239, y: 399 }]);
  } finally { h.close(); }
});

test('actual wall overlay pointerdown reserves once; long-hold trailing click cannot hit twice', async () => {
  const h = await mounted();
  try {
    h.click(h.confirm); assert.equal(h.session.snapshot().popup, 0); h.time.frame();
    const button = h.grid.children[1];
    h.point('pointerdown', 150, 151, button); assert.equal(h.session.snapshot().counters[1], 0);
    h.time.frame(); assert.equal(h.session.snapshot().counters[1], 1);
    h.time.frame(10000); h.point('pointerup', 150, 151, button); h.click(button, 1); h.time.frame();
    assert.equal(h.session.snapshot().counters[1], 1);
    h.click(button, 0); assert.equal(h.session.snapshot().counters[1], 1); h.time.frame();
    assert.equal(h.session.snapshot().counters[1], 2, 'independent accessibility activation remains live');
  } finally { h.close(); }
});

test('popup overlay tap is deferred and its trailing click is not an active wall hit', async () => {
  const h = await mounted();
  try {
    h.point('pointerdown', 10, 10, h.confirm); assert.equal(h.session.snapshot().popup, 0);
    h.time.frame(); assert.equal(h.session.snapshot().popup, -1);
    h.point('pointerup', 10, 10, h.confirm); h.click(h.confirm, 1); h.time.frame();
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    h.click(h.confirm, 0); h.time.frame(); assert.equal(h.session.snapshot().counters[0], 1);
  } finally { h.close(); }
});

test('legacy wall semantic clicks retain their immediate contract', async () => {
  const h = await mounted({ nativeKeyRender: false });
  try {
    h.click(h.confirm); assert.equal(h.session.snapshot().popup, -1);
    h.click(h.grid.children[4]); assert.equal(h.session.snapshot().counters[4], 1);
  } finally { h.close(); }
});

test('legacy wall pointer keeps fractional hit behavior when the Pack1 native route is disabled', async () => {
  const h = await mounted({ nativeKeyRender: false });
  try {
    h.click(h.confirm);
    h.point('pointerdown', 180.5, 151);
    assert.equal(h.session.snapshot().counters[1], 0,
      'non-native mounts must keep their existing floating-point hit behavior');
  } finally { h.close(); }
});
