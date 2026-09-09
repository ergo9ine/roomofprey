/** Pack-6 field sprite taps (P6-BC): which field objects the device dispatches
 *  touches to, and whether map 69's uid-2 sprite is hittable where the
 *  episode-2 chain needs it (AV3a handoff H-AT3).
 *
 *  Every number below is re-derived in-test from shipped bytes:
 *  `public/assets6/blobs/slm.png/1_<n>.bin` (the field records),
 *  `public/assets6/blobs/sprite.png/1_<set>.bin` (the area rects),
 *  `public/assets6/blobs/script000.png/container.bin` (the chain + sole-entry
 *  scans) and `public/assets6/blobs/xlsx.png/container.bin` (SET_16 row 128).
 *  Guest cites: ContainerBase::HitTest @0x1aaf58, Base::HitTest @0x1acf54,
 *  Sprite::HitTest @0x1adfd4, EventableBase::HitTest @0x1ad67c, IsHasEvent
 *  @0x1ad578, GetScriptNumber @0x1ad58c, the fire leg @0x1aca70-@0x1aca80.
 *  Report: `.analysis/rop6/audit/BC-sprite-taps.md`.
 *
 *  Owns ONLY this file. Reads (never writes) public/assets6.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseRoP6Field,
  createRoP6FieldView,
  roP6FieldHitTest,
  roP6FieldTapResolve,
  roP6FieldSpriteAreas,
  ROP6_FIELD_FLAG_EVENT,
  ROP6_FIELD_FLAG_FRAME_DRAW,
  ROP6_FIELD_HIT_PAD,
} from '../src/render/rop6/field.js';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { roP6FieldTap } from '../src/ui/rop6/fieldtap.js';
import { parseRoP6ScriptFile, parseRoP6Script } from '../src/game/rop6/script.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { parseRoP6Tables } from '../src/game/rop6/tables.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const STAGED = path.join(ROOT, 'public', 'assets6');
const slmFile = (i) => path.join(STAGED, 'blobs', 'slm.png', `1_${i}.bin`);
const spriteFile = (s) => path.join(STAGED, 'blobs', 'sprite.png', `1_${s}.bin`);
const rd = (p) => new Uint8Array(fs.readFileSync(p));

function map69() {
  // map 69 < 312, so the file index IS the logical id (the @0x1aeb1c uid
  // compare proof; the walker's id<312?id:id-1 rule).
  const parsed = parseRoP6Field(rd(slmFile(69)), 69);
  assert.equal(parsed.header.uid, 69, 'record uid @+0x0e is the addressing key');
  const view = createRoP6FieldView(parsed, { fieldNo: 69, viewW: 1280, viewH: 768 });
  const sets = new Map();
  for (const o of view.objects) {
    if (o.kind !== 'sprite' || sets.has(o.setNo)) continue;
    sets.set(o.setNo, parseRoP6SpriteSet(rd(spriteFile(o.setNo)), o.setNo));
  }
  view.sprites = sets;
  return { parsed, view, sets };
}

test('P6-BC uid2 record: a type-3 sprite at blob byte 1708, visible, bit12 set, bit8 clear, sn 20, set 582 motion 1, band 69000', () => {
  const { parsed } = map69();
  assert.equal(parsed.header.fireBand, 69000, 'u32@+0x20 arms [ev+4] via SetScriptOffset @0x177ad2');
  const uid2 = parsed.children.find((c) => c.uid === 2);
  assert.ok(uid2, 'uid 2 ships on map 69');
  assert.equal(uid2.at, 1708);
  assert.equal(uid2.type, 3, 'factory leg Sprite @0x1acdf8');
  assert.equal(uid2.visible, true, 'flag bit0 clear @0x1acfd2');
  assert.equal(uid2.flags & ROP6_FIELD_FLAG_EVENT, ROP6_FIELD_FLAG_EVENT, 'IsHasEvent bit @0x1ad57c');
  assert.equal(uid2.flags & ROP6_FIELD_FLAG_FRAME_DRAW, 0, 'IsUseFrameDraw bit8 clear @0x1adbd6 — the H-AT3 question, answered statically');
  assert.equal(uid2.frameDraw, false);
  assert.equal(uid2.scriptNum, 20, 's32 rec+0x2c GetScriptNumber @0x1ad58c');
  assert.equal(uid2.hasEvent, true);
  assert.equal(uid2.setNo, 582, '+0x4c @0x1adc08');
  assert.equal(uid2.motion, 1, '+0x50 @0x1adc0a');
  // table order: uid2 (at 1708) is tested BEFORE the overlapping trigger uid3 (at 1812):
  const uid3 = parsed.children.find((c) => c.uid === 3);
  assert.equal(uid3.type, 4);
  assert.ok(uid2.at < uid3.at, 'first-hit walk @0x1aaf74-@0x1aaf82 reaches uid2 first');
});

test('P6-BC uid2 live rect: set-582 motion-1 cut-0 slot 1 -> area 1 -> (613,535,217,159), single-cut EXACT', () => {
  const { view, sets } = map69();
  const o = view.objects.find((z) => z.uid === 2);
  assert.equal(o.kind, 'sprite');
  assert.deepEqual(o.real, { x: 371, y: -1, w: 64, h: 64 }, 'record box (fold-pinned at ctor zoom)');
  const areas = roP6FieldSpriteAreas(o, sets, 100);
  assert.equal(areas.approx, null, 'single cut — no runtime-frame flag');
  assert.equal(areas.rects.length, 1, 'box idx 1 hits, idx 2 is 0xff @0x1c3682');
  assert.deepEqual(areas.rects[0], { x: 613, y: 535, w: 217, h: 159 }, 'real + area1 (242,536,217,159) of set 582, Z/100 @0x1adf72');
});

test('P6-BC uid2 wins every tap inside its area rect; the record box and the trigger overlap resolve correctly', () => {
  const { view } = map69();
  for (const pt of [[613, 535], [700, 600], [829, 693], [720, 620]]) {
    const hit = roP6FieldHitTest(view, pt[0], pt[1]);
    assert.ok(hit, `tap ${pt} hits`);
    assert.equal(hit.uid, 2, `tap ${pt} resolves uid2 (no earlier sibling steals it)`);
    assert.equal(hit.kind, 'sprite');
    assert.equal(hit.fires, true, 'IsHasEvent @0x1ad578 + signed >= 0 @0x1aca70');
    assert.equal(hit.scriptNum, 20);
  }
  // the record-box centre (403,31) is NOT uid2's box — the old record-box test
  // was a false hit here; the area rect sits 200+ px away:
  const boxCentre = roP6FieldHitTest(view, 403, 31);
  assert.ok(!boxCentre || boxCentre.uid !== 2, 'record-box centre is not a uid2 hit');
  // (400,450) is inside trigger uid3's box (376,429,716,340) but outside
  // uid2's area: uid2 is tested first yet misses geometrically, uid3 fires:
  const fall = roP6FieldHitTest(view, 400, 450);
  assert.ok(fall);
  assert.equal(fall.uid, 3);
  assert.equal(fall.kind, 'trigger');
  assert.equal(fall.scriptNum, 30);
});

test('P6-BC uid2 is on screen for every legal camera (1536x768 field, 1280x768 view)', () => {
  const { view } = map69();
  // cam.x in [0,256] (MoveField clamp @0x1ab964), cam.y = 0 (field h == view h):
  for (const camX of [0, 100, 225, 256]) {
    view.cam.x = camX;
    view.cam.y = 0;
    const sx = 700 - camX; // area point (700,600) to screen: screen = origin - cam
    assert.ok(sx >= 0 && sx < 1280, `cam.x ${camX}: point on screen`);
    const hit = roP6FieldHitTest(view, sx + view.cam.x, 600 + view.cam.y);
    assert.ok(hit && hit.uid === 2, `cam.x ${camX}: uid2 still resolves`);
  }
  view.cam.x = 0;
});

test('P6-BC the ui contract fires uid2: session sees {objectId: 2}, scriptId 20, ring kind 0', () => {
  const { view } = map69();
  const calls = [];
  const session = { fieldTap: (arg) => { calls.push(arg); return { fired: 69020, scriptId: 20, scriptNo: 20 }; } };
  const out = roP6FieldTap({ session, view, x: 700, y: 600 });
  assert.deepEqual(calls, [{ objectId: 2 }], 'ROP6_FIELDTAP_CONTRACT arg');
  assert.equal(out.fired.scriptId, 20, 'the id handed to RunEventScript(id,0) @0x1aca80');
  assert.equal(out.resolved.uid, 2);
  assert.equal(view.touchEffect.kind, 0, 'hit + scriptNum >= 0 -> kind 0 @0x1aca8e-@0x1aca94');
  // the loop-side fire this enables: 20 + defOffset 69000 = block 69020:
  assert.equal(20 + 69000, 69020);
});

// ---- the chain moment: what runs between ShowField(69) and the tap ----

function loadCorpus() {
  const bytes = rd(path.join(STAGED, 'blobs', 'script000.png', 'container.bin'));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const blocks = new Map();
  for (const c of decoded.chunks) {
    if (c.index === 0 || !c.stream) continue;
    const { blocks: cblocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
    for (const b of cblocks) {
      if (b.id == null) continue;
      if (!blocks.has(b.id)) blocks.set(b.id, b.commands || []);
    }
  }
  return blocks;
}
let CORPUS = null;
const corpus = () => (CORPUS ??= loadCorpus());
const u16at = (a, o) => new DataView(a.buffer, a.byteOffset, a.length).getUint16(o, true);
const u32at = (a, o) => new DataView(a.buffer, a.byteOffset, a.length).getUint32(o, true);

test('P6-BC map-first 69000 drains on map 69 and its op122 leaves uid2 motion 1 -> 1 (ChangeMotion @0x1adcf0 r5==2 leg)', () => {
  const blocks = corpus();
  const b69000 = blocks.get(69000);
  assert.ok(b69000, 'hub-69 map-first (slot -1 fires defOffset absolute @0x177a70) ships');
  const op3s = b69000.filter((c) => c.op === 3).map((c) => u32at(c.args, 0));
  assert.deepEqual(op3s.sort((a, b) => a - b), [69002, 69003]);
  for (const id of [69000, 69002, 69003]) {
    const ops = blocks.get(id).map((c) => c.op);
    assert.ok(!ops.includes(72) && !ops.includes(73), `block ${id}: no map change — the tap waits on map 69`);
    assert.ok(!ops.includes(123) && !ops.includes(124) && !ops.includes(235), `block ${id}: no visibility/subfield writer`);
  }
  // 69002's op122: uid 2, u16@10 = 5 (animated: r6 > 1 @0x1add0e), u16@12 = 1
  // (motion: ChangeMotion r3=r8 @0x1adcfc, allocated @0x1addba-@0x1addcc into
  // the [obj+0x4c] transition slot — [obj+0x48], the HitTest sprite @0x1adff0,
  // is never stored by that leg, and 1 == 1 changes nothing anyway):
  const op122 = blocks.get(69002).filter((c) => c.op === 122);
  assert.equal(op122.length, 1);
  const a = op122[0].args;
  assert.equal(u16at(a, 0), 2, 'uid @0x14b0f4');
  assert.equal(u16at(a, 4), 1, 'motion u16@12 == record motion 1: no retarget');
});

test('P6-BC chain links: 69020 has no op3 caller; 69020 -> 69028 -> 69029; op72(70) only at 1054-self and 69029', () => {
  const blocks = corpus();
  assert.ok(blocks.get(69020), 'sn20 + band 69000 ships (chunk 70)');
  assert.ok(blocks.get(69028) && blocks.get(69029));
  const callersOf = (want) => {
    const out = [];
    for (const [id, cmds] of blocks) {
      for (const c of cmds) {
        if (c.op === 3 && c.args && c.args.length >= 4 && u32at(c.args, 0) === want) out.push(id);
      }
    }
    return out;
  };
  assert.deepEqual(callersOf(69020), [], 'no op3 enters 69020 — the sprite tap is its script entry');
  assert.deepEqual(callersOf(69028), [69020], '69020 bit-ladder leg');
  assert.deepEqual(callersOf(69029), [69028]);
  const sites70 = [];
  for (const [id, cmds] of blocks) {
    for (const c of cmds) {
      if (c.op === 72 && c.args && c.args.length >= 2 && u16at(c.args, 0) === 70) sites70.push(id);
    }
  }
  assert.deepEqual(sites70.sort((x, y) => x - y), [1054, 69029], 'ChangeMap(map,-1) @0x14a432, cnt 516');
  // 1054 is row 128's OWN head (SET_16 row 128 type 0 +8 = 1054): the only
  // non-self op72(70) is 69029's:
  const tables = parseRoP6Tables(rd(path.join(STAGED, 'blobs', 'xlsx.png', 'container.bin')));
  const s16 = tables.sheets.SET_16;
  const dv = new DataView(s16.rows.buffer, s16.rows.byteOffset + 128 * s16.stride, s16.stride);
  assert.equal(dv.getInt8(4), 0, 'row 128 type @0x152bd0');
  assert.equal(dv.getInt32(8, true), 1054, 'row 128 firstScript @0x176422');
});

// ---- the dispatch census over all 542 fields + the shipped sprite sets ----

function loadSlmIndex() {
  const idx = rd(path.join(STAGED, 'blobs', 'slm.png', '0.bin'));
  const dv = new DataView(idx.buffer, idx.byteOffset, idx.byteLength);
  const n = dv.getUint32(0, true);
  const ids = [];
  for (let i = 0; i < n; i++) ids.push(dv.getUint32(4 + i * 4, true));
  return { n, ids };
}

test('P6-BC dispatch census: types 0/1/2 ship zero children; 2,451 sprites, 279 firing, 235 hittable (195 exact + 40 runtime-frame)', () => {
  const { n, ids } = loadSlmIndex();
  assert.equal(n, 542, '0.bin u32@0 @0x1af740');
  const setCache = new Map();
  const getSet = (setNo) => {
    if (!setCache.has(setNo)) {
      try { setCache.set(setNo, parseRoP6SpriteSet(rd(spriteFile(setNo)), setNo)); }
      catch { setCache.set(setNo, null); }
    }
    return setCache.get(setNo);
  };
  const typeCount = [0, 0, 0, 0, 0];
  let firing = 0; let exact = 0; let runtime = 0; let never = 0; let frameDraw = 0; let setMissing = 0;
  for (let i = 0; i < n; i++) {
    const p = parseRoP6Field(rd(slmFile(i)), ids[i]);
    const view = createRoP6FieldView(p, {});
    for (const c of p.children) typeCount[c.type]++;
    for (const o of view.objects) {
      if (o.kind === 'base') assert.equal(o.dispatch, 'never-base-stub', 'Base::HitTest @0x1acf54');
      if (o.kind === 'subfield' || o.kind === 'clipcontainer') assert.equal(o.dispatch, 'subfield-recurse-unmodelled');
      if (o.kind !== 'sprite') continue;
      if (!(o.eventFlag && o.scriptNum !== null && o.scriptNum >= 0)) continue;
      firing++;
      if (o.frameDraw) { frameDraw++; continue; }
      const set = getSet(o.setNo);
      if (!set) { setMissing++; continue; }
      const areas = roP6FieldSpriteAreas(o, new Map([[o.setNo, set]]), 100);
      if (areas.rects.length === 0) { never++; continue; }
      if (areas.approx === 'runtime-frame') runtime++;
      else exact++;
    }
  }
  assert.deepEqual(typeCount.slice(0, 3), [0, 0, 0], 'factory kinds 0/1/2 never ship as children');
  assert.equal(typeCount[3], 2451);
  assert.equal(typeCount[4], 5119);
  assert.equal(firing, 279, 'bit12 AND sn >= 0 (IsHasEvent @0x1ad578 + fire leg @0x1aca70)');
  assert.equal(frameDraw, 0, 'bit8 @0x1adbd6: no firing sprite is frame-drawn');
  assert.equal(setMissing, 0, 'every firing sprite set ships');
  assert.equal(exact, 195, 'single-cut rows with a cut-0 area: the engine box, exact');
  assert.equal(runtime, 40, 'multi-cut rows: exact for the port cut-0 frame, flagged');
  assert.equal(never, 44, 'no cut-0 area: the device HitTest @0x1adfd4 returns -1 — never tappable');
});

test('P6-BC story census: 235 hittable firing sprites open 202 shipped blocks; 189 sprite-unique, 153 sprite-sole (69020 among them)', () => {
  const { n, ids } = loadSlmIndex();
  const blocks = corpus();
  const setCache = new Map();
  const getSet = (setNo) => {
    if (!setCache.has(setNo)) {
      try { setCache.set(setNo, parseRoP6SpriteSet(rd(spriteFile(setNo)), setNo)); }
      catch { setCache.set(setNo, null); }
    }
    return setCache.get(setNo);
  };
  const trigTargets = new Set();
  const spriteFrom = new Map();
  for (let i = 0; i < n; i++) {
    const p = parseRoP6Field(rd(slmFile(i)), ids[i]);
    const band = p.header.fireBand | 0;
    for (const c of p.children) {
      if (c.type === 4 && (c.flags & 0x1000) !== 0 && c.scriptNum !== null && c.scriptNum >= 0) {
        trigTargets.add(c.scriptNum + band);
      }
    }
    const view = createRoP6FieldView(p, {});
    for (const o of view.objects) {
      if (o.kind !== 'sprite') continue;
      if (!(o.eventFlag && o.scriptNum !== null && o.scriptNum >= 0) || o.frameDraw) continue;
      const set = getSet(o.setNo);
      if (!set) continue;
      if (roP6FieldSpriteAreas(o, new Map([[o.setNo, set]]), 100).rects.length === 0) continue;
      const t = o.scriptNum + band;
      if (!spriteFrom.has(t)) spriteFrom.set(t, []);
      spriteFrom.get(t).push(`${ids[i]}:uid${o.uid}`);
    }
  }
  const shippedTargets = [...spriteFrom.keys()].filter((t) => blocks.has(t));
  const unshippedTargets = [...spriteFrom.keys()].filter((t) => !blocks.has(t)).sort((a, b) => a - b);
  assert.equal(spriteFrom.size, 213, 'distinct sn+band targets of hittable firing sprites');
  assert.equal(shippedTargets.length, 202, 'targets that ship as story blocks');
  assert.deepEqual(unshippedTargets, [52030, 52050, 54070, 54090, 54100, 167020, 167030, 501060, 501070, 501080, 522070],
    '11 taps fire into the stale-node silent miss (no such block)');
  const uniqueShipped = shippedTargets.filter((t) => !trigTargets.has(t));
  assert.equal(uniqueShipped.length, 189, 'not also fired by any trigger tap');
  // sole entry: no external u16/u32 value-ref anywhere in the 303,665-command
  // corpus (single pass over every command's args; the target block's own op1
  // self-marker excluded) — the tap is the ONLY entry, all script classes:
  const candidates = new Set(uniqueShipped);
  const external = new Map();
  for (const [id, cmds] of blocks) {
    for (const c of cmds) {
      const a = c.args || new Uint8Array(0);
      for (let o = 0; o + 1 < a.length; o++) {
        const v16 = a[o] | (a[o + 1] << 8);
        // an op1 marker names its OWN block — never an entry (69020's sole
        // corpus u32 is its own marker in chunk 70):
        if (candidates.has(v16) && !(c.op === 1 && v16 === id)) external.set(v16, (external.get(v16) ?? 0) + 1);
        if (o + 3 < a.length) {
          const v32 = (v16 | (a[o + 2] << 16) | (a[o + 3] << 24)) >>> 0;
          if (candidates.has(v32) && !(c.op === 1 && v32 === id)) external.set(v32, (external.get(v32) ?? 0) + 1);
        }
      }
    }
  }
  const sole = uniqueShipped.filter((t) => !external.has(t)).sort((a, b) => a - b);
  assert.equal(sole.length, 153, 'sprite-sole story blocks (no trigger fire, no script value-ref)');
  assert.ok(sole.includes(69020), 'the episode-2 chain tap is a sole entry');
  assert.deepEqual(sole, [8020, 17020, 19020, 23020, 36050, 37050, 37070, 66080, 69020, 69060, 69070, 69080, 69090, 69100, 69110, 70080, 70100, 71110, 72100, 75020, 86100, 93020, 93040, 93080, 93090, 95110, 124020, 146120, 146130, 146140, 146150, 146160, 146170, 169130, 169170, 169180, 169190, 177060, 177070, 177080, 177200, 178060, 178090, 179110, 191020, 193020, 203030, 205020, 205030, 205050, 206020, 206190, 208020, 208030, 208040, 209020, 210020, 210030, 211020, 211030, 211040, 232120, 235240, 235250, 253020, 253030, 253040, 253050, 253060, 253070, 253080, 253090, 253100, 253110, 254020, 254030, 254040, 254050, 254060, 254070, 254080, 254090, 254100, 254110, 255020, 255030, 255040, 255050, 255060, 255070, 255080, 255090, 255100, 255110, 260240, 260250, 266030, 266040, 273020, 280020, 293130, 293170, 293180, 293190, 294130, 294170, 294180, 294190, 294340, 295020, 295030, 295040, 295050, 295060, 295070, 296130, 296170, 296180, 296190, 297020, 297030, 297040, 297050, 297060, 297070, 298130, 298170, 298180, 298190, 306020, 308020, 314020, 324020, 331130, 331140, 340170, 340180, 355020, 357110, 359060, 367020, 372060, 372070, 373140, 378020, 378030, 378040, 378050, 378060, 378070, 380020, 386020, 392020]);
});

test('P6-BC non-eventable kinds never resolve: a synthetic type-2 child at the tap point is skipped, never fired', () => {
  const { view } = map69();
  // splice a Base child (bit12 set, sn-looking bytes — the device would still
  // miss it: Base::HitTest @0x1acf54 is the -1 stub) ahead of uid2 in walk order:
  view.objects.splice(view.objects.findIndex((o) => o.uid === 2), 0, {
    uid: 77, type: 2, kind: 'base', at: 1700, x: 600, y: 500, w: 300, h: 250, zoom: 100,
    frameDraw: false, doorId: null, visible: true, setNo: null, motion: null,
    eventFlag: false, scriptNum: null, dispatch: 'never-base-stub',
    real: { x: 600, y: 500, w: 300, h: 250 },
  });
  const hit = roP6FieldHitTest(view, 700, 600);
  assert.ok(hit);
  assert.equal(hit.uid, 2, 'the Base impostor is skipped; uid2 still wins');
  const miss = roP6FieldTapResolve(view, { x: 700, y: 600 }, { armTouchEffect: false });
  assert.equal(miss.fires, true);
  assert.equal(miss.scriptId, 20);
});
