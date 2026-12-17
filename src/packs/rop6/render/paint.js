/** Pack-6 (회색도시 2) scene paint: the talk portrait, the touch ring and the
 * field ops as pure render functions.
 *
 * Provenance (main binary `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32`; record `.analysis/rop6/audit/AY-paint.md`).
 * This module settles the two refusals the loop lane published in
 * `.analysis/rop6/audit/AO-play4.md` §AM (`PORTRAIT_FRAME`, `PORTRAIT_ORIGIN`)
 * and paints the ring/field ops the loop publishes but never draws (AO §AH).
 *
 * PORTRAIT ORIGIN (rest position, per slot) — `EventChar::DrawTalkChar
 * @0x16197c`: X = div100(viewBox.w * T5[slot]) with the 5-byte factor table
 * T5 = {20,35,50,65,80} @0x7B1314 (memcpy'd to the stack @0x161996 with r2=5;
 * slot byte read @0x161a1e; mul @0x161a26; smull div100 @0x161a34-@0x161a3e;
 * box words from `flGetViewBox @0x1d88d0` via @0x161a08, w = [sp,#0x38]
 * @0x161a14). Y = viewBox.h + `GameSwitch::GetCharPosition(char) @0x151d84`
 * (h = [sp,#0x3c] @0x161a30-@0x161a3c; add @0x161a4c). charPos is
 * `[GS+0x334][char]`, memset to 0 by `InitCharPosition @0x151ca5`
 * (@0x151cc4-@0x151cce), and its only script writer op134 `SetCharPosition
 * @0x151d64` ships 0 commands — so Y = viewBox.h on every shipped line. The
 * slide-in offsets ([slot,#0xd] 0->5: 0 by `SetTalkChar @0x16186c`, +1/draw
 * @0x161b10-16 / @0x161b98, finish at 6 via `@0x1612f4`) and
 * the [slot,#0x27] jitter legs (@0x161bc2) are runtime animation, modelled
 * by `roP6PortraitSlotTick` (0 at rest only when mode==1 and jitter disarmed).
 * Slot 8 (ONE shipped op129) places OUTSIDE the 0..4 draw loop (`cmp #5
 * @0x161b26`) so the device never paints it; X reads box.x = 0 at rest
 * (@0x161a1e) — modelled as {x:0, placed:false}, not a refusal.
 *
 * PORTRAIT CUT (per layer, per frame) — `cCostumeModel::Draw @0x1455fd` ->
 * `cCostumeLayer::__Draw @0x145289`:
 * - animIdx = the talk motion = op129 u8@11 (stage-1 @0x1496d0: sb=cmd+11;
 *   stage-2 @0x14afe4 [sp+4]=sxtb(sb); `SetTalkChar @0x161808` loads
 *   sb=[sp,#0x2c] @0x161816 -> r3 @0x16185a -> `SetTalkCharMotion @0x161568`
 *   -> `SetCurrentAnimationIndex @0x1457f1` @0x1615c8; 19 shipped values,
 *   0/6744 OOR vs per-char anim counts). The flag is u8@10 ([sp]=sxtb(fp);
 *   lr=[sp,#0x28] @0x16184e -> [sp] -> flip @0x1615d0; shipped {1:3264,
 *   2:3480}). The DrawTalkChar +1 re-arm (@0x161ad6-@0x161af2) walks the
 *   motion while painted — modelled by `roP6PortraitSlotTick`, not by
 *   painting the named motion alone.
 * - file node (anim, layer): node u32[0] = layer index, u32[1] = DATA index
 *   into the layer base set's spriteDatas (736/736 shipped nodes resolve
 *   in-range with a valid cut-0/frame/non-empty part list; u32[2] = 0 on all
 *   736). The runtime per-baseSet entry's [#4] is bounds-checked against
 *   dataCount (@0x1457cc-@0x1457d0) and selects the data object whose cuts
 *   the draw walks (@0x1452ea-@0x145300).
 * - cutIdx = [layer,#0x14] = -1 fresh (layer ctor `@0x1451d4`), 0 after
 *   `SetCurrentAnimationIndex`'s per-layer arm; stepped by
 *   `__UpdateDrawFrame @0x14522d` per draw while unpaused (call `@0x145528`,
 *   skipped when the pause flag is set `@0x145520-28`; pause =
 *   `IsInGameEventPause @0x19418c`): tick=[layer,#0x18]+1; tick<duration →
 *   hold; else cutIdx++ (`@0x145254`), tick=0 (`@0x145282`); on wrap either
 *   restart (cutIdx=0,tick=0 `@0x14527a`) or HOLD the last cut (cutIdx =
 *   cutCount-1, tick = duration `@0x145270-74`) per the
 *   [model,#0x24]==[model,#0x28]-1 / [layer,#0x1c]==1 comparisons
 *   (`@0x145258-68`) — see `roP6CostumeCutTick`. cut = data.cuts[cutIdx];
 *   frame = base.frames[cut.frame] (node[0] < frameCount @0x145312-@0x145316).
 * - per-draw slot tick (`DrawTalkChar @0x16197c`, round 10 — see
 *   `roP6PortraitSlotTick`): slide mode [slot,#0xa] (0 enter / 1 rest / 2
 *   leave) with d=[slot,#0xd] 0→5 over 6 draws then `SetTalkCharNextState
 *   @0x1612f4` (0→1 d=0; 2→`InitTalkCharData @0x1612b8` free); slide offsets
 *   from (mode, slot, d): enter slot0/1 X+=3d-15 `@0x161c1c`, slot2 Y+=15-3d
 *   `@0x161c7c`, slot3/4 X+=15-3d `@0x161a78-82`; leave slot0/1 X+=-3d
 *   `@0x161c38`, slot2 X+=±3d by motion≤27 `@0x161c2a`, slot3/4 X+=3d
 *   `@0x161b5a`; motion [slot,#0xc] uses bit 0 (`lsls r2, r3, #0x1f; bmi`
 *   `@T 0x1b2a04` / `@O 0x161acc`) to distinguish even (talking) vs odd
 *   (idle) pairs: `!showTalkMotion` advances even `+1` once (then holds),
 *   `showTalkMotion` steps odd `-1` once when baseMotion is even;
 *   OOR motions write current-anim -1 (`@0x14583a-44`, NOT ignored); jitter
 *   X+=Rand()%[slot,#0x2c], Y+=Rand()%[slot,#0x31]
 *   iff [slot,#0x27]!=0 (`@0x161bc2-@0x161be6`, `RandNE=Rand()%bound
 *   @0x1e8b28-3c`). Slide/motion/jitter tick even when paused; only the CUT
 *   advance is pause-gated.
 * - per part p: image = getImage(matchedImageSet, part.image) (halfword
 *   @0x14544c + vtbl+0x28 @0x145450; NULL -> skip @0x145456). The matched set
 *   is an IMAGE-set id (`GetLayerMatchedImageSetIndex @0x143349` — the name;
 *   the AM lane paints row sets through assets.js loadImage(set,img) with
 *   real pixels); only the BASE set is a sprite-set id (the +0x10/+0x14/+0x18
 *   tables are the SetSpriteSetInfo @0x1c2585 layout). x = originX +
 *   (+/-anchorX) + (+/-cut.dx) + part.dx (+revX); y = originY + anchorY +
 *   cut.dy + part.dy (+revY) (anchors @0x1453b6-@0x1453c4; flip-lane node
 *   adjust @0x1453d0-@0x1453e4; non-flip lane @0x145598-@0x14559e; part add
 *   @0x145484/@0x145488; rev add @0x14548e-@0x14549a).
 * - flip = ((flag==1)?1:0) XOR ((data.data1&0x80)?1:0): [model,#0x2c] =
 *   (flag==1) (@0x1615d0-@0x1615dc rsbs/adc idiom, no remap follows — read,
 *   not assumed), fx bit2 @0x145676-@0x14567a, ubfx @0x145390, data1 MSB leg
 *   @0x145394-@0x1453b4. data1.MSB = 0 on all 736 shipped pairs, so shipped
 *   flip = (flag==1) exactly; the port still implements the XOR.
 *   The layer flip is a LAYOUT mirror, never a pixel mirror (round 10): the
 *   bit2 it sets in the copied fx is CONSUMED (`bic @0x145404-0a`), the
 *   per-part fx flags start at 0 (`@0x14542e`), and `DrawImageImpl` ORs only
 *   the PART flip bits (`ubfx #0x10,#2 @0x1454c8` → `flip<<2 @0x1c20ca`).
 *   The layer flip reaches pixels NOWHERE: it negates anchorX/cut.dx
 *   (`@0x1453bc/@0x1453d6`) and negates link rot in fillFx's bit2 leg
 *   (`@0x1c2404-0c`, the only other r8 read in `@0x1c2370-@0x1c253e`).
 *   Shipped portrait anchors are 0/736 nonzero, portrait-path cut.dx/dy 0/8504
 *   nonzero (base-set cuts `[layer,#0x10] @0x1452ea-302`; the match resolves
 *   IMAGES only, `GetLayerMatchedImageSetIndex @0x143348`), part flips
 *   0/39180 nonzero — so flag-1 and flag-2 paint PIXEL-IDENTICAL on every
 *   shipped portrait line (modulo unmodelled rot direction on 76 bit2-linked
 *   part draws). The 2 nonzero cuts in the corpus (set 746 d1/d2 cut0:
 *   (6,-5)/(25,9)) are never portrait cuts — 746 is never any layer's base
 *   set (its portrait role is matched image set only, char8/model5 part1
 *   cos1) — and reach paint solely through the field path (slm 1_167 uid8,
 *   motion 2 = data 2; no form tail, SET_09 row, or op185 names it). The
 *   port mirrors part flips only.
 * - rev: key = layer<<20|frame<<10|part (`__MakeKey_FrameImageRev`
 *   @0x14337c-@0x143384; lookup args @0x14545a-@0x145478), map lookup
 *   `GetInFrameImageRevData @0x143388` (@0x143390-@0x143bc), adjust =
 *   s32[rev,#0xc]/#0x10 (@0x14548e-@0x14549a). 6 shipped (model, costume,
 *   motion, layer, part) triples hit (all with nonzero adjust).
 * - blend: `cGameImageSet::DrawImageImpl @0x1c20b0` @0x1454d4 — the same
 *   sprite path the port's paintRoP6Frame implements.
 * The port mirrors PART flips about the part centre (the sprite-path
 * convention). The engine's GL-side pivot (`oes2TransformMirror @0x1e2e7d`
 * has 0 direct callers) stays unread, but the composition forces a
 * bbox-preserving content mirror: the dst box (x,y,w,h) passes through
 * `DrawImageImpl @0x1c20b0` UNCHANGED by flip (`@0x1c20d4-@0x1c20ec`), the
 * part geometry (dx, w) is untouched by the flip lane, and only the
 * anchor/cut offsets negate — any pivot but the box centre would shift the
 * box and break the layout-mirror composition.
 *
 * FIELD OPS + RING — `roP6FieldSceneOps` ops: field sprites use their motion
 * DIRECT as the data index (`SetSpriteAction @0x1adcd1` -> `SetActionIndex
 * @0x1c337c` @0x1adce4; no action-id lookup exists on the field/ring paths),
 * cut 0 pinned (the port's documented runtime-frame approximation for
 * multi-cut rows); the ring uses data[kind] with the LIVE cut op.cut
 * (`__SetTouchEffectParam @0x1ac920` motion=kind @0x1ac976; cutCounts
 * [12,12,24] from set 135; cut read `ldrsh [spr+6]` @0x1ab680, draw
 * @0x1ab680-@0x1ab6de; release @0x1ab704-@0x145716). Ring ops are
 * screen-anchored, never cam-shifted.
 *
 * Pure: no DOM, no fetch, no canvas. `deps` = { set(setNo)->parsed|null,
 * image(imageSetNo, imgIdx)->{w,h,rgba}|null } (sync; the host preloads).
 * Every OOR input is a named refusal or an engine-faithful skip — never a
 * throw, never a silent wrong pixel.
 */

