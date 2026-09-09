/** RoP3 room paint BUILD fidelity — pixel-hash proof that pack-3 rooms paint
 *  their sprites/overlays at the native boxes with the native blend.
 *
 *  The audit (tests/rop3-room-paint-faithful.test.js) pinned the pack-2-wide
 *  defects; this suite proves the built fix, using the pack-2 room-paint
 *  template (tests/rop2-render-room-paint.test.js) and the shared pixel oracle.
 *
 *  Two painters over the SAME post-fix plan:
 *  - legacy: the pre-fix pack-3 semantics — every part plain-blitted at the
 *    native box (the title/boot path before this job; no effect rasterizer, no
 *    mirror transform, wide alpha ignored);
 *  - native: narrow mirrors via the DM_DrawImageMirror transform (mode 4 = V,
 *    else H), wide parts via the shared exact 565 rasterizer (paintWidePartOp)
 *    at the native left/top/boxW/boxH.
 *  A narrow-only room is byte-identical under both; wide rooms differ; every
 *  wide part lands inside its native footprint with an independently
 *  recomputed blend value. Plan order / motion wiring is pinned at plan level.
 *
 *  The final test boots the REAL renderRoom on the software canvas and asserts
 *  the DRAWN counts it publishes (the headless phone-case contract).
 *
 *  No image is ever viewed; only hashes, counts and declared dimensions.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseSpriteRecord3, getMaxFrame3 } from '../src/render/rop3/sprite.js';
import {
  planRoomSprites3, rop3RoomDp, rop3RoomViewRect,
} from '../src/render/rop3/room.js';
import { paintWidePartOp } from '../src/render/rop2/effects.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import {
  LCD_W, LCD_H, decodeStaged, makeSoftwareCanvas, fillUniform, pixelAt, changedBox,
} from './rop2-pixel-oracle.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CENSUS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-room-paint-faithful', 'census.json'), 'utf8'));

function loadPack3() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/manifest.json'), 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/sprites.json'), 'utf8'));
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/maps.json'), 'utf8'));
  const images = new Map(manifest.images.map((img) => [img.id, img]));
  const records = new Map(manifest.records.map((record) => [record.name, record]));
  const payloads = new Map((spritesJson.sprites || []).map((entry) => [entry.name, entry.payloadHex]));
  return { images, records, payloads, maps: mapsJson.maps, spritesJson, manifest };
}

function makeRoomDeps(pack) {
  const decoded = new Map();
  return {
    parseDefinition: (name) => {
      const hex = pack.payloads.get(name);
      return hex ? Uint8Array.from(Buffer.from(hex, 'hex')) : null;
    },
    containerChildren: (name) => {
      const rec = pack.records.get(name);
      return (rec?.imageIds || []).map((id) => {
        const img = pack.images.get(id);
        return { width: img.width, height: img.height, src: img.src, id };
      });
    },
    resolveChild: (container, child) => {
      const key = `${container}:${child}`;
      if (!decoded.has(key)) {
        const rec = pack.records.get(container);
        const img = pack.images.get(rec.imageIds[child]);
        decoded.set(key, decodeStaged(img.src));
      }
      return decoded.get(key);
    },
  };
}

const sha256 = (px) => crypto.createHash('sha256').update(px).digest('hex');

function plansFor(pack, roomId, extra = {}) {
  const room = pack.maps.find((r) => r.id === roomId);
  const deps = makeRoomDeps(pack);
  const plans = planRoomSprites3(room, {
    parseDefinition: deps.parseDefinition,
    containerChildren: deps.containerChildren,
    motionStates: new Map(),
    advance: false,
    ox: 0,
    oy: 0,
    ...extra,
  });
  return { room, plans, resolveChild: deps.resolveChild };
}

/** Pre-fix pack-3 paint: plain blit at the native box, no blend/mirror. */
function paintRoomLegacy(ctx, plans, resolveChild) {
  for (const plan of plans) {
    for (const part of plan.parts) {
      const left = Number.isInteger(part.left) ? part.left : part.x;
      const top = Number.isInteger(part.top) ? part.top : part.y;
      ctx.drawImage(resolveChild(plan.container, part.child), Math.round(left), Math.round(top));
    }
  }
}

