import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BLEND_TABLES_JSON = path.join(
  path.dirname(fileURLToPath(import.meta.url)), '..', '.analysis', 'rop2', 'blend-tables.json');
import { loadRoP2Scenario, backgroundName } from '../src/game/rop2/scenario.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import {
  EFFECT_WIDE_BLEND_NAMES,
  color24ToCss,
  createEvtSprResolver,
  effectBlendTableValue,
  effectImageRecordName,
  paintCameraFxOverlay,
  paintEffectSlots,
  paintFadeOverlay,
  paintMapDeleteFill,
  paintMosaicOverlay,
  paintRoP2PTone,
  planEffectSlots,
  resolveEffectDrawnFrame,
} from '../src/render/rop2/effects.js';

import {
  LCD_W, LCD_H, decodeStaged, makeSoftwareCanvas, fillUniform, pixelAt, changedBox, countAlpha,
} from './rop2-pixel-oracle.mjs';

function loadPack2() {
  const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync('public/assets2/sprites.json', 'utf8'));
  const mapsJson = JSON.parse(fs.readFileSync('public/assets2/maps.json', 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const images = new Map(manifest.images.map((img) => [img.id, img]));
  const records = new Map(manifest.records.map((record) => [record.name, record]));
  const payloads = new Map((spritesJson.sprites || []).map((entry) => [entry.name, entry.payloadHex]));
  const resolver = createEvtSprResolver({
    containerNames: new Set(records.keys()),
    parseDefinition: (name) => {
      const hex = payloads.get(name);
      if (!hex) return null;
      return parseSpriteRecord(Uint8Array.from(Buffer.from(hex, 'hex')), name);
    },
  });
  return { manifest, scenario, images, records, resolver };
}

function realMetaFor(images, records) {
  return (id) => {
    const record = records.get(effectImageRecordName(id));
    return (record?.imageIds || []).map((child) => {
      const img = images.get(child);
      return { width: img.width, height: img.height, src: img.src, id: child };
    });
  };
}

/** Resolving decoder with a per-test cache (same bytes, no re-decode). */
function makeResolveDecoded(realMeta) {
  const decoded = new Map();
  return (plan, child) => {
    const key = `${plan.id}:${child}`;
    if (!decoded.has(key)) decoded.set(key, decodeStaged(realMeta(plan.id)[child].src));
    return decoded.get(key);
  };
}

test('rop2 effects paint: blank canvas scores zero; map-delete fills solid', () => {
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  assert.equal(countAlpha(lcd.px, (a) => a !== 0), 0);
  const audit = paintMapDeleteFill(lcd.ctx, 0x000000, LCD_W, LCD_H);
  assert.deepEqual(audit, { fill: 'mapDelete', color: 0, w: LCD_W, h: LCD_H });
  assert.equal(countAlpha(lcd.px, (a) => a === 255), LCD_W * LCD_H);
  assert.equal(lcd.px[0], 0);
  assert.equal(lcd.px[1], 0);
  assert.equal(lcd.px[2], 0);
});

test('rop2 effect colors keep native 0xRRGGBB channel order', () => {
  assert.equal(color24ToCss(0x00ff0000), '#ff0000');
  assert.equal(color24ToCss(0x000000ff), '#0000ff');
  // the pen is the packed 565 word (0xe8196f -> 0xe8cd), replicated: channel order kept
  assert.equal(color24ToCss(0x00e8196f), '#ef186b');
});

test('rop2 PTone mode 8 uses native RGB565 subtractive blending instead of a blue CSS fill', () => {
  const lcd = makeSoftwareCanvas(2, 1);
  fillUniform(lcd.ctx, 2, 1, 'rgb(248,0,0)');
  const audit = paintFadeOverlay(lcd.ctx, 0x00e8196f, 1, 2, 1, 8);
  assert.deepEqual(audit, {
    overlay: 'fade', color: 0x00e8196f, alpha: 1, mode: 8, w: 2, h: 1,
  });
  assert.deepEqual(pixelAt(lcd.px, 2, 0, 0), [239, 0, 0, 255]);
  assert.deepEqual(pixelAt(lcd.px, 2, 1, 0), [239, 0, 0, 255]);
  assert.notDeepEqual(pixelAt(lcd.px, 2, 0, 0), [111, 25, 232, 255]);
});

test('rop2 effects paint: op14 plans are centred screen-space sprite draws', () => {
  const { records, resolver } = loadPack2();
  const slots = [
    { id: 0, mot: 0, mode: 1, pos: 4, frame: 0, loaded: true },
    { id: 1, mot: 0, mode: 1, pos: 4, frame: 0, loaded: true },
  ];
  const plans = planEffectSlots(slots, {
    definition: (id) => resolver.definition(id),
    childMeta: (id) => {
      const record = records.get(effectImageRecordName(id));
      return (record?.imageIds || []).map((child) => ({ width: 10, height: 10, child }));
    },
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  assert.equal(plans.length, 2);
  for (const plan of plans) {
    assert.equal(plan.skipped, undefined);
    assert.equal(plan.x, 120);
    assert.equal(plan.y, 200);
  }
  assert.ok(plans[0].parts.length > 0);
  // Slot 1 (EVT_01 mot 0) is a genuine empty cell — the slot starts invisible
  // until op12 switches its mot. Not skipped: it draws zero parts, honestly.
  assert.deepEqual(plans[1].parts, []);
  assert.equal(plans[1].cellSkipped, false);
  // Unloaded / hidden / empty slots never draw (handle-0 + mode-ff skips).
  const skips = planEffectSlots(
    [null, { id: 43, mot: 0, mode: 1, pos: 4, frame: 0, loaded: false }],
    {
      definition: (id) => resolver.definition(id),
      childMeta: () => [],
      lcdW: LCD_W, lcdH: LCD_H,
      maxFrame: () => -1,
    },
  );
  assert.deepEqual(skips.map((plan) => plan.skipped), ['empty', 'unloaded']);
});

test('rop2 effects paint: EVT_01 mot1 is one 60% screen part, CENTRED (scaled)', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  const slots = [{ id: 1, mot: 1, mode: 0, pos: 4, frame: 0, loaded: true }, null];
  const plans = planEffectSlots(slots, {
    definition: (id) => resolver.definition(id),
    childMeta: realMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  // s/SPR_EVT_01 mot 1 cell 0: ONE wide part — child 0 (35x37), blend 4
  // (screen), alpha 255, scale 60/60, flip 0x10 (plain), angle 0, anchor (70,20).
  // MOVE (room-paint sweep): the part is SCALED, so the native box is CENTRED
  // (RotateEx leaf re-anchors 0x12 @0x4d698), not top-left. Anchor
  // (120+70,200+20) = (190,220) minus half the 21x22 box -> [180,209,21,22].
  // Move back means: the RotateEx `bl GM_CalcAnchor` stops re-anchoring.
  assert.equal(plans[0].parts.length, 1);
  assert.equal(plans[0].parts[0].op, 'drawEffect');
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  assert.deepEqual(audit, {
    slots: 2,
    images: 1,
    parts: 1,
    skipped: ['1:empty'],
    wide: [{
      slot: 0, id: 1, child: 0, blend: 4, blendName: 'screen', alpha255: 255,
      flip: 0x10, angle: 0, mirrorX: false, mirrorY: false,
      box: [180, 209, 21, 22], fallback: null,
    }],
    fallback: [],
  });
  // Screen over the transparent (black) canvas is the src identity: child 0
  // is fully opaque (1295/1295 staged), so all 21x22 nearest samples land.
  assert.equal(countAlpha(lcd.px, (a) => a !== 0), 21 * 22);
  const before = new Uint8ClampedArray(LCD_W * LCD_H * 4);
  assert.deepEqual(changedBox(before, lcd.px, LCD_W, LCD_H), [180, 209, 21, 22]);
  // Screen hand-spot through mot 3 cell 0 part 0: child 0 at 100% with flip
  // 0x10, so dst (190,220) samples staged tile (0,0) = (8,0,0).
  // Screen vs (96,96,96):
  //   R: 31-(30*19)//31 = 13 -> 107; G: 31-(31*19)//31 = 12 -> 97; B: 99.
  const slots3 = [{ id: 1, mot: 3, mode: 0, pos: 4, frame: 0, loaded: true }, null];
  const plans3 = planEffectSlots(slots3, {
    definition: (id) => resolver.definition(id),
    childMeta: realMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  // W0 child 0 plain @70,20 + W1 child 1 plain @-33,-48 + W0 20% V-flip.
  assert.equal(plans3[0].parts.length, 3);
  plans3[0].parts = [plans3[0].parts[0]];
  const grey = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(grey.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const audit3 = paintEffectSlots(grey.ctx, plans3, makeResolveDecoded(realMeta));
  assert.deepEqual(audit3.wide[0].box, [173, 202, 35, 37]);
  assert.equal(audit3.wide[0].mirrorX, false);
  assert.deepEqual(pixelAt(grey.px, LCD_W, 173, 202), [107, 97, 99, 255]);
});

test('rop2 effects paint: mot2 key pixels leave the backdrop intact', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  // Mot 2 cell 0: W0 child 0 (35x37, fully opaque staged) at 100% plain
  // @70,20 + W1 child 1 (52x43, 1229/2236 opaque staged) at 60% plain
  // @-33,-48. Boxes (173,202,35,37) and (72,140,31,25) CENTRED
  // (W1 is scaled: RotateEx leaf re-anchors 0x12 @0x4d698), disjoint.
  // MOVE (room-paint sweep): W1's old pin (87,152) assumed top-left.
  const slots = [{ id: 1, mot: 2, mode: 0, pos: 4, frame: 0, loaded: true }, null];
  const plans = planEffectSlots(slots, {
    definition: (id) => resolver.definition(id),
    childMeta: realMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  assert.equal(plans[0].parts.length, 2);
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before = Uint8ClampedArray.from(lcd.px);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  assert.deepEqual(audit.wide.map((entry) => entry.box), [[173, 202, 35, 37], [72, 140, 31, 25]]);
  assert.deepEqual(audit.wide.map((entry) => [entry.mirrorX, entry.mirrorY]), [[false, false], [false, false]]);
  assert.deepEqual(audit.fallback, []);
  // Independent recompute from the decoded child bytes: every dst pixel in
  // W1's box is EITHER untouched backdrop (key sample) OR the 565 screen of
  // the sampled src over the backdrop. The native stretcher convention
  // (step = idiv((sw<<10),dw)+1, src(i) = (i*step)>>10, 0x4d20c/0x4d228) is
  // duplicated here in three lines, deliberately.
  const ch1 = decodeStaged(realMeta(1)[1].src);
  const upscale5 = (v) => (v << 3) | (v >> 2);
  const upscale6 = (v) => (v << 2) | (v >> 4);
  const screen5 = (s, d) => 31 - Math.trunc(((31 - s) * (31 - d)) / 31);
  const stepU = Math.trunc((52 * 1024) / 31) + 1;
  const stepV = Math.trunc((43 * 1024) / 25) + 1;
  let keySamples = 0;
  let dataSamples = 0;
  for (let dy = 0; dy < 25; dy += 1) {
    for (let dx = 0; dx < 31; dx += 1) {
      const u = (dx * stepU) >> 10;
      const v = (dy * stepV) >> 10;
      const si = (v * 52 + u) * 4;
      const got = pixelAt(lcd.px, LCD_W, 72 + dx, 140 + dy);
      if (ch1.px[si + 3] === 0) {
        keySamples += 1;
        assert.deepEqual(got, [96, 96, 96, 255], `key sample must not touch dst (${dx},${dy})`);
      } else {
        dataSamples += 1;
        const sR = ch1.px[si] >> 3;
        const sB = ch1.px[si + 2] >> 3;
        const sG5 = (ch1.px[si + 1] >> 2) >> 1;
        assert.deepEqual(got, [
          upscale5(screen5(sR, 12)),
          upscale6(screen5(sG5, 12) << 1),
          upscale5(screen5(sB, 12)),
          255,
        ], `screen value mismatch (${dx},${dy})`);
      }
    }
  }
  assert.ok(keySamples > 0, 'child 1 must contribute key samples');
  assert.ok(dataSamples > 0, 'child 1 must contribute data samples');
  assert.equal(keySamples + dataSamples, 31 * 25);
  // No pixel outside either part box changed (key-aware: W1's own key
  // samples are the only in-box pixels still equal to the backdrop).
  for (let y = 0; y < LCD_H; y += 1) {
    for (let x = 0; x < LCD_W; x += 1) {
      const inW0 = x >= 173 && x < 208 && y >= 202 && y < 239;
      const inW1 = x >= 72 && x < 103 && y >= 140 && y < 165;
      if (!inW0 && !inW1) {
        assert.deepEqual(pixelAt(lcd.px, LCD_W, x, y), [96, 96, 96, 255], `outside pixel changed (${x},${y})`);
      }
    }
  }
  assert.ok(changedBox(before, lcd.px, LCD_W, LCD_H) !== null, 'parts must paint');
});

test('rop2 effects paint: EVT_00 top-row tiles multiply-mirror; 180-degree row draws with folded flip (@0x4b30c)', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  // The pack-2 opening still: every EVT_00 mot-0 cell ends in FOUR wide parts
  // over child 0 (63x63, fully opaque staged), blend 3 (multiply), alpha 255,
  // scale 100/100, at 63px-spaced anchors with (flip,angle) =
  // (0x10,0) (8,0) (8,180) (0x10,180). S04-03: the binary shows angle 180
  // IS drawn — GM_DrawImageBlendingRotateClip @0x4b30c folds the flip through
  // table @0x862a4 and reaches GM_DrawImageBlendingClip with transpose=0.
  // All four parts draw: a 2x2 multiply mosaic.
  const slots = [{ id: 0, mot: 0, mode: 1, pos: 4, frame: 0, loaded: true }, null];
  const plans = planEffectSlots(slots, {
    definition: (id) => resolver.definition(id),
    childMeta: realMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  const wideParts = plans[0].parts.filter((part) => part.op === 'drawEffect');
  assert.equal(wideParts.length, 4);
  plans[0].parts = wideParts;
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before = Uint8ClampedArray.from(lcd.px);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  assert.deepEqual(audit.fallback, []);
  assert.deepEqual(audit.skipped, ['1:empty']);
  assert.deepEqual(audit.wide.map((entry) => [
    entry.child, entry.blend, entry.blendName, entry.alpha255,
    entry.flip, entry.angle, entry.mirrorX, entry.mirrorY, entry.box,
  ]), [
    [0, 3, 'multiply', 255, 0x10, 0, false, false, [85, 212, 63, 63]],
    [0, 3, 'multiply', 255, 8, 0, true, false, [148, 212, 63, 63]],
    [0, 3, 'multiply', 255, 8, 180, false, true, [85, 275, 63, 63]],
    [0, 3, 'multiply', 255, 0x10, 180, true, true, [148, 275, 63, 63]],
  ]);
  // Union is BOTH ROWS (S04-03: 180° parts now draw).
  assert.deepEqual(changedBox(before, lcd.px, LCD_W, LCD_H), [85, 212, 126, 126]);
  // Hand-spots (565 multiply vs (96,96,96), d5 = 12): the tile's bright
  // corner (62,62) = (255,251,255) -> T = 12 -> (99,97,99); its dark corner
  // (0,0) = (66,65,66) -> T = 3 -> (24,24,24). Both rows mirror.
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 147, 274), [99, 97, 99, 255]);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 148, 274), [99, 97, 99, 255]);
  // The 180° row is now drawn: bottom row pixel should be multiply-blended, not backdrop
  assert.notDeepEqual(pixelAt(lcd.px, LCD_W, 85, 275), [96, 96, 96, 255], '180° row is drawn');
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 85, 212), [24, 24, 24, 255]);
  // Exact H symmetry across the top-row tile seam (over the visible overlap).
  for (let y = 212; y < 275; y += 1) {
    for (let u = 2; u < 63; u += 1) {
      assert.deepEqual(
        pixelAt(lcd.px, LCD_W, 85 + u, y),
        pixelAt(lcd.px, LCD_W, 148 + 62 - u, y),
        `H symmetry breaks at row ${y} offset ${u}`,
      );
    }
  }
  // Per-part isolation: all four parts paint exactly their own child box.
  const boxes = [[85, 212, 63, 63], [148, 212, 63, 63], [85, 275, 63, 63], [148, 275, 63, 63]];
  wideParts.forEach((part, index) => {
    const solo = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(solo.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    const soloBefore = Uint8ClampedArray.from(solo.px);
    const soloPlans = [{ slot: 0, id: 0, parts: [part] }];
    paintEffectSlots(solo.ctx, soloPlans, makeResolveDecoded(realMeta));
    assert.deepEqual(changedBox(soloBefore, solo.px, LCD_W, LCD_H), boxes[index]);
  });
  // Coverage on a transparent canvas: opaque count equals all four tiles (63x63 each).
  const clear = makeSoftwareCanvas(LCD_W, LCD_H);
  paintEffectSlots(clear.ctx, plans, makeResolveDecoded(realMeta));
  assert.equal(countAlpha(clear.px, (a) => a === 255), 3969 * 4);
  // Multiply over the opening's black backdrop is a no-op for all four tiles.
  const black = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(black.ctx, LCD_W, LCD_H, 'rgb(0,0,0)');
  const blackBefore = Uint8ClampedArray.from(black.px);
  paintEffectSlots(black.ctx, plans, makeResolveDecoded(realMeta));
  assert.deepEqual(changedBox(blackBefore, black.px, LCD_W, LCD_H), null);
});

test('rop2 effects paint: EVT_24 blend0 alpha ramp lerps in the 565 domain', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  // EVT_24 mot 0 ramps a 1x46 uniform line (child 2 = (148,89,74) everywhere
  // staged) at 100/200: cell 0 is W2 alpha 40 + two alpha-0 wides, cell 1 is
  // W2 alpha 80, cell 14 is W2 alpha 255 + two narrow parts. The line is
  // SCALED, so the native box is CENTRED (120,39,1,92) in all three cells
  // (MOVE, room-paint sweep: the old pin (120,85) assumed top-left).
  const planCell = (frame) => planEffectSlots(
    [{ id: 24, mot: 0, mode: 1, pos: 4, frame, loaded: true }, null],
    {
      definition: (id) => resolver.definition(id),
      childMeta: realMeta,
      lcdW: LCD_W, lcdH: LCD_H,
      maxFrame: (id, mot) => resolver.maxFrame(id, mot),
    },
  );
  // Alpha 0 is a native no-op (out = dst): cell 0's alpha-0 wide part alone
  // leaves the canvas untouched.
  const plans0 = planCell(0);
  const wide0 = plans0[0].parts.filter((part) => part.op === 'drawEffect');
  assert.equal(wide0.length, 3);
  plans0[0].parts = [wide0[1]];
  const lcd0 = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd0.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before0 = Uint8ClampedArray.from(lcd0.px);
  const audit0 = paintEffectSlots(lcd0.ctx, plans0, makeResolveDecoded(realMeta));
  assert.equal(audit0.wide[0].blend, 0);
  assert.equal(audit0.wide[0].blendName, 'copy');
  assert.equal(audit0.wide[0].alpha255, 0);
  assert.deepEqual(changedBox(before0, lcd0.px, LCD_W, LCD_H), null);
  // Alpha 80 over (96,96,96): R (18*10+12*21)>>5 = 13 -> 107;
  // G ((11<<1)*20+(12<<1)*42)>>6 = 22 -> 89 (green dst term is (dG5<<1) =
  // 24 here — the dst-green LSB drop is unobservable on this backdrop);
  // B (9*10+12*21)>>5 = 10 -> 82.
  const plans1 = planCell(1);
  plans1[0].parts = plans1[0].parts.filter((part) => part.op === 'drawEffect');
  const lcd1 = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd1.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before1 = Uint8ClampedArray.from(lcd1.px);
  const audit1 = paintEffectSlots(lcd1.ctx, plans1, makeResolveDecoded(realMeta));
  assert.deepEqual(audit1.wide[0].box, [120, 39, 1, 92]);
  assert.equal(audit1.wide[0].alpha255, 80);
  assert.deepEqual(pixelAt(lcd1.px, LCD_W, 120, 39), [107, 89, 82, 255]);
  assert.deepEqual(pixelAt(lcd1.px, LCD_W, 120, 130), [107, 89, 82, 255]);
  assert.deepEqual(changedBox(before1, lcd1.px, LCD_W, LCD_H), [120, 39, 1, 92]);
  // Independent full-box recompute from the decoded child bytes (native
  // stretcher step = idiv((46<<10),92)+1 = 513).
  const ch2 = decodeStaged(realMeta(24)[2].src);
  const stepV = Math.trunc((46 * 1024) / 92) + 1;
  for (let dy = 0; dy < 92; dy += 1) {
    const v = (dy * stepV) >> 10;
    const si = v * 4;
    const sR = ch2.px[si] >> 3;
    const sB = ch2.px[si + 2] >> 3;
    const sG6 = ch2.px[si + 1] >> 2;
    const oR = (sR * 10 + 12 * 21) >> 5;
    const oB = (sB * 10 + 12 * 21) >> 5;
    const oG6 = (((sG6 >> 1 << 1) * 20 + 24 * 42) >> 6);
    assert.deepEqual(pixelAt(lcd1.px, LCD_W, 120, 39 + dy), [
      (oR << 3) | (oR >> 2), (oG6 << 2) | (oG6 >> 4), (oB << 3) | (oB >> 2), 255,
    ], `blend0 ramp mismatch at row ${dy}`);
  }
  // Alpha 255 is the src identity.
  const plans14 = planCell(14);
  plans14[0].parts = plans14[0].parts.filter((part) => part.op === 'drawEffect');
  const lcd14 = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd14.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const audit14 = paintEffectSlots(lcd14.ctx, plans14, makeResolveDecoded(realMeta));
  assert.equal(audit14.wide[0].alpha255, 255);
  assert.deepEqual(pixelAt(lcd14.px, LCD_W, 120, 39), [148, 89, 74, 255]);
});

test('rop2 effects paint: blend table matches the native builder bytes', () => {
  assert.deepEqual(EFFECT_WIDE_BLEND_NAMES, {
    0: 'copy', 1: 'darken', 2: 'lighten', 3: 'multiply', 4: 'screen',
    5: 'blend5', 6: 'blend6', 7: 'add', 8: 'blend8', 9: 'blend9',
    10: 'blend10', 11: 'blend11', 12: 'blend12', 13: 'blend13',
    14: 'difference', 15: 'blend15', 16: 'gray', 17: 'invert',
  });
  // Spots below come from EXECUTING the real DM_SetBlendingTable565 bytes in
  // a minimal ARM emulator over all 32x32 inputs per mode (18/18 EXACT;
  // tables dumped to .analysis/rop2/blend-tables.json and checked in full
  // below). MOVE (room-paint sweep): the old sim-derived pins for modes 9
  // and 11 were wrong (9: 717/1024 mismatches; 11 le-term 450/1024 — the old
  // sim is self-inconsistent: sb_dispatch and [sp,#0x3c] share the one r3).
  // Move back means: the builder bytes change (they cannot — shipped ROM).
  assert.equal(effectBlendTableValue(0, 7, 29), 7);
  assert.equal(effectBlendTableValue(1, 9, 9), 9);
  assert.equal(effectBlendTableValue(1, 24, 8), 8);
  assert.equal(effectBlendTableValue(2, 24, 8), 24);
  assert.equal(effectBlendTableValue(2, 8, 24), 24);
  assert.equal(effectBlendTableValue(3, 31, 31), 31);
  assert.equal(effectBlendTableValue(3, 16, 16), 8);
  assert.equal(effectBlendTableValue(3, 0, 5), 0);
  assert.equal(effectBlendTableValue(3, 5, 0), 0);
  assert.equal(effectBlendTableValue(4, 0, 0), 0);
  assert.equal(effectBlendTableValue(4, 31, 0), 31);
  assert.equal(effectBlendTableValue(4, 0, 31), 31);
  assert.equal(effectBlendTableValue(4, 16, 16), 24);
  assert.equal(effectBlendTableValue(5, 0, 31), 30);
  assert.equal(effectBlendTableValue(5, 9, 9), 12);
  assert.equal(effectBlendTableValue(5, 31, 31), 31);
  assert.equal(effectBlendTableValue(6, 16, 16), 4);
  assert.equal(effectBlendTableValue(6, 0, 31), 31);
  assert.equal(effectBlendTableValue(6, 31, 0), 1);
  assert.equal(effectBlendTableValue(7, 10, 5), 15);
  assert.equal(effectBlendTableValue(7, 20, 20), 31);
  assert.equal(effectBlendTableValue(7, 0, 0), 0);
  assert.equal(effectBlendTableValue(8, 20, 20), 9);
  assert.equal(effectBlendTableValue(8, 0, 31), 0);
  assert.equal(effectBlendTableValue(9, 0, 0), 0);
  assert.equal(effectBlendTableValue(9, 20, 20), 29);
  assert.equal(effectBlendTableValue(9, 15, 31), 30);
  assert.equal(effectBlendTableValue(9, 31, 15), 31);
  assert.equal(effectBlendTableValue(10, 9, 9), 5);
  assert.equal(effectBlendTableValue(10, 20, 20), 24);
  assert.equal(effectBlendTableValue(10, 31, 15), 29);
  assert.equal(effectBlendTableValue(11, 0, 0), 0);
  assert.equal(effectBlendTableValue(11, 31, 31), 31);
  assert.equal(effectBlendTableValue(11, 17, 0), 4);
  assert.equal(effectBlendTableValue(11, 16, 31), 31);
  assert.equal(effectBlendTableValue(11, 16, 16), 16);
  assert.equal(effectBlendTableValue(11, 31, 0), 31);
  assert.equal(effectBlendTableValue(12, 9, 9), 9);
  assert.equal(effectBlendTableValue(12, 20, 5), 9);
  assert.equal(effectBlendTableValue(13, 9, 9), 0);
  assert.equal(effectBlendTableValue(13, 20, 20), 31);
  assert.equal(effectBlendTableValue(14, 2, 3), 1);
  assert.equal(effectBlendTableValue(14, 31, 0), 31);
  assert.equal(effectBlendTableValue(15, 9, 9), 13);
  assert.equal(effectBlendTableValue(15, 0, 1), 1);
  assert.equal(effectBlendTableValue(16, 29, 17), 0);
  assert.equal(effectBlendTableValue(17, 2, 3), 29);
  assert.equal(effectBlendTableValue(17, 31, 31), 0);
  // Slots outside 0..17 refuse to guess (the painter falls back, audited).
  assert.equal(effectBlendTableValue(18, 9, 9), null);
  assert.equal(effectBlendTableValue(63, 9, 9), null);
  // Full-table check against the emulator dump (18 modes x 32 x 32).
  const dumped = JSON.parse(fs.readFileSync(BLEND_TABLES_JSON, 'utf8'));
  for (let m = 0; m < 18; m += 1) {
    for (let s = 0; s < 32; s += 1) {
      for (let d = 0; d < 32; d += 1) {
        assert.equal(effectBlendTableValue(m, s, d), dumped[String(m)][s * 32 + d],
          `blend table mismatch mode ${m} s${s} d${d}`);
      }
    }
  }
});

test('rop2 effects paint: unsupported wide combos fall back audited', () => {
  const red = { width: 4, height: 3, px: new Uint8ClampedArray(4 * 3 * 4).fill(255) };
  for (let i = 0; i < red.px.length; i += 4) {
    red.px[i] = 200;
    red.px[i + 1] = 16;
    red.px[i + 2] = 16;
  }
  const widePart = (scale, arg6) => ({
    op: 'drawEffect', child: 0, x: 10, y: 20, anchorWidth: 4, anchorHeight: 3,
    mode: 0x10, scale, effectParams: { arg4: 100, arg5: 100, arg6, arg7: 255, p8: 0 },
  });
  // MOVE (room-paint sweep): blends 0..17 and angles {0,90,180,270} are all
  // exact now (blend 5/7/10 decoded, 90/270 transpose proven) — the fallback
  // only fires for corpus-unreachable combos: blend > 17, other angles,
  // unknown flip bytes. Src-over approximation at the native box, flagged in
  // the audit — never a guessed formula.
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  const before = Uint8ClampedArray.from(lcd.px);
  const audit = paintEffectSlots(
    lcd.ctx,
    [{ slot: 0, id: 99, parts: [widePart(18, 0)] }],
    () => red,
  );
  assert.deepEqual(audit.fallback, ['0:wide-0-fallback-blend-18']);
  assert.equal(audit.wide[0].fallback, 'blend-18');
  assert.equal(audit.wide[0].blendName, null);
  assert.deepEqual(audit.wide[0].box, [10, 20, 4, 3]);
  assert.deepEqual(changedBox(before, lcd.px, LCD_W, LCD_H), [10, 20, 4, 3]);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 10, 20), [200, 16, 16, 255]);
  // A 45-degree angle has no leaf mapping: same rule.
  const lcd2 = makeSoftwareCanvas(LCD_W, LCD_H);
  const audit2 = paintEffectSlots(
    lcd2.ctx,
    [{ slot: 0, id: 99, parts: [widePart(3, 45)] }],
    () => red,
  );
  assert.deepEqual(audit2.fallback, ['0:wide-0-fallback-angle-45-flip-16']);
  assert.equal(audit2.wide[0].fallback, 'angle-45-flip-16');
  assert.deepEqual(audit2.wide[0].box, [10, 20, 4, 3]);
  // An unknown flip byte: same rule.
  const lcd3 = makeSoftwareCanvas(LCD_W, LCD_H);
  const badFlip = { ...widePart(3, 0), mode: 0x07 };
  const audit3 = paintEffectSlots(
    lcd3.ctx,
    [{ slot: 0, id: 99, parts: [badFlip] }],
    () => red,
  );
  assert.deepEqual(audit3.fallback, ['0:wide-0-fallback-angle-0-flip-7']);
  assert.equal(audit3.wide[0].fallback, 'angle-0-flip-7');
});

test('rop2 effects paint: room 0 + op14 image + 50% overlay scores counts', () => {
  const { images, records, resolver, scenario } = loadPack2();
  const scene = scenario.byScene.get(scenario.firstSceneId);
  const bgName = backgroundName(scene.imageId);
  const bgRecord = records.get(bgName);
  const bgImg = images.get(bgRecord.imageIds[0]);
  const bg = decodeStaged(bgImg.src);
  const realMeta = realMetaFor(images, records);
  // First-park effect state, both slots live (frames from the VM oracle).
  const slots = [
    { id: 0, mot: 0, mode: 1, pos: 4, frame: 25, loaded: true },
    { id: 1, mot: 0, mode: 1, pos: 4, frame: 1, loaded: true },
  ];
  const plans = planEffectSlots(slots, {
    definition: (id) => resolver.definition(id),
    childMeta: realMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  lcd.ctx.drawImage(bg, 0, 0);
  const bgOpaque = countAlpha(lcd.px, (a) => a === 255);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  assert.equal(audit.slots, 2);
  assert.equal(audit.images, 2);
  assert.ok(audit.parts > 1);
  // S04-03: angle 180 parts now draw natively (GM_DrawImageBlendingRotateClip
  // @0x4b30c folds the flip and proceeds with transpose=0).
  assert.deepEqual(audit.skipped, []);
  assert.deepEqual(audit.fallback, []);
  // Slot 0's four multiply tiles are named in the audit; slot 1 mot 0 is the
  // empty cell (no wide entries).
  assert.equal(audit.wide.length, 4);
  for (const entry of audit.wide) {
    assert.equal(entry.slot, 0);
    assert.equal(entry.child, 0);
    assert.equal(entry.blend, 3);
    assert.equal(entry.blendName, 'multiply');
    assert.equal(entry.fallback, null);
  }
  const composedOpaque = countAlpha(lcd.px, (a) => a === 255);
  // Pinned union count: background + both slots, real staged pixels. Re-pin
  // only when staged art regenerates (same rule as the sprite-fidelity pins).
  // RE-PIN (opening-flower audit): 68231 -> 61087 is EXACTLY the two skipped
  // 180-degree quads (re-adding them through the preserved non-fx fold path
  // reproduces 68231; verified in the audit, not blind-pinned).
  assert.equal(audit.parts, 28); // slot 0 only; slot 1 mot 0 is the empty cell
  assert.equal(bgOpaque, 51139);
  // S04-03: all four multiply quads draw (including 180-degree row), bringing composed opaque count to 66039
  assert.equal(composedOpaque, 66039);
  // A 50%-alpha black overlay (ptone level 50, mode 0) is DM_FillRectAlphaRGB:
  // a 565 read-modify-write of the whole LCD (src/render/rop2/prim565.js) —
  // the RGB565 framebuffer has no alpha, so every pixel comes out opaque and
  // colors move toward black.
  const overlay = paintFadeOverlay(lcd.ctx, 0x000000, 50 / 100, LCD_W, LCD_H, 0);
  assert.deepEqual(overlay, { overlay: 'fade', color: 0, alpha: 0.5, mode: 0, w: LCD_W, h: LCD_H });
  assert.equal(countAlpha(lcd.px, (a) => a === 255), LCD_W * LCD_H);
  assert.equal(countAlpha(lcd.px, (a) => a > 0), LCD_W * LCD_H);
  // Ptone approximation audit: m!=0 records the mode (565-blend path).
  const approx = paintFadeOverlay(makeSoftwareCanvas(8, 8).ctx, 0x00e8196f, 1, 8, 8, 8);
  assert.equal(approx.mode, 8);
  // Mosaic over varied pixels: dims kept, block 2 visibly coarsens, audit cites.
  const before = Uint8ClampedArray.from(lcd.px);
  const mosaic = paintMosaicOverlay(lcd.ctx, 2, LCD_W, LCD_H, (w, h) => {
    const temp = makeSoftwareCanvas(w, h);
    return { canvas: temp, ctx: temp.ctx };
  });
  assert.deepEqual(mosaic, { overlay: 'mosaic', level: 2, w: LCD_W, h: LCD_H });
  assert.equal(lcd.width, LCD_W);
  assert.equal(lcd.height, LCD_H);
  let changed = 0;
  for (let i = 0; i < lcd.px.length; i += 4) {
    if (lcd.px[i] !== before[i] || lcd.px[i + 1] !== before[i + 1] || lcd.px[i + 2] !== before[i + 2]) changed += 1;
  }
  // RE-PIN (opening-flower audit): mosaic diff downstream of shifted centered tiles.
  // RE-PIN (primitives audit): 12443 -> 12074 is downstream of the 50% fade now
  // being the 565-exact DM_FillRectAlphaRGB (quantised pixels coarsen into
  // more equal neighbours); the mosaic path itself is unchanged.
  // RE-PIN (S04-03): 12074 -> 12082 downstream of 180-degree multiply tiles now drawing.
  assert.equal(changed, 12082);
});

function buildVmSession() {
  const mapsJson = JSON.parse(fs.readFileSync('public/assets2/maps.json', 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({
      ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings,
    });
  }
  const spritesJson = JSON.parse(fs.readFileSync('public/assets2/sprites.json', 'utf8'));
  const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
  const payloads = new Map((spritesJson.sprites || []).map((entry) => [entry.name, entry.payloadHex]));
  const resolver = createEvtSprResolver({
    containerNames: new Set(manifest.records.map((record) => record.name)),
    parseDefinition: (name) => {
      const hex = payloads.get(name);
      if (!hex) return null;
      return parseSpriteRecord(Uint8Array.from(Buffer.from(hex, 'hex')), name);
    },
  });
  const session = new RoP2GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
    evtSprResolver: resolver,
  });
  return { scenario, session };
}

function driveVmToDialogue(session, limit = 500) {
  let ticks = 0;
  while (session.wait !== 'dialogue') {
    assert.ok(ticks < limit, `no dialogue park within ${limit} ticks (wait=${session.wait})`);
    assert.equal(session.wait === 'select' || session.wait === 'popup', false, `unexpected ${session.wait} wait`);
    session.tick();
    ticks += 1;
  }
  return ticks;
}

test('rop2 effects paint: park-89 frames paint audited multiply tiles (VM-driven)', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  const { scenario, session } = buildVmSession();
  session.loadMap(scenario.firstSceneId);
  driveVmToDialogue(session);
  assert.equal(session.dialogue.textId, 88);
  session.advanceDialogue();
  driveVmToDialogue(session);
  // Textbox 89 is the reported one ("ppaeasa ... useumeul"): both slots still
  // loop mot 0 here (the op12 screen mots fire at later parks).
  assert.equal(session.dialogue.textId, 89);
  assert.equal(session.evtSpr[0].id, 0);
  assert.equal(session.evtSpr[0].mot, 0);
  assert.equal(session.evtSpr[1].id, 1);
  assert.equal(session.evtSpr[1].mot, 0);
  const plans = planEffectSlots(session.evtSpr, {
    definition: (id) => resolver.definition(id),
    childMeta: realMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  // Opening-real backdrop: the map-delete black fill.
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  paintMapDeleteFill(lcd.ctx, 0x000000, LCD_W, LCD_H);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  // S04-03: angle 180 parts now draw natively (GM_DrawImageBlendingRotateClip
  // @0x4b30c folds the flip and proceeds with transpose=0).
  assert.deepEqual(audit.skipped, []);
  assert.deepEqual(audit.fallback, []);
  assert.equal(audit.parts, plans[0].parts.length);
  // The audit names the child and blend of every wide part (4 entries: the
  // top-row multiply tiles plus the two natively-skipped bottom-row entries).
  assert.equal(audit.wide.length, 4);
  assert.deepEqual(audit.wide.map((entry) => [
    entry.slot, entry.child, entry.blend, entry.blendName, entry.alpha255,
  ]), [
    [0, 0, 3, 'multiply', 255],
    [0, 0, 3, 'multiply', 255],
    [0, 0, 3, 'multiply', 255],
    [0, 0, 3, 'multiply', 255],
  ]);
  assert.deepEqual(audit.wide.map((entry) => [entry.mirrorX, entry.mirrorY]), [
    [false, false], [true, false], [false, true], [true, true],
  ]);
  // In situ: the DRAWN tiles multiply over the narrow layer (they darken it —
  // the vignette — instead of painting grey). Recompute the full paint's tile
  // union from the narrow-only buffer + decoded tile bytes, per pixel.
  // (Never assert.deepEqual two full-frame buffers: the diff renderer OOMs.)
  const narrow = makeSoftwareCanvas(LCD_W, LCD_H);
  paintMapDeleteFill(narrow.ctx, 0x000000, LCD_W, LCD_H);
  const narrowPlans = plans.map((plan) => (
    plan.skipped ? plan : { ...plan, parts: plan.parts.filter((part) => part.op !== 'drawEffect') }
  ));
  paintEffectSlots(narrow.ctx, narrowPlans, makeResolveDecoded(realMeta));
  const tile = decodeStaged(realMeta(0)[0].src);
  const mul5 = (s, d) => Math.trunc((s * d) / 31);
  const up5 = (v) => (v << 3) | (v >> 2);
  const up6 = (v) => (v << 2) | (v >> 4);
  // S04-03: both rows draw (angle 180 folds flip and proceeds with transpose=0).
  const tileBoxes = [
    { bx: 85, by: 212, mx: false, my: false },
    { bx: 148, by: 212, mx: true, my: false },
    { bx: 85, by: 275, mx: false, my: true },
    { bx: 148, by: 275, mx: true, my: true },
  ];
  let modulated = 0;
  for (let y = 0; y < LCD_H; y += 1) {
    for (let x = 0; x < LCD_W; x += 1) {
      const holder = tileBoxes.find(({ bx, by }) => x >= bx && x < bx + 63 && y >= by && y < by + 63);
      const got = pixelAt(lcd.px, LCD_W, x, y);
      const ref = pixelAt(narrow.px, LCD_W, x, y);
      if (!holder) {
        assert.deepEqual(got, ref, `tile touched outside pixel (${x},${y})`);
        continue;
      }
      const u = holder.mx ? 62 - (x - holder.bx) : x - holder.bx;
      const v = holder.my ? 62 - (y - holder.by) : y - holder.by;
      const si = (v * 63 + u) * 4;
      assert.notEqual(tile.px[si + 3], 0, 'bug tile is fully opaque');
      const expected = [
        up5(mul5(tile.px[si] >> 3, ref[0] >> 3)),
        up6(mul5((tile.px[si + 1] >> 2) >> 1, (ref[1] >> 2) >> 1) << 1),
        up5(mul5(tile.px[si + 2] >> 3, ref[2] >> 3)),
        255,
      ];
      assert.deepEqual(got, expected, `in-situ multiply mismatch (${x},${y})`);
      if (got[0] !== ref[0] || got[1] !== ref[1] || got[2] !== ref[2]) modulated += 1;
    }
  }
  assert.ok(modulated > 0, 'tiles must modulate the narrow layer in this frame');
  // Across parks 89..93 the op12 screen mots go live: every wide entry stays
  // audited (child + blend named, never a fallback) and screen blends appear.
  const blends = new Set(audit.wide.map((entry) => entry.blend));
  for (const expected of [90, 91, 92, 93]) {
    session.advanceDialogue();
    driveVmToDialogue(session);
    assert.equal(session.dialogue.textId, expected);
    const parkPlans = planEffectSlots(session.evtSpr, {
      definition: (id) => resolver.definition(id),
      childMeta: realMeta,
      lcdW: LCD_W, lcdH: LCD_H,
      maxFrame: (id, mot) => resolver.maxFrame(id, mot),
    });
    const parkLcd = makeSoftwareCanvas(LCD_W, LCD_H);
    paintMapDeleteFill(parkLcd.ctx, 0x000000, LCD_W, LCD_H);
    const parkAudit = paintEffectSlots(parkLcd.ctx, parkPlans, makeResolveDecoded(realMeta));
    assert.deepEqual(parkAudit.fallback, [], `unexpected fallback at park ${expected}`);
    for (const entry of parkAudit.wide) {
      assert.ok(Number.isInteger(entry.child), `park ${expected}: child named`);
      assert.ok(typeof entry.blendName === 'string', `park ${expected}: blend named`);
      assert.equal(entry.fallback, null);
      blends.add(entry.blend);
    }
  }
  assert.ok(blends.has(3), 'multiply tiles paint in the window');
  assert.ok(blends.has(4), 'op12 screen mots paint in the window');
});

test('rop2 effects paint: 90/270 transpose geometry + mirror table are exact', () => {
  // Synthetic 4x3 src: r5 = u+4 (down-column code), b5 = v+8 (across code),
  // g = 0. All pixels nonzero-565 (no key skips). Blend 0 copy + alpha 255
  // reads the mapping back byte-exact through the 565 round-trip.
  const sw = 4;
  const sh = 3;
  const px = new Uint8ClampedArray(sw * sh * 4);
  for (let v = 0; v < sh; v += 1) {
    for (let u = 0; u < sw; u += 1) {
      const i = (v * sw + u) * 4;
      px[i] = (u + 4) << 3;
      px[i + 1] = 0;
      px[i + 2] = (v + 8) << 3;
      px[i + 3] = 255;
    }
  }
  const img = { width: sw, height: sh, px };
  const upscale5 = (v) => (v << 3) | (v >> 2);
  const run = (flip, angle) => {
    const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(0,0,0)');
    // Native footprint at 100%: 3x4 top-left (drawSpriteCell boxW/boxH).
    const part = {
      op: 'drawEffect', child: 0, x: 10, y: 20, left: 10, top: 20,
      anchorWidth: 4, anchorHeight: 3, boxW: 3, boxH: 4,
      mode: flip, scale: 0, alpha255: 255, angle, transposed: true,
      effectParams: { arg4: 100, arg5: 100, arg6: angle, arg7: 255, p8: 0 },
    };
    const audit = paintEffectSlots(lcd.ctx, [{ slot: 0, id: 7, parts: [part] }], () => img);
    assert.deepEqual(audit.fallback, []);
    return lcd;
  };
  // 90, flip 0x10 -> (id,V): dst(X,Y) = src(u=Y, v=2-X).
  const lcd90 = run(0x10, 90);
  const filled = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(filled.ctx, LCD_W, LCD_H, 'rgb(0,0,0)');
  assert.deepEqual(changedBox(filled.px, lcd90.px, LCD_W, LCD_H), [10, 20, 3, 4]);
  assert.deepEqual(pixelAt(lcd90.px, LCD_W, 10, 20), [upscale5(4), 0, upscale5(10), 255]);
  assert.deepEqual(pixelAt(lcd90.px, LCD_W, 12, 23), [upscale5(7), 0, upscale5(8), 255]);
  // 270, flip 0x10 -> fold 0x0c -> (H,id): dst(X,Y) = src(u=3-Y, v=X).
  const lcd270 = run(0x10, 270);
  assert.deepEqual(changedBox(filled.px, lcd270.px, LCD_W, LCD_H), [10, 20, 3, 4]);
  assert.deepEqual(pixelAt(lcd270.px, LCD_W, 10, 20), [upscale5(7), 0, upscale5(8), 255]);
  assert.deepEqual(pixelAt(lcd270.px, LCD_W, 12, 23), [upscale5(4), 0, upscale5(10), 255]);
  // 90, flip 8 -> (H,V): dst(X,Y) = src(u=3-Y, v=2-X).
  const lcd90h = run(8, 90);
  assert.deepEqual(pixelAt(lcd90h.px, LCD_W, 10, 20), [upscale5(7), 0, upscale5(10), 255]);
  assert.deepEqual(pixelAt(lcd90h.px, LCD_W, 12, 23), [upscale5(4), 0, upscale5(8), 255]);
});

test('rop2 effects paint: blend 16 renders gray, alpha ignored', () => {
  const px = new Uint8ClampedArray([
    255, 255, 255, 255, 8, 0, 0, 255,
    0, 0, 0, 0, 200, 100, 50, 255,
  ]);
  const img = { width: 2, height: 2, px };
  const run = (alpha255) => {
    const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    const part = {
      op: 'drawEffect', child: 0, x: 10, y: 20, left: 10, top: 20,
      anchorWidth: 2, anchorHeight: 2, boxW: 2, boxH: 2,
      mode: 0x10, scale: 16, alpha255, angle: 0, transposed: false,
      effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: alpha255, p8: 0x40 },
    };
    const audit = paintEffectSlots(lcd.ctx, [{ slot: 0, id: 19, parts: [part] }], () => img);
    assert.deepEqual(audit.fallback, []);
    assert.equal(audit.wide[0].blendName, 'gray');
    return lcd;
  };
  // White -> sum 2000, gray8 250 -> (31,62,31) -> (255,251,255).
  // (8,0,0) -> sum 24, gray8 3 -> black, PAINTED (not a skip: the alpha-0
  // pixel keeps the backdrop instead). (200,100,50) -> sum 1048, gray8 131
  // -> r5 16, g6 32, b5 16 -> (132,130,132).
  const lcd = run(255);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 10, 20), [255, 251, 255, 255]);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 11, 20), [0, 0, 0, 255]);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 10, 21), [96, 96, 96, 255]);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 11, 21), [132, 130, 132, 255]);
  // Alpha 0 does NOT no-op gray (no alpha slot on the gray path).
  const lcd0 = run(0);
  assert.deepEqual(pixelAt(lcd0.px, LCD_W, 10, 20), [255, 251, 255, 255]);
  assert.deepEqual(pixelAt(lcd0.px, LCD_W, 11, 21), [132, 130, 132, 255]);
});