import { applyRoP6LinkFx, describeRoP6Cut, describeRoP6Frame, freshRoP6Fx, paintRoP6Frame, resolveRoP6CutLink, mirrorRoP6PartsX } from './sprite.js'; // [p6-FA] + the data1 mirror

/** The talk-slot X factor table, 5 bytes @0x7B1314 (percent of viewBox.w). */
export const ROP6_PORTRAIT_SLOT_PCT = Object.freeze([20, 35, 50, 65, 80]);

/** Shipped talk motions (op129 u8@11; 19 values, no 15; 0/6744 OOR). */
export const ROP6_PORTRAIT_MOTIONS = Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19]);

/** Shipped talk flags (op129 u8@10: {1:3264, 2:3480}; flip iff flag == 1). */
export const ROP6_PORTRAIT_FLAGS = Object.freeze([1, 2]);

/** op129 operand order (stage-1 @0x1496d0 + SetTalkChar @0x161808): char/slot/flag/motion. */
export const ROP6_TALKOP129 = Object.freeze({ char: 0, slot: 1, flag: 2, motion: 3 });

function sxtb(b) {
  return b >= 0x80 ? b - 0x100 : b;
}

/** Decode one op129's four operand bytes (sxtb each, @0x14afe4-@0x14aff0). */
export function roP6TalkOp129Args(bytes4) {
  if (!bytes4 || bytes4.length < 4) return { refusal: 'rop6-portrait-op129-short (SetTalkChar @0x161808 takes 4 bytes @0x14afe0)' };
  // motion = cmd+11 (sb -> [sp,#0x2c] @0x161816 -> r3 @0x16185a -> anim
  // @0x1615c8); flag = cmd+10 (fp -> [sp,#0x28] @0x16184e -> flip @0x1615d0).
  return { char: sxtb(bytes4[0]), slot: sxtb(bytes4[1]), flag: sxtb(bytes4[2]), motion: sxtb(bytes4[3]) };
}

