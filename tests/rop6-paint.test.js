/** RoP6 (회색도시 2) scene-paint proofs: the talk portrait (cut + origin), the
 * touch ring at every step, and the field ops — painted into software rasters
 * from REAL staged bytes and proven by PIXELS, never counts (trap 7).
 *
 * Settles the loop lane's PORTRAIT_FRAME / PORTRAIT_ORIGIN refusals
 * (AO-play4 §AM) and paints the ring/field ops it publishes but never draws
 * (AO §AH). Record: `.analysis/rop6/audit/AY-paint.md`. Every guest address is
 * re-derived this round against libmyst2.original.4a6c17d3.arm32.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { parseRoP6CostumeCatalog, roP6CostumeLayerSet } from '../src/render/rop6/costume.js';
import { applyRoP6LinkFx, freshRoP6Fx, parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';
import { parseRoP6Tables } from '../src/game/rop6/tables.js';
import { decodeRoP6File } from '../src/game/rop6/script.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import {
  createRoP6FieldView,
  parseRoP6Field,
  roP6FieldSceneOps,
  roP6FieldSetTouchEffect,
  roP6FieldStepTouchEffect,
  roP6FieldTouchCutCounts,
  ROP6_FIELD_TOUCH_SET,
} from '../src/render/rop6/field.js';
import {
  paintRoP6CutOp,
  paintRoP6FieldOps,
  paintRoP6Portrait,
  roP6CostumeCutTick,
  roP6PortraitCut,
  roP6PortraitFlip,
  roP6PortraitOrigin,
  roP6PortraitPlan,
  roP6PortraitRev,
  roP6PortraitSlideOffset,
  roP6PortraitSlotTick,
  roP6TalkOp129Args,
  ROP6_PORTRAIT_FLAGS,
  ROP6_PORTRAIT_MOTIONS,
  ROP6_PORTRAIT_SLOT_PCT,
} from '../src/render/rop6/paint.js';
import {
  createRoP6EffectManager,
  createRoP6EffSprTable,
  describeRoP6LoadEffSpr,
  roP6EffectFromOp,
  roP6EffSprRealIdx,
  roP6FocusLineRes,
  roP6FocusLineSubtype,
  roP6QuickScrollLineRes,
  ROP6_EFFSPR_SETMAP,
  ROP6_FOCUSLINE_SUBTYPES,
  ROP6_QUICKSCROLLLINE_SUBTYPES,
} from '../src/render/rop6/effects.js';
import {
  paintRoP6FramePlanned,
  paintRoP6ImageFontPlanned,
  planRoP6Frame,
  planRoP6ImageFont,
  roP6SpriteGroupSlotForState,
  roP6SpriteGroupSlotsFromTail,
  ROP6_IMAGEFONT_POPUP,
} from '../src/render/rop6/frame.js';
import { planRoP6SaveLoadCorner } from '../src/render/rop6/saveload-paint.js';
import {
  createRoP6FontSize,
  fontSizeRoP6,
  parseRoP6TagRuns,
  roP6MonoAlphaTick,
  roP6MonoAnchor,
  ROP6_FONT_DEFAULT_SIZE,
  ROP6_TEXT_PALETTE,
} from '../src/render/rop6/text.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

// ---- staged bytes (sync) ----
const CAT = parseRoP6CostumeCatalog({
  info: new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'costume.png', '0.bin'))),
  records: Array.from({ length: 28 }, (_, k) => new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'costume.png', `1_${k}.bin`)))),
});
const TABLES = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));
const CORPUS = decodeRoP6File(
  new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'script000.png', 'container.bin'))),
  { decompress: (p) => decompressLzmaAlone(p) },
);
const SPR = new Map(); // spriteSetNo -> parsed (base + matched + field + ring)
function sprOf(set) {
  if (!SPR.has(set)) SPR.set(set, parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'sprite.png', `1_${set}.bin`))), set));
  return SPR.get(set);
}
function modelIdxOfChar(charId) {
  const s13 = TABLES.sheets.SET_13;
  return new DataView(s13.rows.buffer, s13.rows.byteOffset + charId * s13.stride, s13.stride).getInt16(6, true);
}

// ---- software raster (axis-aware: translate + +-1 flip + 1:1 blits) ----
function makeRaster(width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  const ctm = { a: 1, d: 1, e: 0, f: 0 };
  let state = { globalAlpha: 1, fillStyle: 'rgba(0,0,0,1)' };
  const stack = [];
  function blendAt(idx, src) {
    const sa = (src[3] / 255) * state.globalAlpha;
    const da = data[idx + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) { data[idx] = data[idx + 1] = data[idx + 2] = data[idx + 3] = 0; return; }
    for (let k = 0; k < 3; k += 1) data[idx + k] = Math.round((src[k] * sa + data[idx + k] * da * (1 - sa)) / oa);
    data[idx + 3] = Math.round(oa * 255);
  }
  const ctx = {
    canvas: { width, height },
    save() { stack.push({ c: { ...ctm }, s: { ...state } }); },
    restore() { const p = stack.pop(); if (p) { Object.assign(ctm, p.c); state = { ...p.s }; } },
    translate(tx, ty) { ctm.e += ctm.a * tx; ctm.f += ctm.d * ty; },
    scale(sx, sy) { ctm.a *= sx; ctm.d *= sy; },
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v) { state.globalAlpha = v; },
    drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) {
      const srcW = src.width ?? src.w;
      const srcH = src.height ?? src.h;
      if (dx === undefined) { dx = sx; dy = sy; sx = 0; sy = 0; sw = srcW; sh = srcH; dw = sw; dh = sh; }
      const rgba = src.rgba || src.data;
      for (let j = 0; j < sh; j += 1) for (let i = 0; i < sw; i += 1) {
        const du = dx + ((i + 0.5) * dw) / sw;
        const dv = dy + ((j + 0.5) * dh) / sh;
        const fx = Math.floor(ctm.a * du + ctm.e);
        const fy = Math.floor(ctm.d * dv + ctm.f);
        if (fx < 0 || fy < 0 || fx >= width || fy >= height) continue;
        const q = ((sy + j) * srcW + (sx + i)) * 4;
        blendAt((fy * width + fx) * 4, [rgba[q], rgba[q + 1], rgba[q + 2], rgba[q + 3]]);
      }
    },
  };
  const ink = () => {
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) n += 1;
    return n;
  };
  return { ctx, data, ink, px: (x, y) => Array.from(data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)) };
}

// ---- async image deps (preloaded per test; missing = null = engine NULL-skip) ----
function makeDeps() {
  const loader = createRop6AssetLoader({ fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  const cache = new Map(); // `${set}:${img}` -> {w,h,rgba}|null
  return {
    loader,
    async preload(pairs) {
      for (const [set, img] of pairs) {
        const k = `${set}:${img}`;
        if (cache.has(k)) continue;
        try {
          cache.set(k, await loader.loadImage(set, img));
        } catch {
          cache.set(k, null);
        }
      }
    },
    image: (set, img) => (cache.has(`${set}:${img}`) ? cache.get(`${set}:${img}`) : null),
    stats: () => ({ cached: cache.size, missing: [...cache.values()].filter((v) => v === null).length }),
  };
}

/* ---------------- 1. origin ---------------- */

test('paint: portrait origin pins (T5 slots @0x7B1314, Y=viewH, refusals)', () => {
  assert.deepEqual([...ROP6_PORTRAIT_SLOT_PCT], [20, 35, 50, 65, 80], 'T5 = 5 bytes @0x7B1314');
  assert.deepEqual(roP6PortraitOrigin(0, 1280, 768), { x: 256, y: 768, placed: true });
  assert.deepEqual(roP6PortraitOrigin(1, 1280, 768), { x: 448, y: 768, placed: true });
  assert.deepEqual(roP6PortraitOrigin(2, 1280, 768), { x: 640, y: 768, placed: true });
  assert.deepEqual(roP6PortraitOrigin(3, 1280, 768), { x: 832, y: 768, placed: true });
  assert.deepEqual(roP6PortraitOrigin(4, 1280, 768), { x: 1024, y: 768, placed: true });
  assert.deepEqual(roP6PortraitOrigin(2, 1280, 768, { charPosY: -12 }), { x: 640, y: 756, placed: true }, 'Y = h + charPos @0x161a4c');
  assert.deepEqual(roP6PortraitOrigin(8, 1280, 768), { x: 0, y: 768, placed: false }, 'slot 8: outside the 0..4 draw loop @0x161b26, X = box.x = 0 @0x161a1e, never painted');
  for (const bad of [-1, 5, 6, 7]) {
    const r = roP6PortraitOrigin(bad, 1280, 768);
    assert.ok(r.refusal && r.refusal.startsWith('rop6-portrait-slot-OOR'), `slot ${bad} refused by name, got ${JSON.stringify(r)}`);
  }
  assert.ok(roP6PortraitOrigin(2, 0, 768).refusal.startsWith('rop6-portrait-viewbox-unknown'));
});

