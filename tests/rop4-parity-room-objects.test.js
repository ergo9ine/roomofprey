/** RoP4 room objects parity: for scenes that carry colAni / ncolAni objects, random
 *  GameData show + motion bits are loaded by `Scene::ObjectAutoSet @0xa7ba0` and
 *  `Objects::DrawObjects @0xbc4bc` runs 10 frames over noise (Unicorn,
 *  tools/rop-audit/rop4-room-cpu.py objects). The JS object runtime
 *  (src/render/rop4/objectrt.js) must produce the same 400x240 RGB565 surface
 *  (sha256 per frame) and the same record block (show / action / dir / stop / frame)
 *  after every frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP4CameraFx } from '../src/game/rop4/state4.js';
import { initCameraVar4 } from '../src/game/rop4/camera4.js';
import { colAniOf, ncolAniOf } from '../src/game/rop4/mapfile4.js';
import { buildObjectTables4 } from '../src/game/rop4/objstate4.js';
import { parseRoP4SpriteDef } from '../src/render/rop4/spritedef.js';
import { Fb565 } from '../src/render/rop4/ui565.js';
import { createObjects4, drawObjects4, makeObjectEnv4 } from '../src/render/rop4/objectrt.js';
import { ROP4_BG_DIMS } from '../src/resources/rop4/bgdims.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'objects-vectors.json'), 'utf8'));
const scenario = JSON.parse(fs.readFileSync(path.join(A4, 'scenario.json'), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(path.join(A4, 'maps.json'), 'utf8'));
const mapByFile = new Map(mapsJson.maps.map((e) => [Number(/^df(\d+)_0$/.exec(e.name)[1]), e.map]));

const defCache = new Map();
function loadDef(id) {
  if (defCache.has(id)) return defCache.get(id);
  let def = null;
  for (const dir of ['defs', path.join('rest', 'defs')]) {
    const f = path.join(A4, dir, `df${id}_0.json`);
    if (fs.existsSync(f)) {
      def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(JSON.parse(fs.readFileSync(f, 'utf8')).payloadB64, 'base64')));
      break;
    }
  }
  defCache.set(id, def);
  return def;
}
const imgCache = new Map();
function noise565(n, seed) {
  const out = new Uint16Array(n);
  let x = seed & 0x7fffffff;
  for (let i = 0; i < n; i += 1) {
    x = Number((BigInt(x) * 1103515245n + 12345n) & 0x7fffffffn);
    out[i] = (x >> 8) & 0xffff;
  }
  return out;
}

const recFields = (hex, i) => {
  const b = Buffer.from(hex.slice(i * 56, i * 56 + 56), 'hex');
  return {
    x: b.readInt16LE(0), y: b.readInt16LE(2), imgIdx: b.readUInt16LE(4), type: b[6], show: b[0xa],
    action: b[0x16], dir: b[0x17], stop: b[0x18], frame: b[0x19],
  };
};

function check(rt, kindName, recs, hex, where) {
  recs.forEach((r, i) => {
    const n = recFields(hex, i);
    assert.deepEqual(
      { x: r.x, y: r.y, imgIdx: r.imgIdx, type: r.kind, show: r.show, action: r.action & 0xff, dir: r.dir & 0xff, stop: r.stop & 0xff, frame: r.frame & 0xff },
      n, `${where} ${kindName}[${i}]`,
    );
  });
  void rt;
}

test('rop4 parity room objects: ObjectAutoSet records and DrawObjects frames match the ARM code', () => {
  let frames = 0; let drawnFrames = 0; let variants = 0;
  for (const v of V.variants) {
    if (v.error) continue;
    const rec = scenario.scenes[v.scene];
    const mapFile = mapByFile.get(v.mapFile);
    const bg = rec.header.bg & 0xff;
    const [bw, bh] = ROP4_BG_DIMS.get(bg);
    const fx = createRoP4CameraFx();
    initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: bw, imgH: bh });
    fx.curX = v.cur[0]; fx.curY = v.cur[1];
    const rt = createObjects4({
      colAni: colAniOf(mapFile), ncolAni: ncolAniOf(mapFile),
      counts: v.counts,
      bits: {
        showCol: (i) => v.bits.showCol[i], motCol: (i) => v.bits.motCol[i],
        showNc: (i) => v.bits.showNc[i], motNc: (i) => v.bits.motNc[i],
      },
    });
    const where = `scene ${v.scene}`;
    assert.deepEqual([...buildObjectTables4(mapFile).counts], v.counts, `${where} [map+0..4] counts`);
    check(rt, 'col', rt.col, v.init.col, `${where} init`);
    check(rt, 'ncol', rt.ncol, v.init.ncol, `${where} init`);
    const px = noise565(400 * 240, v.noiseSeed);
    const noiseCopy = Uint16Array.from(px);
    const fb = new Fb565(400, 240, px);
    const env = makeObjectEnv4({
      fb,
      defOf: (kind, imgIdx) => loadDef((kind === 1 ? 938 : 1361) + imgIdx),
      docOf: (name) => JSON.parse(fs.readFileSync(path.join(A4, 'images', `${name}.json`), 'utf8')),
      imageCache: imgCache,
    });
    const gfx = env.gfx;
    v.frames.forEach((f, fi) => {
      px.set(noiseCopy);
      gfx.reset();
      const n = drawObjects4(rt, fx, { offX: v.args[0], offY: v.args[1], right: v.args[2], bottom: v.args[3], kindArg: v.args[4], alpha: v.args[5] }, env);
      const sha = crypto.createHash('sha256').update(Buffer.from(px.buffer, px.byteOffset, px.byteLength)).digest('hex');
      assert.equal(sha, f.sha256, `${where} variant frame ${fi} surface`);
      check(rt, 'col', rt.col, f.col, `${where} frame ${fi}`);
      check(rt, 'ncol', rt.ncol, f.ncol, `${where} frame ${fi}`);
      frames += 1;
      if (n > 0) drawnFrames += 1;
    });
    variants += 1;
  }
  assert.ok(variants > 1, `${variants} variants`);
  assert.ok(drawnFrames > 5, `${drawnFrames}/${frames} frames drew sprite parts`);
});