/**
 * The talk portrait rest origin for a slot.
 * X = trunc(viewW * T5[slot] / 100) (@0x161a26-@0x161a3e div100; positive leg).
 * Y = viewH + charPosY (charPosY = GetCharPosition @0x151d84; 0 fresh and on
 * every shipped line since op134 ships 0 commands).
 * @returns {{x, y} | {refusal}} — slot outside 0..4 refuses by name.
 */
export function roP6PortraitOrigin(slot, viewW, viewH, { charPosY = 0 } = {}) {
  if (!Number.isFinite(viewW) || !Number.isFinite(viewH) || viewW <= 0 || viewH <= 0) {
    return { refusal: `rop6-portrait-viewbox-unknown:${String(viewW)}x${String(viewH)} (flGetViewBox @0x1d88d0)` };
  }
  if (slot === 8) {
    // The ONE shipped slot-8 op129: placed outside the 0..4 draw loop (cmp #5
    // @0x161b26) so the device never paints it; X reads box.x = 0 at rest
    // (@0x161a1e). Device-true invisible — not a refusal.
    return { x: 0, y: Math.trunc(viewH), placed: false };
  }
  if (!Number.isInteger(slot) || slot < 0 || slot > 4) {
    return { refusal: `rop6-portrait-slot-OOR:${String(slot)} (T5 @0x7B1314 holds 5 factors; draw loop 0..4 @0x161b26)` };
  }
  return {
    x: Math.trunc((viewW * ROP6_PORTRAIT_SLOT_PCT[slot]) / 100),
    y: Math.trunc(viewH) + (Number.isFinite(charPosY) ? Math.trunc(charPosY) : 0),
    placed: true,
  };
}

const MODEL_BY_IDX_CACHE = new WeakMap();
const NODE_BY_LAYER_CACHE = new WeakMap();
const REV_BY_KEY_CACHE = new WeakMap();

function modelByIdxMap(models) {
  let cached = MODEL_BY_IDX_CACHE.get(models);
  if (!cached || cached.len !== models.length) {
    const map = new Map();
    for (let i = 0; i < models.length; i += 1) {
      const m = models[i];
      if (m && !map.has(m.index)) map.set(m.index, m);
    }
    cached = { len: models.length, map };
    MODEL_BY_IDX_CACHE.set(models, cached);
  }
  return cached.map;
}

function nodeByLayerMap(nodes) {
  let cached = NODE_BY_LAYER_CACHE.get(nodes);
  if (!cached || cached.len !== nodes.length) {
    const map = new Map();
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      if (n && !map.has(n[0])) map.set(n[0], n);
    }
    cached = { len: nodes.length, map };
    NODE_BY_LAYER_CACHE.set(nodes, cached);
  }
  return cached.map;
}

function revByKeyMap(matches) {
  let cached = REV_BY_KEY_CACHE.get(matches);
  if (!cached || cached.len !== matches.length) {
    const map = new Map();
    for (let i = 0; i < matches.length; i += 1) {
      const revs = matches[i].revs;
      for (let j = 0; j < revs.length; j += 1) {
        const r = revs[j];
        if (!map.has(r.key)) map.set(r.key, { x: r.adjX | 0, y: r.adjY | 0 });
      }
    }
    cached = { len: matches.length, map };
    REV_BY_KEY_CACHE.set(matches, cached);
  }
  return cached.map;
}