test('paint: op129 census pins (6744; slots/flags/motions; op134 = 0)', () => {
  // CORRECTED order (gate P6-AV4, re-traced): motion = u8@11 (sb -> r3
  // @0x16185a -> anim @0x1615c8), flag = u8@10 (fp -> flip @0x1615d0).
  let n129 = 0; let n134 = 0; let motionOor = 0;
  const slots = new Map(); const motions = new Map(); const flags = new Map(); const chars = new Set();
  const pairs = new Set();
  const uids = new Set(CAT.models.map((m) => m.uid));
  for (const c of CORPUS.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (cmd.op === 134) n134 += 1;
    if (cmd.op !== 129) continue;
    n129 += 1;
    const d = roP6TalkOp129Args(cmd.args);
    chars.add(d.char);
    pairs.add(`${d.char}/${d.motion}`);
    slots.set(d.slot, (slots.get(d.slot) || 0) + 1);
    motions.set(d.motion, (motions.get(d.motion) || 0) + 1);
    flags.set(d.flag, (flags.get(d.flag) || 0) + 1);
    const model = CAT.models.find((m) => m.index === modelIdxOfChar(d.char));
    if (!(d.motion >= 0 && d.motion < model.anims.length)) motionOor += 1;
  }
  assert.equal(n129, 6744, 'op129 SetTalkChar instances (opcodes.js cnt)');
  assert.equal(n134, 0, 'op134 SetCharPosition ships 0 -> charPos stays memset-0 -> Y = viewH');
  assert.deepEqual([...slots.entries()].sort((a, b2) => a[0] - b2[0]), [[0, 766], [1, 1643], [2, 1924], [3, 1659], [4, 751], [8, 1]]);
  assert.deepEqual([...flags.entries()].sort((a, b2) => a[0] - b2[0]), [[1, 3264], [2, 3480]], 'talk flags are exactly {1,2}');
  assert.deepEqual([...ROP6_PORTRAIT_FLAGS], [1, 2]);
  assert.equal(flags.get(1), 3264, 'flag==1 (flip bit) on 3264 lines; flip = (flag==1) XOR data1.MSB');
  assert.deepEqual(
    [...motions.entries()].sort((a, b2) => a[0] - b2[0]),
    [[0, 1196], [1, 53], [2, 2146], [3, 60], [4, 505], [5, 9], [6, 784], [7, 21], [8, 1019], [9, 30], [10, 498], [11, 17], [12, 237], [13, 15], [14, 100], [16, 31], [17, 1], [18, 21], [19, 1]],
    'talk motions: 19 shipped values, no 15',
  );
  assert.equal(motions.get(1), 53, 'motion==1 on 53 lines');
  assert.deepEqual([...ROP6_PORTRAIT_MOTIONS], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19]);
  assert.equal(motionOor, 0, 'every shipped motion is in-range for its char model (bounds @0x1457f6-@0x145804)');
  assert.equal(pairs.size, 210, 'distinct shipped (char, motion) pairs');
  for (const ch of chars) assert.ok(uids.has(ch), `op129 char ${ch} names a catalogue uid (SetTalkCharCos @0x16149c joins via SET_13)`);
});

/* ---------------- 2. cut resolution census ---------------- */

test('paint: all 736 anim nodes resolve (data/cut0/frame/parts); data1.MSB=0; node2=0', () => {
  let nodes = 0;
  for (const m of CAT.models) {
    for (const a of m.anims) {
      for (const n of a.nodes) {
        nodes += 1;
        assert.equal(n[2], 0, `model${m.index} anim node u32[2] = 0`);
        const layer = m.layers[n[0]];
        assert.ok(layer, `model${m.index} node[0]=${n[0]} names a layer`);
        const spr = sprOf(layer.baseSet);
        const d = spr.spriteDatas[n[1]];
        assert.ok(d, `model${m.index} node[1]=${n[1]} < dataCount ${spr.header.dataCount} of base ${layer.baseSet}`);
        assert.equal(d.data1 & 0x80, 0, `base ${layer.baseSet} data ${n[1]} data1.MSB clear (flip leg @0x145394 never fires shipped)`);
        const cut = d.cuts[0];
        assert.ok(cut, `base ${layer.baseSet} data ${n[1]} cut 0 exists`);
        const fr = spr.frames[cut.frame];
        assert.ok(fr && fr.parts.length > 0, `base ${layer.baseSet} frame ${cut.frame} carries parts`);
      }
    }
  }
  assert.equal(nodes, 736, '736 file nodes (AM census)');
});

test('paint: rev census (212, 3 adj pairs, 19 true-motion hits over 210 pairs)', () => {
  const adj = new Map();
  let revs = 0;
  for (const m of CAT.models) for (const p of m.parts) for (const c of p.costumes) for (const mt of c.matches) for (const r of mt.revs) {
    revs += 1;
    const k = `${r.adjX},${r.adjY}`;
    adj.set(k, (adj.get(k) || 0) + 1);
  }
  assert.equal(revs, 212, 'AM census');
  assert.deepEqual([...adj.entries()].sort((a, b) => b[1] - a[1]), [['-42,-80', 104], ['-20,-20', 54], ['-37,-34', 54]]);
  // Talk-time hits under TRUE motions (u8@11): per distinct shipped
  // (model, motion) pair, per layer, cut0/frame/parts, the rev key
  // layer<<20|frame<<10|partIdx hits a costume of the worn part.
  const shipped = new Set();
  for (const c of CORPUS.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (cmd.op !== 129) continue;
    const d = roP6TalkOp129Args(cmd.args);
    shipped.add(`${modelIdxOfChar(d.char)}/${d.motion}`);
  }
  assert.equal(shipped.size, 210, 'distinct shipped (model, motion) pairs');
  let hits = 0;
  const seen = [];
  for (const key of shipped) {
    const [mi, mo] = key.split('/').map(Number);
    const m = CAT.models.find((x) => x.index === mi);
    for (const layer of m.layers) {
      const cut = roP6PortraitCut(CAT, SPR, mi, mo, layer.index, 0);
      if (cut.refusal) continue;
      const part = m.parts[layer.partLink];
      cut.frame.parts.forEach((_, pi) => {
        const kk = ((layer.index << 20) | (cut.cut.frame << 10) | pi) >>> 0;
        for (const c of part.costumes) {
          if (c.matches.some((mt) => mt.revs.some((r) => r.key === kk))) {
            hits += 1;
            seen.push(`${mi}/${c.index}/${mo}/${layer.index}/${pi}`);
          }
        }
      });
    }
  }
  assert.equal(hits, 19, `19 hitting tuples, got ${seen.join(' ')}`);
  assert.ok(seen.includes('14/2/0/1/0'), 'uid-6 model14 part0-cos2 motion0 layer1 part0 hits (adj -20,-20)');
});

/* ---------------- 3. portrait pixels ---------------- */
// Fresh store: wear 0 / buy -1 (InitCosWearData @0x151e34), so GetCosData falls
// back to wear (@0x151ef2-@0x151efa); the rev test grants part0-cos2 by host.
function storeFor(charId, grant = {}) {
  const n = 25; // poolChars (InitCosBuyableData @0x151f88)
  const wear = new Int32Array(2 * n).fill(0);
  const buy = new Int32Array(2 * n).fill(-1);
  for (const [slot, cos] of Object.entries(grant)) wear[Number(slot) + 2 * charId] = cos;
  const cosOf = (slot) => {
    const idx = slot + 2 * charId;
    const b = buy[idx] | 0;
    return b === -1 ? wear[idx] | 0 : b;
  };
  return { cosOf };
}

function planPortrait({ charId, slot, motion, flag, grant = {}, cutIdx = 0, viewW = 1280, viewH = 768 }) {
  const modelIdx = modelIdxOfChar(charId);
  const model = CAT.models.find((m) => m.index === modelIdx);
  const store = storeFor(charId, grant);
  const origin = roP6PortraitOrigin(slot, viewW, viewH);
  assert.ok(!origin.refusal, `origin refuses: ${origin.refusal}`);
  const plan = roP6PortraitPlan({
    catalog: CAT,
    sprites: SPR,
    model,
    origin,
    motion,
    flag,
    cutIdx,
    costumeOf: (partLink) => {
      const ci = store.cosOf(partLink);
      const costume = model.parts[partLink] ? model.parts[partLink].costumes[ci] : null;
      return costume ? { costume, costumeIdx: ci } : null;
    },
    matchedSetOf: (layerIdx, costumeIdx) => {
      const partLink = model.layers[layerIdx].partLink;
      return roP6CostumeLayerSet(CAT, model, partLink, costumeIdx, layerIdx);
    },
  });
  return { modelIdx, model, plan, origin };
}

// The matched set IS the image-set id (GetLayerMatchedImageSetIndex @0x143349).
const resolveImageSet = (setNo) => setNo;
test('paint: char 6 wears model 14 (SET_13 s16@+6 @0x1614dc) with a rev-carrying part0-cos2', () => {
  assert.equal(modelIdxOfChar(6), 14);
  const m14 = CAT.models[14];
  assert.equal(m14.layers[1].partLink, 0, 'layer 1 shows part 0');
  const cos2 = m14.parts[0].costumes[2];
  assert.ok(cos2 && cos2.matches.some((mt) => mt.layerIdx === 1 && mt.revs.length > 0), 'part0-cos2 matches layer 1 with revs');
  assert.equal(roP6CostumeLayerSet(CAT, m14, 0, 2, 1), 1914, 'matched set for (part0, cos2, layer1)');
});