test('rop2 effects paint: green lerp drops the dst-green LSB (odd backdrop)', () => {
  // src (8,4,8), blend 0, alpha 80 over backdrop (96,100,96): dG6 = 25
  // (odd) but the native term is (dG5<<1) = 24, so oG6 = (0+24*42)>>6 =
  // 15 -> 60 (the old dG6 read gives 16 -> 65).
  const img = { width: 1, height: 1, px: new Uint8ClampedArray([8, 4, 8, 255]) };
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(96,100,96)');
  const part = {
    op: 'drawEffect', child: 0, x: 10, y: 20, left: 10, top: 20,
    anchorWidth: 1, anchorHeight: 1, boxW: 1, boxH: 1,
    mode: 0x10, scale: 0, alpha255: 80, angle: 0, transposed: false,
    effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: 80, p8: 0 },
  };
  paintEffectSlots(lcd.ctx, [{ slot: 0, id: 7, parts: [part] }], () => img);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 10, 20), [66, 60, 66, 255]);
});

// S04-02: native EventMgr_drawEffSprite @0x3be48 draws the stored frame
// THEN advances (@0x3bf3c draw, @0x3bf40 store, @0x3bf60 increment).
// The port must snapshot drawnFrame before stepping, and planEffectSlots
// must use it. Similarly, EventMgr_drawFocusLine @0x3bb84 draws at
// @0x3bbe0 then increments at @0x3bbe4.
test('rop2 effects: stepEvtSprSlots snapshots drawnFrame before advancing (native draw-then-step order @0x3bf3c/@0x3bf40)', () => {
  const { resolver } = loadPack2();
  const { scenario, session } = buildVmSession();
  session.loadMap(scenario.firstSceneId);
  driveVmToDialogue(session);
  // Both slots are now loaded and looping.
  const slot0 = session.evtSpr[0];
  assert.ok(slot0, 'slot 0 loaded');
  assert.ok(slot0.loaded, 'slot 0 loaded=true');
  // Record the frame before stepping.
  const frameBefore = slot0.frame & 0xff;
  // Step once.
  session.stepEvtSprSlots();
  // drawnFrame should be the pre-step frame.
  assert.equal(slot0.drawnFrame, frameBefore, 'drawnFrame snapshots the pre-step cell');
  // The stored frame should have advanced past the drawn frame.
  assert.notEqual(slot0.frame & 0xff, frameBefore, 'frame counter advances after snapshot');
  // planEffectSlots should use the snapshot for non-held slots.
  const plans = planEffectSlots(session.evtSpr, {
    definition: (id) => resolver.definition(id),
    childMeta: (id) => {
      const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
      const images = new Map(manifest.images.map((img) => [img.id, img]));
      const record = manifest.records.find((r) => r.name === effectImageRecordName(id));
      return record ? (record.imageIds || []).map((child) => ({ width: (images.get(child) || {}).width || 1, height: (images.get(child) || {}).height || 1, src: '', id: child })) : null;
    },
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
  });
  const p0 = plans.find((p) => p.slot === 0);
  assert.ok(p0 && !p0.skipped, 'slot 0 planned');
  assert.equal(p0.drawn, frameBefore, 'planEffectSlots draws the pre-step snapshot cell');
});