/**
 * Resolve one portrait layer's CUT: the base-set data + cut + frame + parts.
 * @param {object} catalog parseRoP6CostumeCatalog result
 * @param {Map} sprites baseSetNo -> parseRoP6SpriteSet result
 * @param {number} modelIdx catalogue record index (SET_13 s16@+6 @0x1614dc)
 * @param {number} motion anim index (op129 u8@11; re-arm +1 @0x161ad6 is runtime)
 * @param {number} layerIdx layer index
 * @param {number} cutIdx frame index ([layer,#0x14]; 0 fresh @0x1457e6)
 * @returns {{baseSet, dataIdx, data, cut, frame, parts} | {refusal}}
 */
export function roP6PortraitCut(catalog, sprites, modelIdx, motion, layerIdx, cutIdx = 0) {
  const model = catalog && Array.isArray(catalog.models) ? modelByIdxMap(catalog.models).get(modelIdx) ?? null : null;
  if (!model) return { refusal: `rop6-portrait-cut-model-${String(modelIdx)} (InitCostumeModel @0x145c54 bounds @0x145c6a-@0x145c72)` };
  const layer = model.layers[layerIdx];
  if (!layer) return { refusal: `rop6-portrait-cut-layer-${String(layerIdx)} (model ${modelIdx} carries ${model.layers.length} layers)` };
  if (!Number.isInteger(motion) || motion < 0 || motion >= model.anims.length) {
    return { refusal: `rop6-portrait-cut-motion-${String(motion)} (SetCurrentAnimationIndex bounds @0x1457f6-@0x145804; model ${modelIdx} carries ${model.anims.length} anims)` };
  }
  const node = nodeByLayerMap(model.anims[motion].nodes).get(layerIdx) ?? null;
  if (!node) return { refusal: `rop6-portrait-cut-node-${modelIdx}/${motion}/${layerIdx} (no file node names this layer; per-baseSet entry miss @0x1457b4-@0x1457c2 draws nothing)` };
  const spr = sprites && typeof sprites.get === 'function' ? sprites.get(layer.baseSet) : null;
  if (!spr || !Array.isArray(spr.spriteDatas)) {
    return { refusal: `rop6-portrait-cut-baseset-${layer.baseSet} (layer ctor table @0x1451fa; unsettled without the parsed base set)` };
  }
  const data = spr.spriteDatas[node[1]];
  if (!data) return { refusal: `rop6-portrait-cut-data-${node[1]} ([entry,#4] bounds vs dataCount @0x1457cc-@0x1457d0)` };
  if (!Number.isInteger(cutIdx) || cutIdx < 0 || cutIdx >= data.cuts.length) {
    return { refusal: `rop6-portrait-cut-idx-${String(cutIdx)} ([layer,#0x14] vs cutCount @0x1452f4-@0x1452f8 draws nothing)` };
  }
  const cut = data.cuts[cutIdx];
  const frame = spr.frames[cut.frame];
  if (!frame) return { refusal: `rop6-portrait-cut-frame-${cut.frame} (node[0] vs frameCount @0x145312-@0x145316)` };
  return { baseSet: layer.baseSet, dataIdx: node[1], data, cut, frame, parts: frame.parts, links: spr.links || [] };
}

/**
 * The layer flip bit: ((flag==1)?1:0) XOR ((data1&0x80)?1:0).
 * [model,#0x2c] = (flag==1) (@0x1615d0-@0x1615dc idiom, no remap); fx bit2
 * @0x145676-@0x14567a; ubfx @0x145390; data1 MSB leg @0x145394-@0x1453b4.
 * This is a LAYOUT mirror (anchor/cut negation + link-rot negation), NOT a
 * pixel mirror — see the module header. It must never XOR part flips.
 */
export function roP6PortraitFlip(flag, data1) {
  const fxBit = flag === 1 ? 1 : 0;
  const msb = (data1 & 0x80) !== 0 ? 1 : 0;
  return fxBit ^ msb;
}

/**
 * Rev adjust for one part: key = layer<<20|frame<<10|partIdx
 * (@0x14337c-@0x143384; args @0x14545a-@0x145478), map
 * GetInFrameImageRevData @0x143388; adjust s32[rev,#0xc]/#0x10
 * (@0x14548e-@0x14549a). Miss -> {x:0, y:0} (cbz @0x14548e skips).
 */
export function roP6PortraitRev(costume, layerIdx, frameIdx, partIdx) {
  if (!costume || !Array.isArray(costume.matches)) return { x: 0, y: 0 };
  const key = ((layerIdx << 20) | (frameIdx << 10) | partIdx) >>> 0;
  const hit = revByKeyMap(costume.matches).get(key);
  return hit ? { x: hit.x, y: hit.y } : { x: 0, y: 0 };
}

/**
 * One costume-layer cut step (`cCostumeLayer::__UpdateDrawFrame @0x14522d`,
 * pure). Guards (NULL data / cutIdx<0 / cutIdx>=cutCount `@0x145230-40`) hold
 * silently; else tick+1, hold while tick < duration (`@0x145246-50`), else
 * cutIdx++ (`@0x145254`) and tick=0 (`@0x145282`); on wrap `loop=true`
 * restarts (0,0 `@0x14527a`), `loop=false` HOLDS the last cut (cutCount-1,
 * tick=duration `@0x145270-74`). The engine picks the leg by comparing
 * [model,#0x24]==[model,#0x28]-1 else [layer,#0x1c]==1 (`@0x145258-68`) —
 * runtime values; the caller passes the modelled choice as `loop`.
 * NOTE the field path differs: `NextCut @0x1c342d` advances iff ++tick >
 * duration and always wraps (see sprite.js).
 * @param {{cuts:{duration}[]}} data sprite data (cutCount = cuts.length)
 * @param {{cutIdx, tick}} st layer cut state ([layer,#0x14] / [layer,#0x18])
 * @returns {{cutIdx, tick, advanced, wrapped}}.
 */