test('paint: real portrait lands ink on EVERY layer + cited pixel equals independent decode', async () => {
  // Shipped triple for char 6: motion 0 (20 lines), flag 1 (flip, 31 lines).
  const { model, plan, origin } = planPortrait({ charId: 6, slot: 2, motion: 0, flag: 1, grant: { 0: 2 } });
  assert.deepEqual(origin, { x: 640, y: 768, placed: true });
  assert.equal(plan.layers.length, 2, `both layers plan, skipped: ${JSON.stringify(plan.skipped)}`);
  assert.deepEqual(plan.skipped, [], 'no layer skips on the test triple');
  const deps = makeDeps();
  const pairs = [];
  for (const layer of plan.layers) {
    const iset = resolveImageSet(layer.set);
    assert.ok(Number.isInteger(iset), `matched set ${layer.set} maps to an image set`);
    layer.imageSetNo = iset;
    for (const part of layer.parts) pairs.push([iset, part.image]);
  }
  await deps.preload(pairs);
  // Independent decode: a FRESH loader instance re-decodes the same records.
  const check = makeDeps();
  await check.preload(pairs);
  for (const [set, img] of pairs) {
    const a = deps.image(set, img);
    const b = check.image(set, img);
    assert.equal(!!a, !!b, `set ${set} img ${img}: decode agreement`);
    if (a && b) assert.equal(sha256(a.rgba), sha256(b.rgba), `set ${set} img ${img}: byte-identical across decoders`);
  }
  // Per-layer rasters: a layer that paints nothing FAILS (trap 7).
  for (const layer of plan.layers) {
    const r = makeRaster(1280, 768);
    const res = paintRoP6Portrait(r.ctx, { layers: [layer] }, deps);
    assert.equal(res[0].drawn, layer.parts.length, `layer ${layer.layer}: every part draws`);
    const ink = r.ink();
    assert.ok(ink > 0, `layer ${layer.layer} (set ${layer.set}) paints ink, got ${ink}`);
  }
  // Cited pixel: layer 1 part 0 = image 0 of set 1914's image set at its
  // resolved point incl. the (-20,-20) rev adjust — equals the source pixel.
  const l1 = plan.layers.find((l) => l.layer === 1);
  const p0 = l1.parts[0];
  assert.equal(p0.rev, true, 'part 0 carries the rev adjust');
  const src = deps.image(l1.imageSetNo, p0.image);
  // Find a fully-opaque source pixel to cite (avoids blend ambiguity).
  let cite = -1;
  for (let i = 3; i < src.rgba.length; i += 4) {
    if (src.rgba[i] === 255 && (src.rgba[i - 3] + src.rgba[i - 2] + src.rgba[i - 1]) > 0) { cite = (i - 3) / 4; break; }
  }
  assert.ok(cite >= 0, 'source image carries an opaque pixel');
  const cx = cite % src.w;
  const cy = Math.floor(cite / src.w);
  // The composed part flip mirrors about the part centre: account for it.
  const tx = (p0.flip & 1) ? p0.x + (src.w - 1 - cx) : p0.x + cx;
  const ty = (p0.flip & 2) ? p0.y + (src.h - 1 - cy) : p0.y + cy;
  const r = makeRaster(1280, 768);
  paintRoP6Portrait(r.ctx, { layers: [{ ...l1, parts: [p0] }] }, deps);
  const got = r.px(tx, ty);
  const want = [src.rgba[cite * 4], src.rgba[cite * 4 + 1], src.rgba[cite * 4 + 2], 255];
  assert.deepEqual(got, want, `cited pixel (${tx},${ty}) equals image ${p0.image} pixel (${cx},${cy})`);
  void model;
});

test('paint: rev adjust applies exactly (-20,-20) on the hitting part', () => {
  const a = planPortrait({ charId: 6, slot: 2, motion: 0, flag: 1, grant: { 0: 2 } });
  const l1 = a.plan.layers.find((l) => l.layer === 1);
  const p0 = l1.parts[0];
  // Manual recompute from the bytes: origin + anchor + cut.d + part.d + rev.
  const cut = roP6PortraitCut(CAT, SPR, 14, 0, 1, 0);
  assert.ok(!cut.refusal, cut.refusal);
  const layerRec = CAT.models[14].layers[1];
  const part0 = cut.frame.parts[0];
  const rev = roP6PortraitRev(CAT.models[14].parts[0].costumes[2], 1, cut.cut.frame, 0);
  assert.deepEqual(rev, { x: -20, y: -20 }, `rev key layer1/frame${cut.cut.frame}/part0 -> s32 rev +0xc/+0x10`);
  assert.equal(p0.x, a.origin.x - layerRec.anchorX - cut.cut.dx + part0.dx + rev.x);
  assert.equal(p0.y, a.origin.y + layerRec.anchorY + cut.cut.dy + part0.dy + rev.y);
  // The rev-free twin (fresh cos 0 carries no revs for layer 1) sits exactly
  // (20,20) away: positions are costume-independent except the rev adjust.
  const b = planPortrait({ charId: 6, slot: 2, motion: 0, flag: 1 });
  const bl1 = b.plan.layers.find((l) => l.layer === 1);
  assert.ok(bl1, 'fresh cos 0 also matches layer 1 (rev-free twin exists)');
  const q0 = bl1.parts[0];
  assert.equal(q0.rev, false);
  assert.equal(p0.x - q0.x, -20, 'rev X applies exactly');
  assert.equal(p0.y - q0.y, -20, 'rev Y applies exactly');
});

test('paint: flag 1 and flag 2 paint pixel-identical (no pixel-mirror channel)', async () => {
  // CORRECTED (round 10): the layer flip is a LAYOUT mirror only — the bit2
  // it sets is consumed (bic @0x145404-0a), per-part fx flags start at 0
  // (@0x14542e), and DrawImageImpl ORs only PART flip bits (ubfx @0x1454c8 ->
  // flip<<2 @0x1c20ca). Shipped anchors/cut offsets/part flips are all zero,
  // so flag-1 and flag-2 paint identically on every shipped line.
  const a = planPortrait({ charId: 6, slot: 2, motion: 0, flag: 2, grant: { 0: 2 } });
  const b = planPortrait({ charId: 6, slot: 2, motion: 0, flag: 1, grant: { 0: 2 } });
  assert.equal(roP6PortraitFlip(2, 0), 0, 'shipped no-flip flag (layout bit)');
  assert.equal(roP6PortraitFlip(1, 0), 1, 'shipped flip flag (layout bit)');
  assert.equal(roP6PortraitFlip(0, 0x80), 1, 'data1 MSB XOR leg @0x145394 (0 shipped hits, implemented)');
  const deps = makeDeps();
  const pairs = [];
  for (const plan of [a.plan, b.plan]) for (const layer of plan.layers) {
    const iset = resolveImageSet(layer.set);
    layer.imageSetNo = iset;
    for (const part of layer.parts) pairs.push([iset, part.image]);
  }
  await deps.preload(pairs);
  const ra = makeRaster(1280, 768);
  const rb = makeRaster(1280, 768);
  paintRoP6Portrait(ra.ctx, a.plan, deps);
  paintRoP6Portrait(rb.ctx, b.plan, deps);
  assert.ok(ra.ink() > 0 && rb.ink() > 0, 'both flags paint ink');
  assert.equal(sha256(ra.data), sha256(rb.data), 'flag-1/flag-2 pixel-identical (no mirror channel)');
  // Part flips pass through UNCHANGED by the layer flip (module header).
  const la1 = a.plan.layers.find((l) => l.layer === 1);
  const lb1 = b.plan.layers.find((l) => l.layer === 1);
  const pa = la1.parts[0];
  const pb = lb1.parts[0];
  assert.equal(pb.flip, pa.flip, 'layer flip never XORs part flips');
  assert.equal(pa.flip, 0, 'shipped portrait part flips are 0 (census 0/39180)');
  // And a part flip, when set, mirrors about the part centre (the one pixel
  // channel: flip<<2 @0x1c20ca; bbox-preserving per the composition proof).
  const src = deps.image(la1.imageSetNo, pa.image);
  let cite = -1;
  for (let i = 3; i < src.rgba.length; i += 4) {
    if (src.rgba[i] === 255) { cite = (i - 3) / 4; break; }
  }
  assert.ok(cite >= 0, 'source image carries an opaque pixel');
  const cx = cite % src.w;
  const cy = Math.floor(cite / src.w);
  const r1 = makeRaster(1280, 768);
  const r2 = makeRaster(1280, 768);
  paintRoP6Portrait(r1.ctx, { layers: [{ ...la1, parts: [pa] }] }, deps);
  const flipped = { ...pa, flip: pa.flip ^ 1 };
  paintRoP6Portrait(r2.ctx, { layers: [{ ...la1, parts: [flipped] }] }, deps);
  assert.deepEqual(
    r2.px(pa.x + (src.w - 1 - cx), pa.y + cy),
    r1.px(pa.x + cx, pa.y + cy),
    'centre-mirror correspondence for a part flip bit',
  );
});

test('paint: motion 2 paints every layer too (frame-14 rev hit on layer 1)', async () => {
  const { plan } = planPortrait({ charId: 6, slot: 2, motion: 2, flag: 2, grant: { 0: 2 } });
  assert.equal(plan.layers.length, 2);
  const l1 = plan.layers.find((l) => l.layer === 1);
  assert.ok(l1.parts.some((p) => p.rev), 'motion 2 carries the frame-14 rev hit');
  const deps = makeDeps();
  const pairs = [];
  for (const layer of plan.layers) {
    const iset = resolveImageSet(layer.set);
    layer.imageSetNo = iset;
    for (const part of layer.parts) pairs.push([iset, part.image]);
  }
  await deps.preload(pairs);
  for (const layer of plan.layers) {
    const r = makeRaster(1280, 768);
    paintRoP6Portrait(r.ctx, { layers: [layer] }, deps);
    assert.ok(r.ink() > 0, `motion-2 layer ${layer.layer} paints ink`);
  }
});

test('paint: cut/anim/slot OORs refuse by name and never throw', () => {
  assert.ok(roP6PortraitCut(CAT, SPR, 9999, 1, 0, 0).refusal.startsWith('rop6-portrait-cut-model'));
  assert.ok(roP6PortraitCut(CAT, SPR, 14, 99, 0, 0).refusal.startsWith('rop6-portrait-cut-motion'));
  assert.ok(roP6PortraitCut(CAT, SPR, 14, 1, 9, 0).refusal.startsWith('rop6-portrait-cut-layer'));
  assert.ok(roP6PortraitCut(CAT, SPR, 14, 1, 1, 99).refusal.startsWith('rop6-portrait-cut-idx'));
  assert.ok(paintRoP6CutOp(makeRaster(8, 8).ctx, { set: 99991, dataIdx: 0 }, { set: () => null }).skip);
  assert.deepEqual(roP6PortraitRev(null, 0, 0, 0), { x: 0, y: 0 }, 'rev miss = zero adjust, never throws');
  assert.ok(roP6TalkOp129Args(null).refusal.startsWith('rop6-portrait-op129-short'));
});

