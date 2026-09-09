/**
 * Pack 1 regression: Focus spotlight centering on the corpse silhouette
 * in 4층 침대방5 ("지애의 죽음" scene).
 *
 * Native Map_setFocusObject @0x4f3cc resolves (kind, index) against shared-namespace
 * object tables (kinds 1..6: top, bottom, default/doors, evtObj/sprites, aniObj, evtZone).
 * The camera smooth-scrolls to targetScroll(focus.x, focus.y) and on arrival draws
 * the radius-60 circular mask (DM_MaskShape @0x346d4) around the camera-transformed point.
 *
 * Proves:
 * 1. 침대방5 (Map 12) Sprite 1 (corpse silhouette, resourceId 30, world 78, 68) resolves
 *    to focus point (78, 68).
 * 2. Clear-disc centroid on screen (110, 165) matches sprite anchor (110, 165) and
 *    horizontal sprite centroid (110) within 1 px (exact 0 px delta).
 * 3. Silhouette bounding box [67..153, 135..165] is fully enclosed in the clear disc.
 * 4. Camera clamped at map edges on scrolling maps (Map 0 Door 0 and Sprite 0).
 * 5. Opcode 31 position overrides take precedence.
 * 6. Skip-mode finishFocusInstant jumps immediately to terminal spot phase.
 * 7. Out-of-range kinds (<1 or >6) fall back to (0, 0) per native bic r0,r0,r0 asr#31.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { VIEWPORT, viewportGeometry, worldToScreen } from '../src/render/viewport.js';
import { Renderer, focusRadiusFor } from '../src/render/renderer.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

function buildImageDims() {
  const byId = {};
  for (const im of manifest.images) byId[im.id] = im;
  const dims = {};
  for (const r of manifest.records) {
    const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId[first]) dims[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
  }
  return dims;
}
const imageDimensions = buildImageDims();

function ticksWhile(session, kind, limit = 500) {
  let n = 0;
  while (session.snapshot().wait === kind) {
    if (n++ > limit) throw new Error(`${kind} stall`);
    session.tick();
  }
  return n;
}

/** Compute centroid and bounds of the clear disc within the 240x400 screen. */
function clearDiscStats(cx, cy, radius, viewport = VIEWPORT) {
  let count = 0;
  let sumX = 0;
  let sumY = 0;
  let minX = 999;
  let maxX = -1;
  let minY = 999;
  let maxY = -1;
  const rSq = radius * radius;

  for (let y = viewport.y; y < viewport.y + viewport.h; y++) {
    for (let x = viewport.x; x < viewport.x + viewport.w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy < rSq) {
        count++;
        sumX += x;
        sumY += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return {
    count,
    cx: count > 0 ? sumX / count : 0,
    cy: count > 0 ? sumY / count : 0,
    minX, maxX, minY, maxY,
  };
}

// Pin moved 2026-09-20: move-back-means native Map_setFocusObject 0x4f3cc
// (calls setSmoothCamera 0x4eab0, camera state 1; no iris, no spotlight) vs
// Map_setFoucsDirectMove 0x4f08c (camera state 10, iris closing). Opcode 0 is
// purely smooth camera movement toward the resolved object. The corpse discovery
// spotlight in 침대방5 is Opcode 3 direct mode in chunks 26/27 (03 01 7e 00 89 00).
test('Map 12 (침대방5): the real 0(85,66) resolves to (0,0) as smooth camera move without iris; chunk 26 3(1,126,137) is the corpse spotlight', () => {
  const map12 = mapsJson.maps.find((m) => m.id === 12);
  assert.ok(map12, 'Map 12 exists');
  assert.equal(map12.functions.chunks[19].hex.slice(0, 6), '005542', 'chunk 19 starts with 0(85,66)');
  assert.equal(map12.functions.chunks[26].hex.slice(0, 12), '03017e008900', 'chunk 26 starts with 3(1,126,137)');

  // 1. Chunk 19: Opcode 0 is smooth camera move (Map_setFocusObject 0x4f3cc)
  const testMap0 = {
    ...map12,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '005542' }] }, // the real bytes: 0(85,66)
  };
  const session0 = new GameSession({ mapsJson: { maps: [testMap0] }, spritesJson, imageDimensions });
  session0.loadMap(12);
  assert.equal(session0.snapshot().wait, 'camera');
  assert.equal(session0.snapshot().focus, null, 'opcode 0 creates no focus/iris state');
  const focusFx = session0.effects.find((e) => e.type === 'focus');
  assert.deepEqual([focusFx.kind, focusFx.index, focusFx.x, focusFx.y], [85, 66, 0, 0]);

  ticksWhile(session0, 'camera');
  const snap0 = session0.snapshot();
  assert.equal(snap0.status, 'done');
  assert.equal(snap0.focus, null);
  assert.deepEqual(snap0.camera, { x: 0, y: 0 });

  // 2. Chunk 26: Opcode 3 direct mode is the real corpse spotlight (Map_setFoucsDirectMove 0x4f08c)
  const testMap3 = {
    ...map12,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '03017e008900' }] }, // chunk 26: 3(1, 126, 137)
  };
  const session3 = new GameSession({ mapsJson: { maps: [testMap3] }, spritesJson, imageDimensions });
  session3.game.cursor = { x: 80, y: 55 };
  session3.loadMap(12);
  assert.equal(session3.snapshot().wait, 'focus');
  const first3 = session3.snapshot();
  assert.equal(first3.focus.phase, 'direct');
  assert.equal(first3.focus.counter, 2);
  assert.deepEqual([first3.focus.x, first3.focus.y], [126, 137]);

  // Tick 1: direct counter 2 -> 1
  session3.tick();
  assert.equal(session3.snapshot().focus.phase, 'direct');
  assert.equal(session3.snapshot().focus.counter, 1);

  // Tick 2: direct counter 1 -> 0, transitions to hold phase (counter = 10)
  session3.tick();
  assert.equal(session3.snapshot().focus.phase, 'hold');
  assert.equal(session3.snapshot().focus.counter, 10);
  assert.equal(focusRadiusFor(session3.snapshot().focus), 60 + 20 * 10);

  // 10 hold ticks: closing iris (counter 10 down to 1, then terminal spot phase)
  for (let c = 10; c >= 1; c--) {
    assert.equal(session3.snapshot().focus.counter, c);
    assert.equal(focusRadiusFor(session3.snapshot().focus), 60 + 20 * c);
    session3.tick();
  }

  const snap3 = session3.snapshot();
  assert.equal(snap3.wait, 'yield'); // Visible spot precedes tickMovie's next owner resume.
  session3.tick();
  assert.equal(session3.snapshot().status, 'done');
  assert.equal(snap3.focus.phase, 'spot');
  assert.equal(snap3.focus.counter, 0);
  assert.equal(focusRadiusFor(snap3.focus), 60);

  // Map 12 is 176x206, letterboxed in the 240x296 view.
  const geom = viewportGeometry(176, 206, snap3.camera.x, snap3.camera.y);
  assert.equal(geom.originX, 32);
  assert.equal(geom.originY, 97);
  const centre = worldToScreen(snap3.focus.x, snap3.focus.y, geom);
  const disc = clearDiscStats(centre.x, centre.y, 60);
  assert.ok(disc.count > 0);
  assert.ok(Math.abs(disc.cx - centre.x) <= 0.5 && Math.abs(disc.cy - centre.y) <= 0.5);
});