export function roP6CostumeCutTick(data, st, { loop = true } = {}) {
  const cuts = (data && Array.isArray(data.cuts)) ? data.cuts : [];
  const cutIdx = Number.isInteger(st && st.cutIdx) ? st.cutIdx : 0;
  const tick = Number.isInteger(st && st.tick) ? st.tick : 0;
  if (!cuts.length || cutIdx < 0 || cutIdx >= cuts.length) return { cutIdx, tick, advanced: false, wrapped: false };
  const cut = cuts[cutIdx];
  const tick1 = tick + 1;
  if (tick1 < (cut && Number.isInteger(cut.duration) ? cut.duration : 0)) {
    return { cutIdx, tick: tick1, advanced: false, wrapped: false };
  }
  const next = cutIdx + 1;
  if (next < cuts.length) return { cutIdx: next, tick: 0, advanced: true, wrapped: false };
  if (loop) return { cutIdx: 0, tick: 0, advanced: true, wrapped: true };
  const last = cuts[cuts.length - 1];
  return { cutIdx: cuts.length - 1, tick: last && Number.isInteger(last.duration) ? last.duration : 0, advanced: true, wrapped: true };
}

/**
 * Slide-in/out offset for a talk slot (`DrawTalkChar @0x16197c`): d=0 paints
 * the ±15px extreme, d=5 paints rest. Enter (mode 0): slot 0/1 X+=3d-15
 * (`@0x161c1c`), slot 2 Y+=15-3d (`@0x161c7c`), slot 3/4 X+=15-3d
 * (`@0x161a78-82`). Leave (mode 2): slot 0/1 X+=-3d (`@0x161c38`), slot 2
 * X+=+3d iff motion<=27 else -3d (`@0x161c2a`; shipped motions are 0..19 so
 * always +3d), slot 3/4 X+=3d (`@0x161b5a`). Mode 1 (rest) paints no offset.
 * @returns {{dx, dy}} added to the slot origin.
 */
export function roP6PortraitSlideOffset(slot, mode, d, motion = 0) {
  const dd = Number.isInteger(d) ? d : 0;
  if (mode === 0) {
    if (slot === 2) return { dx: 0, dy: 15 - 3 * dd };
    if (slot === 0 || slot === 1) return { dx: 3 * dd - 15, dy: 0 };
    return { dx: 15 - 3 * dd, dy: 0 };
  }
  if (mode === 2) {
    if (slot === 2) return { dx: (motion <= 27 ? 3 * dd : -3 * dd), dy: 0 };
    if (slot === 0 || slot === 1) return { dx: -3 * dd, dy: 0 };
    return { dx: 3 * dd, dy: 0 };
  }
  return { dx: 0, dy: 0 };
}

/**
 * One per-draw talk-slot step (`DrawTalkChar @0x16197c` slot loop, pure).
 * `st` = {mode, d, motion, cutIdx, tick, jitter:{armed, rangeX, rangeY}}.
 * Slide: modes 0/2 paint the current d then d+1; d>5 finishes via
 * `SetTalkCharNextState @0x1612f4` (0→1 d=0 `@0x16130a-20`; 2→freed, i.e.
 * `InitTalkCharData @0x1612b8`); mode 1 neither offsets nor ticks d.
 * Motion: bit-0 odd/even mouth-animation pair (`lsls r2, r3, #0x1f; bmi`
 * `@T 0x1b2a04` / `@O 0x161acc-@0x161ad2`): when `!gates.showTalkMotion` and
 * `(motion & 1) === 0` (even), advance `+1` once (now odd -> holds); when
 * `gates.showTalkMotion` (`IsShowTalkMotion @0x16132c`) and `(baseMotion & 1) === 0`
 * and `(motion & 1) !== 0` (odd), step `-1` once (now even -> holds). The
 * motion byte wraps u8 0..255; OOR anim indices write current-anim -1
 * (`@0x14583a-44`).
 * Cut: stepped by `roP6CostumeCutTick` unless `gates.paused`
 * (`IsInGameEventPause @0x19418c` skips the call `@0x145520-28`).
 * Slide/motion/jitter tick even when paused; only the cut holds.
 * Jitter: iff armed ([slot,#0x27]!=0 `@0x161bc2`), X+=Rand()%rangeX and
 * Y+=Rand()%rangeY (`RandNE=Rand()%bound @0x1e8b28-3c`) — runtime-random;
 * the port returns the SHAPE (ranges + armed) and draws `jitterDrawn:{x:0,
 * y:0}` unless the host supplies `gates.rand01()`; a 0 range draws 0.
 * `gates.snap` re-arms d=5 when the enable gate is set (strb 5 to [r8,#0xd]
 * `@0x1619d8` / `@0x161bbc`).
 * @returns {{mode, d, motion, freed, cut, slide:{dx,dy}, jitterDrawn:{x,y}}}.
 */
function stepPortraitMotion(curMotion, baseMotion, showTalkMotion) {
  const m = curMotion & 0xff;
  // Bit-0 odd/even mouth-animation check (`lsls r2, r3, #0x1f; bmi` @T 0x1b2a04 / @O 0x161acc).
  const baseOdd = Number.isInteger(baseMotion) && ((baseMotion & 1) !== 0);
  if (showTalkMotion) {
    return (!baseOdd && (m & 1) !== 0) ? ((m - 1) & 0xff) : m;
  }
  return (m & 1) === 0 ? ((m + 1) & 0xff) : m;
}

function drawPortraitJitter(jit, rand01) {
  if (!jit || typeof rand01 !== 'function') return { x: 0, y: 0 };
  const rx = Number.isInteger(jit.rangeX) ? jit.rangeX : 0;
  const ry = Number.isInteger(jit.rangeY) ? jit.rangeY : 0;
  return {
    x: rx > 0 ? Math.floor(rand01() * rx) % rx : 0,
    y: ry > 0 ? Math.floor(rand01() * ry) % ry : 0,
  };
}