/** Native paint (what boot.js renderRoom implements). */
function paintRoomNative(ctx, plans, resolveChild) {
  for (const plan of plans) {
    for (const part of plan.parts) {
      if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) continue;
      const image = resolveChild(plan.container, part.child);
      if (part.op === 'drawEffect') {
        paintWidePartOp(ctx, part, image);
      } else if (part.op === 'drawImageMirror') {
        ctx.save();
        if (part.mode === 4) {
          ctx.translate(part.left, part.top + image.height);
          ctx.scale(1, -1);
        } else {
          ctx.translate(part.left + image.width, part.top);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(image, 0, 0);
        ctx.restore();
      } else {
        ctx.drawImage(image, part.left, part.top);
      }
    }
  }
}

const upscale5 = (v) => (v << 3) | (v >> 2);
const upscale6 = (v) => (v << 2) | (v >> 4);

/** Independent per-pixel recompute of one native wide part, angle 0, no
 *  mirror, blend 7 (ADD: min(s+d,31)) — the closed form of DM_SetBlendingTable565
 *  slot 7. Duplicated rules, never the rasterizer under test. */
function recomputeAddWidePixel(src, box, dx, dy, backdrop) {
  const sw = src.width;
  const sh = src.height;
  const stepU = Math.trunc((sw * 1024) / box.w) + 1;
  const stepV = Math.trunc((sh * 1024) / box.h) + 1;
  const u = (dx * stepU) >> 10;
  const v = (dy * stepV) >> 10;
  if (u < 0 || u >= sw || v < 0 || v >= sh) return { skip: true };
  const si = (v * sw + u) * 4;
  if (src.px[si + 3] === 0) return { skip: true };
  const sr = src.px[si];
  const sg = src.px[si + 1];
  const sb = src.px[si + 2];
  if ((((sr >> 3) << 11) | ((sg >> 2) << 5) | (sb >> 3)) === 0) return { skip: true };
  const sR = sr >> 3;
  const sB = sb >> 3;
  const sG5 = (sg >> 2) >> 1;
  const tR = Math.min(sR + (backdrop[0] >> 3), 31);
  const tB = Math.min(sB + (backdrop[2] >> 3), 31);
  const tG = Math.min(sG5 + ((backdrop[1] >> 2) >> 1), 31);
  const word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
  return { rgba: [upscale5((word >> 11) & 0x1f), upscale6((word >> 5) & 0x3f), upscale5(word & 0x1f), 255] };
}

