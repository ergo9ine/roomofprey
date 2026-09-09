/** RoP2 room paint fidelity: pixel-hash proof that room wide parts land at the
 * native box with the native blend (room-paint sweep).
 *
 * Same NEW plans (order/hold/kinds fixed) under two painters:
 * - legacy: the pre-fix boot loop replicated inline (centred + unscaled +
 *   unmirrored + staged-alpha-only drawImage for every part);
 * - native: narrow parts via mirrored drawImage (mode 8/4), wide parts via
 *   the shared exact 565 rasterizer (paintWidePartOp) at the native box.
 * A narrow-only room is byte-identical under both; wide rooms differ, and
 * every wide part is proven to land inside its native footprint with an
 * independently recomputed blend value. Plan order / motion wiring is pinned
 * at the plan level (no pixels needed).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { parseSpriteRecord, getMaxFrame } from '../src/render/rop2/sprite.js';
import { planRoomSprites } from '../src/render/rop2/room.js';
import { paintWidePartOp, effectBlendTableValue } from '../src/render/rop2/effects.js';
import {
  LCD_W, LCD_H, decodeStaged, makeSoftwareCanvas, fillUniform, pixelAt, changedBox,
} from './rop2-pixel-oracle.mjs';

function loadPack2() {
  const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync('public/assets2/sprites.json', 'utf8'));
  const mapsJson = JSON.parse(fs.readFileSync('public/assets2/maps.json', 'utf8'));
  const images = new Map(manifest.images.map((img) => [img.id, img]));
  const records = new Map(manifest.records.map((record) => [record.name, record]));
  const payloads = new Map((spritesJson.sprites || []).map((entry) => [entry.name, entry.payloadHex]));
  return { images, records, payloads, maps: mapsJson.maps };
}

function makeRoomDeps(pack) {
  const decoded = new Map();
  return {
    rawBytes: (name) => {
      const hex = pack.payloads.get(name);
      return hex ? Uint8Array.from(Buffer.from(hex, 'hex')) : null;
    },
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
  const plans = planRoomSprites(room, {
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

/** Pre-fix boot loop replicated inline (boot.js renderRoom before the DIFF). */
function paintRoomLegacy(ctx, plans, resolveChild) {
  for (const plan of plans) {
    for (const part of plan.parts) {
      const left = Number.isFinite(part.left) ? part.left : part.x;
      const top = Number.isFinite(part.top) ? part.top : part.y;
      ctx.drawImage(resolveChild(plan.container, part.child), Math.round(left), Math.round(top));
    }
  }
}

/** Native room painter (what the boot DIFF implements). */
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