export function roP6PortraitSlotTick(st, data, gates) {
  const g = gates || {};
  const s = st || {};
  let mode = Number.isInteger(s.mode) ? s.mode : 1;
  let d = Number.isInteger(s.d) ? s.d : 5;
  let motion = Number.isInteger(s.motion) ? s.motion : 0;
  const slot = Number.isInteger(s.slot) ? s.slot : 2;
  if (g.snap && (mode === 0 || mode === 2)) d = 5;
  const slide = roP6PortraitSlideOffset(slot, mode, d, motion);
  let freed = false;
  if (mode === 0 || mode === 2) {
    d += 1;
    if (d > 5) {
      if (mode === 0) { mode = 1; d = 0; } else { freed = true; }
    }
  }
  if (!freed) motion = stepPortraitMotion(motion, s.baseMotion, g.showTalkMotion);
  const cut = g.paused
    ? { cutIdx: Number.isInteger(s.cutIdx) ? s.cutIdx : 0, tick: Number.isInteger(s.tick) ? s.tick : 0, advanced: false, wrapped: false }
    : roP6CostumeCutTick(data, { cutIdx: s.cutIdx, tick: s.tick }, { loop: g.loop !== false });
  const jit = (s.jitter && s.jitter.armed) ? s.jitter : null;
  const jitterDrawn = drawPortraitJitter(jit, g.rand01);
  return { mode, d, motion, freed, cut, slide, jitterDrawn, jitterArmed: !!jit };
}

/**
 * Plan a whole talk portrait: per-layer positioned parts with matched images.
 * @param {object} arg { catalog, sprites, model, origin:{x,y}, motion, flag,
 *   cutIdx, costumeOf(partLink)->{costume, costumeIdx}|null,
 *   matchedSetOf(layerIdx, costumeIdx)->setNo (roP6CostumeLayerSet @0x143349) }
 * Layers whose match is -1 are SKIPPED engine-faithfully (@0x1452a6 beq /
 * @0x145880); layers whose cut refuses are skipped with the reason carried.
 * Each part carries its fillFx-applied `fx` (part link via `applyRoP6LinkFx`,
 * no bit0 gate on the costume path `cbz @0x1454a6`); part flip bits pass
 * through UNCHANGED (the layer flip never mirrors pixels — module header).
 * @returns {{origin, layers:[{layer, set, imageSetNo, flip, parts:[{image,x,y,flip,fx}], skipped}], skipped:[]}}
 */
export function roP6PortraitPlan(arg) {
  const { catalog, sprites, model, origin, motion, flag, cutIdx = 0, costumeOf, matchedSetOf } = arg || {};
  const layers = [];
  const skipped = [];
  if (!model || !origin || Number.isFinite(origin.x) === false || Number.isFinite(origin.y) === false) {
    return { origin: origin || null, layers, skipped: [{ layer: -1, reason: 'rop6-portrait-plan-no-origin' }] };
  }
  if (origin.placed === false) {
    // Slot 8: placed outside the 0..4 draw loop, never painted (@0x161b26).
    return { origin, layers, skipped: [{ layer: -1, reason: 'rop6-portrait-plan-unplaced-slot (draw loop 0..4 @0x161b26)' }] };
  }
  model.layers.forEach((layerRec, li) => {
    const cosEntry = typeof costumeOf === 'function' ? costumeOf(layerRec.partLink) : null;
    const costumeIdx = cosEntry ? cosEntry.costumeIdx : -1;
    const set = typeof matchedSetOf === 'function' ? matchedSetOf(li, costumeIdx) : -1;
    if (set === null || set === undefined || set < 0) {
      skipped.push({ layer: li, reason: 'rop6-portrait-layer-no-match (GetLayerMatchedImageSetIndex -1 @0x143370; __Draw skips @0x1452a6)' });
      return;
    }
    const cut = roP6PortraitCut(catalog, sprites, model.index, motion, li, cutIdx);
    if (cut.refusal) {
      skipped.push({ layer: li, reason: cut.refusal });
      return;
    }
    const flip = roP6PortraitFlip(flag, cut.data.data1);
    const sx = flip ? -1 : 1; // anchorX/cut.dx negated under flip @0x1453bc/@0x1453d6; Y raw @0x1453c4/@0x1453e2
    const baseX = origin.x + sx * layerRec.anchorX + sx * cut.cut.dx;
    const baseY = origin.y + layerRec.anchorY + cut.cut.dy;
    const parts = [];
    cut.frame.parts.forEach((part, pi) => {
      const rev = roP6PortraitRev(cosEntry ? cosEntry.costume : null, li, cut.cut.frame, pi);
      const fx = freshRoP6Fx();
      if (part.link > 0) {
        const link = resolveRoP6CutLink(cut.links, part.link, cut.baseSet);
        if (link) applyRoP6LinkFx(fx, link, { layerFlip: flip !== 0 });
        else fx.notes.push(`partLink:${part.link}:unresolved`);
      } else if (part.link < 0) {
        fx.notes.push(`partLink:${part.link}:negative-refused`);
      }
      parts.push({
        image: part.image,
        x: baseX + part.dx + rev.x, // part add @0x145484/@0x145488; rev @0x14548e-@0x14549a
        y: baseY + part.dy + rev.y,
        originX: baseX,
        originY: baseY,
        flip: part.flip, // part bits only: the layer flip has NO pixel channel (module header)
        fx,
        rev: rev.x !== 0 || rev.y !== 0,
      });
    });
    layers.push({ layer: li, set, imageSetNo: set, flip, parts });
  });
  return { origin, layers, skipped };
}

const ROP6_PAINT_DESIGN_W = 1280;
const ROP6_PAINT_DESIGN_H = 768;

