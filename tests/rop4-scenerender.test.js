/** GAME-PACK 4 (RoP4) room scene renderer: decoded room -> draw-call list.
 *
 *  Native oracle: `DrawObjects @0xbc4bc` (draw entry point) via
 *  `Objects::GetEvtObjectCol @0xbc164` (kind arms `k5 -> @0xbc1b8`
 *  `[Objects+0x10]`, `k4 -> @0xbc1d4`, `k3 -> @0xbc1f0`, `k1/2 -> @0xbc20c`)
 *  painting through `DrawObject @0xbbb34`; background via
 *  `Map::LoadMapImage @0xaac30` (`UM_LoadRes(0x1E4 + s8 bg)`).
 *  Module under test: `src/render/rop4/scene.js` (no VM import: decoded
 *  records in, frozen draw-call list out).
 *
 *  Proves (no skips; a missing record is a FAILURE):
 *  - the draw-order authority is byte-verified in the guest binary itself
 *    (4x BL `GetEvtObjectCol @0xbc164` + 1x BL `DrawObject @0xbbb34` from
 *    inside `DrawObjects`, kind arms opening with `cmp r3,#3`);
 *  - five rooms spanning shapes rebuild byte-exactly against committed
 *    fixtures: empty twin-shared map 26, max-colAni live map 23, live
 *    doors+zones map 0, unreferenced spare map 8, unreferenced system
 *    map 164 (par-heavy, E0 anomaly, all ten Y>240 rows);
 *  - the two draw-only tables (keyedB/keyedC, 425 per-scene rows) ARE
 *    drawn as sprites although no hit-test phase reads them;
 *  - the ten Y>240 colAni rows are surfaced with a flag, never clamped;
 *  - every un-established ordering/clipping rule stays a named UNKNOWN;
 *  - fail-closed builders; frozen outputs; no VM import in the module.
 *
 *  Reads only: RAW dumps under `.analysis/rop4/analysis/records/`, the
 *  committed scenario fixture, the guest binary (word reads only — NEVER
 *  viewed as an image), and the owned `tests/fixtures/rop4-scenerender/`
 *  fixtures. Writes nothing. No images are opened, attached, or written.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { getObjMotion4, setObjMotion4 } from '../src/game/rop4/state4.js';
import { decodeChild, TRANSPARENT_KEY_565 } from '../src/render/rop4/image-codec.js';
import {
  buildRoP4RoomDrawList,
  sceneBgAsset,
  selectColAniCell,
  advanceColAniFrame,
  applyColAniMotion,
  isColAniDrawn,
  ROP4_DRAWLIST_FORMAT,
  ROP4_DRAW_OBJECTS_ADDR,
  ROP4_DRAW_KIND_ARMS,
  ROP4_DRAW_OBJECT_ADDR,
  ROP4_LOAD_MAP_IMAGE_ADDR,
  ROP4_OBJECT_AUTO_SET_ADDR,
  ROP4_DRAW_OBJECT_FN_ADDR,
  ROP4_SET_ANI_DEF_ADDR,
  ROP4_SET_MOTION_ADDR,
  ROP4_GET_ACTION_CNT_ADDR,
  ROP4_GET_MAX_FRAME_ADDR,
  ROP4_DRAW_SPRITE_EFF_ADDR,
  ROP4_DRAW_MAP_ADDR,
  ROP4_PRE_RENDER_ADDR,
  ROP4_PROC_EVT_ADDR,
  ROP4_COL_ANI_MOT_IDX_ADDR,
  ROP4_NCOL_ANI_MOT_IDX_ADDR,
  ROP4_MOT_ONE_SHOT_DONE,
  ROP4_ROOM_H,
  ROP4_PAR_WH,
  ROP4_UNKNOWN_INTER_KIND_ORDER,
  ROP4_UNKNOWN_CLIP,
  ROP4_UNKNOWN_SPRITE_CELL,
  ROP4_UNKNOWN_HOTSPOT_PAINT,
} from '../src/render/rop4/scene.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenerender');
const MODSRC = path.join(ROOT, 'src', 'render', 'rop4', 'scene.js');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const scenario = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));

/** RAW record bytes; absence is a FAILURE, never a skip. */
function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although the corpus declares it`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} has no dump although the corpus declares it`);
  return new Uint8Array(fs.readFileSync(p));
}

function headerOf(sceneId) {
  const s = scenario.scenes.find((x) => x.id === sceneId);
  assert.ok(s, `scene ${sceneId} missing from the scenario fixture`);
  return s.header;
}

/** Host-side bg descriptor (dims proven via the image codec, never viewed). */
function bgDesc(bg) {
  const asset = sceneBgAsset(bg);
  const child = decodeChild(readRecord(asset), { name: asset });
  assert.equal(child.kind, 'gbmB');
  return { asset, w: child.w, h: child.h, bpp: child.bpp };
}