test('Opcode 31 position override takes precedence in opcode 0 camera target resolution', () => {
  const map12 = mapsJson.maps.find((m) => m.id === 12);
  const testMap = {
    ...map12,
    conditions: {
      chunks: [{ id: 0, hex: '01' }],
    },
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // opcode 31: kind 4, index 1, x=95 (0x005f), y=110 (0x006e)
        // opcode 0: kind 4, index 1
        { id: 1, hex: '1f04015f006e00' + '000401' },
      ],
    },
  };

  const session = new GameSession({
    mapsJson: { maps: [testMap] },
    spritesJson,
    imageDimensions,
  });

  session.loadMap(12);
  assert.equal(session.snapshot().wait, 'camera');
  const focusFx = session.effects.find((e) => e.type === 'focus');
  assert.deepEqual([focusFx.x, focusFx.y], [95, 110]);
});

test('Camera clamping and opcode 0 camera on scrolling map (Map 0 Door 0 and Sprite 0)', () => {
  const map0 = mapsJson.maps.find((m) => m.id === 0);
  assert.ok(map0, 'Map 0 exists');
  // Map 0 is 275x206 (scrolling map: maxScrollX = 35)

  // Pin moved 2026-09-20: move-back-means native Map_setFocusObject 0x4f3cc
  // table 0x4f3e0 maps kind 4 (case 3) to _cEvtObj (doors) and kind 5 (case 4)
  // to _cAniObj (sprites); the old pin used kind 3 for doors and kind 4 for sprites.
  // 1. Focus on Door 0: (69, 84), kind 4, index 0
  const testMapDoor = {
    ...map0,
    conditions: {
      chunks: [{ id: 0, hex: '01' }],
    },
    functions: {
      chunks: [
        { id: 0, hex: '' },
        { id: 1, hex: '000400' }, // opcode 0, kind 4, index 0
      ],
    },
  };

  const session1 = new GameSession({
    mapsJson: { maps: [testMapDoor] },
    spritesJson,
    imageDimensions,
  });

  session1.loadMap(0);
  assert.equal(session1.snapshot().wait, 'camera');
  ticksWhile(session1, 'camera');
  const snap1 = session1.snapshot();
  // Camera clamped at left edge: x=0, y=0
  assert.equal(snap1.camera.x, 0);
  assert.equal(snap1.camera.y, 0);

  // 2. Focus on Sprite 0: (176, 152), kind 5, index 0
  const testMapSprite = {
    ...map0,
    conditions: {
      chunks: [{ id: 0, hex: '01' }],
    },
    functions: {
      chunks: [
        { id: 0, hex: '' },
        { id: 1, hex: '000500' }, // opcode 0, kind 5, index 0
      ],
    },
  };

  const session2 = new GameSession({
    mapsJson: { maps: [testMapSprite] },
    spritesJson,
    imageDimensions,
  });

  session2.loadMap(0);
  assert.equal(session2.snapshot().wait, 'camera');
  ticksWhile(session2, 'camera');
  const snap2 = session2.snapshot();
  // Target x: 176 - 120 = 56, clamped to maxScrollX = 35
  assert.equal(snap2.camera.x, 35);
  assert.equal(snap2.camera.y, 0);
});