function cutCullBounds(ctx) {
  const surf = ctx && ctx.canvas ? ctx.canvas : null;
  if (!surf || !Number.isFinite(surf.width) || !Number.isFinite(surf.height)) return null;
  if (typeof ctx.getTransform === 'function') {
    const m = ctx.getTransform();
    if (!m || m.b !== 0 || m.c !== 0 || !(m.a > 0) || !(m.d > 0)) return null;
    return {
      minX: -m.e / m.a,
      maxX: (surf.width - m.e) / m.a,
      minY: -m.f / m.d,
      maxY: (surf.height - m.f) / m.d,
    };
  }
  return { minX: 0, maxX: Math.max(ROP6_PAINT_DESIGN_W, surf.width), minY: 0, maxY: Math.max(ROP6_PAINT_DESIGN_H, surf.height) };
}

function isCutPartOffscreen(p, bounds) {
  const pfx = p.fx;
  const sx = pfx && Number.isFinite(pfx.scaleX) ? pfx.scaleX : 100;
  const sy = pfx && Number.isFinite(pfx.scaleY) ? pfx.scaleY : 100;
  const rot = pfx && Number.isFinite(pfx.rot) ? pfx.rot : 0;
  if (rot !== 0 || sx < 0 || sy < 0) return false;
  // The paint transform scales the part about (originX, originY) by
  // (sx, sy)/100 (sprite.js applyRoP6PartTransform; the field zoom rides
  // the same fx scale leg), so cull against the SCALED box: a zoomed-in
  // part whose anchor sits offscreen still reaches the viewport, and a
  // scaled-out part must not be kept alive by its unscaled box.
  const kx = sx / 100;
  const ky = sy / 100;
  const ox = Number.isFinite(p.originX) ? p.originX : p.x;
  const oy = Number.isFinite(p.originY) ? p.originY : p.y;
  const ex = ox + (p.x - ox) * kx;
  const ey = oy + (p.y - oy) * ky;
  return ex + p.imgW * kx <= bounds.minX || ex >= bounds.maxX || ey + p.imgH * ky <= bounds.minY || ey >= bounds.maxY;
}

function applyCutZoom(fx, zoom) {
  // Field zoom percent (roP6FieldSceneOps emits view.zoom: 100 = plain,
  // >= 100 zoom-in): scale = zoom/100 on the cut fx, exactly the numeric
  // cut leg in scene.js (applyNumericCutFx). Absent/invalid = plain.
  const pct = Number.isFinite(zoom) && zoom > 0 ? zoom : 100;
  if (pct === 100) return;
  fx.scaleX = (fx.scaleX * pct) / 100;
  fx.scaleY = (fx.scaleY * pct) / 100;
}

function applyCutObjectAlpha(fx, alpha) {
  const objA = Number.isFinite(alpha) ? alpha : 100;
  if (objA !== 100) {
    fx.alpha = (fx.alpha * objA) / 100;
    if (Number.isFinite(fx.blendAlpha)) fx.blendAlpha = (fx.blendAlpha * objA) / 100;
  }
  const composite = Boolean(fx.blend && fx.blend !== 'source-over');
  return (composite ? (fx.blendAlpha ?? 100) : fx.alpha) === 0;
}

function collectCutImages(parts, imageSetNo, imageFn) {
  const images = new Map();
  for (const part of parts) {
    const raw = imageFn ? imageFn(imageSetNo, part.image) : null;
    images.set(part.image, raw ? { w: raw.w ?? raw.width, h: raw.h ?? raw.height } : null);
  }
  return images;
}

/**
 * Paint one cut of one sprite set at a point (the numeric path field sprites
 * and the touch ring share): DIRECT data index (field @0x1adce4; ring
 * motion=kind @0x1ac976), explicit cut (ring op.cut `ldrsh [spr+6]` @0x1ab680; field cut 0
 * pinned), frame parts through the sprite path, NULL image = skip
 * (@0x1c2c22). Returns {drawn, parts} (drawn = part draws executed).
 */
export function paintRoP6CutOp(ctx, { set, dataIdx, cutIdx = 0, x = 0, y = 0, alpha = 100, zoom = 100 } = {}, deps) {
  const parsed = deps && deps.set ? deps.set(set) : null;
  if (!parsed || !Array.isArray(parsed.spriteDatas)) return { drawn: 0, parts: 0, skip: `rop6-paint-set-unresolved:${String(set)}` };
  const data = parsed.spriteDatas[dataIdx];
  if (!data || !Array.isArray(data.cuts) || cutIdx < 0 || cutIdx >= data.cuts.length) {
    return { drawn: 0, parts: 0, skip: `rop6-paint-cut-OOR:${String(set)}/${String(dataIdx)}/${String(cutIdx)}` };
  }
  const cut = data.cuts[cutIdx];
  const plan = describeRoP6Cut(parsed, { x: x | 0, y: y | 0 }, cut, { set });
  if (!plan) return { drawn: 0, parts: 0, skip: `rop6-paint-cut-frame-OOR:${String(set)}:${cut.frame}` };
  const frame = parsed.frames[plan.frameIdx];
  if (!frame) return { drawn: 0, parts: 0, skip: `rop6-paint-frame-OOR:${String(set)}:${plan.frameIdx}` };
  const images = collectCutImages(frame.parts, parsed.header.imageSetNo, deps.image);
  const fx = plan.fx || freshRoP6Fx();
  const isZeroAlpha = applyCutObjectAlpha(fx, alpha);
  applyCutZoom(fx, zoom); // field zoom-in (>= 100 percent) scales parts about the op point
  const framePlan = describeRoP6Frame(parsed, plan.frameIdx, {
    pt: { x: x | 0, y: y | 0 }, images, fx, extra: plan.cutExtra,
  });
  if (!framePlan || !framePlan.parts.length) return { drawn: 0, parts: 0, skip: `rop6-paint-frame-empty:${String(set)}:${plan.frameIdx}` };
  if ((data.data1 & 1) !== 0) mirrorRoP6PartsX(framePlan.parts, x | 0);
  const bounds = cutCullBounds(ctx);
  if (isZeroAlpha || (bounds && framePlan.parts.every((p) => isCutPartOffscreen(p, bounds)))) {
    return { drawn: framePlan.parts.length, parts: framePlan.parts.length };
  }
  const assets = {
    image(i) {
      const raw = deps.image ? deps.image(parsed.header.imageSetNo, i) : null;
      return raw ? { width: raw.w ?? raw.width, height: raw.h ?? raw.height, rgba: raw.rgba } : null;
    },
  };
  const drawn = paintRoP6Frame(ctx, { parts: framePlan.parts }, assets);
  return { drawn, parts: framePlan.parts.length };
}

