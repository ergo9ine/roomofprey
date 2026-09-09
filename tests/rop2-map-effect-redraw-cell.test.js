/** S04-V01 — op18 Map_EffdrawMap redraws the room objects with the counter the
 *  normal Map_drawMap walk already advanced (the original's ghost-image bug).
 *
 * NATIVE, EventMgr_Render @0x3fb08:
 *   @0x3fbb8 `bl Map_drawMap` — the normal object walk draws and THEN advances
 *     each counter: kind 3 stores SP_drawSprite's return at [rec+0x44]
 *     (@0x6da14) and increments it (@0x6d820-0x6d830); kind 1 stores at
 *     [desc+0x1a] (@0x6da64) and increments on even MainFrame words
 *     (@0x6d97c-0x6d9a8);
 *   @0x3fbbc `ldrb r3,[ev+0x3b1]` (the op18 latch), @0x3fbc4 `bne 0x3fd6c`;
 *   @0x3fd84 `bl Map_EffdrawMap` @0x5e64c; its object pass @0x5e8d8-0x5e8e4
 *     calls Objects_drawObject with effect = [ev+0x3b4], alpha = [ev+0x3b2]
 *     and the final flag 1.
 *   Objects_drawObject's effect arm reads the ALREADY-ADVANCED counter —
 *   kind 3 @0x6d7cc `ldrsb ip,[r7,#0x44]`, kind 1 @0x6d948 `ldrsb ip,[r7,#2]`
 *   — draws that cell through SP_drawSpriteEff (@0x6d7f0/@0x6d96c), stores the
 *   return (@0x6d7f4/@0x6d970) and the flag-1 arm returns BEFORE another
 *   increment (@0x6d7f8-0x6d7fc / @0x6d974-0x6d978). SP_drawSpriteEff clamps
 *   the cell to 0 when it is past maxFrame (@0x71a94-0x71ad0).
 * The observable result is the original's own bug: the inverted pass can draw
 * a DIFFERENT cell than the normal pass, leaving parts of the previous cell
 * visible. The port used to redraw the base pass's cached cell; S04-V01 makes
 * it reproduce the APK (marker at src/game/rop2/boot.js op18 wiring).
 *
 * Native evidence is read from the tracked pack-2 APK guest ELF
 * (assets/guest/libroomofprey2.arm32), the same binary the game ships.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { parseSpriteRecord, drawSpriteCell, ROOM_DRAW_FLAGS } from '../src/render/rop2/sprite.js';
import { planRoomSprites } from '../src/render/rop2/room.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { makeSoftwareCanvas, pixelAt, decodeStaged } from './rop2-pixel-oracle.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const W = 240;
const H = 400;

function readApkMember(apk, name) {
  let end = -1;
  for (let p = apk.length - 22; p >= Math.max(0, apk.length - 65557); p -= 1) {
    if (apk.readUInt32LE(p) === 0x06054b50) { end = p; break; }
  }
  assert.ok(end >= 0, 'zip end record');
  const count = apk.readUInt16LE(end + 10);
  let p = apk.readUInt32LE(end + 16);
  for (let i = 0; i < count; i += 1) {
    assert.equal(apk.readUInt32LE(p), 0x02014b50, 'zip central header');
    const n = apk.readUInt16LE(p + 28); const extra = apk.readUInt16LE(p + 30); const comment = apk.readUInt16LE(p + 32);
    if (apk.subarray(p + 46, p + 46 + n).toString('utf8') === name) {
      const method = apk.readUInt16LE(p + 10); const size = apk.readUInt32LE(p + 20); const local = apk.readUInt32LE(p + 42);
      const begin = local + 30 + apk.readUInt16LE(local + 26) + apk.readUInt16LE(local + 28);
      const packed = apk.subarray(begin, begin + size);
      return method === 8 ? zlib.inflateRawSync(packed) : Buffer.from(packed);
    }
    p += 46 + n + extra + comment;
  }
  throw new Error(`${name} not in the APK`);
}

const P2BIN = readApkMember(fs.readFileSync(path.join(ROOT, 'roomofprey2_64bit_v6.apk')), 'assets/guest/libroomofprey2.arm32');
const u32 = (va) => P2BIN.readUInt32LE(va);

function loadPack2() {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'maps.json'), 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'sprites.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8'));
  const payloads = new Map((spritesJson.sprites || []).map((e) => [e.name, e.payloadHex]));
  const records = new Map(manifest.records.filter((r) => typeof r.name === 'string').map((r) => [r.name, r]));
  const imagesById = new Map(manifest.images.map((i) => [i.id, i]));
  const parseDefinition = (name) => (payloads.get(name) ? Uint8Array.from(Buffer.from(payloads.get(name), 'hex')) : null);
  const containerChildren = (name) => (records.get(name)?.imageIds ?? []).map((id) => {
    const im = imagesById.get(id);
    return { width: im?.width ?? 0, height: im?.height ?? 0 };
  });
  return { scenario: loadRoP2Scenario(mapsJson), spritesJson, manifest, payloads, records, imagesById, parseDefinition, containerChildren };
}

const up5 = (v) => (v << 3) | (v >> 2);
const up6 = (v) => (v << 2) | (v >> 4);
/** DM_SetBlendingTable565 mode 17 (invert) @ table 0x862a4; opaque 565 store
 *  tail of the *Clip565 leaf (opaque iff alpha >= 248). */