test('rop2 effects: stepFocusLine snapshots drawnFrame before advancing (native draw-then-step order @0x3bbe0/@0x3bbe4)', () => {
  const { scenario, session } = buildVmSession();
  session.loadMap(scenario.firstSceneId);
  driveVmToDialogue(session);
  // Manually enable the focus line with a loadable resolver (SPR_CCTR has 5 frames).
  session.focusLine.active = true;
  session.focusLine.loaded = true;
  session.focusLine.frame = 0;
  session.focusLineResolver = { loadable: () => true, maxFrame: () => 4 };
  const frameBefore = session.focusLine.frame & 0xff;
  session.stepFocusLine();
  assert.equal(session.focusLine.drawnFrame, frameBefore,
    'focus line drawnFrame snapshots before step');
  assert.notEqual(session.focusLine.frame & 0xff, frameBefore,
    'focus line frame advances after snapshot');
});

// ORIGINAL-BUG P2-S03-09: EventMgr_Render @0x3fb08 calls drawScreenEffect at @0x3fbe8
// (pass 0), and if isTalkState == 1 (@0x3fbec), calls drawScreenEffect again at @0x3fde0
// (pass 1) before drawText @0x3fdf4.
test('rop2 effects: talk frames snapshot and composite double effect pass (ORIGINAL-BUG P2-S03-09 @0x3fbe8/@0x3fde0)', () => {
  const { scenario, session } = buildVmSession();
  session.loadMap(scenario.firstSceneId);
  driveVmToDialogue(session);
  const slot0 = session.evtSpr[0];
  assert.ok(slot0 && slot0.loaded, 'slot 0 loaded');
  assert.equal(session.isTalkState(), true, 'session is in talk state');

  slot0.frame = 0;
  const frameStart = slot0.frame & 0xff;
  session.advanceEvtSprFrame();
  // In talk state, slot stepped twice: drawnPasses has [frameStart, frameStart + 1]
  assert.ok(Array.isArray(slot0.drawnPasses), 'drawnPasses array recorded');
  assert.equal(slot0.drawnPasses.length, 2, 'talk state records 2 passes');
  assert.equal(slot0.drawnPasses[0], frameStart, 'pass 0 drawn frame');
  assert.equal(slot0.drawnPasses[1], (frameStart + 1) & 0xff, 'pass 1 drawn frame');
  assert.equal(slot0.frame & 0xff, (frameStart + 2) & 0xff, 'frame counter advanced twice');

  // Verify planEffectSlots supports both passes
  const { resolver } = loadPack2();
  const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
  const images = new Map(manifest.images.map((img) => [img.id, img]));
  const childMeta = (id) => {
    const record = manifest.records.find((r) => r.name === effectImageRecordName(id));
    return record ? (record.imageIds || []).map((child) => ({
      width: (images.get(child) || {}).width || 1, height: (images.get(child) || {}).height || 1, src: '', id: child,
    })) : null;
  };
  const plans0 = planEffectSlots(session.evtSpr, {
    definition: (id) => resolver.definition(id),
    childMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
    passIndex: 0,
  });
  const plans1 = planEffectSlots(session.evtSpr, {
    definition: (id) => resolver.definition(id),
    childMeta,
    lcdW: LCD_W, lcdH: LCD_H,
    maxFrame: (id, mot) => resolver.maxFrame(id, mot),
    passIndex: 1,
  });
  assert.equal(plans0[0].drawn, frameStart, 'plan 0 uses pass 0 frame');
  assert.equal(plans1[0].drawn, (frameStart + 1) & 0xff, 'plan 1 uses pass 1 frame');
});