/** Independent per-pixel recompute of one native wide part (duplicated rules). */
function recomputeWidePixel(src, part, box, dx, dy, backdrop) {
  const sw = src.width;
  const sh = src.height;
  const transpose = part.angle === 90 || part.angle === 270;
  const du = transpose ? box.h : box.w;
  const dv = transpose ? box.w : box.h;
  const stepU = Math.trunc((sw * 1024) / du) + 1;
  const stepV = Math.trunc((sh * 1024) / dv) + 1;
  const iu = transpose ? dy : dx;
  const iv = transpose ? dx : dy;
  let u = (iu * stepU) >> 10;
  let v = (iv * stepV) >> 10;
  const fold = part.angle === 180 || part.angle === 270;
  let mu = part.mode !== 0x10 && part.mode !== 4;
  let mv = part.mode !== 0x10 && part.mode !== 8;
  if (transpose) {
    // Inverted arms: sb mirror iff flip in {0x10,8}, ip mirror iff {8,0x0c}.
    mu = part.mode === 8 || part.mode === 0x0c;
    mv = part.mode === 0x10 || part.mode === 8;
    if (part.angle === 270) {
      const t = mu;
      mu = !mv;
      mv = !t;
    }
  } else if (fold) {
    mu = !mu;
    mv = !mv;
  }
  if (mu) u = sw - 1 - u;
  if (mv) v = sh - 1 - v;
  const si = (v * sw + u) * 4;
  if (src.px[si + 3] === 0) return { skip: true };
  const sr = src.px[si];
  const sg = src.px[si + 1];
  const sb = src.px[si + 2];
  if ((((sr >> 3) << 11) | ((sg >> 2) << 5) | (sb >> 3)) === 0) return { skip: true };
  if (part.scale === 16) {
    const sum = 3 * ((sr >> 3) << 3) + 16 * (sg >> 2) + ((sb >> 3) << 3);
    const gray8 = sum >> 3;
    if (gray8 & 0x300) return { rgba: [255, 255, 255, 255] };
    return {
      rgba: [upscale5(gray8 >> 3), upscale6(gray8 >> 2), upscale5(sum >> 6), 255],
    };
  }
  const a5 = part.alpha255 >> 3;
  const a5inv = 31 - a5;
  const a6 = (part.alpha255 & 0xf8) >> 2;
  const a6inv = 62 - a6;
  const tR = effectBlendTableValue(part.scale, sr >> 3, backdrop[0] >> 3);
  const tB = effectBlendTableValue(part.scale, sb >> 3, backdrop[2] >> 3);
  const tG = effectBlendTableValue(part.scale, (sg >> 2) >> 1, (backdrop[1] >> 2) >> 1);
  let word;
  if (a5 === 31) {
    word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
  } else {
    const oR = (tR * a5 + (backdrop[0] >> 3) * a5inv) >> 5;
    const oB = (tB * a5 + (backdrop[2] >> 3) * a5inv) >> 5;
    const dG5 = (backdrop[1] >> 2) >> 1;
    const oG6 = (((tG << 1) * a6 + ((dG5 << 1) * a6inv)) >> 6) << 5;
    word = ((oR << 11) | (oG6 & 0x7e0) | (oB & 0x1f)) & 0xffff;
  }
  return { rgba: [upscale5((word >> 11) & 0x1f), upscale6((word >> 5) & 0x3f), upscale5(word & 0x1f), 255] };
}

