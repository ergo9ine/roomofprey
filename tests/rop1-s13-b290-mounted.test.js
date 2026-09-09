// Approved ROP1-B290 (S13-01): mounted production path — the game itself
// must strike the drawn wall, not the APK grid cell.
// Native: MiniGame_checkTouchPoint 0x532a4..0x53350 maps Break[1]=row*2+col
// on a 60x48 grid while MiniGame_Render 0x55140..0x551a4 draws six
// overlapping walls at (96,219) in ORDER_DRAW [1,0,2,3,5,4]. The port
// strikes the topmost drawn opaque wall via view.js
// viewWallHitFromPoint/buildWallHitImages -> wall.js wallHitFromPoint.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mountMiniGame } from '../src/minigames/view.js';
import { wallHitFromPoint } from '../src/minigames/wall.js';
import { groupChildren, loadManifest } from '../src/resources/assets.js';
import { createRasterMiniEnvironment } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url))));
const sprites = new Map(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url))).sprites.map((sprite) => [sprite.name, sprite]));

function clock() {
  let now = 100050;
  let next = 0;
  const pending = new Map();
  return {
    now: () => now,
    scheduler: {
      requestFrame(fn) { pending.set(++next, fn); return next; },
      cancelFrame(id) { pending.delete(id); },
    },
    frame(dt = 55) {
      now += dt;
      const due = [...pending.values()];
      pending.clear();
      for (const fn of due) fn(now);
    },
  };
}

async function mounted() {
  const env = createRasterMiniEnvironment(ROOT);
  const time = clock();
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    id: 0,
    nativeKeyRender: true,
    now: time.now,
    scheduler: time.scheduler,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.get(name); },
    },
  });
  await env.raster.settle();
  time.frame(0);
  const find = (predicate) => env.support.walk(parent, predicate);
  const canvas = find((e) => e.tagName === 'CANVAS' && (e.className ?? '').split(' ').includes('mg-wall'))[0];
  assert.ok(canvas, 'persistent wall canvas exists');
  const emit = (target, type, x, y) => target.dispatchEvent({
    type, pointerId: 7, bubbles: true, clientX: x, clientY: y,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.bubbles = false; },
  });
  return {
    ...handle,
    env,
    time,
    canvas,
    tap(x, y) { emit(canvas, 'pointerdown', x, y); emit(canvas, 'pointerup', x, y); },
    close() { handle.destroy(); env.restore(); },
  };
}

function values(session) {
  const s = session.snapshot();
  return { popup: s.popup, selected: s.selected, counters: s.counters };
}

test('mounted: taps strike drawn walls 5 and 4; a gap keeps the grid (Approved ROP1-B290)', async () => {
  const h = await mounted();
  try {
    assert.equal(values(h.session).popup, 0);
    h.tap(10, 10);
    h.time.frame();
    assert.equal(values(h.session).popup, -1);

    // (119,213) is drawn by wall 5 but its 60x48 grid cell is 2.
    h.tap(119, 213);
    h.time.frame();
    assert.deepEqual(values(h.session), { popup: -1, selected: 5, counters: [0, 0, 0, 0, 0, 1] });

    // (79,218) is drawn by wall 4 but its 60x48 grid cell is 2.
    h.tap(79, 218);
    h.time.frame();
    assert.deepEqual(values(h.session), { popup: -1, selected: 4, counters: [0, 0, 0, 0, 1, 1] });

    // (60,127) is a transparent corner inside the picture: no wall drawn there, keep grid 0.
    h.tap(60, 127);
    h.time.frame();
    assert.deepEqual(values(h.session), { popup: -1, selected: 0, counters: [1, 0, 0, 0, 1, 1] });
  } finally {
    h.close();
  }
});

test('mounted: after wall 5 breaks, its former area keeps the grid (Approved ROP1-B290)', async () => {
  const h = await mounted();
  try {
    h.tap(10, 10);
    h.time.frame();
    for (let i = 0; i < 15; i += 1) {
      h.tap(119, 213);
      h.time.frame();
    }
    assert.deepEqual(values(h.session).counters, [0, 0, 0, 0, 0, 15]);
    for (let i = 0; i < 6; i += 1) h.time.frame();
    // (123,219) is opaque wall 5 while intact; broken, nothing is drawn there -> grid 3.
    h.tap(123, 219);
    h.time.frame();
    assert.deepEqual(values(h.session), { popup: -1, selected: 3, counters: [0, 0, 0, 1, 0, 15] });
    assert.equal(values(h.session).counters[5], 15, 'broken wall 5 is not struck again');
  } finally {
    h.close();
  }
});

test('wall: an alpha-less image is skipped, never treated as an opaque rectangle', () => {
  // One fake wall 5 covering the whole picture; without alpha the tap must
  // fall back to the grid instead of striking wall 5.
  const drawList = { walls: [{ seq: 5, motion: 1, x: 60, y: 127, parts: [{ image: 0, x: 0, y: 0 }] }] };
  const images = [{ width: 120, height: 146 }];
  assert.equal(wallHitFromPoint(90, 151, { drawList, images }), 0);
  assert.equal(wallHitFromPoint(90, 151), 0);
});