// S04-05: EventMgr_Render @0x3fb08 applies PTone over the complete event frame
// (@0x3fc30..0x3fc84 / @0x3fd94..0x3fdd8), AFTER drawText @0x3fdf4 and
// menu/popup chrome. Dialogue text, faces and frame must receive the tint.
test('rop2 effects: held PTone tints dialogue glyphs over the complete event frame (S04-05 @0x3fdf4/@0x3fc34)', () => {
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  // White dialogue glyph on canvas:
  lcd.ctx.fillStyle = '#ffffff';
  lcd.ctx.fillRect(50, 50, 10, 10);
  const before = pixelAt(lcd.px, LCD_W, 50, 50);
  assert.deepEqual(before, [255, 255, 255, 255]);

  // Apply held PTone mode 10, level 90, color 0x008000 (shipped scene 27 timeout):
  const ptoneState = { on: 1, mode: 10, level: 90, color: 0x008000, target: 100 };
  const audit = paintRoP2PTone(lcd.ctx, ptoneState, LCD_W, LCD_H);
  assert.equal(audit.overlay, 'fade');
  assert.equal(audit.mode, 10);

  const after = pixelAt(lcd.px, LCD_W, 50, 50);
  const r5 = after[0] >> 3;
  const g6 = after[1] >> 2;
  const b5 = after[2] >> 3;
  const w565 = (r5 << 11) | (g6 << 5) | b5;
  assert.equal(w565, 0xf79e, 'white glyph tinted to 565 0xf79e by PTone');
});