const invert565 = (px, i) => [
  up5(31 - (px[i] >> 3)),
  up6((31 - ((px[i + 1] >> 2) >> 1)) << 1),
  up5(31 - (px[i + 2] >> 3)),
  255,
];

test('native words: Map_EffdrawMap is the second Objects_drawObject call and reads the advanced counter', () => {
  // EventMgr_Render: Map_drawMap, the ev+0x3b1 latch, then Map_EffdrawMap.
  assert.equal(u32(0x3fbb8), 0xeb007d3a, 'bl Map_drawMap (normal walk advances the counters)');
  assert.equal(u32(0x3fbbc), 0xe5d633b1, 'ldrb r3,[r6,#0x3b1] (op18 latch)');
  assert.equal(u32(0x3fbc0), 0xe3530000, 'cmp r3,#0');
  assert.equal(u32(0x3fbc4), 0x1a000068, 'bne 0x3fd6c');
  assert.equal(u32(0x3fd84), 0xeb007a30, 'bl Map_EffdrawMap @0x5e64c');
  // EventMgr_onFunctions: op19 clears [ev+0x3b1] to 0; op18 sets it to 1.
  assert.equal(u32(0x3ecb4), 0xe3a02000, 'mov r2,#0');
  assert.equal(u32(0x3ecb8), 0xe5c323b1, 'strb r2,[r3,#0x3b1] (op19 clears latch)');
  assert.equal(u32(0x3ecd4), 0xe5c453b1, 'strb r5,[r4,#0x3b1] (op18 sets latch)');
  // Map_EffdrawMap: effect kind/alpha and final flag 1 into Objects_drawObject.
  assert.equal(u32(0x5e8d8), 0xe3a0c001, 'mov ip,#1 (final flag)');
  assert.equal(u32(0x5e8e0), 0xe58dc008, 'str ip,[sp,#8]');
  assert.equal(u32(0x5e8e4), 0xeb003b72, 'bl Objects_drawObject @0x6d6b4');
  // Normal kind-3 draw: read counter, draw, store return, then increment.
  assert.equal(u32(0x6d9f4), 0xe1d7c4d4, 'ldrsb ip,[r7,#0x44]');
  assert.equal(u32(0x6da14), 0xe5c70044, 'strb r0,[r7,#0x44] (SP return)');
  assert.equal(u32(0x6d820), 0xe5d76044, 'ldrb r6,[r7,#0x44]');
  assert.equal(u32(0x6d828), 0xe2866001, 'add r6,r6,#1');
  assert.equal(u32(0x6d830), 0xe5c76044, 'strb r6,[r7,#0x44]');
  // Effect kind-3 draw: read the SAME word (now advanced), draw, store return,
  // flag 1 returns before another increment.
  assert.equal(u32(0x6d7cc), 0xe1d7c4d4, 'ldrsb ip,[r7,#0x44] (post-walk counter)');
  assert.equal(u32(0x6d7f0), 0xeb00108a, 'bl SP_drawSpriteEff @0x71a20');
  assert.equal(u32(0x6d7f4), 0xe5c70044, 'strb r0,[r7,#0x44] (SP return)');
  assert.equal(u32(0x6d7f8), 0xe3580000, 'cmp r8,#0 (final flag)');
  assert.equal(u32(0x6d7fc), 0x1affffba, 'bne return (no second increment)');
  // Kind-1 overlay twins: desc+0x1a / [r7,#2].
  assert.equal(u32(0x6d948), 0xe1d7c0d2, 'ldrsb ip,[r7,#2] (post-walk cell)');
  assert.equal(u32(0x6d96c), 0xeb00102b, 'bl SP_drawSpriteEff @0x71a20');
  assert.equal(u32(0x6d970), 0xe5c70002, 'strb r0,[r7,#2] (SP return)');
  assert.equal(u32(0x6d974), 0xe3580000, 'cmp r8,#0');
  assert.equal(u32(0x6d978), 0x1affff5b, 'bne return');
  // SP_drawSpriteEff normalises a past-the-end cell to 0 before drawing.
  assert.equal(u32(0x71a94), 0xe59d3038, 'ldr r3,[sp,#0x38] (requested cell)');
  assert.equal(u32(0x71abc), 0x13a02000, 'movne r2,#0');
  assert.equal(u32(0x71ad0), 0x158d2038, 'strne r2,[sp,#0x38] (return 0)');
});