/* ---------------- 4. ring + field ops ---------------- */

function field1View() {
  const parsed = parseRoP6Field(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '1_1.bin'))), 1);
  const view = createRoP6FieldView(parsed, { fieldNo: 1, viewW: 1280, viewH: 768 });
  view.sprites = new Map();
  return { parsed, view };
}

test('paint: set 135 pins (3 datas, actionIds 0/1/2 at u16@2, u16@4 = -1, cutCounts 12/12/24 @0x1c35e4)', () => {
  const s135 = sprOf(ROP6_FIELD_TOUCH_SET);
  assert.equal(s135.header.imageSetNo, 150, 'blob 1_135.bin u32@4');
  assert.equal(s135.spriteDatas.length, 3, 'three kinds');
  // [p6-FA] RC1 F6 (THEATER): SetSpriteDataInfo @0x24b81c stores u16@2 -> data+6, the field
  // GetSpriteIndexWithActionID @0x24d698 compares (@0x24d6b0) — the action id is u16@2; the
  // old pin read u16@4 (now `unknown4`, still all 0xFFFF). Both fields stay pinned exactly.
  assert.deepEqual(s135.spriteDatas.map((d) => d.actionId), [0, 1, 2], 'actionId = u16@2 (inert on the field/ring paths: direct [r1,#0x18][idx] @0x1c0e40-48 / ring @0x19ff54-66; AV4 D2)');
  assert.deepEqual(s135.spriteDatas.map((d) => d.unknown4), [65535, 65535, 65535], 'u16@4 (data+8) = 0xFFFF on every data');
  assert.deepEqual(roP6FieldTouchCutCounts(s135), [12, 12, 24], 'ring life per kind');
});

test('paint: ring paints ink at EVERY step of every kind, releases at life, re-arms at cut 0', async () => {
  const s135 = sprOf(ROP6_FIELD_TOUCH_SET);
  const deps = makeDeps();
  // Preload every image the ring cuts reference (imageSet 150).
  const pairs = new Set();
  for (const d of s135.spriteDatas) for (const cut of d.cuts) {
    const fr = s135.frames[cut.frame];
    for (const part of fr.parts) pairs.add(`150:${part.image}`);
  }
  await deps.preload([...pairs].map((k) => k.split(':').map(Number)));
  const syncDeps = { set: (s) => (s === ROP6_FIELD_TOUCH_SET ? s135 : null), image: deps.image };
  for (const [kind, life] of [[0, 12], [1, 12], [2, 24]]) {
    const { view } = field1View();
    view.sprites.set(ROP6_FIELD_TOUCH_SET, s135);
    roP6FieldSetTouchEffect(view, 640, 384, kind, roP6FieldTouchCutCounts(s135));
    const hashes = [];
    for (let step = 0; step < life; step += 1) {
      const op = roP6FieldStepTouchEffect(view); // the op THIS draw paints (@0x1ab704)
      assert.ok(op && op.ring, `kind ${kind} step ${step}: ring op live`);
      assert.equal(op.cut, step, `kind ${kind} step ${step}: cut advances one per draw`);
      assert.equal(op.motion, kind, 'motion = kind @0x1ac976');
      assert.deepEqual([op.x, op.y], [640, 384], 'screen-anchored (Z=100 restores the arm point)');
      const last = step === life - 1;
      const r = makeRaster(1280, 768);
      const res = paintRoP6FieldOps(r.ctx, [op], syncDeps);
      if (!last) {
        assert.equal(res[0].drawn > 0, true, `kind ${kind} cut ${step}: parts draw`);
        const ink = r.ink();
        assert.ok(ink > 0, `kind ${kind} cut ${step}: ink lands, got ${ink}`);
        hashes.push(sha256(r.data));
      } else {
        // The terminal step targets frame 11, whose partCount is 0 in the
        // shipped blob: the engine draws the op with no parts and then
        // releases (@0x1ab704-@0x1ab716). Empty here is byte-faithful.
        assert.equal(s135.spriteDatas[kind].cuts[step].frame, 11, `kind ${kind}: terminal cut targets frame 11`);
        assert.equal(s135.frames[11].parts.length, 0, 'frame 11 carries no parts (blob bytes)');
        assert.equal(res[0].drawn, 0, `kind ${kind}: terminal step draws nothing`);
        assert.equal(r.ink(), 0, `kind ${kind}: terminal step paints nothing`);
      }
    }
    assert.equal(roP6FieldStepTouchEffect(view), null, `kind ${kind}: released after cut ${life - 1} (@0x1ab716)`);
    assert.ok(new Set(hashes).size > 1, `kind ${kind}: steps differ (the ring animates, not a static blit)`);
    // Re-arm replaces at cut 0 (@0x1ac934-@0x1ac990).
    roP6FieldSetTouchEffect(view, 100, 100, kind, roP6FieldTouchCutCounts(s135));
    const op = roP6FieldStepTouchEffect(view);
    assert.equal(op.cut, 0);
    assert.deepEqual([op.x, op.y], [100, 100]);
  }
});

test('paint: field-1 sprite ops land ink at real-cam (direct data @0x1adce4, cut 0 pinned)', async () => {
  const { view } = field1View();
  for (const o of view.objects.filter((x) => x.kind === 'sprite')) {
    if (!SPR.has(o.setNo)) sprOf(o.setNo);
    view.sprites.set(o.setNo, SPR.get(o.setNo));
  }
  const s135 = sprOf(ROP6_FIELD_TOUCH_SET);
  view.sprites.set(ROP6_FIELD_TOUCH_SET, s135);
  const all = roP6FieldSceneOps(view, { sprites: view.sprites });
  const spriteOps = all.filter((o) => !o.ring);
  assert.ok(spriteOps.length > 0, 'field 1 plans sprite ops');
  const deps = makeDeps();
  const pairs = new Set();
  for (const o of all.filter((x) => !x.ring)) {
    const parsed = view.sprites.get(o.set);
    const d = parsed.spriteDatas[o.motion]; // DIRECT @0x1adce4
    assert.ok(d, `field-1 set ${o.set} motion ${o.motion} resolves direct`);
    const fr = parsed.frames[d.cuts[0].frame];
    for (const part of fr.parts) pairs.add(`${parsed.header.imageSetNo}:${part.image}`);
  }
  await deps.preload([...pairs].map((k) => k.split(':').map(Number)));
  const syncDeps = { set: (s) => view.sprites.get(s) ?? null, image: deps.image };
  for (const o of all.filter((x) => !x.ring)) {
    // Field 1 is 1536x768: paint on the field-sized raster so off-view (but
    // on-field) objects still prove their pixels.
    const r = makeRaster(1536, 768);
    const res = paintRoP6FieldOps(r.ctx, [o], syncDeps);
    assert.equal(res[0].ring, false);
    assert.ok(res[0].drawn > 0, `field-1 uid ${o.uid} (set ${o.set} motion ${o.motion}): parts draw`);
    assert.ok(r.ink() > 0, `field-1 uid ${o.uid}: ink lands at (${o.x},${o.y})`);
  }
  // Camera shifts every op rigidly (draws at real - cam; taps at screen + cam).
  view.cam.x = 100; view.cam.y = 50;
  const moved = roP6FieldSceneOps(view, { sprites: view.sprites }).filter((x) => !x.ring);
  assert.equal(moved.length, spriteOps.length);
  moved.forEach((o, i) => {
    assert.equal(o.x, spriteOps[i].x - 100, `uid ${o.uid}: X shifts rigidly`);
    assert.equal(o.y, spriteOps[i].y - 50, `uid ${o.uid}: Y shifts rigidly`);
  });
});

test('paint: J8 portrait ink reproduces (char 3/slot 0/motion 5/flag 2 -> 163778+16899)', async () => {
  const { plan } = planPortrait({ charId: 3, slot: 0, motion: 5, flag: 2 });
  assert.equal(plan.layers.length, 2);
  const deps = makeDeps();
  const pairs = [];
  for (const layer of plan.layers) {
    const iset = resolveImageSet(layer.set);
    layer.imageSetNo = iset;
    for (const part of layer.parts) pairs.push([iset, part.image]);
  }
  await deps.preload(pairs);
  const inks = [];
  for (const layer of plan.layers) {
    const r = makeRaster(1280, 768);
    paintRoP6Portrait(r.ctx, { layers: [layer] }, deps);
    inks.push(r.ink());
  }
  assert.deepEqual(inks, [163778, 16899], 'AV3b J8 portrait ink exact (link-fx legs are identity on this triple)');
});

test('paint: slot-8 plan paints nothing (placed outside the 0..4 draw loop)', () => {
  const { model } = planPortrait({ charId: 6, slot: 2, motion: 0, flag: 2, grant: { 0: 2 } });
  const origin = roP6PortraitOrigin(8, 1280, 768);
  const plan = roP6PortraitPlan({ catalog: CAT, sprites: SPR, model, origin, motion: 0, flag: 2 });
  assert.equal(plan.layers.length, 0, 'unplaced slot plans no layers');
  assert.ok(plan.skipped[0].reason.startsWith('rop6-portrait-plan-unplaced-slot'));
});