test('rop2 effects: host order renderRoom -> dialogue/overlays -> paintPTone defers tone to overlay full frame (S04-05 @0x3fdf4/@0x3fc30)', () => {
  const appSrc = fs.readFileSync('src/app.js', 'utf8');
  const repaintBlock = appSrc.slice(
    appSrc.indexOf('async function rop2RepaintNow('),
    appSrc.indexOf('async function rop2MovieSkipArm(')
  );
  // S11-05 adds the optional frameOwnerHold flag for the confirming GameFrame
  // pass; gameFrame/ptone ownership is unchanged.
  assert.match(repaintBlock, /await rop2\.renderRoom\(\{\s*gameFrame:\s*!rop2Qm\.open,\s*ptone:\s*false(?:,\s*frameOwnerHold:\s*[^}]*)?\s*\}\)/,
    'rop2RepaintNow defers PTone during renderRoom with ptone: false');
  const renderRoomIdx = repaintBlock.indexOf('await rop2.renderRoom');
  const dialogueIdx = repaintBlock.indexOf('rop2.paintDialogue(');
  const overlaysIdx = repaintBlock.indexOf('paintRoP2Overlays()');
  const ptoneIdx = repaintBlock.indexOf('rop2.paintPTone()');
  assert.ok(renderRoomIdx !== -1 && dialogueIdx !== -1 && overlaysIdx !== -1 && ptoneIdx !== -1, 'all stages present');
  assert.ok(renderRoomIdx < dialogueIdx, 'host order: renderRoom runs before dialogue');
  assert.ok(dialogueIdx < overlaysIdx, 'host order: dialogue runs before overlays');
  assert.ok(overlaysIdx < ptoneIdx, 'host order: overlays run before paintPTone');
});

