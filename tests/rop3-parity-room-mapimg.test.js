/** RoP3 (pack 3) native-parity pins — the map image LAYERS (room-draw area):
 *  Map_drawBgi @0x72d14 (+ Map_setBgiType @0x73704 / Map_loadBgi @0x735f8),
 *  Map_drawFgi @0x73730 (+ Map_setFgiRgbType @0x74134 / Map_loadFgi
 *  @0x74054), Map_drawTape @0x72870 and Map_drawFireEffect @0x74300.
 *
 *  Golden vectors: tests/fixtures/rop3-parity-room-mapimg/native-vectors.json
 *  from tools/rop-audit/rop3-mapimg-cpu.py (Unicorn, 600 seeded sequences of
 *  loads / camera moves / shakes / option bytes / MainFrame parities / raw
 *  cell pokes and draws). After EVERY call the whole 0xbc-byte map block, the
 *  camera block and the ordered draw-call log (GM_DrawEffectClip /
 *  GM_DrawEffect with every argument, SP_drawSprite, DM fills) must equal
 *  src/game/rop3/world3.js.
 *
 *  Differences this file pins as FIXED (the old port had):
 *   1. the bgi layer was a flat 60% tint of the cond-13 colour (no image, no
 *      parallax/ribbon scroll, no _iOptionSel[4] gate, no show-box fill);
 *   2. the fgi layer was a flat alpha tint (no image / sprite / ribbon);
 *   3. Map_drawTape (the letterbox bars) was never painted;
 *   4. the fire layer was a guessed ember wash — native is five
 *      DM_FillRectBlendingRGB mode-5 bands (@0x7445c-@0x7446c colours).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import * as W from '../src/game/rop3/world3.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { replayMapImgCase as replay } from './rop3-mapimg-replay.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-mapimg', 'native-vectors.json'), 'utf8'));
test('native words: the layer routines the vectors were taken from', () => {
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), VEC.source.sha256);
  assert.equal(u32(0x72da0), 0xe5d33004, 'Map_drawBgi: ldrb r3,[r3,#4] (_iOptionSel[4])');
  assert.equal(u32(0x73750), 0xe5d33003, 'Map_drawFgi: ldrb r3,[r3,#3] (_iOptionSel[3])');
  assert.equal(u32(0x72e38), 0xe1d534f8, 'Map_drawBgi vertical: ldrsh r3,[r5,#0x48] (the FGI word, native quirk)');
  assert.equal(u32(0x7445c), 0x00c89334, 'fire band colour 0');
  assert.equal(u32(0x7446c), 0x00fffa4e, 'fire band colour 4');
  assert.equal(u32(0x53d9c), 0xe3a00004, 'OptMainMenu_setFirst: row 4 ...');
  assert.equal(u32(0x53da0), 0xe3a01001, '... := 1 (the bgi layer defaults ON)');
});

test('world3 replays every native bgi / fgi / tape / fire vector exactly', () => {
  assert.ok(VEC.cases.length >= 600);
  let steps = 0;
  let draws = 0;
  let pins = 0;
  for (const c of VEC.cases) {
    const trace = replay(c);
    const dig = crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16);
    if (dig !== c.digest) assert.fail(`${c.label}: trace differs from the guest`);
    steps += trace.length;
    for (const t of trace) {
      draws += t[3].filter((e) => e[0] === 'clip' || e[0] === 'effect' || e[0] === 'spr').length;
      pins += t[3].filter((e) => e[0] === 'effect' && e[5] === 8 && e[12] === 0x21).length;
    }
  }
  assert.ok(pins > 300, `pin-light halves compared (${pins})`);
  assert.ok(steps > 15000, `exercised ${steps} native calls`);
  assert.ok(draws > 3000, `compared ${draws} image/sprite blits`);
});

test('Map_drawTape: the four letterbox bars around the 240x280 show box on 240x400', () => {
  const w = W.createRoP3World({ lcdW: 240, lcdH: 400 });
  W.mapLoad(w, 480, 560);
  const ops = [];
  W.mapDrawTape(w, ops);
  assert.deepEqual(ops.map((o) => [o.x, o.y, o.w, o.h]), [[0, 45, 0, 280], [240, 45, 0, 280], [0, 325, 240, 75], [0, 0, 240, 45]]);
});

test('pack-3 DM_MaskShape / DM_ProcLcdShape / DM_ProdLcdMosaic / DM_FillRect are pack 2\'s routines word for word', () => {
  // Branch words compare with their 24-bit offset masked (the routines sit at
  // other addresses), the trailing literal pools (GOT offsets) are skipped.
  // Identical code -> the pack-2 ports (src/render/rop2/effects.js
  // paintMaskShape, prim565 dmProdLcdMosaic) are exact for pack 3 too.
  const P2 = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
  const S2 = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'guest-symbols2.json'), 'utf8')).symbols;
  const rows = [
    ['DM_MaskShape', 0x3ec08, 1080, 2],
    ['DM_ProcLcdShape', 0x3f054, 196, 2],
    ['DM_ProdLcdMosaic', 0x3f118, 1076, 3],
    ['DM_FillRect', 0x3ebd0, 56, 2],
  ];
  for (const [name, a3, size, pool] of rows) {
    const a2 = S2[name].addr;
    assert.equal(S2[name].size, size, `${name}: same size in both guests`);
    for (let off = 0; off < size - 4 * pool; off += 4) {
      let w3 = BIN.readUInt32LE(a3 + off);
      let w2 = P2.readUInt32LE(a2 + off);
      if (((w3 >>> 25) & 7) === 5) { w3 = (w3 & 0xff000000) >>> 0; w2 = (w2 & 0xff000000) >>> 0; }
      assert.equal(w3, w2, `${name} +0x${off.toString(16)}`);
    }
  }
});

test('Map_loadMapImage: ids 3/0xd/0x30 load the DOUBLED image (2W), 0x11/0x21/0x26 the mirrored 0x10/0x20/5 record', async () => {
  const { rop3MapImageSource, rop3MapImageDims } = await import('../src/render/rop3/room.js');
  assert.equal(u32(0x76fe8), 0xe3540003, 'cmp r4,#3');
  assert.equal(u32(0x76fec), 0x1354000d, 'cmpne r4,#0xd');
  assert.equal(u32(0x77004), 0xebff95a6, 'bl GM_LoadDoubleImage');
  assert.equal(u32(0x77054), 0xe3540030, 'cmp r4,#0x30 (the third doubled room)');
  assert.equal(u32(0x77014), 0xe3a01008, 'DM_ConvertImageMirror(cell, 8)');
  assert.deepEqual(rop3MapImageSource(3), { name: 'mt/IMG_M_03', mode: 'double' });
  assert.deepEqual(rop3MapImageSource(0x30), { name: 'mt/IMG_M_48', mode: 'double' });
  assert.deepEqual(rop3MapImageSource(0x11), { name: 'mt/IMG_M_16', mode: 'mirror' });
  assert.deepEqual(rop3MapImageSource(0x26), { name: 'mt/IMG_M_05', mode: 'mirror' });
  assert.deepEqual(rop3MapImageSource(7), { name: 'mt/IMG_M_07', mode: 'plain' });
  // the minigame agent's Unicorn run of GM_LoadDoubleImageResID: 223 -> 446 wide
  const dbl = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-minigames', 'double-image.json'), 'utf8')).double;
  const mf = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));
  const dims = (name) => {
    const rec = mf.records.find((r) => r.name === name);
    const im = rec ? mf.images.find((i) => i.id === rec.imageIds[0]) : null;
    return im ? { w: im.width, h: im.height } : null;
  };
  for (const d of dbl) {
    const id = Number(d.name.slice(-2));
    assert.deepEqual(rop3MapImageDims(id, dims), { w: d.w, h: d.h }, `${d.name}: the native loaded size`);
  }
  assert.deepEqual(rop3MapImageDims(0x11, dims), dims('mt/IMG_M_16'), 'room 17 is the 240-wide mirrored 16, not the staged 250-wide _17');
});

test('[P3-C06] EventMgr_Render: drawOffScreen replaces Map_drawMap while [em+0x5f8] != 0 (@0x4c07c-@0x4c090 / @0x4c294 / effdraw @0x4c2bc)', () => {
  for (const [va, w, why] of [
    [0x4c07c, 0xebffc88c, 'DM_FillRectRGB(lcd,0,0,W,H,0)'], [0x4c080, 0xe5d605f8, 'ldrb [em+0x5f8] (after tickEvent)'],
    [0x4c088, 0xe1b00c40, 'asrs'], [0x4c08c, 0x0a000080, 'beq -> Map_drawMap'], [0x4c090, 0xebffd986, 'bl EventMgr_drawOffScreen'],
    [0x4c294, 0xeb00a3d6, 'bl Map_drawMap(0)'], [0x4c2bc, 0xeb00a23b, 'bl Map_EffdrawMap (live branch only)'],
  ]) assert.equal(u32(va), w >>> 0, `@0x${va.toString(16)}: ${why}`);
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 6, hex: '4c010d034c00' }] }, strings: { count: 0, entries: [] } };
  const g = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  g.enterMap(0); // op76[1] op13[3] op76[0]
  const cap = g.world3Frame;
  assert.equal(g.offscreenLoad.frame, cap);
  for (let k = 0; k < 3; k += 1) { g.tick(); assert.equal(g.world3Frame, cap, `delay frame ${k}: no Map_drawMap(0)`); }
  g.tick();
  assert.equal(g.offscreenMode, 0);
  assert.notEqual(g.world3Frame, cap, 'the off frame draws the live map again');
});