function fixture(name) {
  return JSON.parse(fs.readFileSync(path.join(FIX, `${name}.json`), 'utf8'));
}

function rebuild(fx) {
  const mapFile = decodeRoP4MapFile(readRecord(`df${fx.map}_0`), { name: `df${fx.map}_0` });
  return buildRoP4RoomDrawList({ scene: fx.scene, mapFile, bg: fx.bg });
}

/* ------------------------- order authority (in-guest) ------------------------- */

test('rop4 scenerender: DrawObjects order authority is byte-verified in the guest', () => {
  assert.equal(ROP4_DRAW_OBJECTS_ADDR, 0xbc4bc);
  assert.deepEqual({ ...ROP4_DRAW_KIND_ARMS }, {
    dispatch: 0xbc164, parK5: 0xbc1b8, doorK4: 0xbc1d4, zoneK3: 0xbc1f0, aniK12: 0xbc20c,
  });
  assert.equal(ROP4_DRAW_OBJECT_ADDR, 0xbbb34);
  assert.equal(ROP4_LOAD_MAP_IMAGE_ADDR, 0xaac30);
  assert.ok(fs.existsSync(BIN), 'guest binary absent although the order cite needs it');
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  const blTarget = (a) => {
    const word = w32(a);
    assert.equal((word >>> 24) & 0xf, 0xb, `word @${a.toString(16)} is not a BL`);
    let imm = (word & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    return (a + 8 + imm) >>> 0;
  };
  // Four per-record GetEvtObjectCol calls inside DrawObjects (mov r1,#0..3 index chain).
  for (const site of [0xbc65c, 0xbc67c, 0xbc69c, 0xbc6bc]) {
    assert.equal(blTarget(site), 0xbc164, `DrawObjects site @${site.toString(16)} reaches GetEvtObjectCol`);
  }
  // The per-record painter.
  assert.equal(blTarget(0xbc81c), 0xbbb34, 'DrawObjects paints via DrawObject');
  // Kind arms open with the per-kind bound check (cmp r3,#3).
  for (const arm of [0xbc1b8, 0xbc1d4, 0xbc1f0]) {
    assert.equal(w32(arm), 0xe3510003, `kind arm @${arm.toString(16)} opens with cmp r3,#3`);
  }
  // Module carries no VM import (decoded data in, draw calls out).
  const src = fs.readFileSync(MODSRC, 'utf8');
  assert.ok(!/^import .*from '.*vm.*'$/m.test(src), 'scene.js must not import the VM');
  assert.ok(!src.includes('vm-rop4') && !src.includes('game/vm'), 'scene.js must not reference the VM');
});

/* ------------------------- byte-exact rooms ------------------------- */

test('rop4 scenerender: scene 0 map 26 (empty twin-shared room) byte-exact', () => {
  const fx = fixture('scene0-map26-empty');
  assert.equal(fx.map, 26);
  assert.deepEqual(fx.scene, { id: 0, widths: [1, 1, 1], mapFile: 26, bgm: 255, entry: 0, bg: 40 });
  assert.deepEqual(fx.bg, { asset: 'df524_0', w: 400, h: 240, bpp: 8 });
  const list = rebuild(fx);
  assert.deepEqual(list, fx.drawList);
  assert.equal(list.format, ROP4_DRAWLIST_FORMAT);
  assert.equal(list.calls.length, 1, 'empty room draws only its background');
  assert.deepEqual({ ...list.calls[0] }, {
    seq: 0, kind: 'background', asset: 'df524_0', x: 0, y: 0, w: 400, h: 240, bpp: 8,
    key: TRANSPARENT_KEY_565, clip: ROP4_UNKNOWN_CLIP,
    z: 'background-first (room photograph root via Map::LoadMapImage @0xaac30; objects paint over)',
  });
});

test('rop4 scenerender: scene 25 map 23 (max colAni) byte-exact', () => {
  const fx = fixture('scene25-map23-maxcolani');
  assert.deepEqual([fx.scene.id, fx.map], [25, 23]);
  assert.deepEqual(fx.bg, { asset: 'df495_0', w: 324, h: 240, bpp: 8 });
  const list = rebuild(fx);
  assert.deepEqual(list, fx.drawList);
  // Independent pins straight from the decoders (not the fixture).
  const kinds = list.calls.map((c) => `${c.kind}:${c.family ?? ''}`);
  assert.equal(kinds.filter((k) => k === 'sprite:colAni').length, 21);
  assert.equal(kinds.filter((k) => k === 'sprite:ncolAni').length, 13);
  assert.equal(kinds.filter((k) => k === 'hotspot:door').length, 5);
  assert.equal(kinds.filter((k) => k === 'hotspot:zone').length, 9);
  assert.equal(list.calls.length, 49);
  const first = list.calls[1];
  assert.deepEqual([first.imgIdx, first.x, first.y, first.evtIdx], [56, 159, 32, 7]);
  assert.deepEqual([first.defAsset, first.imgAsset], ['df994_0', 'df670_0']);
  const door0 = list.calls.find((c) => c.family === 'door');
  assert.deepEqual([door0.x, door0.y, door0.w, door0.h, door0.evtIdx], [58, 60, 20, 22, 16]);
  assert.ok(list.calls.every((c) => (c.flags ?? []).every((f) => !String(f).startsWith('Y-ABOVE-240'))),
    'no live-room row flags out-of-range');
});

test('rop4 scenerender: scene 1 map 0 (doors+zones+draw-only par) byte-exact', () => {
  const fx = fixture('scene1-map0-doors-zones');
  assert.deepEqual([fx.scene.id, fx.map], [1, 0]);
  assert.deepEqual(fx.bg, { asset: 'df484_0', w: 324, h: 240, bpp: 8 });
  const list = rebuild(fx);
  assert.deepEqual(list, fx.drawList);
  assert.equal(list.calls.length, 23);
  const sprites = list.calls.filter((c) => c.kind === 'sprite');
  assert.equal(sprites.filter((c) => c.family === 'colAni').length, 6);
  assert.equal(sprites.filter((c) => c.family === 'ncolAni').length, 2);
  // The draw-only par row (kind 5 -> @0xbc1b8, W/H const 3 @0xbc264).
  const par = sprites.filter((c) => c.family === 'par');
  assert.equal(par.length, 1);
  assert.deepEqual([par[0].imgIdx, par[0].x, par[0].y, par[0].w, par[0].h],
    [1, 89, 182, ROP4_PAR_WH, ROP4_PAR_WH]);
  assert.deepEqual([par[0].sprAsset, par[0].imgAsset, par[0].rawAsset], ['df1471_0', 'df1461_0', 'df1482_0']);
  assert.ok(par[0].flags.some((f) => String(f).startsWith('DRAW-ONLY')));
  // Doors hit-tested kind 4 but sprite-less: hotspot, paint UNKNOWN.
  const door = list.calls.find((c) => c.family === 'door');
  assert.deepEqual([door.x, door.y, door.w, door.h, door.evtIdx], [294, 8, 13, 119, 11]);
  assert.equal(door.paint, ROP4_UNKNOWN_HOTSPOT_PAINT);
  assert.equal(list.calls.filter((c) => c.family === 'zone').length, 12);
});

test('rop4 scenerender: unreferenced map 8 (spare room, host bg) byte-exact', () => {
  const fx = fixture('unref-map8-spare');
  assert.equal(fx.scene.id, null, 'no scene references map 8 (one of the 40)');
  assert.ok(!scenario.scenes.some((s) => s.header.mapFile === 8), 'map 8 absent from all 172 scene headers');
  const list = rebuild(fx);
  assert.deepEqual(list, fx.drawList);
  assert.equal(list.calls.length, 11);
  assert.equal(list.calls[0].asset, 'df484_0', 'host-supplied bg (no scene binds map 8)');
  const first = list.calls[1];
  assert.deepEqual([first.imgIdx, first.x, first.y, first.evtIdx], [44, 266, 128, 7]);
});

test('rop4 scenerender: system map 164 (par-heavy, E0, all oor) byte-exact', () => {
  const fx = fixture('sys-map164-imageheavy');
  assert.equal(fx.scene.id, null);
  assert.ok(!scenario.scenes.some((s) => s.header.mapFile === 164), 'map 164 loads in no scene');
  const list = rebuild(fx);
  assert.deepEqual(list, fx.drawList);
  assert.equal(list.calls.length, 20);
  const colAnis = list.calls.filter((c) => c.family === 'colAni');
  assert.equal(colAnis.length, 10);
  // All ten corpus Y>240 rows sit here: flagged, values untouched.
  assert.ok(colAnis.every((c) => c.y > ROP4_ROOM_H));
  assert.ok(colAnis.every((c) => c.flags.some((f) => String(f).startsWith('Y-ABOVE-240'))));
  assert.deepEqual(colAnis.map((c) => c.y), [336, 335, 333, 335, 336, 396, 398, 399, 400, 431]);
  // The corpus-only evtIdx 0 (image-heavy system room anomaly, pinned in mapfile test).
  const e0 = colAnis.find((c) => c.evtIdx === 0);
  assert.deepEqual([e0.imgIdx, e0.x, e0.y], [0, 262, 431]);
  // Nine draw-only par sprites, raw-container assets 1481+id.
  const pars = list.calls.filter((c) => c.family === 'par');
  assert.equal(pars.length, 9);
  assert.deepEqual([pars[0].imgIdx, pars[0].x, pars[0].y], [0, 145, 148]);
  assert.equal(pars[8].rawAsset, 'df1489_0');
  assert.ok(list.calls.every((c) => c.kind !== 'hotspot'), 'system room draws no hotspot rects');
});

/* ------------------------- draw-only + UNKNOWN contract ------------------------- */

test('rop4 scenerender: draw-only census — 425 per-scene rows all drawn, none hit-tested', () => {
  // Per-scene recompute from the decoders (shared maps counted per user).
  let tb = 0;
  let tc = 0;
  for (const s of scenario.scenes) {
    const d = decodeRoP4MapFile(readRecord(`df${s.header.mapFile}_0`), { name: `df${s.header.mapFile}_0` });
    tb += d.keyedB.length;
    tc += d.keyedC.length;
  }
  assert.equal(tb, 396, 'per-scene ncolAni rows');
  assert.equal(tc, 29, 'per-scene par rows');
  assert.equal(tb + tc, 425);
  // Every one of those rows becomes a sprite call (spot: map 0 + map 164 fixtures).
  for (const name of ['scene1-map0-doors-zones', 'sys-map164-imageheavy']) {
    const fx = fixture(name);
    const drawn = fx.drawList.calls.filter((c) => (c.flags ?? []).some((f) => String(f).startsWith('DRAW-ONLY')));
    const d = decodeRoP4MapFile(readRecord(`df${fx.map}_0`), { name: `df${fx.map}_0` });
    assert.equal(drawn.length, d.keyedB.length + d.keyedC.length, `${name}: all draw-only rows drawn`);
  }
});

test('rop4 scenerender: UNKNOWNs are named, outputs frozen, builder fail-closed', () => {
  const fx = fixture('scene1-map0-doors-zones');
  const list = rebuild(fx);
  assert.equal(list.interKindOrder, ROP4_UNKNOWN_INTER_KIND_ORDER);
  assert.ok(list.calls.filter((c) => c.kind === 'sprite').every((c) => c.z === ROP4_UNKNOWN_INTER_KIND_ORDER));
  assert.ok(list.calls.filter((c) => c.kind !== 'hotspot').every((c) => c.clip === ROP4_UNKNOWN_CLIP));
  assert.ok(list.calls.filter((c) => c.family === 'colAni' || c.family === 'ncolAni')
    .every((c) => c.w === ROP4_UNKNOWN_SPRITE_CELL && c.h === ROP4_UNKNOWN_SPRITE_CELL));
  assert.ok(list.calls.filter((c) => c.kind === 'hotspot').every((c) => c.paint === ROP4_UNKNOWN_HOTSPOT_PAINT));
  assert.ok(Object.isFrozen(list) && Object.isFrozen(list.calls) && list.calls.every(Object.isFrozen));
  assert.equal(list.calls[0].key, 0xf81f, 'transparency is the key, not a colour (black 0x0000 stays opaque)');
  // Fail-closed: partial shapes never yield a plausible partial list.
  const mapFile = decodeRoP4MapFile(readRecord('df0_0'), { name: 'df0_0' });
  const bg = { asset: 'df484_0', w: 324, h: 240, bpp: 8 };
  const scene = { id: 1, ...headerOf(1) };
  assert.throws(() => buildRoP4RoomDrawList({ scene, mapFile, bg: null }), /bg.*object/);
  assert.throws(() => buildRoP4RoomDrawList({ scene, mapFile, bg: { asset: '', w: 1, h: 1 } }), /bg.asset/);
  assert.throws(() => buildRoP4RoomDrawList({ scene, mapFile, bg: { asset: 'x', w: 0, h: 240 } }), /positive/);
  assert.throws(() => buildRoP4RoomDrawList({ scene: null, mapFile, bg }), /scene.*object/);
  assert.throws(() => buildRoP4RoomDrawList({ scene, mapFile: { sections: [] }, bg }), /keyedA/);
  // Bg asset helper mirrors the native 0x1E4+s8 binding.
  assert.equal(sceneBgAsset(40), 'df524_0');
  assert.equal(sceneBgAsset(0), 'df484_0');
  assert.throws(() => sceneBgAsset(40.5), /integer/);
});

/* ------------------------- live-cell rule (RoP4: sprite cells) -------------------------
 * Reversal: which cell of a ColAni is drawn, what advances it, how op50/op51
 * and the persistent bits select it (full trace:
 * `.analysis/rop4/spec-scene/cells.md`). No images are opened: only cell
 * indices, asset ids, counts and guest words are asserted. Sprite frame
 * data comes from `tests/fixtures/rop4-scenerender/sprite-cells.json`
 * (maxFrames per action, derived from the committed exact-EOF sprite
 * census — no pixels). Script evidence (op50 sites) is re-derived in-test
 * by walking the scenario chunks, never hardcoded. */

function opsOfSceneChunk(sceneId, chunkId) {
  const s = scenario.scenes.find((x) => x.id === sceneId);
  assert.ok(s, `scene ${sceneId} missing from the scenario fixture`);
  const c = s.functions.chunks.find((x) => x.id === chunkId);
  assert.ok(c && c.hex, `scene ${sceneId} chunk ${chunkId} has no script`);
  const buf = Buffer.from(c.hex, 'hex');
  const ops = [];
  let i = 0;
  let idx = 0;
  while (i < buf.length) {
    const o = buf[i++];
    const args = [...buf.subarray(i, i + FUNCTION_WIDTHS_ROP4[o])];
    i += FUNCTION_WIDTHS_ROP4[o];
    ops.push({ idx: idx++, op: o, args });
  }
  return ops;
}

function colAniOf(map, evtIdx) {
  const d = decodeRoP4MapFile(readRecord(`df${map}_0`), { name: `df${map}_0` });
  const at = d.keyedA.findIndex((e) => e.extra === evtIdx);
  assert.ok(at >= 0, `map ${map} has no colAni with evtIdx ${evtIdx}`);
  const e = d.keyedA[at];
  return { recIndex: at, imgIdx: e.f[0], x: e.f[1] & 0x7fff, y: e.f[2], defId: 938 + e.f[0] };
}

function spriteCells() {
  return JSON.parse(fs.readFileSync(path.join(FIX, 'sprite-cells.json'), 'utf8'));
}

test('rop4 scenerender: live-cell addresses are byte-verified in the guest', () => {
  assert.equal(ROP4_OBJECT_AUTO_SET_ADDR, 0xa7ba0);
  assert.equal(ROP4_DRAW_OBJECT_FN_ADDR, 0xbbb34);
  assert.equal(ROP4_SET_ANI_DEF_ADDR, 0xbb2c0);
  assert.equal(ROP4_SET_MOTION_ADDR, 0xbb3bc);
  assert.equal(ROP4_GET_ACTION_CNT_ADDR, 0xc996c);
  assert.equal(ROP4_GET_MAX_FRAME_ADDR, 0xc993c);
  assert.equal(ROP4_DRAW_SPRITE_EFF_ADDR, 0xc9f2c);
  assert.equal(ROP4_DRAW_MAP_ADDR, 0xa9dfc);
  assert.equal(ROP4_PRE_RENDER_ADDR, 0x8a924);
  assert.equal(ROP4_PROC_EVT_ADDR, 0x7e0e0);
  assert.equal(ROP4_COL_ANI_MOT_IDX_ADDR, 0x9337c);
  assert.equal(ROP4_NCOL_ANI_MOT_IDX_ADDR, 0x932c0);
  assert.equal(ROP4_MOT_ONE_SHOT_DONE, -1);
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  // SetAniDef @0xbb2c0: motB := 1, sub/motA/frame := 0.
  assert.equal(w32(0xbb2c8), 0xe5c02018, 'SetAniDef: strb r2,[r0,#0x18] (motB 1)');
  assert.equal(w32(0xbb2cc), 0xe5c03017, 'SetAniDef: strb r3,[r0,#0x17] (sub 0)');
  assert.equal(w32(0xbb2d0), 0xe5c03016, 'SetAniDef: strb r3,[r0,#0x16] (motA 0)');
  assert.equal(w32(0xbb2d4), 0xe5c03019, 'SetAniDef: strb r3,[r0,#0x19] (frame 0)');
  // SetMotion @0xbb3bc: frame := 0, motA, motB.
  assert.equal(w32(0xbb3e4), 0xe5c21019, 'SetMotion: strb r1,[r2,#0x19] (frame 0)');
  assert.equal(w32(0xbb3e8), 0xe5c23016, 'SetMotion: strb r3,[r2,#0x16] (motA)');
  assert.equal(w32(0xbb3ec), 0xe5c2c018, 'SetMotion: strb ip,[r2,#0x18] (motB)');
  // DrawObject advance + latch: frame++ both kinds, clamp kind-1-only.
  assert.equal(w32(0xbbd0c), 0xe5c32019, 'DrawObject kind2: frame++ @0xbbd0c');
  assert.equal(w32(0xbbe5c), 0xe5c32019, 'DrawObject kind1: frame++ @0xbbe5c');
  assert.equal(w32(0xbbd60), 0xe5c32018, 'DrawObject kind2: motB latch @0xbbd60 (no clamp)');
  assert.equal(w32(0xbbeb4), 0xe5c32018, 'DrawObject kind1: motB latch @0xbbeb4');
  assert.equal(w32(0xbbed0), 0xe5c40019, 'DrawObject kind1: frame := max @0xbbed0');
  // Draw-path readers: motA @0xbc240, action count @0xc996c.
  assert.equal(w32(0xbc240), 0x05d2a016, 'GetEvtObjectCol: ldrbeq sl,[r2,#0x16] (motA)');
  assert.equal(w32(0xc996c), 0xe1d100d8, 'SP_GetActionCnt: ldrsb r0,[r1,#8]');
  // Module still carries no VM import (pure rule functions only).
  const src = fs.readFileSync(MODSRC, 'utf8');
  assert.ok(!/^import .*from '.*vm.*'$/m.test(src), 'scene.js must not import the VM');
  assert.ok(!src.includes('vm-rop4') && !src.includes('game/vm'), 'scene.js must not reference the VM');
});

test('rop4 scenerender: animation is render-pump driven, not script-pump driven', () => {
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  const blTarget = (a) => {
    const word = w32(a);
    assert.equal((word >>> 24) & 0xf, 0xb, `word @${a.toString(16)} is not a BL`);
    let imm = (word & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    return (a + 8 + imm) >>> 0;
  };
  // DrawObjects has exactly one caller: Map::DrawMap @0xa9f80 (whole-file
  // BL scan; code fileoff == vaddr; corroborated by the sibling BL xref).
  const hits = [];
  for (let off = 0; off + 4 <= bin.length; off += 4) {
    const word = w32(off);
    if (((word >>> 24) & 0xf) !== 0xb) continue;
    let imm = (word & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    if (((off + 8 + imm) >>> 0) === ROP4_DRAW_OBJECTS_ADDR) hits.push(off);
  }
  assert.deepEqual(hits, [0xa9f80], 'sole DrawObjects caller is Map::DrawMap');
  // DrawMap itself runs per PreRender AND on extra SetBlur passes: the
  // render pump is not 1:1 with script ticks (op97 ticks +0x765 on ProcEvt).
  for (const site of [0x8a9ec, 0x96650, 0x96700, 0x87484]) {
    assert.equal(blTarget(site), ROP4_DRAW_MAP_ADDR, `DrawMap caller @${site.toString(16)}`);
  }
  // The script pump never draws: no BL to DrawObjects inside ProcEvt.
  const PROC_EVT_LEN = 1140;
  for (let a = ROP4_PROC_EVT_ADDR; a < ROP4_PROC_EVT_ADDR + PROC_EVT_LEN; a += 4) {
    const word = w32(a);
    if (((word >>> 24) & 0xf) !== 0xb) continue;
    let imm = (word & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    assert.notEqual(((a + 8 + imm) >>> 0), ROP4_DRAW_OBJECTS_ADDR, `ProcEvt @${a.toString(16)} must not draw`);
  }
  // op51 is doors-only: DrawObject has arms for kinds 2/1/5 alone
  // (@0xbbb44-84), so op51's door show byte selects no sprite cell.
  assert.equal(w32(0xbbb44), 0xe3520002, 'DrawObject dispatch: cmp r2,#2');
  assert.equal(w32(0xbbb78), 0xe3580001, 'DrawObject dispatch: cmp r8,#1');
  assert.equal(w32(0xbbb80), 0xe3580005, 'DrawObject dispatch: cmp r8,#5');
});

test('rop4 scenerender: live-cell unit rule (select / advance / draw-gate)', () => {
  // Painter wrap (SP_DrawSpriteEff @0xc9f2c): out-of-range draws 0.
  assert.equal(selectColAniCell({ frame: 0, maxFrame: 5 }), 0);
  assert.equal(selectColAniCell({ frame: 5, maxFrame: 5 }), 5);
  assert.equal(selectColAniCell({ frame: 6, maxFrame: 5 }), 0);
  assert.equal(selectColAniCell({ frame: 7, maxFrame: 5 }), 0);
  // Looping advance (motB 1): no latch, u8 counter keeps running.
  assert.deepEqual(advanceColAniFrame({ frame: 4, motB: 1, maxFrame: 5 }), { frame: 5, motB: 1 });
  assert.deepEqual(advanceColAniFrame({ frame: 5, motB: 1, maxFrame: 5 }), { frame: 6, motB: 1 });
  // One-shot advance (motB 0): kind 1 clamps frame to max (@0xbbed0),
  // kind 2 latches motB only (@0xbbd60).
  assert.deepEqual(advanceColAniFrame({ frame: 5, motB: 0, maxFrame: 5, kind: 1 }), { frame: 5, motB: -1 });
  assert.deepEqual(advanceColAniFrame({ frame: 5, motB: 0, maxFrame: 5, kind: 2 }), { frame: 6, motB: -1 });
  assert.deepEqual(advanceColAniFrame({ frame: 0, motB: 0, maxFrame: 0, kind: 1 }), { frame: 0, motB: -1 });
  // Motion application resets the frame (SetMotion @0xbb3bc).
  assert.deepEqual(applyColAniMotion({ motA: 3, motB: 1 }), { motA: 3, motB: 1, frame: 0 });
  // Draw gate: show, sprite, action-count (kind-1 guard @0xbbdd4),
  // kind-2 global enable (@0xbbc40-4c), alt path (@0xbbee8/@0xbbf40).
  assert.equal(isColAniDrawn({ show: 1, spriteResolved: true, motA: 2, actionCount: 6 }), true);
  assert.equal(isColAniDrawn({ show: 0, spriteResolved: true, motA: 2, actionCount: 6 }), false);
  assert.equal(isColAniDrawn({ show: 1, spriteResolved: false, motA: 2, actionCount: 6 }), false);
  assert.equal(isColAniDrawn({ show: 1, spriteResolved: true, motA: 6, actionCount: 6 }), false);
  assert.equal(isColAniDrawn({ show: 1, spriteResolved: true, motA: 9, actionCount: 6, altPath: true }), true);
  assert.equal(isColAniDrawn({ show: 1, spriteResolved: true, motA: 0, actionCount: 4, kind: 2, globalEnable: 0 }), false);
  assert.equal(isColAniDrawn({ show: 1, spriteResolved: true, motA: 0, actionCount: 4, kind: 2, globalEnable: 1 }), true);
  // Fail-closed.
  assert.throws(() => selectColAniCell({ frame: 1.5, maxFrame: 5 }), TypeError);
  assert.throws(() => advanceColAniFrame({ frame: 256, motB: 1, maxFrame: 5 }), RangeError);
  assert.throws(() => advanceColAniFrame({ frame: 0, motB: 1, maxFrame: 5, kind: 3 }), RangeError);
  assert.throws(() => isColAniDrawn({ show: 1, spriteResolved: true, motA: 0, actionCount: 4, kind: 0 }), RangeError);
});

test('rop4 scenerender: four ColAni prove cell selection on real rooms', () => {
  const cells = spriteCells();
  // Case A — scene 25 / map 23 keyedA[0] (img56, evt7, def994: 5x1-cell
  // actions). op50 scene25 F0#1 is [1,7,1,0] (re-derived, not hardcoded).
  {
    const o = colAniOf(23, 7);
    assert.deepEqual([o.imgIdx, o.x, o.y, o.defId, o.recIndex], [56, 159, 32, 994, 0]);
    const ops = opsOfSceneChunk(25, 0).filter((x) => x.op === 50 && x.args[0] === 1 && x.args[1] === 7);
    assert.ok(ops.length >= 1, 'scene25 F0 drives colAni evt7');
    assert.deepEqual(ops[0].args, [1, 7, 1, 0]);
    const def = cells.defs['994'];
    assert.deepEqual([def.actionCount, def.maxFrames], [5, [0, 0, 0, 0, 0]]);
    const fresh = applyColAniMotion({ motA: 0, motB: 1 });
    assert.ok(isColAniDrawn({ show: 1, spriteResolved: true, motA: fresh.motA, actionCount: def.actionCount }));
    assert.equal(selectColAniCell({ frame: fresh.frame, maxFrame: def.maxFrames[0] }), 0);
    const live = applyColAniMotion({ motA: 1, motB: 0 });
    assert.equal(selectColAniCell({ frame: live.frame, maxFrame: def.maxFrames[live.motA] }), 0);
    assert.deepEqual(advanceColAniFrame({ frame: 0, motB: 0, maxFrame: 0, kind: 1 }), { frame: 0, motB: -1 },
      'one-cell action latches done on the first pump');
  }
  // Case B — scene 1 / map 0 (img4, evt6, def942: 6 actions x 6 cells).
  // F4 carries two id-6 writes, [1,6,2,1] then [1,6,3,1]: the second wins.
  {
    const o = colAniOf(0, 6);
    assert.deepEqual([o.imgIdx, o.x, o.y, o.defId, o.recIndex], [4, 159, 190, 942, 4]);
    const ops = opsOfSceneChunk(1, 4).filter((x) => x.op === 50 && x.args[0] === 1 && x.args[1] === 6);
    assert.deepEqual(ops.map((x) => x.args), [[1, 6, 2, 1], [1, 6, 3, 1]]);
    const def = cells.defs['942'];
    assert.deepEqual([def.actionCount, def.maxFrames], [6, [5, 5, 5, 5, 5, 5]]);
    let st = applyColAniMotion({ motA: 3, motB: 1 });
    assert.equal(selectColAniCell({ frame: st.frame, maxFrame: def.maxFrames[st.motA] }), 0);
    for (let k = 0; k < 7; k++) st = { ...st, ...advanceColAniFrame({ frame: st.frame, motB: st.motB, maxFrame: def.maxFrames[st.motA], kind: 1 }) };
    assert.deepEqual([st.frame, st.motB], [7, 1], 'looping motB never latches');
    assert.equal(selectColAniCell({ frame: st.frame, maxFrame: def.maxFrames[st.motA] }), 0,
      'frame 7 of a 6-cell action wraps to cell 0 in the painter');
  }
  // Case C — scene 41 / map 38 (img24, evt9, def962: maxFrames [0,0,1]).
  // F11#7 is [1,9,2,0]: the 2-cell action plays once, then latches.
  {
    const o = colAniOf(38, 9);
    assert.deepEqual([o.imgIdx, o.x, o.y, o.defId], [24, 197, 112, 962]);
    const ops = opsOfSceneChunk(41, 11).filter((x) => x.op === 50 && x.args[0] === 1 && x.args[1] === 9);
    assert.deepEqual(ops[0].args, [1, 9, 2, 0]);
    const def = cells.defs['962'];
    assert.deepEqual([def.actionCount, def.maxFrames], [3, [0, 0, 1]]);
    let st = applyColAniMotion({ motA: 2, motB: 0 });
    assert.equal(selectColAniCell({ frame: 0, maxFrame: def.maxFrames[2] }), 0);
    st = { ...st, ...advanceColAniFrame({ frame: 0, motB: 0, maxFrame: 1, kind: 1 }) };
    assert.deepEqual([st.frame, st.motB], [1, 0]);
    assert.equal(selectColAniCell({ frame: st.frame, maxFrame: 1 }), 1, 'second cell shows');
    st = { ...st, ...advanceColAniFrame({ frame: st.frame, motB: st.motB, maxFrame: 1, kind: 1 }) };
    assert.deepEqual([st.frame, st.motB], [1, -1], 'one-shot freezes on the last cell');
  }
  // Case D — unreferenced map 8 (img44, evt7, def982: static 1-cell
  // actions, no scene and no op50 ever): the load default draws cell 0
  // forever — the old child-0 placeholder is CORRECT here, by mechanism.
  {
    const o = colAniOf(8, 7);
    assert.deepEqual([o.imgIdx, o.x, o.y, o.defId], [44, 266, 128, 982]);
    assert.ok(!scenario.scenes.some((s) => s.header.mapFile === 8), 'no script can drive map 8');
    const def = cells.defs['982'];
    const st = applyColAniMotion({ motA: 0, motB: 1 });
    assert.equal(selectColAniCell({ frame: 0, maxFrame: def.maxFrames[0] }), 0);
    let f = 0;
    for (let k = 0; k < 3; k++) f = advanceColAniFrame({ frame: f, motB: 1, maxFrame: 0, kind: 1 }).frame;
    assert.equal(selectColAniCell({ frame: f, maxFrame: 0 }), 0, 'counter runs, pixels stay');
  }
});

test('rop4 scenerender: a persistent mot bit changes the selected cell', () => {
  // scene1/map0 colAni evt6 (case B): fresh bank restores action 0, while a
  // banked motA = 2 (scene1 F4 [1,6,2,1] via SetSwitchColAniObjMot gd+0x550)
  // restores action 2 through SetColAniObjMotIdx @0x9337c (motB := 1).
  const cells = spriteCells();
  const def = cells.defs['942'];
  const state = { objMotion4: new Map() };
  assert.equal(getObjMotion4(state, 0x550, 6), 0, 'fresh bank reads 0 (SetAniDef default)');
  const fresh = applyColAniMotion({ motA: getObjMotion4(state, 0x550, 6), motB: 1 });
  assert.deepEqual([fresh.motA, selectColAniCell({ frame: 0, maxFrame: def.maxFrames[fresh.motA] })], [0, 0]);
  setObjMotion4(state, 0x550, 6, 2);
  assert.equal(getObjMotion4(state, 0x550, 6), 2, 'op50 latched motA 2 into the 4-bit nibble');
  const restored = applyColAniMotion({ motA: getObjMotion4(state, 0x550, 6), motB: 1 });
  assert.deepEqual([restored.motA, selectColAniCell({ frame: 0, maxFrame: def.maxFrames[restored.motA] })], [2, 0]);
  assert.notEqual(restored.motA, fresh.motA, 'the persistent bit changes the answer');
  // Keying caveat (siblings own the bank): the port keys by the id operand
  // (6); native banks bit = mapSlot*stride + RECORD INDEX (evt6 is keyedA
  // index 4 in map 0 — re-derived, not assumed).
  assert.equal(colAniOf(0, 6).recIndex, 4);
});