// ORIGINAL-BUG P2-S04-06: Map_setToneAlpha @0x5cd7c and Map_drawMap @0x60400 pass
// tone alpha to DM_FillRectBlendingAlphaRGB @0x34024 without a zero-alpha guard.
// Fixed-point weights 31/62 still darken destination channels and drop the low green
// bit at alpha=0 (565 destination 0x5ab5 becomes 0x5274).
test('rop2 effects: zero-alpha camera tone darkens framebuffer (ORIGINAL-BUG P2-S04-06 @0x60400/@0x34024)', () => {
  const lcd = makeSoftwareCanvas(1, 1);
  // 565 0x5ab5 (R=11, G=21, B=21) expanded to 8-bit:
  lcd.px[0] = 90;
  lcd.px[1] = 85;
  lcd.px[2] = 173;
  lcd.px[3] = 255;
  const before = pixelAt(lcd.px, 1, 0, 0);
  const wBefore = ((before[0] >> 3) << 11) | ((before[1] >> 2) << 5) | (before[2] >> 3);
  assert.equal(wBefore, 0x5ab5, 'initial pixel is 565 0x5ab5');

  const audit = paintCameraFxOverlay(lcd.ctx, {
    kind: 'tone', exact: true, box: [0, 0, 1, 1], color: 0xffffff, alpha255: 0, mode: 4,
  });
  assert.equal(audit.overlay, 'tone');

  const after = pixelAt(lcd.px, 1, 0, 0);
  const wAfter = ((after[0] >> 3) << 11) | ((after[1] >> 2) << 5) | (after[2] >> 3);
  assert.equal(wAfter, 0x5274, 'nominal alpha 0 darkens 0x5ab5 to 0x5274 due to fixed-point weights 31/62');
});