test('paint: costume cut tick follows __UpdateDrawFrame (tick<dur holds, wrap loops or holds last)', () => {
  const data = { cuts: [{ duration: 2 }, { duration: 0 }, { duration: 5 }] };
  // tick 0 -> 1 < 2: hold on cut 0.
  assert.deepEqual(roP6CostumeCutTick(data, { cutIdx: 0, tick: 0 }), { cutIdx: 0, tick: 1, advanced: false, wrapped: false });
  // tick 1 -> 2 >= 2: advance to cut 1, tick 0.
  assert.deepEqual(roP6CostumeCutTick(data, { cutIdx: 0, tick: 1 }), { cutIdx: 1, tick: 0, advanced: true, wrapped: false });
  // duration 0: tick 1 >= 0 advances at once.
  assert.deepEqual(roP6CostumeCutTick(data, { cutIdx: 1, tick: 0 }), { cutIdx: 2, tick: 0, advanced: true, wrapped: false });
  // wrap with loop: restart at (0,0).
  assert.deepEqual(roP6CostumeCutTick(data, { cutIdx: 2, tick: 4 }), { cutIdx: 0, tick: 0, advanced: true, wrapped: true });
  // wrap without loop: hold the last cut with tick = duration.
  assert.deepEqual(roP6CostumeCutTick(data, { cutIdx: 2, tick: 4 }, { loop: false }), { cutIdx: 2, tick: 5, advanced: true, wrapped: true });
  // guards hold silently.
  assert.deepEqual(roP6CostumeCutTick(data, { cutIdx: 9, tick: 0 }).advanced, false);
  assert.deepEqual(roP6CostumeCutTick({ cuts: [] }, { cutIdx: 0, tick: 0 }).advanced, false);
});

test('paint: portrait slot tick slides in from 15, walks motion, then rests', () => {
  const data = { cuts: [{ duration: 255 }] }; // cut pinned; slide/motion observable
  let st = { slot: 3, mode: 0, d: 0, motion: 5, cutIdx: 0, tick: 0 };
  const slides = [];
  for (let i = 0; i < 6; i += 1) {
    const t = roP6PortraitSlotTick(st, data, {});
    slides.push(t.slide.dx);
    st = { ...st, mode: t.mode, d: t.d, motion: t.motion, cutIdx: t.cut.cutIdx, tick: t.cut.tick };
  }
  assert.deepEqual(slides, [15, 12, 9, 6, 3, 0], 'slot 3 X += 15-3d over 6 draws @0x161a78-82');
  assert.equal(st.mode, 1, 'enter finishes to rest via SetTalkCharNextState @0x1612f4');
  assert.equal(st.motion, 11, 'motion +1/draw while painted @0x161ad6-@0x161af2');
  // rest: no offset, motion keeps walking, cut still ticks.
  const rest = roP6PortraitSlotTick(st, data, {});
  assert.deepEqual(rest.slide, { dx: 0, dy: 0 });
  assert.equal(rest.motion, 12);
  // slot 2 slides vertically; slot 0/1 slide from -15.
  assert.deepEqual(roP6PortraitSlideOffset(2, 0, 0), { dx: 0, dy: 15 }, 'slot 2 Y += 15-3d @0x161c7c');
  assert.deepEqual(roP6PortraitSlideOffset(0, 0, 0), { dx: -15, dy: 0 }, 'slot 0 X += 3d-15 @0x161c1c');
  // leave: 6 draws then freed.
  let lv = { slot: 0, mode: 2, d: 0, motion: 3, cutIdx: 0, tick: 0 };
  for (let i = 0; i < 6; i += 1) {
    const t = roP6PortraitSlotTick(lv, data, {});
    lv = { ...lv, mode: t.mode, d: t.d, motion: t.motion, cutIdx: t.cut.cutIdx, tick: t.cut.tick };
    if (i < 5) assert.equal(t.freed, false);
    else assert.equal(t.freed, true, 'leave frees via InitTalkCharData @0x1612b8');
  }
  assert.deepEqual(roP6PortraitSlideOffset(0, 2, 5), { dx: -15, dy: 0 }, 'leave slot 0 X += -3d @0x161c38');
  assert.deepEqual(roP6PortraitSlideOffset(3, 2, 5), { dx: 15, dy: 0 }, 'leave slot 3 X += 3d @0x161b5a');
  // showTalkMotion: odd walks back, even holds.
  assert.equal(roP6PortraitSlotTick({ slot: 2, mode: 1, d: 5, motion: 5, cutIdx: 0, tick: 0 }, data, { showTalkMotion: true }).motion, 4);
  assert.equal(roP6PortraitSlotTick({ slot: 2, mode: 1, d: 5, motion: 4, cutIdx: 0, tick: 0 }, data, { showTalkMotion: true }).motion, 4);
  // motions 0x80.. hold; pause holds the cut only.
  assert.equal(roP6PortraitSlotTick({ slot: 2, mode: 1, d: 5, motion: 0x80, cutIdx: 0, tick: 0 }, data, {}).motion, 0x80);
  const paused = roP6PortraitSlotTick({ slot: 2, mode: 1, d: 5, motion: 5, cutIdx: 0, tick: 3 }, data, { paused: true });
  assert.deepEqual([paused.cut.cutIdx, paused.cut.tick, paused.cut.advanced], [0, 3, false], 'paused cut holds @0x145520-28');
  assert.equal(paused.motion, 6, 'motion still walks while paused');
});

test('paint: part-link fx applies scale+alpha, records rot/selector (fillFx @0x1c2370)', () => {
  // scale leg (bit1) + amount leg (bit4 clear, != 100).
  const fx1 = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x0b, amount: 60, scaleX: 101, scaleY: 102, rot: 0, selector: 0 }, {});
  assert.equal(fx1.scaleX, 101);
  assert.equal(fx1.scaleY, 102);
  assert.equal(fx1.alpha, 60);
  assert.deepEqual(fx1.notes, []);
  // [p6-VPF] VPF4: bit4 set: selector noted, amount skipped. Reverts the
  // refuted VPF3 pin: VPF3 confused "stale VA" (@0x1c2392 is the ORIGINAL
  // binary's layout) with "wrong rule" -- but THEATER fillFx @0x24cb88
  // proves the same rule (`lsl #27 + bpl @0x24cba8-aa`: amount leg
  // @0x24cbea runs ONLY when bit4 is clear; bit4-set joins the tbh
  // selector dispatch @0x24cbd4). The "dead loop" data argument was wrong:
  // Sel's cuts differ ONLY by an amount the device routes to unidentified
  // tbh setters (case-1 @0x24ccb0), never to alpha.
  const fx2 = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x1b, amount: 70, scaleX: 90, scaleY: 90, rot: 0, selector: 3 }, {});
  assert.equal(fx2.scaleX, 90, 'scale leg still runs (bit1 set)');
  assert.equal(fx2.alpha, 100, 'amount skipped when bit4 set (THEATER @0x24cba8 bpl)');
  assert.deepEqual(fx2.notes, ['linkSelector:3']);
  // bit2: rot noted, negated under a layer flip @0x1c2404-0c.
  const fx3 = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x05, amount: 100, scaleX: 100, scaleY: 100, rot: 30, selector: 0 }, { layerFlip: true });
  assert.deepEqual(fx3.notes, ['linkRot:-30']);
  const fx4 = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x05, amount: 100, scaleX: 100, scaleY: 100, rot: 30, selector: 0 }, {});
  assert.deepEqual(fx4.notes, ['linkRot:30']);
  // amount 100 = identity no-op @0x1c23d4-36.
  const fx5 = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x09, amount: 100, scaleX: 100, scaleY: 100, rot: 0, selector: 0 }, {});
  assert.equal(fx5.alpha, 100);
  assert.deepEqual(fx5.notes, []);
  // null link leaves the fx untouched.
  const fx6 = freshRoP6Fx();
  assert.equal(applyRoP6LinkFx(fx6, null, {}), fx6);
});

test('paint: a real shipped part link drives the plan fx (pixel-inert: blank art)', () => {
  // Char 17 = model 9, whose anim-0 layer-1 cut-0 frame carries part img25
  // with link [flags 27, amount 70, scale 90/90] (bit1 scale + bit4
  // selector): the plan fx matches the link bytes exactly. All 24 live-fx
  // portrait parts (cut 0, costume 0) reference fully-transparent art, so
  // the portrait link fx is pixel-inert on shipped data (and J8 reproduces
  // exactly) — the pixel proof lives on the cut-link path below.
  const { plan } = planPortrait({ charId: 17, slot: 2, motion: 0, flag: 2 });
  let hit = null;
  for (const layer of plan.layers) {
    for (const part of layer.parts) {
      if (part.fx && (part.fx.alpha !== 100 || part.fx.scaleX !== 100 || part.fx.scaleY !== 100)) {
        hit = part;
        break;
      }
    }
    if (hit) break;
  }
  assert.ok(hit, 'the test triple carries a linked part with live fx');
  assert.equal(hit.fx.scaleX, 90, 'bit1 scale leg from shipped bytes');
  assert.equal(hit.fx.scaleY, 90);
  // [p6-VPF] VPF4: amount skipped (bit4 set -- THEATER @0x24cba8 bpl;
  // the VPF3 amount-applies pin is reverted as byte-refuted).
  assert.equal(hit.fx.alpha, 100, 'amount skipped: bit4 set (THEATER @0x24cba8 bpl)');
  assert.deepEqual(hit.fx.notes, ['linkSelector:0'], 'bit4 selector noted');
});

test('paint: model-9 layer-1 bit4 links stay opaque on all 8 anims (0x1b amount inert)', () => {
  // [p6-VPF] VPF4: set-214 part links [flags 0x1b, amount 70] are bit4-SET:
  // THEATER fillFx @0x24cb88 (bit4 test @0x24cba8, bpl @0x24cbaa) routes
  // them to the tbh selector dispatch @0x24cbd4 (case-1 @0x24ccb0, +0x5c
  // setter), never the amount leg @0x24cbea -- the amount is INERT and
  // OPEN. All 8 anims (datas 0-7) reference 0x1b links on layer 1 (one
  // linked part each at cut 0); the refuted VPF3 rule rendered all 8 at
  // 70% (this pin is red on that rule). Talk portrait m9/L1 only.
  let hits = 0;
  for (let motion = 0; motion < 8; motion += 1) {
    const { plan } = planPortrait({ charId: 17, slot: 2, motion, flag: 2 });
    const layer = plan.layers[1];
    assert.ok(layer, `motion ${motion}: layer 1 planned`);
    let n = 0;
    for (const part of layer.parts) {
      if (part.fx && part.fx.notes.some((x) => x.startsWith('linkSelector:'))) {
        n += 1;
        assert.equal(part.fx.alpha, 100, `motion ${motion}: 0x1b amount inert (THEATER @0x24cba8 bpl)`);
        assert.deepEqual(part.fx.notes, ['linkSelector:0'], `motion ${motion}: selector noted`);
      }
    }
    assert.equal(n, 1, `motion ${motion}: exactly one bit4-linked layer-1 part`);
    hits += n;
  }
  assert.equal(hits, 8, 'all 8 anims hit, m9/L1 only');
});