/**
 * Paint the loop's field ops (roP6FieldSceneOps entries): field sprites at
 * their (real - cam + pan) point with motion DIRECT as the data index and the
 * LIVE op.cut ([p6-FAN]; was: cut 0 pinned) at the live op.alpha, scaled by
 * the op's field zoom percent (op.zoom; ring ops carry 100); ring entries
 * ({ring:true}) with data[kind] at the LIVE op.cut; a kind-2 fade's second
 * layer (op.fade2) paints right after its main with combined counts.
 * @returns per-op results [{op, uid, drawn, parts, skip?}].
 */
export function paintRoP6SingleFieldOp(ctx, op, deps) {
  if (!op || (op.op !== 'field-sprite' && op.op !== 'sprite')) {
    return { op: op ? op.op : null, uid: op ? op.uid : null, drawn: 0, parts: 0, skip: 'rop6-paint-op-not-sprite' };
  }
  const dataIdx = op.motion | 0; // DIRECT (field @0x1adce4; ring kind @0x1ac976)
  const cutIdx = Number.isInteger(op.cut) ? op.cut : 0; // [p6-FAN] the LIVE cut (was: 0 pinned for field sprites)
  const alpha = Number.isFinite(op.alpha) ? op.alpha : 100; // [p6-FAN] the live [obj+0x50]
  const zoom = Number.isFinite(op.zoom) ? op.zoom : (Number.isFinite(op.scale) ? op.scale : 100); // field zoom percent (scene.js numeric-cut expression)
  const r = paintRoP6CutOp(ctx, { set: op.set, dataIdx, cutIdx, x: op.x, y: op.y, alpha, zoom }, deps);
  // [p6-FAN] the in-flight kind-2 second layer ([obj+0x4c] draws right after
  // the main @0x203d7a-@0x203dc2): same op, combined counts, one entry per uid.
  let drawn = r.drawn;
  let parts = r.parts;
  let skip = r.skip || null;
  const f2 = op.fade2;
  if (f2 && Number.isInteger(f2.motion)) {
    const r2 = paintRoP6CutOp(ctx, { set: op.set, dataIdx: f2.motion | 0, cutIdx: Number.isInteger(f2.cut) ? f2.cut : 0, x: op.x, y: op.y, alpha: Number.isFinite(f2.alpha) ? f2.alpha : 100, zoom }, deps);
    drawn += r2.drawn;
    parts += r2.parts;
    if (!skip && r2.skip) skip = r2.skip;
  }
  return { op: op.op, uid: op.uid ?? null, ring: !!op.ring, drawn, parts, ...(skip ? { skip } : {}) };
}

export function paintRoP6FieldOps(ctx, fieldOps, deps) {
  const out = [];
  for (const op of fieldOps || []) out.push(paintRoP6SingleFieldOp(ctx, op, deps));
  return out;
}

function buildPortraitDrawables(layerParts, images, planOriginX, planOriginY) {
  const drawables = [];
  for (const part of layerParts) {
    const img = images.get(part.image);
    if (img === null || img === undefined) continue; // getImage NULL @0x145456
    const originX = Number.isFinite(part.originX) ? part.originX : planOriginX;
    const originY = Number.isFinite(part.originY) ? part.originY : planOriginY;
    drawables.push({
      image: part.image, imgW: img.w, imgH: img.h, x: part.x, y: part.y,
      ...(Number.isFinite(originX) ? { originX } : {}),
      ...(Number.isFinite(originY) ? { originY } : {}),
      flip: part.flip, fx: part.fx || freshRoP6Fx(),
    });
  }
  return drawables;
}

function paintPortraitLayer(ctx, layer, planOriginX, planOriginY, deps) {
  const imageSetNo = layer.set;
  if (!Number.isInteger(imageSetNo) || imageSetNo < 0) {
    return { layer: layer.layer, set: layer.set, drawn: 0, parts: 0, skip: `rop6-paint-portrait-imageset-${String(layer.set)}` };
  }
  const images = collectCutImages(layer.parts, imageSetNo, deps ? deps.image : null);
  const drawables = buildPortraitDrawables(layer.parts, images, planOriginX, planOriginY);
  const assets = {
    image(i) {
      const raw = deps && deps.image ? deps.image(imageSetNo, i) : null;
      return raw ? { width: raw.w ?? raw.width, height: raw.h ?? raw.height, rgba: raw.rgba } : null;
    },
  };
  const drawn = drawables.length ? paintRoP6Frame(ctx, { parts: drawables }, assets) : 0;
  return { layer: layer.layer, set: layer.set, drawn, parts: drawables.length };
}

/**
 * Paint a planned portrait (roP6PortraitPlan): per layer, per part, the
 * matched image at the resolved point with the composed flip, through the
 * sprite path (DrawImageImpl @0x1c20b0). The matched `set` IS the image-set
 * id (GetLayerMatchedImageSetIndex @0x143349); `deps.image(set, img)` reads it.
 * @returns per-layer results [{layer, set, drawn, parts}].
 */
export function paintRoP6Portrait(ctx, plan, deps) {
  const planOriginX = plan && plan.origin && Number.isFinite(plan.origin.x) ? plan.origin.x : undefined;
  const planOriginY = plan && plan.origin && Number.isFinite(plan.origin.y) ? plan.origin.y : undefined;
  return ((plan && plan.layers) || []).map((layer) => paintPortraitLayer(ctx, layer, planOriginX, planOriginY, deps));
}