// S04-V02: SP_loadSprite @0x72440 called by EventMgr_loadEvtSpr @0x3e878
// unconditionally resets the counter at slot+0x44 to 0 (@0x72a1c mov r3, #0; strb r3, [r0, #0x38]).
// Reused or reloaded effect slots must restart their counter at 0 instead of inheriting stale frames.
test('rop2 effects: loadEvtSpr resets frame counter to zero unconditionally (S04-V02 @0x3e878/@0x72a1c)', () => {
  const { scenario, session } = buildVmSession();
  session.loadMap(scenario.firstSceneId);

  // Load effect 1 into slot 0
  session.loadEvtSpr(1, 0, 1, 4);
  assert.equal(session.evtSpr[0].frame, 0, 'initial frame is 0');

  // Advance frame to 10
  session.evtSpr[0].frame = 10;
  session.evtSprCount = 0; // simulate slot being freed/reset for reload

  // Reload slot 0 with effect 24
  session.loadEvtSpr(24, 0, 0, 4);
  assert.equal(session.evtSpr[0].frame, 0, 'reloaded slot restarts frame at 0, not stale 10');
});

// S04-01: SP_drawSprite's narrow-part path @0x72228-0x722f0 takes the render
// type ((b0>>5)&3) to the DM_DrawImageMirror flip word: type 1 -> 8
// (@0x7227c `cmp #1` / @0x72280 `moveq r0,#8`), type 2/3 -> 4 (@0x72284
// `movne r0,#4`), then `bl DM_DrawImageMirror` @0x722f0 with the same
// anchor 0x12 box (@0x7228c). GM_DrawImageMirrorClip565's leaves walk the
// opposite sample order inside that box: flip 8 @0x51d84 (H, dst ptr -=2),
// flip 4 @0x51c88 (V, rows start at height-1). EVT_02 is the only shipped
// effect sprite with such parts (20 of them, all in the op63 udada flash);
// the EvtSpr painter rendered every narrow part with a plain blit.
test('rop2 effects paint: narrow type-1/2 parts blit mirrored about their own box (S04-01 @0x72274-0x722f0)', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  const planCell = (frame) => planEffectSlots(
    [{ id: 2, mot: 0, mode: 1, pos: 4, frame, loaded: true }, null],
    {
      definition: (id) => resolver.definition(id),
      childMeta: realMeta,
      lcdW: LCD_W, lcdH: LCD_H,
      maxFrame: (id, mot) => resolver.maxFrame(id, mot),
    },
  );
  const paintOnePart = (part) => {
    const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
    const audit = paintEffectSlots(lcd.ctx, [{ slot: 0, id: 2, parts: [part] }], makeResolveDecoded(realMeta));
    assert.deepEqual(audit.skipped, []);
    assert.deepEqual(audit.wide, []);
    return lcd;
  };
  // Source-over the transparent oracle canvas: alpha-0 samples are skipped,
  // everything else lands at its (possibly mirrored) sample.
  const expectSource = (img, u, v) => {
    const i = (v * img.width + u) * 4;
    const a = img.px[i + 3];
    if (a === 0) return [0, 0, 0, 0];
    return [Math.round((img.px[i] * a) / 255), Math.round((img.px[i + 1] * a) / 255), Math.round((img.px[i + 2] * a) / 255), a];
  };
  const checkPart = (part, axis) => {
    const img = decodeStaged(realMeta(2)[part.child].src);
    const lcd = paintOnePart(part);
    assert.equal(part.width, img.width);
    assert.equal(part.height, img.height);
    let keyPixels = 0;
    let movedPixels = 0;
    for (let v = 0; v < img.height; v += 1) {
      for (let u = 0; u < img.width; u += 1) {
        const su = axis === 'h' ? img.width - 1 - u : u;
        const sv = axis === 'v' ? img.height - 1 - v : v;
        const expected = expectSource(img, su, sv);
        const got = pixelAt(lcd.px, LCD_W, part.left + u, part.top + v);
        assert.deepEqual(got, expected,
          `part op=${part.op} mode=${part.mode} child=${part.child} (${u},${v})`);
        if (expected[3] === 0) keyPixels += 1;
        const plain = expectSource(img, u, v);
        if (plain[0] !== expected[0] || plain[1] !== expected[1] || plain[2] !== expected[2] || plain[3] !== expected[3]) movedPixels += 1;
      }
    }
    assert.ok(keyPixels > 0, `child ${part.child} must keep its key pixels (zero-skip)`);
    assert.ok(movedPixels > 0, `child ${part.child} must be asymmetric so the mirror is observable`);
  };
  // Cell 1 (mot 0) carries six mirrored narrow parts: t1 children (flip 8) and
  // t2 children (flip 4).
  const cell1 = planCell(1);
  assert.equal(cell1[0].drawnCell, 1);
  const mirrored = cell1[0].parts.filter((part) => part.op === 'drawImageMirror');
  assert.equal(mirrored.length, 6);
  assert.deepEqual(mirrored.map((part) => part.mode), [8, 8, 4, 4, 8, 8]);
  checkPart(mirrored[0], 'h'); // type 1: flip 8 (horizontal)
  assert.equal(mirrored[0].mirror, true);
  checkPart(mirrored[2], 'v'); // type 2: flip 4 (vertical)
  // Type-0 narrow parts keep the plain DM_DrawImage blit (flip word 0x10 at
  // 0x72360-0x72364) — only the mirror types flip.
  const cell0 = planCell(0);
  const plainPart = cell0[0].parts.find((part) => part.op === 'drawImage');
  assert.ok(plainPart, 'cell 0 has a plain narrow part');
  const plainImg = decodeStaged(realMeta(2)[plainPart.child].src);
  const plainLcd = paintOnePart(plainPart);
  for (let v = 0; v < plainImg.height; v += 1) {
    for (let u = 0; u < plainImg.width; u += 1) {
      assert.deepEqual(pixelAt(plainLcd.px, LCD_W, plainPart.left + u, plainPart.top + v),
        expectSource(plainImg, u, v), `plain narrow part (${u},${v})`);
    }
  }
});