test('planRoomSprites: only the op18 pass reads the post-walk counter (S04-V01, scene 84)', () => {
  const { scenario, parseDefinition, containerChildren } = loadPack2();
  const room = scenario.byScene.get(84);
  assert.ok(room, 'scene 84 is shipped');
  // The only animated placement in scene 84: overlay sao/SPR_AO_34 (kind 1),
  // three 28x64 cells, advanced on even MainFrame words.
  const motionStates = new Map();
  const deps = { parseDefinition, containerChildren, motionStates };
  const base = planRoomSprites(room, { ...deps, advance: true, frameCount: 0 });
  const overlay = base.find((p) => p.kind === 1);
  assert.ok(overlay, 'scene 84 has a kind-1 overlay');
  assert.equal(overlay.drawnCell, 0, 'first frame draws cell 0');
  const afterBase = new Map([...motionStates].map(([key, state]) => [key, { ...state }]));
  assert.equal(afterBase.get(overlay.key).cell, 1, 'the normal walk left the counter at 1');
  // Ordinary repaint (advance:false, no op18) keeps the cached base cell.
  const ordinary = planRoomSprites(room, { ...deps, advance: false });
  for (const plan of ordinary) {
    assert.equal(plan.drawnCell, base.find((p) => p.key === plan.key).drawnCell,
      `ordinary repaint keeps the drawn cell (${plan.key})`);
  }
  // The op18 pass reads state.cell (the counter the walk left) and stores
  // SP_drawSpriteEff's return back WITHOUT a second increment.
  const effect = planRoomSprites(room, { ...deps, advance: false, effectRedraw: true, effect: { blend: 17, alpha255: 255 } });
  const effectOverlay = effect.find((p) => p.kind === 1);
  assert.equal(effectOverlay.drawnCell, 1, 'op18 draws the counter cell 1, not the cached 0');
  // A repeat paint cannot advance again (native flag 1): same cells, same state.
  const again = planRoomSprites(room, { ...deps, advance: false, effectRedraw: true, effect: { blend: 17, alpha255: 255 } });
  assert.deepEqual(again.map((p) => [p.key, p.drawnCell]), effect.map((p) => [p.key, p.drawnCell]),
    'no second increment on a repeated effect paint');
  assert.equal(motionStates.get(overlay.key).cell, 1, 'store-back keeps the in-range counter');
  // One-cell kind-3 sprites: counter 1 is past maxFrame 0, so SP_drawSpriteEff
  // draws cell 0 and writes 0 back (the loop restarts at 0).
  const oneCell = effect.find((p) => p.kind === 3 && p.key === 'sp:0:232');
  assert.ok(oneCell);
  assert.equal(oneCell.drawnCell, 0, 'past-the-end counter clamps to cell 0');
  assert.equal(motionStates.get('sp:0:232').cell, 0, 'the clamp is stored back without increment');

  // Walk to the overlay's last cell: frames 0..4 leave cell = 3 (maxFrame 2),
  // so the op18 pass must clamp to cell 0 and store it back.
  const wrapStates = new Map();
  let plans = null;
  for (let frame = 0; frame < 5; frame += 1) {
    plans = planRoomSprites(room, { parseDefinition, containerChildren, motionStates: wrapStates, advance: true, frameCount: frame });
  }
  const wrapBase = plans.find((p) => p.kind === 1);
  assert.equal(wrapBase.drawnCell, 2, 'scene 84 overlay reached its last cell (frame 4)');
  assert.equal(wrapStates.get(wrapBase.key).cell, 3, 'counter is past maxFrame 2 (hold=1 loop)');
  const wrapEffect = planRoomSprites(room, {
    parseDefinition, containerChildren, motionStates: wrapStates, advance: false,
    effectRedraw: true, effect: { blend: 17, alpha255: 255 },
  });
  assert.equal(wrapEffect.find((p) => p.kind === 1).drawnCell, 0,
    'SP_drawSpriteEff clamps the past-the-end cell to 0 (native wrap frame)');
  assert.equal(wrapStates.get(wrapBase.key).cell, 0, 'the clamped return is stored back');
});