test('paint: a real cut link (set 4/data 11, alpha 10) blends the painted pixel', async () => {
  // Set 4 data 11 cut 0 carries link [flags 65, amount 10] (bit4 clear ->
  // amount leg @0x1c23d2-3e): the DrawCut path paints it at 10% alpha, so
  // the blended pixel differs from the identity-fx paint. Proves the cut
  // fx flows through paintRoP6CutOp (it used to drop plan.fx).
  const parsed = sprOf(4);
  const deps = makeDeps();
  const fr = parsed.frames[parsed.spriteDatas[11].cuts[0].frame];
  await deps.preload(fr.parts.map((p) => [parsed.header.imageSetNo, p.image]));
  const syncDeps = { set: (s) => (s === 4 ? parsed : null), image: deps.image };
  const rFx = makeRaster(1280, 768);
  const res = paintRoP6CutOp(rFx.ctx, { set: 4, dataIdx: 11, cutIdx: 0, x: 100, y: 100 }, syncDeps);
  assert.ok(res.drawn > 0, 'cut op draws parts');
  assert.ok(rFx.ink() > 0, 'blended cut lands ink');
  const rPlain = makeRaster(1280, 768);
  const noFx = { set: (s) => {
    if (s !== 4) return null;
    const clone = { ...parsed, spriteDatas: parsed.spriteDatas.map((d, di) => (di === 11 ? { ...d, cuts: d.cuts.map((c) => ({ ...c, link: 0 })) } : d)) };
    return clone;
  }, image: deps.image };
  paintRoP6CutOp(rPlain.ctx, { set: 4, dataIdx: 11, cutIdx: 0, x: 100, y: 100 }, noFx);
  assert.ok(rPlain.ink() > 0, 'identity cut lands ink');
  assert.notEqual(sha256(rFx.data), sha256(rPlain.data), 'alpha-10 link blends the pixels');
});

/* ---------------- 9. op182 eff-spr + FocusLine/QSL (round 10) ---------------- */

test('paint: field set746/data2 cut0 paints its (25,9) offset (slm 167 uid8)', async () => {
  // Cut-offset census, path by path. Portraits read BASE-set cuts
  // ([layer,#0x10] @0x1452ea-302; the match resolves IMAGES only,
  // GetLayerMatchedImageSetIndex @0x143348) and 746 is never any layer's
  // base set; no form tail (1,156 kind-4 leaves), no SET_09 row, and no
  // op185 (0 shipped) names it — so the field path is its only cut
  // reader, at 4 record sites, of which only slm 1_167 uid8 (motion 2 =
  // data 2) carries nonzero. Set 746 data 1 (6,-5) is data-only.
  const set746 = sprOf(746);
  assert.deepEqual([set746.spriteDatas[2].cuts[0].dx, set746.spriteDatas[2].cuts[0].dy], [25, 9]);
  assert.deepEqual([set746.spriteDatas[1].cuts[0].dx, set746.spriteDatas[1].cuts[0].dy], [6, -5]);
  assert.deepEqual([set746.spriteDatas[0].cuts[0].dx, set746.spriteDatas[0].cuts[0].dy], [0, 0]);
  assert.ok(![...ROP6_EFFSPR_SETMAP].includes(746), 'no eff-spr set resolves to 746');
  const view = createRoP6FieldView(
    new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '1_167.bin'))),
    { fieldNo: 167, viewW: 1280, viewH: 768 },
  );
  const rec = view.objects.find((o) => o.uid === 8);
  assert.equal(rec.setNo, 746, 'u32@+0x4c @0x1adc08');
  assert.equal(rec.motion, 2, 'u32@+0x50 @0x1adc0a');
  // Pixel proof through the field paint (imageset 1087, img 0 inked):
  // the offset paint differs from the same op with the cut zeroed.
  const deps = makeDeps();
  await deps.preload([[1087, 0]]);
  const syncDeps = { set: (s) => (s === 746 ? set746 : null), image: deps.image };
  const op = { op: 'field-sprite', uid: 8, set: 746, motion: 2, x: 100, y: 100 };
  const rReal = makeRaster(1280, 768);
  const res = paintRoP6FieldOps(rReal.ctx, [op], syncDeps);
  assert.equal(res[0].drawn, 1);
  assert.ok(rReal.ink() > 0, 'offset cut lands ink');
  const noOff = {
    ...set746,
    spriteDatas: set746.spriteDatas.map((d, di) => (di === 2 ? { ...d, cuts: [{ ...d.cuts[0], dx: 0, dy: 0 }] } : d)),
  };
  const rZero = makeRaster(1280, 768);
  paintRoP6FieldOps(rZero.ctx, [op], { set: (s) => (s === 746 ? noOff : null), image: deps.image });
  assert.ok(rZero.ink() > 0, 'zeroed cut lands ink');
  assert.notEqual(sha256(rReal.data), sha256(rZero.data), 'the (25,9) cut offset changes the painted pixels');
});

test('op182: a real LoadEffSpr (set 12/slot 1/50%) resolves through SET_09', () => {
  // Shipped bytes `0c 00 00 00 00 01 32 32 00 00 08 00`: set 12, data 0,
  // flag 0, slot 1, 50/50, e 0, dead tail 8 (never read @0x149f12-70).
  const args = Uint8Array.from([0x0c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x32, 0x32, 0x00, 0x00, 0x08, 0x00]);
  const d = describeRoP6LoadEffSpr(args, 1280, 768, null);
  assert.equal(d.set, 12);
  assert.equal(d.data, 0);
  assert.equal(d.slot, 1);
  assert.equal(d.realSet, 519, 'SET_09[12] = 519');
  assert.deepEqual({ x: d.x, y: d.y }, { x: 640, y: 384 }, 'div100 @0x160488');
  assert.equal(d.skipCall, false);
  assert.equal(d.scale, 100, 'e=0 takes the scale-100 leg (@0x1606e6 ble)');
  assert.deepEqual(d.fade, { armed: false });
  assert.ok(d.notes.some((n) => n.startsWith('effspr-cutcount-unknown')), 'null cutCount is noted, not guessed');
});

test('op182: set-4/data-0 arms SetSkip, and the e=6 site fades for real', () => {
  // `04 00 00 00 00 00 32 32 00 00 ff ff`: all 135 shipped set-4 sites
  // carry data 0 -> SetSkip(0) @0x15f380 fires (@0x149f78/@0x14b906-14).
  const skip = describeRoP6LoadEffSpr(
    Uint8Array.from([0x04, 0x00, 0x00, 0x00, 0x00, 0x00, 0x32, 0x32, 0x00, 0x00, 0xff, 0xff]), 1280, 768, 9,
  );
  assert.equal(skip.skipCall, true);
  assert.equal(skip.realSet, 440, 'SET_09[4] = 440');
  assert.equal(skip.scale, 100, 'cutCount 9 > 1 -> scale-100 leg (@0x1606ca-6dc)');
  // chunk70/block69002: set 20 -> real set 723, whose data 0 holds exactly
  // 1 cut (measured on blob 1_723) -> the fade leg arms (e=6 > 1).
  const fade = describeRoP6LoadEffSpr(
    Uint8Array.from([20, 0, 0, 0, 0, 1, 50, 50, 6, 0, 255, 255]), 1280, 768, 1,
  );
  assert.equal(fade.realSet, 723, 'SET_09[20] = 723');
  assert.equal(fade.slot, 1);
  assert.deepEqual(fade.fade, { armed: true, step: 16, count: 6 }, 'step = trunc(100/6), sdiv @0x16070a');
  assert.equal(fade.scale, 0, '[slot,#0x3a] = 0 @0x160706');
  // ALL 20 shipped e=6 sites arm (not just this one): every one is set 20
  // with e=6, and each of the 20 resolved datas in set 723 holds exactly 1
  // cut (cutCount <= 1 + e > 1 falls through both scale-100 gates).
  const set723 = sprOf(723);
  const fadeDatas = [0, 3, 10, 13, 16, 19, 22, 25, 28, 31, 34, 37, 40, 43, 46, 49, 52, 55, 58, 61];
  assert.deepEqual(fadeDatas.map((d) => set723.spriteDatas[d].cuts.length), new Array(20).fill(1));
});

test('op182: SET_09 pins + OOR, and install() plans real pixels rows', () => {
  assert.equal(ROP6_EFFSPR_SETMAP.length, 64, 'GetXlsCount(9) = 64 rows');
  assert.equal(roP6EffSprRealIdx(0), 400);
  assert.equal(roP6EffSprRealIdx(59), 1019);
  assert.equal(roP6EffSprRealIdx(63), 1062);
  assert.equal(roP6EffSprRealIdx(-1), -1, 'itett gt falls through @0x1602e8');
  assert.equal(roP6EffSprRealIdx(64), -1);
  const table = createRoP6EffSprTable();
  table.install(describeRoP6LoadEffSpr(
    Uint8Array.from([0x0c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x32, 0x32, 0x00, 0x00, 0x08, 0x00]), 1280, 768, null,
  ));
  table.changeMotion(1, 2);
  assert.deepEqual(table.plan(1280, 768), [
    { op: 'sprite', set: 519, data: 0, x: 640, y: 384, motion: 2, scale: 100, why: undefined },
  ]);
  table.install(describeRoP6LoadEffSpr(
    Uint8Array.from([64, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0]), 1280, 768, null,
  ));
  assert.equal(table.plan(1280, 768)[1].why, 'effspr-set-OOR(@0x1602d4)');
});