test('rop2 room paint: every narrow-only room is byte-identical before/after', () => {
  const pack = loadPack2();
  // Rooms with no drawEffect part across cell 0 + 8 advanced frames (pack scan;
  // 24/28 excluded: they carry narrow H-mirror parts, which the fix changes).
  const narrowOnly = [15, 17, 20, 23, 25, 26, 27, 29, 30, 31, 32, 36, 40, 41, 42, 43, 44, 45, 46];
  let covered = 0;
  for (const roomId of narrowOnly) {
    const { plans, resolveChild } = plansFor(pack, roomId);
    assert.ok(plans.every((p) => p.parts.every((part) => part.op !== 'drawEffect')),
      `room ${roomId} is narrow-only (precondition)`);
    assert.ok(plans.every((p) => p.parts.every((part) => part.op !== 'drawImageMirror')),
      `room ${roomId} has no mirror parts (precondition)`);
    if (plans.every((p) => p.parts.length === 0)) continue; // empty cell 0: nothing to prove
    covered += 1;
    const legacy = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(legacy.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    paintRoomLegacy(legacy.ctx, plans, resolveChild);
    const native = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(native.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    paintRoomNative(native.ctx, plans, resolveChild);
    assert.equal(sha256(native.px), sha256(legacy.px), `room ${roomId} is pixel-identical`);
  }
  assert.ok(covered >= 5, `covered ${covered} non-empty narrow-only rooms`);
});

for (const roomId of [2, 9, 18, 35]) {
  test(`rop2 room paint: room ${roomId} wide parts land at the native box with the native blend`, () => {
    const pack = loadPack2();
    const { plans, resolveChild } = plansFor(pack, roomId);
    const widePlans = plans.filter((p) => p.parts.some((part) => part.op === 'drawEffect'));
    assert.ok(widePlans.length > 0, `room ${roomId} has wide parts (precondition)`);
    const legacy = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(legacy.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    paintRoomLegacy(legacy.ctx, plans, resolveChild);
    const native = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(native.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    paintRoomNative(native.ctx, plans, resolveChild);
    assert.notEqual(sha256(native.px), sha256(legacy.px), `room ${roomId} paint changes (wide fix lands)`);
    // Every wide part: solo-painted changes stay inside its native footprint,
    // and the full in-box content independently recomputes.
    const backdrop = [96, 96, 96, 255];
    let recomputed = 0;
    for (const plan of widePlans) {
      for (const part of plan.parts) {
        if (part.op !== 'drawEffect') continue;
        const box = { left: part.left, top: part.top, w: part.boxW, h: part.boxH };
        assert.ok(Number.isInteger(box.left) && Number.isInteger(box.top)
          && Number.isInteger(box.w) && Number.isInteger(box.h), 'native box resolved');
        const solo = makeSoftwareCanvas(LCD_W, LCD_H);
        fillUniform(solo.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
        const soloBefore = Uint8ClampedArray.from(solo.px);
        paintWidePartOp(solo.ctx, part, resolveChild(plan.container, part.child));
        const changed = changedBox(soloBefore, solo.px, LCD_W, LCD_H);
        if (changed === null) continue; // fully clipped or fully key: nothing to prove
        assert.ok(changed[0] >= box.left && changed[1] >= box.top
          && changed[0] + changed[2] <= box.left + box.w
          && changed[1] + changed[3] <= box.top + box.h,
        `room ${roomId}: wide part paints inside its native box`);
        const src = resolveChild(plan.container, part.child);
        for (let dy = 0; dy < box.h; dy += 1) {
          for (let dx = 0; dx < box.w; dx += 1) {
            const x = box.left + dx;
            const y = box.top + dy;
            if (x < 0 || y < 0 || x >= LCD_W || y >= LCD_H) continue;
            const want = recomputeWidePixel(src, part, box, dx, dy, backdrop);
            const got = pixelAt(solo.px, LCD_W, x, y);
            if (want.skip) {
              assert.deepEqual(got, backdrop, `room ${roomId}: key sample keeps backdrop (${dx},${dy})`);
            } else {
              assert.deepEqual(got, want.rgba, `room ${roomId}: blend mismatch (${dx},${dy})`);
            }
            recomputed += 1;
          }
        }
      }
    }
    assert.ok(recomputed > 0, `room ${roomId}: recomputed pixels cover the boxes`);
  });
}

test('rop2 room paint: narrow H-mirror + wide flips planned (rooms 24/18)', () => {
  const pack = loadPack2();
  // Pack scan: the only narrow mirror parts are NO_143 (room 24) and NO_174
  // (room 28), both mode 8 (H-mirror). NO_14's cell 0 draws nothing.
  const { plans } = plansFor(pack, 24);
  const mirrorParts = plans.flatMap((p) => p.parts.map((part) => ({ def: p.definition, part })))
    .filter(({ part }) => part.op === 'drawImageMirror');
  assert.ok(mirrorParts.length > 0, 'room 24 has a narrow mirror part (precondition)');
  assert.ok(mirrorParts.every(({ part }) => part.mode === 8), 'narrow mirror is H (mode 8)');
  assert.ok(mirrorParts.some(({ def }) => def === 'sno/SPR_NO_143'), 'NO_143 carries the H-mirror part');
  // Wide flips: SPR_AO_27 (room 18) mode 4 at cell 0, mode 8 at cell 4.
  const cell0 = plansFor(pack, 18).plans.flatMap((p) => p.parts);
  assert.ok(cell0.some((part) => part.op === 'drawEffect' && part.mode === 4),
    'room 18 cell 0 has a wide V-flip part');
  const states = new Map();
  let wideModes = [];
  for (let f = 0; f < 8; f += 1) { // overlays advance on even frames only (half-rate gate)
    const frame = plansFor(pack, 18, { advance: true, frameCount: f, motionStates: states });
    wideModes = frame.plans.flatMap((p) => p.parts
      .filter((part) => part.op === 'drawEffect').map((part) => part.mode));
    if (wideModes.includes(8)) break;
  }
  assert.ok(wideModes.includes(8), 'room 18 reaches a wide H-flip part (cell 4)');
});

test('rop2 room paint: plan order is Y-sorted sprites before Y-sorted overlays', () => {
  const pack = loadPack2();
  const s16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
  const sorted = (arr) => arr.every((v, i) => i === 0 || arr[i - 1] <= v);
  // Room 0: both blocks non-empty (5 sprites, 4 overlays). Room 31: sprite Y-tie.
  for (const roomId of [0, 31]) {
    const { room, plans } = plansFor(pack, roomId);
    const spriteKeys = plans.filter((p) => p.key.startsWith('sp:')).map((p) => p.key);
    const overlayKeys = plans.filter((p) => p.key.startsWith('ov:')).map((p) => p.key);
    assert.deepEqual(plans.map((p) => p.key), [...spriteKeys, ...overlayKeys],
      `room ${roomId}: all sprites before all overlays (def @0x5f1f0 before top @0x5f4b8)`);
    const spriteY = spriteKeys.map((k) => s16(room.sprites[Number(k.split(':')[1])].y));
    const overlayY = overlayKeys.map((k) => s16(Number(k.split(':')[3])));
    assert.ok(sorted(spriteY), `room ${roomId}: sprites Y-ascending (${spriteY.join(',')})`);
    assert.ok(sorted(overlayY), `room ${roomId}: overlays Y-ascending (${overlayY.join(',')})`);
  }
  // Equal-Y ties keep wire order (stable: addNodes appends at equal keys).
  const { room, plans } = plansFor(pack, 31);
  const sprites = room.sprites || [];
  const tieY = sprites.map((s) => s.y).find((y, i, a) => a.indexOf(y) !== i);
  assert.ok(Number.isInteger(tieY), 'room 31 has an equal-Y sprite pair (precondition)');
  const spriteKeys = plans.filter((p) => p.key.startsWith('sp:')).map((p) => p.key);
  const tied = spriteKeys.filter((k) => sprites[Number(k.split(':')[1])].y === tieY);
  const wire = sprites.map((s, i) => i).filter((i) => sprites[i].y === tieY)
    .map((i) => `sp:${i}:${sprites[i].resourceId}`);
  assert.deepEqual(tied, wire, 'equal-Y ties keep wire order');
});

test('rop2 room paint: motion hold=1 loops; overlays gate on frameCount parity', () => {
  const pack = loadPack2();
  const byName = new Map();
  // Find any multi-cell sprite placement and any multi-cell overlay placement.
  let spriteCase = null;
  let overlayCase = null;
  for (const room of pack.maps) {
    const deps = makeRoomDeps(pack);
    const recOf = (name) => {
      if (!byName.has(name)) {
        const bytes = deps.rawBytes(name);
        byName.set(name, bytes ? parseSpriteRecord(bytes, name) : null);
      }
      return byName.get(name);
    };
    for (const s of room.sprites || []) {
      const name = `sno/SPR_NO_${String(s.resourceId).padStart(2, '0')}`;
      const rec = recOf(name);
      if (rec && getMaxFrame(rec, 0, 0) > 0 && !spriteCase) {
        spriteCase = { roomId: room.id, name };
      }
    }
    for (const group of ['default', 'top', 'bottom']) {
      for (const o of room.objects?.[group] || []) {
        if (!room.imageResources.includes(o.resourceIndex) || o.resourceIndex === 0) continue;
        const name = `sao/SPR_AO_${String(o.resourceIndex - 1).padStart(2, '0')}`;
        const rec = recOf(name);
        if (rec && getMaxFrame(rec, 0, 0) > 0 && !overlayCase) {
          overlayCase = { roomId: room.id, name };
        }
      }
    }
  }
  assert.ok(spriteCase, 'a multi-cell sprite placement exists');
  assert.ok(overlayCase, 'a multi-cell overlay placement exists');
  // Sprites (kind 3) advance every frame; overlays (kind 1) only when
  // (frameCount&1)===0. Loader hold=1 => both loop instead of freezing.
  const step = (roomId, frameCount, states) => plansFor(pack, roomId, {
    advance: true, frameCount, motionStates: states,
  }).plans;
  const sStates = new Map();
  const oStates = new Map();
  const sCells = [];
  const oCells = [];
  for (const frameCount of [0, 1, 2, 3]) {
    const sp = step(spriteCase.roomId, frameCount, sStates);
    const ov = step(overlayCase.roomId, frameCount, oStates);
    sCells.push(sp.find((p) => p.definition === spriteCase.name)?.drawnCell);
    oCells.push(ov.find((p) => p.definition === overlayCase.name)?.drawnCell);
  }
  for (const st of [...sStates.values(), ...oStates.values()]) {
    assert.equal(st.hold, 1, 'loader seeds hold=1 (endless loop)');
  }
  assert.ok(sCells.every((c) => Number.isInteger(c)), 'sprite cells read back');
  assert.ok(oCells.every((c) => Number.isInteger(c)), 'overlay cells read back');
  assert.notEqual(sCells[1], sCells[0], 'sprite advances on frame 1 too (kind 3, no gate)');
  assert.equal(oCells[2], oCells[1], 'overlay HOLDS across frame 1 (MainFrame&1 gate)');
  assert.notEqual(oCells[3], oCells[2], 'overlay advances on frame 3 (gate stands)');
});

test('rop2 room paint: [S03-01] blank lead-in frames preserved (SP_drawSprite @0x72024 / Objects_drawObject @0x6d6b4)', () => {
  const pack = loadPack2();
  // sao/SPR_AO_00 action 2 starts with an empty cell 0 (0 parts), cell 1 has 1 part.
  const states = new Map();
  const f0 = plansFor(pack, 0, {
    advance: true,
    frameCount: 0,
    motionStates: states,
    objectMotion: (kind) => (kind === 1 ? { action: 2, hold: 1, gen: 1 } : null),
  });
  const ao00Plan = f0.plans.find((p) => p.definition === 'sao/SPR_AO_00');
  assert.ok(ao00Plan, 'AO_00 overlay found in room 0');
  assert.equal(ao00Plan.drawnCell, 0, 'initial frame is authored empty cell 0');
  assert.equal(ao00Plan.parts.length, 0, 'cell 0 emits zero parts natively (no substitute to first non-empty)');
});

test('rop2 room paint: [S03-11] restarting room object motion paints cell 0 on first frame (Objects_setMotion @0x6d2b4 / Objects_drawObject @0x6d6b4)', () => {
  const pack = loadPack2();
  const states = new Map();
  // Objects_setMotion @0x6d2b4 resets cell to 0; Objects_drawObject @0x6d6b4 draws
  // before advancing (0x6d820-0x6d830).
  const f0 = plansFor(pack, 2, {
    advance: true,
    frameCount: 0,
    motionStates: states,
    objectMotion: (kind, index) => (kind === 3 && index === 2 ? { action: 1, hold: 0, gen: 1 } : null),
  });
  const no13Step = f0.plans.find((p) => p.definition === 'sno/SPR_NO_13');
  assert.ok(no13Step, 'NO_13 sprite found in room 2');
  assert.equal(no13Step.drawnCell, 0, 'advancing step draws cell 0');

  // Live renderRoom calls planRoomSprites with advance: false.
  // It must paint the drawn cell (cell 0), not post-step cell 1.
  const f0Live = plansFor(pack, 2, {
    advance: false,
    frameCount: 0,
    motionStates: states,
    objectMotion: (kind, index) => (kind === 3 && index === 2 ? { action: 1, hold: 0, gen: 1 } : null),
  });
  const no13Live = f0Live.plans.find((p) => p.definition === 'sno/SPR_NO_13');
  assert.equal(no13Live.drawnCell, 0, 'live repaint uses pre-step drawnCell 0, not skipped cell 1');

  // Next advancing frame moves to cell 1 and renders cell 1.
  const f1 = plansFor(pack, 2, {
    advance: true,
    frameCount: 1,
    motionStates: states,
    objectMotion: (kind, index) => (kind === 3 && index === 2 ? { action: 1, hold: 0, gen: 1 } : null),
  });
  const no13Step1 = f1.plans.find((p) => p.definition === 'sno/SPR_NO_13');
  assert.equal(no13Step1.drawnCell, 1, 'second tick steps to cell 1');

  const f1Live = plansFor(pack, 2, {
    advance: false,
    frameCount: 1,
    motionStates: states,
    objectMotion: (kind, index) => (kind === 3 && index === 2 ? { action: 1, hold: 0, gen: 1 } : null),
  });
  const no13Live1 = f1Live.plans.find((p) => p.definition === 'sno/SPR_NO_13');
  assert.equal(no13Live1.drawnCell, 1, 'live repaint on second frame uses drawnCell 1');
});