/** Real staged images for the boot renderer. */
function loadBootAssets() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8'));
  const bySrc = new Map(manifest.images.map((i) => [i.src, i]));
  const byId = new Map(manifest.images.map((i) => [i.id, i]));
  return { manifest, bySrc, byId };
}

function makeBootCanvas() {
  const lcd = makeSoftwareCanvas(W, H);
  for (const key of ['beginPath', 'rect', 'fill', 'roundRect', 'fillText', 'strokeRect', 'arc', 'moveTo', 'lineTo', 'stroke', 'drawFocusIfNeeded']) {
    if (!lcd.ctx[key]) lcd.ctx[key] = () => {};
  }
  const rawFill = lcd.ctx.fillRect.bind(lcd.ctx);
  lcd.ctx.fillRect = (...args) => {
    const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(lcd.ctx.fillStyle);
    if (m) lcd.ctx.fillStyle = `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
    if (!/^#[0-9a-f]{6}$|^rgb\(/i.test(lcd.ctx.fillStyle)) return;
    rawFill(...args);
  };
  return lcd;
}

test('boot renderRoom: the op18 pass draws the advanced cell and stores its return (S04-V01, scene 84 route)', async () => {
  const { scenario, parseDefinition, containerChildren } = loadPack2();
  const { manifest, bySrc, byId } = loadBootAssets();
  const lcd = makeBootCanvas();
  const renderer = {
    ctx: lcd.ctx,
    loadImage: async (src) => (bySrc.has(src) ? decodeStaged(src) : { width: 0, height: 0, px: new Uint8ClampedArray(0) }),
  };
  const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ASSETS, name), 'utf8'));
  const boot = await createRoP2Boot({
    renderer, fetchJson: async (name) => readJson(name), href: 'http://localhost/?game=2', setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(84);

  // Drive the shipped scene-84 entry (condition C0 -> function 0: the pinlight,
  // camera and udada sequence, then op18[17] at byte 12) until the latch arms.
  let guard = 0;
  while (!s.game.mapDrawEffect?.on && guard < 400) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
    boot.advanceRoomTick();
    guard += 1;
  }
  assert.equal(guard < 400, true, 'scene 84 reaches op18 in normal play');
  assert.deepEqual({ ...s.game.mapDrawEffect }, { on: true, kind: 17, param: 255 }, 'op18[17] invert latch');

  // The overlay art (sao/SPR_AO_34 over iao/IMG_AO_34): three 28x64 cells.
  const record = parseSpriteRecord(
    Uint8Array.from(Buffer.from(JSON.parse(fs.readFileSync(path.join(ASSETS, 'sprites.json'), 'utf8')).sprites
      .find((e) => e.name === 'sao/SPR_AO_34').payloadHex, 'hex')),
    'sao/SPR_AO_34',
  );
  const container = manifest.records.find((r) => r.name === 'iao/IMG_AO_34');
  const metas = container.imageIds.map((id) => ({ width: byId.get(id).width, height: byId.get(id).height }));
  const cellImages = container.imageIds.map((id) => decodeStaged(byId.get(id).src));
  const maxFrame = cellImages.length - 1;

  const frames = [];
  const latch = { ...s.game.mapDrawEffect };
  for (let f = 0; f < 6 && latch.on; f += 1) {
    if (f > 0) {
      if (s.wait === 'dialogue') s.advanceDialogue();
      else if (s.wait === 'select') s.respondSelect(0);
      else if (s.wait === 'popup') s.dismissPopup();
      else s.tick(50);
      boot.advanceRoomTick();
      // op19 drops the latch when the shipped delay5 expires.
      if (!s.game.mapDrawEffect?.on) break;
    }
    // The same ledger frame painted twice: code 17 off = Map_drawMap's base
    // pass, op18 on = Map_EffdrawMap's object pass. Toggling the VM latch only
    // selects the branch; neither paint advances the cell ledger.
    s.game.mapDrawEffect = { ...latch, on: false };
    const roomOff = await boot.renderRoom();
    assert.equal(roomOff.mapDrawEffect.overlay, 'none');
    const basePx = Uint8ClampedArray.from(lcd.px);
    s.game.mapDrawEffect = latch;
    const roomOn = await boot.renderRoom();
    assert.equal(roomOn.mapDrawEffect.overlay, 'mapEffDraw');
    assert.ok(roomOn.mapDrawEffect.parts >= 1, 'the op18 pass redrew objects');
    const effPx = Uint8ClampedArray.from(lcd.px);
    // Geometry from the sprite model (anchor 0x12, centred): the overlay's
    // world (235,127) + part (0,-32) in the live show origin.
    const ox = roomOn.showBox[0] - roomOn.camera.x;
    const oy = roomOn.showBox[1] - roomOn.camera.y;
    const frame0 = drawSpriteCell(record, [{ children: metas }], {
      action: 0, dir: 0, cell: 0, x: ox + 235, y: oy + 127, flags: ROOM_DRAW_FLAGS, firstFrame: false,
    });
    assert.equal(frame0.parts.length, 1);
    const part = frame0.parts[0];
    assert.ok(Number.isInteger(part.left) && Number.isInteger(part.top));
    // Classify the base pass and the op18 pass against the three cells. Only
    // opaque, non-zero-565 samples are compared: plain blits copy those
    // pixels; the 565 effect leaf paints the opaque invert and zero-skips the
    // rest (native key marker).
    const matches = (buffer, cell, mirror) => {
      const px = cellImages[cell].px;
      let total = 0;
      for (let v = 0; v < part.height; v += 1) {
        for (let u = 0; u < part.width; u += 1) {
          const x = part.left + u;
          const y = part.top + v;
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const i = (v * part.width + u) * 4;
          if (px[i + 3] !== 255) continue;
          if ((((px[i] >> 3) << 11) | ((px[i + 1] >> 2) << 5) | (px[i + 2] >> 3)) === 0) continue;
          const want = mirror ? invert565(px, i) : [px[i], px[i + 1], px[i + 2], 255];
          const got = pixelAt(buffer, W, x, y);
          total += 1;
          if (got[0] !== want[0] || got[1] !== want[1] || got[2] !== want[2] || got[3] !== want[3]) return -1;
        }
      }
      return total;
    };
    const baseHits = cellImages.map((_, k) => matches(basePx, k, false));
    const effHits = cellImages.map((_, k) => matches(effPx, k, true));
    const baseCell = baseHits.indexOf(Math.max(...baseHits));
    const effectCell = effHits.indexOf(Math.max(...effHits));
    assert.ok(baseHits[baseCell] > 100, `base pass identified (frame ${f}): ${baseHits}`);
    assert.equal(baseHits.filter((n) => n === baseHits[baseCell]).length, 1, `base cell is unique: ${baseHits}`);
    assert.ok(effHits[effectCell] > 100, `op18 pass identified (frame ${f}): ${effHits}`);
    assert.equal(effHits.filter((n) => n === effHits[effectCell]).length, 1, `effect cell is unique: ${effHits}`);
    frames.push({ base: baseCell, effect: effectCell });
  }
  assert.ok(frames.length >= 4, `op18 redraw window has enough frames (${frames.length})`);
  // Native counter continuity: SP_drawSpriteEff's return is stored into the
  // counter (@0x6d7f4/@0x6d970), so the NEXT frame's normal pass draws
  // exactly the cell this frame's op18 pass drew.
  for (let f = 0; f + 1 < frames.length; f += 1) {
    assert.equal(frames[f].effect, frames[f + 1].base,
      `frame ${f}: op18 cell ${frames[f].effect} becomes the next base cell ${frames[f + 1].base}`);
  }
  // And at least one frame must show the original's advanced-cell redraw: the
  // op18 pass draws a different cell than the normal pass (the ghost image).
  const advanced = frames.filter((frame) => frame.effect !== frame.base);
  assert.ok(advanced.length > 0, `op18 must redraw the advanced cell, not the cached base cell: ${JSON.stringify(frames)}`);
  // The end-of-loop wrap is exercised by the shipped sequence (cell maxFrame ->
  // counter maxFrame+1 -> op18 clamps to 0).
  assert.ok(frames.some((frame) => frame.base === maxFrame && frame.effect === 0),
    `the past-the-end wrap frame is covered: ${JSON.stringify(frames)}`);
});

/** S04-V01 (round 2) — the HOST gate, not just the painter.
 *
 * The phone renders every 50 ms tick: timerCB @0x68c80 `bl MainFrame_Process`
 * and @0x68c84 `bl MainFrame_Render`, both unconditional; MainFrame_Render
 * @0x5b80c dispatches the live element's render pointer (@0x5b824 `ldr pc,[r3]`)
 * — EventMgr_Render @0x3fb08 while the event manager owns the frame. With the
 * op18 latch set ([ev+0x3b1], @0x3fbbc) that call chain reaches
 * Map_EffdrawMap @0x3fd84 on EVERY such frame; its second Objects_drawObject
 * pass reads the counter the base walk just advanced (@0x6d7cc/@0x6d948), so
 * the drawn ghost cell changes even on a frame whose BASE cell does not.
 * The host only repaints when advanceRoomTick() says so (src/app.js
 * rop2GameSlice), so this test replays the real boot functions with the host
 * rule: tick → advanceRoomTick() → renderRoom() iff the rule says a repaint is
 * owed (or, while a screenFx/title wait owns the screen, the every-slice
 * repaint of syncRoP2SurfaceTransitions) — then compares the picture on screen
 * with the every-frame render the native does.
 *
 * The op18 latch is cleared by op19 (EventMgr_onFunctions @0x3ecb8 `strb 0,
 * [ev+0x3b1]`); that frame paints the un-inverted room and owes a repaint on
 * its own, which the boot-side latch signature covers.
 */
function pixelDiffCount(a, b) {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n += 1;
  }
  return n;
}

test('host gate: every op18 slice reaches the canvas and op19 clears it (S04-V01, scenes 84 and 87)', async () => {
  const { manifest, bySrc } = loadBootAssets();
  const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ASSETS, name), 'utf8'));
  for (const sceneId of [84, 87]) {
    const lcd = makeBootCanvas();
    const renderer = {
      ctx: lcd.ctx,
      loadImage: async (src) => (bySrc.has(src) ? decodeStaged(src) : { width: 0, height: 0, px: new Uint8ClampedArray(0) }),
    };
    const boot = await createRoP2Boot({
      renderer, fetchJson: async (name) => readJson(name), href: 'http://localhost/?game=2', setStatus: () => {},
    });
    const s = boot.session;
    boot.enterScene(sceneId);
    const stepWait = () => {
      if (s.wait === 'dialogue') s.advanceDialogue();
      else if (s.wait === 'select') s.respondSelect(0);
      else if (s.wait === 'popup') s.dismissPopup();
      else s.tick(50);
    };
    // Drive the shipped entry sequence until op18[17] arms the latch.
    let guard = 0;
    while (!s.game.mapDrawEffect?.on && guard < 400) {
      stepWait();
      boot.advanceRoomTick();
      guard += 1;
    }
    assert.equal(s.game.mapDrawEffect?.on, true, `scene ${sceneId}: the shipped entry reaches op18[17]`);
    assert.equal(s.game.mapDrawEffect.kind & 0xff, 17, `scene ${sceneId}: invert kind`);
    // The host repaints the latch-on frame (the tick that ran op18 owed it).
    await boot.renderRoom({ gameFrame: true, ptone: false });

    const seen = [];
    let clearSlice = null;
    let lastShown = null;
    let slices = 0;
    while (slices < 60) {
      const wasOn = s.game.mapDrawEffect?.on === true;
      stepWait();
      const nowOn = s.game.mapDrawEffect?.on === true;
      const wait = s.wait;
      const word = s.gameFrameCount;
      const advanced = boot.advanceRoomTick();
      // src/app.js rop2GameSlice + syncRoP2SurfaceTransitions: repaint on an
      // advance for a normal wait; screenFx/title waits repaint every slice.
      const owed = (advanced && wait !== 'screenFx' && wait !== 'title') || wait === 'screenFx' || wait === 'title';
      if (owed) await boot.renderRoom({ gameFrame: true, ptone: false });
      const shown = Uint8ClampedArray.from(lcd.px);
      // EventMgr_Render paints EVERY frame (timerCB @0x68c84): one render of
      // the state this slice left behind is what the phone has on screen.
      const native = await boot.renderRoom({ gameFrame: true, ptone: false });
      const stale = pixelDiffCount(shown, lcd.px);
      const where = `scene ${sceneId} slice ${slices} (word ${word}, wait ${wait}, latch ${nowOn})`;
      assert.equal(stale, 0,
        `${where}: the picture on screen is ${stale} px away from the every-frame native render`
        + ' — the op18 ghost/clear frame was never repainted');
      if (wasOn) {
        // While the latch stands the native runs Map_EffdrawMap on every
        // render frame; the host gate must report that frame as owed even
        // when the base walk left every drawn cell in place, and the tick
        // that clears the latch must repaint the un-inverted room.
        assert.equal(advanced, true, `${where}: the op18 latch owes a repaint on every render frame`);
        assert.equal(native.mapDrawEffect.overlay, nowOn ? 'mapEffDraw' : 'none',
          `${where}: the op18 pass ${nowOn ? 'paints' : 'is gone'}`);
        seen.push({ word, advanced });
      }
      if (wasOn && !nowOn) {
        // The clear slice must replace the last inverted picture on screen.
        assert.ok(lastShown, `scene ${sceneId}: the clear slice follows a painted latch frame`);
        const cleared = pixelDiffCount(shown, lastShown);
        assert.ok(cleared > 10000,
          `scene ${sceneId} word ${word}: the op19 clear repainted the room (${cleared} px changed)`);
        clearSlice = { word, advanced, stale, cleared };
      }
      lastShown = shown;
      slices += 1;
      if (clearSlice) break;
      if (!wasOn && !nowOn) break; // the latch was never armed in this window
    }
    assert.ok(seen.length >= 8, `scene ${sceneId}: the shipped op18 window has enough slices (${seen.length})`);
    assert.ok(clearSlice, `scene ${sceneId}: op19 clears the latch inside the window`);
    assert.equal(clearSlice.advanced, true, `scene ${sceneId}: the op19 clear frame repaints the room`);

    // Post-window host gate (EventMgr_onFunctions @0x3ecb8 clears [ev+0x3b1];
    // EventMgr_Render @0x3fbbc-@0x3fbc4 skips Map_EffdrawMap while 0): once the
    // cleared latch { on: false, kind: 0, param: -1 } has repainted, it must
    // NOT keep advanceRoomTick() latched true for the rest of the session.
    let drainSlices = 0;
    while ((s.wait !== null || (s.funcQueue?.length ?? 0) > 0) && drainSlices < 2000) {
      if (boot.isScenePaintPending()) await boot.renderRoom({ gameFrame: true, ptone: false });
      const prevWait = s.wait;
      stepWait();
      const wait = s.wait;
      const advanced = boot.advanceRoomTick();
      const owed = (advanced && wait !== 'screenFx' && wait !== 'title')
        || wait !== prevWait
        || wait === 'screenFx'
        || wait === 'title'
        || boot.isScenePaintPending();
      if (owed) await boot.renderRoom({ gameFrame: true, ptone: false });
      drainSlices += 1;
    }
    assert.equal(s.wait, null, `scene ${sceneId}: post-window event drained to idle`);
    assert.equal(s.funcQueue?.length ?? 0, 0, `scene ${sceneId}: post-window funcQueue empty`);
    assert.deepEqual({ ...s.game.mapDrawEffect }, { on: false, kind: 0, param: -1 },
      `scene ${sceneId}: cleared op19 latch object persists on session.game`);

    let idleRepaints = 0;
    for (let i = 0; i < 40; i += 1) {
      s.tick(50);
      const advanced = boot.advanceRoomTick();
      if (advanced) {
        idleRepaints += 1;
        await boot.renderRoom({ gameFrame: true, ptone: false });
      }
      if (i === 0 || i === 1 || i === 39) {
        const shown = Uint8ClampedArray.from(lcd.px);
        await boot.renderRoom({ gameFrame: true, ptone: false });
        assert.equal(pixelDiffCount(shown, lcd.px), 0,
          `scene ${sceneId} post-window idle slice ${i}: screen matches native render without extra repaints`);
      }
    }
    if (sceneId === 87) {
      // Scene 87's cutscene settles in static room 117: 0 idle repaints owed.
      assert.equal(idleRepaints, 0,
        'scene 87 post-window static room: advanceRoomTick() is false on every idle slice');
    } else {
      // Scene 84's cutscene settles in half-rate overlay room 71: only even
      // MainFrame words advance (20/40), never every slice (40/40).
      assert.equal(idleRepaints, 20,
        'scene 84 post-window half-rate room: advanceRoomTick() is false on odd slices');
    }

    // Entering a static room on the same session must also stay quiet at idle.
    boot.enterScene(30);
    await boot.renderRoom({ gameFrame: true, ptone: false });
    while (s.wait !== null || (s.funcQueue?.length ?? 0) > 0) {
      stepWait();
      if (boot.advanceRoomTick()) await boot.renderRoom({ gameFrame: true, ptone: false });
    }
    s.tick(50);
    if (boot.advanceRoomTick()) await boot.renderRoom({ gameFrame: true, ptone: false });
    let staticRoomRepaints = 0;
    for (let i = 0; i < 40; i += 1) {
      s.tick(50);
      if (boot.advanceRoomTick()) staticRoomRepaints += 1;
    }
    assert.equal(staticRoomRepaints, 0,
      `scene ${sceneId} -> static scene 30: advanceRoomTick() stays false after op19 cleared the latch`);
  }
});

test('host gate: scene 43 post-window idle slices report advanceRoomTick() === false (S04-V01 @0x3ecb8/@0x3fbbc)', async () => {
  // EventMgr_onFunctions op19 @0x3ecb8 (`strb r2,[r3,#0x3b1]`, r2=0) clears the
  // latch that EventMgr_Render @0x3fbbc-@0x3fbc4 tests before Map_EffdrawMap
  // @0x3fd84. In the port op19 writes `{ on: false, kind: 0, param: -1 }`, so a
  // boolean-vs-0 check `(on ?? 0) !== 0` would keep effectOn true on every
  // later slice. Scene 43 has no animated room cells: every slice of the op18
  // window must return true, and after op19 and event drain every idle slice
  // must return false (0/120).
  const { bySrc } = loadBootAssets();
  const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ASSETS, name), 'utf8'));
  const lcd = makeBootCanvas();
  const renderer = {
    ctx: lcd.ctx,
    loadImage: async (src) => (bySrc.has(src) ? decodeStaged(src) : { width: 0, height: 0, px: new Uint8ClampedArray(0) }),
  };
  const boot = await createRoP2Boot({
    renderer, fetchJson: async (name) => readJson(name), href: 'http://localhost/?game=2', setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(43);
  const stepWait = () => {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  };

  let guard = 0;
  while (!s.game.mapDrawEffect?.on && guard < 400) {
    stepWait();
    boot.advanceRoomTick();
    guard += 1;
  }
  assert.equal(s.game.mapDrawEffect?.on, true, 'scene 43 reaches op18[17]');

  let windowSlices = 0;
  while (s.game.mapDrawEffect?.on === true && windowSlices < 100) {
    stepWait();
    const advanced = boot.advanceRoomTick();
    if (s.game.mapDrawEffect?.on === true) {
      assert.equal(advanced, true, `scene 43 window slice ${windowSlices}: latch true owes repaint`);
      windowSlices += 1;
    }
  }
  assert.ok(windowSlices >= 40, `scene 43 op18 window covered (${windowSlices} slices)`);
  assert.deepEqual({ ...s.game.mapDrawEffect }, { on: false, kind: 0, param: -1 },
    'op19 cleared the latch to { on: false, kind: 0, param: -1 }');

  let drain = 0;
  while ((s.wait !== null || (s.funcQueue?.length ?? 0) > 0) && drain < 2000) {
    stepWait();
    boot.advanceRoomTick();
    drain += 1;
  }
  assert.equal(s.wait, null, 'scene 43 drained to idle wait === null');
  assert.equal(s.funcQueue?.length ?? 0, 0, 'scene 43 drained to empty funcQueue');

  for (let i = 0; i < 120; i += 1) {
    s.tick(50);
    assert.equal(boot.advanceRoomTick(), false,
      `scene 43 idle slice ${i}: static room must not repaint after op19 cleared the latch`);
  }
});