test('FocusLine/QSL: shipped operands resolve to their (set,data) rows', () => {
  // op164 `00 00 01 00 04 00 01 00`: sub = 3*s16@10+s16@8 = 3 -> {58,0}
  // (the a/b swap @0x14b47e-82; combine 3a+b @0x14d7fc-02).
  assert.equal(roP6FocusLineSubtype(0, 1), 3);
  assert.deepEqual(roP6FocusLineRes(3), { set: 58, data: 0 });
  const fl = roP6EffectFromOp(164, Uint8Array.from([0x00, 0x00, 0x01, 0x00, 0x04, 0x00, 0x01, 0x00]), 1);
  assert.deepEqual({ set: fl.set, data: fl.data }, { set: 58, data: 0 });
  // op164 second sample -> sub 4 -> {59,0}; op180 -> sub 1 -> {56,0}.
  assert.deepEqual(roP6FocusLineRes(roP6FocusLineSubtype(1, 1)), { set: 59, data: 0 });
  const fl180 = roP6EffectFromOp(180, Uint8Array.from([0x01, 0x00, 0x00, 0x00, 0x06, 0x00, 0x01, 0x00]), 1);
  assert.deepEqual({ set: fl180.set, data: fl180.data }, { set: 56, data: 0 });
  // Bounds: row 9 is the Horizone row; 10/-1 refuse (no device bound check
  // in __SetSubType @0x14d7ac, so OOR is a port refusal, never a read).
  assert.deepEqual(roP6FocusLineRes(9), { set: 61, data: 0 });
  assert.equal(roP6FocusLineRes(10), null);
  assert.equal(roP6FocusLineRes(-1), null);
  assert.equal(ROP6_FOCUSLINE_SUBTYPES.length, 10);
  // op165 `01 01 01 00`: enable, sub = 3*s8@10+s8@9 = 4 -> {59,0}
  // (@0x14b96e-80); s8@0 != 1 disables (@0x14b45a-5c).
  const fl165 = roP6EffectFromOp(165, Uint8Array.from([0x01, 0x01, 0x01, 0x00]), 1);
  assert.deepEqual({ set: fl165.set, data: fl165.data }, { set: 59, data: 0 });
  assert.equal(roP6EffectFromOp(165, Uint8Array.from([0x00, 0x01, 0x01, 0x00]), 1).kind, 'focusline-disable');
  // op166 enable -> Horizone row 9 {61,0} (Init_Horizone @0x14d7e8); else
  // disable. No position operands on either path (x/y null).
  const hz = roP6EffectFromOp(166, Uint8Array.from([0x01, 0xff, 0xff, 0xff]), 1);
  assert.deepEqual({ set: hz.set, data: hz.data, x: hz.x, y: hz.y }, { set: 61, data: 0, x: null, y: null });
  assert.equal(roP6EffectFromOp(166, Uint8Array.from([0x00, 0x00, 0x06, 0x00]), 1).kind, 'focusline-disable');
  // op163 `05 ..` -> sub 5 -> {50,1}; `02 ..` -> {48,0} (uxtb @0x14c926,
  // cmp #7 + bhi skip @0x14c92a-34).
  assert.deepEqual(roP6QuickScrollLineRes(5), { set: 50, data: 1 });
  assert.deepEqual(roP6QuickScrollLineRes(7), { set: 50, data: 0 });
  assert.equal(roP6QuickScrollLineRes(8), null);
  assert.equal(ROP6_QUICKSCROLLLINE_SUBTYPES.length, 8);
  const qsl = roP6EffectFromOp(163, Uint8Array.from([0x05, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00]), 1);
  assert.deepEqual({ set: qsl.set, data: qsl.data }, { set: 50, data: 1 });
  // The manager plans the resolved sprite (set/data proven; x/y null: no
  // position operands @0x1557e0/@0x155ba4).
  const mgr = createRoP6EffectManager();
  mgr.add(1, hz);
  assert.deepEqual(mgr.plan(1), [{ op: 'sprite', set: 61, data: 0, x: null, y: null, why: undefined }]);
});

/* ---------------- 10. shared frame.js + ImageFont (round 10) ---------------- */

test('frame: SpriteGroup tail rule + ChangeState slot map (tbb @0x1bc442-46)', () => {
  // u16 pairs until a (-1,-1) pad; the boot reads the title form this way.
  const tail = Uint8Array.from([81, 0, 1, 0, 80, 0, 1, 0, 0xff, 0xff, 0xff, 0xff, 9, 9, 9, 9]);
  assert.deepEqual(roP6SpriteGroupSlotsFromTail(tail), [{ set: 81, data: 1 }, { set: 80, data: 1 }]);
  assert.deepEqual(roP6SpriteGroupSlotsFromTail({ raw: tail }), [{ set: 81, data: 1 }, { set: 80, data: 1 }]);
  assert.deepEqual(roP6SpriteGroupSlotsFromTail(new Uint8Array(0)), []);
  // State -> slot: 0->0 NORMAL @0x1bc44e, 1->1 PRESSED @0x1bc4d6, 2->2
  // @0x1bc4fe, 3/5->3 @0x1bc518/@0x1bc498, 4->4 @0x1bc532, -1/other ->
  // the null leg @0x1bc472.
  const slots = [{ set: 81, data: 1 }, { set: 81, data: 2 }, { set: 81, data: 3 }, { set: 81, data: 4 }, { set: 81, data: 5 }];
  assert.deepEqual(roP6SpriteGroupSlotForState(slots, 0), { set: 81, data: 1 });
  assert.deepEqual(roP6SpriteGroupSlotForState(slots, 1), { set: 81, data: 2 });
  assert.deepEqual(roP6SpriteGroupSlotForState(slots, 2), { set: 81, data: 3 });
  assert.deepEqual(roP6SpriteGroupSlotForState(slots, 3), { set: 81, data: 4 });
  assert.deepEqual(roP6SpriteGroupSlotForState(slots, 5), { set: 81, data: 4 });
  assert.deepEqual(roP6SpriteGroupSlotForState(slots, 4), { set: 81, data: 5 });
  assert.equal(roP6SpriteGroupSlotForState(slots, -1), null);
  assert.equal(roP6SpriteGroupSlotForState(slots, 6), null);
  assert.equal(roP6SpriteGroupSlotForState(slots.slice(0, 1), 1), null, 'missing tail slot paints nothing');
});

test('frame: the saveload corner paints real pixels through the shared painter', async () => {
  // CG's corner plan (imported) over sets 80/81 rest data 1, painted by
  // planRoP6Frame/paintRoP6FramePlanned at the abs rects — the exact shape
  // the app.js corner mount runs. Imagesets 92/93 carry real ink.
  const corner = planRoP6SaveLoadCorner({ shown: true, hiddenByCancel: false });
  assert.equal(corner.sprites.length, 2);
  assert.deepEqual(corner.sprites.map((s) => [s.set, s.data, s.state, s.frame]), [[81, 1, 0, 0], [80, 1, 0, 0]]);
  const hidden = planRoP6SaveLoadCorner({ shown: false, hiddenByCancel: false });
  assert.deepEqual(hidden.sprites, [], 'createArg != 0 paints nothing');
  const deps = makeDeps();
  await deps.preload([[92, 0], [92, 1], [93, 0], [93, 1]]);
  const sets = new Map([[80, sprOf(80)], [81, sprOf(81)]]);
  const isetOf = (set) => sets.get(set).header.imageSetNo;
  const r = makeRaster(1280, 768);
  let drawn = 0;
  for (const s of corner.sprites) {
    const fp = planRoP6Frame({
      slots: [{ set: s.set, data: s.data }], state: s.state, cutIdx: s.frame,
      sets, x: s.rect.x, y: s.rect.y,
      dims: (set, img) => {
        const im = deps.image(isetOf(set), img);
        return im ? { w: im.w, h: im.h } : null;
      },
    });
    assert.ok(fp, `set ${s.set} data 1 cut 0 plans`);
    drawn += paintRoP6FramePlanned(r.ctx, fp, { image: (set, img) => deps.image(isetOf(set), img) });
  }
  assert.ok(drawn > 0, 'frame painter executed part draws');
  assert.ok(r.ink() > 0, 'corner sprites land real ink');
  assert.equal(planRoP6Frame({ slots: [{ set: 80, data: 1 }], state: 0, cutIdx: 0, sets: new Map(), x: 0, y: 0 }), null);
  assert.equal(planRoP6Frame({ slots: [{ set: 80, data: 1 }], state: 0, cutIdx: 99, sets, x: 0, y: 0 }), null);
});