test('rop3 room paint: every narrow-only room is byte-identical under the legacy and native painters', () => {
  const pack = loadPack3();
  let covered = 0;
  const checkedRooms = [];
  for (const room of pack.maps) {
    const { plans, resolveChild } = plansFor(pack, room.id);
    const parts = plans.flatMap((p) => p.parts);
    // narrow-only precondition: no drawEffect and no narrow mirror.
    if (parts.some((part) => part.op !== 'drawImage')) continue;
    if (parts.length === 0) continue; // empty cell 0: nothing to prove
    covered += 1;
    checkedRooms.push(room.id);
    const legacy = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(legacy.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    paintRoomLegacy(legacy.ctx, plans, resolveChild);
    const native = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(native.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    paintRoomNative(native.ctx, plans, resolveChild);
    assert.equal(sha256(native.px), sha256(legacy.px), `room ${room.id} is pixel-identical`);
  }
  assert.ok(covered >= 5, `covered ${covered} non-empty narrow-only rooms (${checkedRooms.join(',')})`);
});

test("rop3 room paint: room 0 sao/SPR_AO_00 (blend 7 add) lands at its native centred box with independently recomputed math", () => {
  const pack = loadPack3();
  const { plans, resolveChild } = plansFor(pack, 0);
  const legacy = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(legacy.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  paintRoomLegacy(legacy.ctx, plans, resolveChild);
  const native = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(native.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  paintRoomNative(native.ctx, plans, resolveChild);
  assert.notEqual(sha256(native.px), sha256(legacy.px), 'room 0 paint changes with the wide fix');

  const overlay = plans.find((p) => p.definition === 'sao/SPR_AO_00');
  assert.ok(overlay, 'room 0 plans the AO_00 overlay');
  const part = overlay.parts.find((p) => p.op === 'drawEffect');
  assert.ok(part, 'AO_00 is a wide drawEffect part');
  assert.equal(part.scale, 7, 'blend slot 7 (ADD)');
  assert.equal(part.angle, 0);
  assert.equal(part.transposed, false);
  assert.equal(part.mode, 0x10, 'plain (no mirror)');
  assert.equal(part.left, part.x - (part.boxW >> 1), 'FIXED: 100/100 non-grey wide part is CENTRED at partX - w>>1');
  assert.equal(part.top, part.y - (part.boxH >> 1), 'FIXED: CENTRED at partY - h>>1');

  const box = { left: part.left, top: part.top, w: part.boxW, h: part.boxH };
  assert.ok(Number.isInteger(box.left) && Number.isInteger(box.top)
    && Number.isInteger(box.w) && Number.isInteger(box.h), 'native box resolved');
  assert.equal(box.w, 165, 'iao/MGR_AO_00 child 0 is 165x80');
  assert.equal(box.h, 80);
  assert.ok(box.left === 113 && box.top === 105, `native AO_00 box at (113,105) got (${box.left},${box.top})`);

  const source = resolveChild(overlay.container, part.child);
  const solo = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(solo.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before = Uint8ClampedArray.from(solo.px);
  paintWidePartOp(solo.ctx, part, source);
  const changed = changedBox(before, solo.px, LCD_W, LCD_H);
  assert.ok(changed !== null, 'AO_00 paint changes pixels');
  assert.ok(changed[0] >= box.left && changed[1] >= box.top
    && changed[0] + changed[2] <= LCD_W && changed[1] + changed[3] <= LCD_H,
  'AO_00 paints inside its native footprint (clipped by the canvas right edge)');

  const backdrop = [96, 96, 96, 255];
  let recomputed = 0;
  for (let dy = 0; dy < box.h; dy += 1) {
    for (let dx = 0; dx < box.w; dx += 1) {
      const x = box.left + dx;
      const y = box.top + dy;
      if (x < 0 || y < 0 || x >= LCD_W || y >= LCD_H) continue;
      const want = recomputeAddWidePixel(source, box, dx, dy, backdrop);
      const got = pixelAt(solo.px, LCD_W, x, y);
      if (want.skip) {
        assert.deepEqual(got, backdrop, `AO_00 key sample keeps backdrop (${dx},${dy})`);
      } else {
        assert.deepEqual(got, want.rgba, `AO_00 add-blend mismatch (${dx},${dy})`);
      }
      recomputed += 1;
    }
  }
  assert.ok(recomputed > 1000, `AO_00 recomputed pixels cover the clipped box (${recomputed})`);
});

test('rop3 room paint: a mirrored def flips (room 17 sno/SPR_NO_111 mode 8)', () => {
  const pack = loadPack3();
  assert.ok(CENSUS.rooms.withMirror.includes(17), 'room 17 is in the census mirror set');
  const { plans, resolveChild } = plansFor(pack, 17);
  let hit = null;
  for (const plan of plans) {
    for (const part of plan.parts) {
      if (part.op === 'drawImageMirror') { hit = { plan, part }; break; }
    }
    if (hit) break;
  }
  assert.ok(hit, 'room 17 plans a narrow mirror part');
  assert.ok(hit.part.mode === 8 || hit.part.mode === 4, `mirror mode is H(8) or V(4) got ${hit.part.mode}`);
  assert.equal(hit.plan.definition, 'sno/SPR_NO_111', 'the mirror comes from NO_111');
  const image = resolveChild(hit.plan.container, hit.part.child);

  const plain = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(plain.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  plain.ctx.drawImage(image, hit.part.left, hit.part.top);
  const mirrored = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(mirrored.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  paintRoomNative(mirrored.ctx, [{ ...hit.plan, parts: [hit.part] }], resolveChild);

  const w = image.width;
  const h = image.height;
  const left = hit.part.left;
  const top = hit.part.top;
  let flipped = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const sx = hit.part.mode === 4 ? x : w - 1 - x; // V mirror keeps x, H flips x
      const sy = hit.part.mode === 4 ? h - 1 - y : y; // V flips y, H keeps y
      const px = left + sx;
      const py = top + sy;
      const gx = left + x;
      const gy = top + y;
      if (px < 0 || py < 0 || px >= LCD_W || py >= LCD_H) continue;
      if (gx < 0 || gy < 0 || gx >= LCD_W || gy >= LCD_H) continue;
      const want = pixelAt(plain.px, LCD_W, px, py);
      const got = pixelAt(mirrored.px, LCD_W, gx, gy);
      if (want[3] === 0 && got[3] === 0) continue;
      assert.deepEqual(got, want, `NO_111 mirror mismatch at (${x},${y})`);
      flipped += 1;
    }
  }
  assert.ok(flipped > 0, `mirror flipped ${flipped} pixels`);
});

test('rop3 room paint: overlays paint after sprites; overlays gate half-rate, sprites advance every frame', () => {
  const pack = loadPack3();
  // Room 0 z-order: sprites (def list) before overlays (top list), each Y-sorted.
  const { room: r0, plans } = plansFor(pack, 0);
  const kinds = plans.map((p) => (p.key.startsWith('sp:') ? 'sp' : 'ov'));
  assert.deepEqual(kinds, ['sp', 'sp', 'sp', 'sp', 'ov'], 'all sprites before the overlay');
  const s16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
  const yOf = plans.filter((p) => p.key.startsWith('sp:'))
    .map((p) => s16(r0.sprites[Number(p.key.split(':')[1])].y));
  assert.ok(yOf.every((v, i) => i === 0 || yOf[i - 1] <= v), `sprites Y-ascending (${yOf.join(',')})`);

  // Half-rate gate: room 0 overlay AO_00 (multi-cell), room 3 sprite NO_210.
  assert.ok(getMaxFrame3(parseSpriteRecord3(
    Uint8Array.from(Buffer.from(pack.payloads.get('sao/SPR_AO_00'), 'hex')), 'sao/SPR_AO_00'), 0, 0) > 0,
  'AO_00 is multi-cell');
  const overlayStates = new Map();
  const oCells = [];
  for (const frameCount of [0, 1, 2, 3]) {
    const plansF = plansFor(pack, 0, { advance: true, frameCount, motionStates: overlayStates }).plans;
    oCells.push(plansF.find((p) => p.definition === 'sao/SPR_AO_00')?.drawnCell);
  }
  assert.deepEqual(oCells, [0, 1, 1, 2], 'overlay half-rate gate (holds on odd frames)');
  const spriteStates = new Map();
  const sCells = [];
  for (const frameCount of [0, 1, 2, 3]) {
    const plansF = plansFor(pack, 3, { advance: true, frameCount, motionStates: spriteStates }).plans;
    sCells.push(plansF.find((p) => p.definition === 'sno/SPR_NO_210')?.drawnCell);
  }
  assert.notEqual(sCells[1], sCells[0], 'sprite advances on frame 1 too (kind 3, no gate)');
  assert.notEqual(sCells[2], sCells[1], 'sprite advances on frame 2');
  for (const st of [...overlayStates.values(), ...spriteStates.values()]) {
    assert.equal(st.hold, 1, 'loader seeds hold=1 (endless loop)');
  }
});

test('rop3 room paint: a hold=1 loader loops (never freezes) across a full cycle', () => {
  const pack = loadPack3();
  const rec = parseSpriteRecord3(
    Uint8Array.from(Buffer.from(pack.payloads.get('sno/SPR_NO_210'), 'hex')), 'sno/SPR_NO_210');
  const maxFrame = getMaxFrame3(rec, 0, 0);
  assert.ok(maxFrame > 0, `NO_210 is multi-cell (maxFrame ${maxFrame})`);
  const states = new Map();
  const cells = [];
  for (let f = 0; f < maxFrame + 3; f += 1) {
    const plans = plansFor(pack, 3, { advance: true, frameCount: f, motionStates: states }).plans;
    cells.push(plans.find((p) => p.definition === 'sno/SPR_NO_210')?.drawnCell);
  }
  assert.equal(cells[maxFrame], maxFrame, 'walks to maxFrame (hold=1 never detects the end)');
  assert.equal(cells[maxFrame + 1], 0, 'overrun clamps to 0 in the next draw (SP_drawSprite)');
  assert.equal(cells[maxFrame + 2], 1, `...and keeps looping (${cells.slice(maxFrame).join(',')})`);
  assert.ok([...states.values()].every((st) => st.hold === 1),
    'hold never flips to 0xFF: the loader loops, it does not freeze');
});

test('rop3 room paint: anchors follow the live _lcdG at 240x400 and 320x480 (never a baked device value)', () => {
  assert.deepEqual(rop3RoomDp(240, 400), { x: 0, y: 45, w: 240, h: 280 });
  assert.deepEqual(rop3RoomDp(320, 480), { x: 0, y: 85, w: 320, h: 280 });
  const v240 = rop3RoomViewRect(280, 280, 240, 400);
  const v320 = rop3RoomViewRect(280, 280, 320, 480);
  const o240 = { ox: v240.showX - v240.camX, oy: v240.showY - v240.camY };
  const o320 = { ox: v320.showX - v320.camX, oy: v320.showY - v320.camY };
  assert.deepEqual(o240, { ox: -20, oy: 45 }, '240-wide: map 280 > dp 240 -> showX 0, camX 20; showY 45');
  assert.deepEqual(o320, { ox: 20, oy: 85 }, '320-wide: dp 320 >= map 280 -> centred showX 20; DPY 85');

  const pack = loadPack3();
  const p240 = plansFor(pack, 0, { ox: o240.ox, oy: o240.oy }).plans
    .find((p) => p.definition === 'sno/SPR_NO_01').parts[0];
  const p320 = plansFor(pack, 0, { ox: o320.ox, oy: o320.oy }).plans
    .find((p) => p.definition === 'sno/SPR_NO_01').parts[0];
  assert.equal(p320.x - p240.x, 40, 'sprite anchors shift by the live lcd dx (20 - (-20))');
  assert.equal(p320.y - p240.y, 40, 'sprite anchors shift by the live lcd dy (85 - 45)');
});

test('rop3 room paint: a blank canvas stays 0 (empty plan paints nothing)', () => {
  const blank = makeSoftwareCanvas(LCD_W, LCD_H);
  const before = Uint8ClampedArray.from(blank.px);
  paintRoomNative(blank.ctx, [], () => { throw new Error('no child should be resolved'); });
  assert.equal(changedBox(before, blank.px, LCD_W, LCD_H), null, 'empty plan paints zero pixels');
  let nonzero = 0;
  for (let i = 0; i < blank.px.length; i += 1) if (blank.px[i] !== 0) nonzero += 1;
  assert.equal(nonzero, 0, 'blank canvas is all zero');
});

test('rop3 room paint: the real boot renderRoom paints room 0 and publishes non-zero DRAWN counts', async () => {
  const pack = loadPack3();
  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const blankHash = sha256(canvas.px);
  // The boot clear() uses '#000'; the shared oracle only parses #rrggbb/rgb().
  // Shim the colour once (test-local; the real canvas accepts both).
  const fillRect = canvas.ctx.fillRect.bind(canvas.ctx);
  canvas.ctx.fillRect = (x, y, w, h) => {
    if (canvas.ctx.fillStyle === '#000') canvas.ctx.fillStyle = '#000000';
    return fillRect(x, y, w, h);
  };
  const base = path.join(ROOT, 'public', 'assets3');
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(path.join(base, name), 'utf8'));
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) {
      const decoded = decodeStaged(src);
      return { ...decoded, __id: src };
    },
  };
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {},
  });
  const first = await boot.paintFirstRoom();
  assert.equal(first.roomId, 0);
  assert.equal(first.sprites, 4, 'raw placement count unchanged');
  assert.ok(first.spritesDrawn > 0, `DRAWN sprite count published (${first.spritesDrawn})`);
  assert.ok(first.partsDrawn > 0, `DRAWN part count published (${first.partsDrawn})`);
  assert.notEqual(sha256(canvas.px), blankHash, 'boot paint changed the canvas');
  // A second paint is deterministic for a static (non-animated) repaint.
  const hash1 = sha256(canvas.px);
  await boot.renderRoom();
  assert.equal(sha256(canvas.px), hash1, 'static repaint is deterministic');
  // Animated repaint advances the parity counter without throwing.
  const animated = await boot.renderRoom({ animate: true });
  assert.equal(animated.frameCount, 1, 'animate advanced one MainFrame tick');
  assert.ok(animated.spritesDrawn > 0, 'animated repaint still draws sprites');
});