// Approved ROP1-B314 (S13-01): mounted production path — the game itself
// must heat the cell whose drawn steam pixel was pressed, not the APK
// grid cell.
// Native: MiniGame_checkTouchPoint 0x53354..0x533e8 maps Dry[0]=row*2+col
// on a 60x48 grid while MiniGame_Render 0x553e4..0x5556c draws steam
// patches ascending 0..5 plus the dryer last. The port strikes the
// topmost drawn opaque steam/dryer cell via view.js
// viewSteamHitFromPoint -> steam.js steamHitFromPoint/steamTopmostDrawnAt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mountMiniGame } from '../src/minigames/view.js';
import { steamHitFromPoint } from '../src/minigames/steam.js';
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
    id: 1,
    nativeDryerInput: true,
    now: time.now,
    scheduler: time.scheduler,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.get(name); },
    },
  });
  await env.raster.settle();
  time.frame(0);
  const canvas = handle.currentCanvas();
  assert.ok(canvas, 'frame canvas exists');
  const emit = (target, type, x, y, pointerId = 7) => target.dispatchEvent({
    type, pointerId, bubbles: true, clientX: x, clientY: y,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.bubbles = false; },
  });
  return {
    ...handle,
    env,
    time,
    canvas,
    down(x, y, pointerId = 7) { emit(canvas, 'pointerdown', x, y, pointerId); },
    up(x, y, pointerId = 7) { emit(canvas, 'pointerup', x, y, pointerId); },
    tap(x, y) { emit(canvas, 'pointerdown', x, y, 7); emit(canvas, 'pointerup', x, y, 7); },
    close() { handle.destroy(); env.restore(); },
  };
}

function values(session) {
  const s = session.snapshot();
  return { popup: s.popup, selected: s.selected, heat: [...s.heat], holding: s.holding ? s.holding.index : null };
}

test('mounted: tap on cell 4 stage-2 fog selects and heats cell 4 (Approved ROP1-B314)', async () => {
  const h = await mounted();
  try {
    assert.equal(values(h.session).popup, 0);
    h.tap(10, 10);
    h.time.frame();
    assert.equal(values(h.session).popup, -1);

    // Stage cell 4: hold its grid center until its fog reaches stage 2.
    h.down(90, 247);
    let staged = 0;
    while (values(h.session).heat[4] < 1500 && staged < 80) {
      h.time.frame();
      staged += 1;
    }
    h.up(90, 247);
    h.time.frame();
    assert.ok(values(h.session).heat[4] >= 1500, `cell 4 must reach stage 2, heat=${values(h.session).heat[4]}`);
    assert.equal(values(h.session).selected, 4);

    // (90,218) is an opaque pixel of cell 4's stage-2 fog patch but its
    // 60x48 grid cell is 2. The APK heats cell 2; the port heats cell 4.
    const heatBefore = values(h.session).heat[4];
    const heat2Before = values(h.session).heat[2];
    h.down(90, 218);
    assert.equal(values(h.session).selected, 4, 'fog pixel must select cell 4, not grid cell 2');
    assert.equal(values(h.session).holding, 4, 'fog pixel must heat cell 4');
    for (let i = 0; i < 20; i += 1) h.time.frame();
    h.up(90, 218);
    h.time.frame();
    const after = values(h.session);
    assert.ok(after.heat[4] > heatBefore, `cell 4 must heat further: ${heatBefore} -> ${after.heat[4]}`);
    assert.equal(after.heat[2], heat2Before, 'cell 2 must not heat');
  } finally {
    h.close();
  }
});

test('mounted: tap on an undrawn pixel keeps the grid (Approved ROP1-B314)', async () => {
  const h = await mounted();
  try {
    h.tap(10, 10);
    h.time.frame();
    assert.equal(values(h.session).popup, -1);
    // (60,127) is the picture corner: no steam/dryer pixel drawn there,
    // so the fixed grid cell 0 is selected unchanged.
    h.tap(60, 127);
    h.time.frame();
    assert.equal(values(h.session).selected, 0);
    assert.equal(values(h.session).heat[2], 0);
  } finally {
    h.close();
  }
});