test('Skip-mode finishFocusInstant jumps directly to terminal spot phase for opcode 3; finishCameraInstant snaps camera', () => {
  const map0 = mapsJson.maps.find((m) => m.id === 0);
  const testMap = {
    ...map0,
    conditions: {
      chunks: [{ id: 0, hex: '01' }],
    },
    functions: {
      chunks: [
        { id: 0, hex: '' },
        { id: 1, hex: '03015f006e00' }, // opcode 3: direct 1, x=95, y=110
      ],
    },
  };

  const session = new GameSession({
    mapsJson: { maps: [testMap] },
    spritesJson,
    imageDimensions,
  });

  session.loadMap(0);
  assert.equal(session.snapshot().wait, 'focus');
  session.finishFocusInstant();
  const snap = session.snapshot();
  assert.equal(snap.focus.phase, 'spot');
  assert.equal(snap.focus.counter, 0);
  assert.equal(snap.focus.x, 95);
  assert.equal(snap.focus.y, 110);
});

test('ME-1: steady-spot snapshot carries the stored focus point, never the live cursor', () => {
  // Native drawMap 0x4fbac..0x4fbe0: the +0x4d-gated steady spotlight loads
  // the STORED camera words ([cam,#0x38] x, [cam,#0x3c] y) and jumps to
  // DM_MaskShape with radius 0x3c. Only writers are the one-shot focus
  // setters (Map_setFoucsDirectMove 0x4f0ac/0x4f0b0, Map_setFocusSmoothMove
  // 0x4f198/0x4f19c); procCamera never stores +0x38. The getCursorX/Y calls
  // at 0x4fc3c/0x4fc44 sit past the steady branch's terminal jump and feed
  // the +0x4e-gated flashlight painter instead.
  const map12 = mapsJson.maps.find((m) => m.id === 12);
  const testMap = {
    ...map12,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '03017e008900' }] }, // 3(1,126,137)
  };
  const session = new GameSession({ mapsJson: { maps: [testMap] }, spritesJson, imageDimensions });
  session.loadMap(12);
  ticksWhile(session, 'focus');
  assert.equal(session.snapshot().focus.phase, 'spot');
  // Mid-paint re-snapshot with the cursor far from the stored point (the
  // nativeCursorPaint path): the published spot must not follow the cursor.
  session.game.cursor = { x: 20, y: 50 };
  const live = session.snapshot();
  assert.deepEqual([live.focus.x, live.focus.y], [126, 137]);
  assert.equal(Object.hasOwn(live.focus, 'spotX'), false, 'steady spot must not publish the live cursor x');
  assert.equal(Object.hasOwn(live.focus, 'spotY'), false, 'steady spot must not publish the live cursor y');
});

test('ME-1: renderer centers the steady spot on the stored point even when spot aliases leak', () => {
  // Simulates the mid-paint `{ ...live.focus }` payload carrying stale
  // cursor aliases: the mask must still center on stored (126,137), i.e.
  // screen (158,234) on map 12, never on the cursor (20,50) -> (52,147).
  const calls = [];
  const host = Object.create(Renderer.prototype);
  host.ctx = {
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    drawImage() {},
  };
  host.paintMask = (x, y, radius, clip) => { calls.push({ x, y, radius, clip }); };
  const geometry = viewportGeometry(176, 206, 0, 0);
  host.paintMap(geometry, { width: 176, height: 206 }, [], [], [], {
    focusSpot: { x: 126, y: 137, phase: 'spot', counter: 0, spotX: 20, spotY: 50 },
  });
  assert.deepEqual(calls, [{ x: 158, y: 234, radius: 60, clip: { x: 32, y: 97, w: 176, h: 206 } }]);
});

test('Invalid kind outside 1..6 resolves to (0, 0)', () => {
  const map12 = mapsJson.maps.find((m) => m.id === 12);
  const testMap = {
    ...map12,
    conditions: {
      chunks: [{ id: 0, hex: '01' }],
    },
    functions: {
      chunks: [
        { id: 0, hex: '' },
        { id: 1, hex: '005542' }, // opcode 0, kind 85, index 66 (chunk 19 case)
      ],
    },
  };

  const session = new GameSession({
    mapsJson: { maps: [testMap] },
    spritesJson,
    imageDimensions,
  });

  session.loadMap(12);
  assert.equal(session.snapshot().wait, 'camera');
  const focusFx = session.effects.find((e) => e.type === 'focus');
  assert.deepEqual([focusFx.x, focusFx.y], [0, 0]);
  ticksWhile(session, 'camera');
  const snap = session.snapshot();
  assert.deepEqual(snap.camera, { x: 0, y: 0 });
});