test('frame: the popup ImageFont plans advances and paints glyph ink', async () => {
  // CommonPop::SetState @0x18e654: set 112, track 0, '0'..'9','-','+' ->
  // images 2..13 @0x7b21d8; advance = glyph width (u8 [img,#4] @0x19f3b8),
  // height = max glyph height = 24 (measured on shipped imageset 112:
  // widths 11..17, all heights 24).
  assert.equal(ROP6_IMAGEFONT_POPUP.set, 112);
  assert.equal(ROP6_IMAGEFONT_POPUP.height, 24);
  assert.equal(ROP6_IMAGEFONT_POPUP.alignFlags, 0x14, 'right+vcentre bits, not a size-20');
  const deps = makeDeps();
  await deps.preload([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((img) => [112, img]));
  const sizeOf = (img) => {
    const im = deps.image(112, img);
    return { w: im.w, h: im.h };
  };
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => deps.image(112, i).h),
    [24, 24, 24, 24, 24, 24, 24, 24, 24, 24, 24, 24]);
  // '12-3+4' at box (0,0,200,100): right align (bit2) packs to the right
  // edge, vcentre (bit4) centres the 24px row at y=38.
  const plan = planRoP6ImageFont('12-3+4', { x: 0, y: 0, w: 200, h: 100 }, ROP6_IMAGEFONT_POPUP, { glyphSize: sizeOf });
  assert.deepEqual(plan.glyphs.map((g) => g.image), [3, 4, 12, 5, 13, 6]);
  const widths = plan.glyphs.map((g) => g.w);
  assert.equal(plan.width, widths.reduce((a, b) => a + b, 0), 'track 0: width = glyph widths');
  assert.equal(plan.glyphs[0].x, 200 - plan.width, 'right edge @0x19dcb4-@0x19dcbc');
  assert.ok(plan.glyphs.every((g) => g.y === 38), 'vcentre (100-24)/2 @0x19dcc0-@0x19dccc');
  // Unknown chars skip engine-faithfully (map miss @0x19dd2c-3a).
  const skip = planRoP6ImageFont('1?2', { x: 0, y: 0, w: 200, h: 100 }, ROP6_IMAGEFONT_POPUP, { glyphSize: sizeOf });
  assert.deepEqual(skip.glyphs.map((g) => g.ch), ['1', '2']);
  const r = makeRaster(200, 100);
  const n = paintRoP6ImageFontPlanned(r.ctx, plan, { image: (set, img) => deps.image(set, img), set: 112 });
  assert.equal(n, 6);
  assert.ok(r.ink() > 0, 'glyph blits land real ink');
});

/* ---------------- 11. text tags + font-size + mono (round 10) ---------------- */

test('text: 0x07 opens a colour, 0x0b closes to default, palette @0x7b3734', () => {
  // A real shipped op64 string (chunk1/block11, 71 bytes): 07 37 ... 0a
  // ... 0b — the whole body runs colour 7, the 0x0a stays a visible break.
  const real = Uint8Array.from(Buffer.from('0737ec9db4eab1b420ec9584eb8b8c20eb93afed9598eb8ba42e0aeb8ba4eba5b820ebb0a9ebb295ec9db4eb829820ec9ea5ec868ceba5bc20ecb0beec9584ebb3b4ec9e902e0b', 'hex'));
  const parsed = parseRoP6TagRuns(real);
  assert.deepEqual(parsed.runs, [{ start: 2, len: 68, color: 7 }]);
  assert.deepEqual([...parsed.tagBytes].sort((a, b) => a - b), [0, 1, 70]);
  // Nesting: push 2, push 5, close -> DEFAULT (never restore-outer), close
  // -> default. The device resets current := 0xff on every close
  // (@0x1b1532-38); the stack holds tag types only, no colours.
  const nest = parseRoP6TagRuns(Uint8Array.from([0x41, 0x07, 0x32, 0x42, 0x07, 0x35, 0x43, 0x0b, 0x44, 0x0b, 0x45]));
  assert.deepEqual(nest.runs.map((r) => [r.start, r.len, r.color]),
    [[0, 1, null], [3, 1, 2], [6, 1, 5], [8, 1, null], [10, 1, null]]);
  // Orphan close (empty stack) keeps the current colour and pops nothing
  // (beq @0x1b1480; 0 shipped instances — depth never goes negative).
  const orphan = parseRoP6TagRuns(Uint8Array.from([0x0b, 0x07, 0x32, 0x41, 0x0b, 0x42]));
  assert.deepEqual(orphan.runs.map((r) => [r.start, r.len, r.color]), [[3, 1, 2], [5, 1, null]]);
  assert.deepEqual([...orphan.tagBytes].sort((a, b) => a - b), [0, 1, 2, 4]);
  // idx > 9 is ignored (keeps the current colour @0x1b04ce-@0x1b04da):
  // the shipped oddballs are 0x07 'C' (idx 19) and 0x07 0xEC (idx 188).
  const odd = parseRoP6TagRuns(Uint8Array.from([0x07, 0x43, 0x41, 0x07, 0xec, 0x42]));
  assert.deepEqual(odd.runs.map((r) => r.color), [null, null]);
  // 0x0d skips itself + 1 (@0x1b143c-46). [p6-TXT] RC2-09: 0x19 is the
  // device's DEFAULT char path (theater tbh @0x23bb3e -> @0x23bc14: a visible
  // 1-byte char), never a throw; `strict` keeps the old named refusal.
  const cr = parseRoP6TagRuns(Uint8Array.from([0x41, 0x0d, 0x58, 0x42]));
  assert.deepEqual(cr.runs.map((r) => [r.start, r.len]), [[0, 1], [3, 1]]);
  assert.throws(() => parseRoP6TagRuns(Uint8Array.from([0x41, 0x19]), { strict: true }), /CalculateLine @0x1b1221/);
  const kept = parseRoP6TagRuns(Uint8Array.from([0x41, 0x19, 0x42]));
  assert.deepEqual(kept.runs, [{ start: 0, len: 3, color: null }]);
  assert.deepEqual(parseRoP6TagRuns(Uint8Array.from([0x41, 0x19, 0x42]), { allowTags: true }).runs, kept.runs, 'allowTags is accepted, no longer needed');
  // 0x08 = zero-width skip (@0x23bb8a); 0x0c = a letter tag consumed to the
  // next 0x08/0x0b (GotoEndTag @0x23a5a8), whose 0x0b pop does NOT reset the
  // colour (only a popped type 7 does, @0x23bcd0-d2 -> @0x23bd6a).
  const sk = parseRoP6TagRuns(Uint8Array.from([0x41, 0x08, 0x42]));
  assert.deepEqual(sk.runs.map((r) => [r.start, r.len]), [[0, 1], [2, 1]]);
  assert.deepEqual([...sk.tagBytes], [1]);
  const lt = parseRoP6TagRuns(Uint8Array.from([0x07, 0x32, 0x41, 0x0c, 0x61, 0x31, 0x08, 0x42, 0x0b, 0x43]));
  assert.deepEqual(lt.runs.map((r) => [r.start, r.len, r.color]), [[2, 1, 2], [7, 1, 2], [9, 1, 2]]);
  // The palette: 10 entries, byte0 red per @0x1a062e.
  assert.equal(ROP6_TEXT_PALETTE.length, 10);
  assert.equal(ROP6_TEXT_PALETTE[0], '#ffffff');
  assert.equal(ROP6_TEXT_PALETTE[7], '#bdbbac');
});

test('text: the two shipped nested runs reset to default on close', () => {
  // Max nesting depth shipped is 2, on exactly these two runs; both are
  // `07 7 ... 07 2 ... 0b TEXT 0b` — the TEXT run is DEFAULT (null), which
  // is what distinguishes reset-to-default (@0x1b1532-38) from
  // restore-outer. (chunk203/key5442 = block232073, chunk220/key47 =
  // block249002; keys are the u32 text-bank offsets.)
  const h203 = '0737eab7b8eb8a9420ebb095ec8aa420ec9588ecaabdec9790ec849c20ec9687eab3a020eab8b420'
    + '0732ecb2a0ed8c900bec9d8420eb8184eca791ec96b4eb8388eb8ba42e0b';
  const p203 = parseRoP6TagRuns(Uint8Array.from(Buffer.from(h203, 'hex')));
  assert.deepEqual(p203.runs, [
    { start: 2, len: 38, color: 7 },
    { start: 42, len: 6, color: 2 },
    { start: 49, len: 20, color: null },
  ]);
  assert.deepEqual([...p203.tagBytes].sort((a, b) => a - b), [0, 1, 40, 41, 48, 69]);
  const h220 = '0737eb85b8eab5acecb998eab08020eca3bceba8b8eb8b8820ec9588ec9790ec849c20'
    + '0732ebad89ed88aded95b4eca78420ec97b4ec87a00beba5bc20eababceb82b420ebb3b4ec9880eb8ba42e0b';
  const p220 = parseRoP6TagRuns(Uint8Array.from(Buffer.from(h220, 'hex')));
  assert.deepEqual(p220.runs, [
    { start: 2, len: 33, color: 7 },
    { start: 37, len: 19, color: 2 },
    { start: 57, len: 21, color: null },
  ]);
  assert.deepEqual([...p220.tagBytes].sort((a, b) => a - b), [0, 1, 35, 36, 56, 78]);
});

test('text: font-size cell + mono anchor/alpha', () => {
  // flSetSize @0x1da285 stores the u16 at font+0x74 (@0x1da288); 0 -> 14.
  assert.equal(ROP6_FONT_DEFAULT_SIZE, 14);
  assert.equal(fontSizeRoP6(0), 14);
  assert.equal(fontSizeRoP6(20), 20);
  const cell = createRoP6FontSize();
  assert.equal(cell.get(), 14);
  assert.equal(cell.set(0), 14);
  assert.equal(cell.set(22), 22);
  assert.equal(cell.get(), 22);
  // Mono anchor: X = viewBox centre (@0x16117c-@0x16118e), Y = s16
  // [mono,#0x24] (@0x161182).
  assert.deepEqual(roP6MonoAnchor(1280, 300), { x: 640, y: 300 });
  assert.deepEqual(roP6MonoAnchor(1279, 0), { x: 639, y: 0 });
  // Mono alpha: += step per draw clamped 0..100 (@0x16113a-56), frozen iff
  // [mono,#5] == 2 (@0x16113e-44).
  assert.equal(roP6MonoAlphaTick(50, 5), 55);
  assert.equal(roP6MonoAlphaTick(98, 5), 100);
  assert.equal(roP6MonoAlphaTick(2, -5), 0);
  assert.equal(roP6MonoAlphaTick(50, 5, 2), 50);
});