// Approved ROP1-B314 (S13-01), painted-frame follow-up: the APK runs
// MainFrame_setTouchPointTime 0x4e198..0x4e208 (MiniGame_checkTouchPoint
// immediately on press) while MiniGame_Render 0x5539c..0x5556c only
// repaints on the next frame. The hit test must use the frame on screen
// (steam.lastDraw), not a list rebuilt from the live session and the
// post-paint visual. Case A: (150,199) moves the dryer to cell 3, then
// before the next Render (152,223) is pressed where only the mirror
// (dryer still at cell 0) is on screen, so the APK grid cell 5 wins.
test('mounted: press before the next repaint uses the painted frame (Approved ROP1-B314)', async () => {
  const h = await mounted();
  try {
    h.tap(10, 10);
    h.time.frame();
    assert.equal(values(h.session).popup, -1);
    assert.equal(values(h.session).selected, 0);
    h.down(150, 199);
    assert.equal(values(h.session).selected, 3, 'grid cell 3 at (150,199)');
    h.up(150, 199);
    assert.equal(values(h.session).holding, null);
    // No frame between the release and this press: the screen still shows
    // the dryer at cell 0, and nothing is drawn at (152,223) (mirror
    // 155,154,140). The APK grid gives cell 5.
    h.down(152, 223);
    assert.equal(values(h.session).selected, 5, 'undrawn pixel before repaint must keep grid cell 5');
    assert.equal(values(h.session).holding, 5, 'undrawn pixel must heat grid cell 5');
    h.up(152, 223);
    h.time.frame();
  } finally {
    h.close();
  }
});

// Approved ROP1-B314 (S13-01), painted-frame follow-up: paintSteam
// advances the held dryer frame after drawing (toolFrame+1 every 4th
// render; held f0 part y=-13, f1..f4 y=-11), so (89,182) is drawn only
// by frames f1..f4 (grid cell 2, dryer cell 0). The hit test must follow
// the displayed frame: render 4 shows f0 (no dryer there, grid wins),
// render 20 shows f4 (dryer drawn there, dryer cell wins).
test('mounted: held dryer frame decides pixel ownership (Approved ROP1-B314)', async () => {
  for (const [renders, want, label] of [[4, 2, 'f0 undrawn'], [20, 0, 'f4 drawn']]) {
    const h = await mounted();
    try {
      h.tap(10, 10);
      h.time.frame();
      h.down(90, 151, 7);
      assert.equal(values(h.session).selected, 0, 'pointer 7 holds cell 0');
      assert.equal(values(h.session).holding, 0);
      for (let i = 0; i < renders; i += 1) h.time.frame();
      assert.equal(values(h.session).holding, 0, 'pointer 7 still holds cell 0');
      h.down(89, 182, 9);
      assert.equal(values(h.session).selected, want, `after ${renders} renders (${label}) selected must be ${want}`);
      assert.equal(values(h.session).holding, want, `after ${renders} renders (${label}) holding must be ${want}`);
      h.up(89, 182, 9);
      h.up(90, 151, 7);
    } finally {
      h.close();
    }
  }
});

test('steam: an alpha-less image is skipped, never treated as an opaque rectangle', () => {
  // One fake steam covering the whole picture; without alpha data the
  // tap must fall back to the grid instead of striking it.
  const dl = {
    steams: [{ region: 4, stage: 2, seq: 2, parts: [{ image: 0, x: 0, y: 0 }], x: 60, y: 127, alpha: 180 }],
    tool: { parts: [], x: 0, y: 0 },
  };
  const fakePixels = [[], [], [], [], [{ w: 120, h: 146 }], [], []];
  assert.equal(steamHitFromPoint(90, 218, { drawList: dl, steamPixels: fakePixels }), 2);
  assert.equal(steamHitFromPoint(90, 218), 2);
});
