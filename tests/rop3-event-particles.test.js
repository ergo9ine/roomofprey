/** RoP3 op-78 event particle effect — pack 3.
 *
 *  Native: EventMgr_setScreenEffect's op-78 slice @0x45438 tests b0; 1 runs
 *  EventMgr_loadParEff @0x43768 (@0x45700) and any other value runs
 *  EventMgr_freeParEff @0x434fc (@0x45454). loadParEff:
 *    [em+0x5f9] := 1 (@0x4378c);
 *    position table at 0x4379c (s8 b3): 0 (0,0), 1 (W,0), 2 (0,H), 3 (W,H),
 *    4 (halfW,halfH), 5 (halfW,0), default (0,0) — stored at [em+0x644]/
 *    [em+0x646] (@0x437e8-@0x437ec);
 *    ParticleOpen of po/PAR_PO_%02d (b1) + the first ParticleGenerate at the
 *    anchor (@0x437fc-@0x43838);
 *    SP_loadSprite(po/SPR_PO_%02d, po/MGR_PO_%02d) from b2 (@0x43844-@0x4388c).
 *  EventMgr_Render calls EventMgr_drawParEff @0x43488 from @0x4c360 (after the
 *  close-up, before drawScreenEffect): ParticleOnIdle, a 0 live count re-bursts
 *  at the saved anchor (@0x434c0-@0x434e8). Each emitter-0 particle draws
 *  through EventMgr_drawEffParticle @0x4340c: SP_drawSpriteEffSimple(action 0,
 *  dir 0, the shared cell [em+0x63c] clamped to SP_getMaxFrame, flags 0x12,
 *  effect -1, the particle alpha) and stores drawn+1 (@0x4346c-@0x43474).
 *
 *  The integration test drives the real VM opcode (a synthetic SCR_M_216 entry
 *  chunk) and the real boot.renderRoom paint path on the software canvas.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import {
  createEvtLayers3, evtLoadParEff3, evtFreeParEff3, evtDrawParEff3, evtParEffOrigin3, evtReleaseLayers3,
} from '../src/game/rop3/evtlayers3.js';
import { LCD_W, LCD_H, decodeStaged, makeSoftwareCanvas, changedBox } from './rop2-pixel-oracle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = path.join(ROOT, 'public', 'assets3');
const sha = (px) => crypto.createHash('sha256').update(px).digest('hex');
const PARTICLES = JSON.parse(fs.readFileSync(path.join(BASE, 'particles.json'), 'utf8'));

function lcg(seed) {
  const st = { rng: seed >>> 0 };
  st.rand = (lo, hi) => {
    st.rng = (Math.imul(st.rng, 1664525) + 1013904223) >>> 0;
    const v = st.rng >>> 16;
    const m = (hi - lo + 1) >>> 0;
    return (lo + (m === 0 ? v : v % m)) | 0;
  };
  return st;
}

/** A minimal particle set in the particle3 layout: `n` live particles, all on
 *  the given emitter, no pending emission and a frozen clock. */
function liveSet(emitter, n, alpha = 77) {
  const hdr = new Uint8Array(0x40);
  const parts = new Uint8Array(n * 0x28);
  const wr32 = (a, o, v) => { a[o] = v & 0xff; a[o + 1] = (v >>> 8) & 0xff; a[o + 2] = (v >>> 16) & 0xff; a[o + 3] = (v >>> 24) & 0xff; };
  wr32(hdr, 0x20, n);
  wr32(hdr, 0x30, 1); // the callback slot is live
  wr32(hdr, 0x34, 0);
  wr32(hdr, 4, 0); // no emitter fires (internalGenerate stays out)
  for (let i = 0; i < n; i += 1) {
    const p = parts.subarray(i * 0x28, i * 0x28 + 0x28);
    wr32(p, 0, 1000); // life
    wr32(p, 4, 1000); // interpolation duration
    p[0x23] = emitter;
    p[0x24] = alpha;
  }
  const em0 = new Uint8Array(0x48);
  em0[0x3f] = alpha; // the "arrived" fade byte (p[0x24] takes it on a zero-age draw)
  return { hdr, em: [em0, null, null], parts };
}

/** Boot on the real pack-3 data with scene 216's entry script replaced:
 *  op78 [a,po,spr,pos], op13 delay, op78 [0,0,0,0]. */
async function bootWithParScript(a, po, spr, pos, delay) {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const scene = maps.scenes['216'];
  const hex2 = (v) => v.toString(16).padStart(2, '0');
  const fnHex = `4e${hex2(a)}${hex2(po)}${hex2(spr)}${hex2(pos)}0d${hex2(delay)}4e00000000`;
  scene.conditions = { offset: 7, lengthWidth: 1, count: 1, length: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] };
  scene.functions = { offset: 0, lengthWidth: 2, count: 1, length: fnHex.length / 2, chunks: [{ id: 0, position: 0, length: fnHex.length / 2, hex: fnHex }] };
  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const fillRect = canvas.ctx.fillRect.bind(canvas.ctx);
  canvas.ctx.fillRect = (x, y, w, h) => {
    if (canvas.ctx.fillStyle === '#000') canvas.ctx.fillStyle = '#000000';
    return fillRect(x, y, w, h);
  };
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);
  return { boot, canvas };
}

test('evtlayers3 par effector: the native position table', () => {
  assert.deepEqual(evtParEffOrigin3(0, 240, 400), { x: 0, y: 0 });
  assert.deepEqual(evtParEffOrigin3(1, 240, 400), { x: 240, y: 0 });
  assert.deepEqual(evtParEffOrigin3(2, 240, 400), { x: 0, y: 400 });
  assert.deepEqual(evtParEffOrigin3(3, 240, 400), { x: 240, y: 400 });
  assert.deepEqual(evtParEffOrigin3(4, 240, 400), { x: 120, y: 200 }, 'position 4 = LCD centre');
  assert.deepEqual(evtParEffOrigin3(5, 240, 400), { x: 120, y: 0 }, 'position 5 = top centre');
  assert.deepEqual(evtParEffOrigin3(9, 240, 400), { x: 0, y: 0 }, 'any other operand falls to (0,0)');
});

test('evtlayers3 par effector: load/free cells and the emitter-0 / cell-byte draw rule', () => {
  const layers = createEvtLayers3();
  const env = { rand: lcg(1).rand, now: () => 0n };
  const res = Uint8Array.from(Buffer.from(PARTICLES.records['po/PAR_PO_15'], 'hex'));
  evtLoadParEff3(layers, {
    pos: 4, lcdW: 240, lcdH: 400, res,
    definition: 'po/SPR_PO_07', container: 'po/MGR_PO_07', env,
  });
  assert.deepEqual(
    { on: layers.par.on, x: layers.par.x, y: layers.par.y, def: layers.par.definition, container: layers.par.container, frame: layers.par.frame },
    { on: 1, x: 120, y: 200, def: 'po/SPR_PO_07', container: 'po/MGR_PO_07', frame: 0 },
  );
  assert.ok(layers.par.set, 'ParticleOpen(po/PAR_PO_15) built a live set');
  assert.equal(evtFreeParEff3(layers), true, 'EventMgr_freeParEff @0x434fc ran');
  assert.deepEqual([layers.par.on, layers.par.set, layers.par.loaded], [0, null, false]);

  // Emitter 0 draws; emitters 1/2 never reach EventMgr_drawEffParticle
  // (`cmp r1,#0; bne` @0x4342c).
  const st = createEvtLayers3();
  st.par.on = 1;
  st.par.set = liveSet(1, 2);
  assert.equal(evtDrawParEff3(st, env, { maxFrame: 0, push: () => { throw new Error('emitter 1 must not draw'); } }), 0);
  st.par.set = liveSet(0, 2, 77);
  const drawn = [];
  assert.equal(evtDrawParEff3(st, env, { maxFrame: 0, push: (d) => drawn.push(d) }), 2);
  assert.deepEqual(drawn.map((d) => d.alpha), [77, 77], 'the particle alpha byte is forwarded');
  assert.deepEqual(drawn.map((d) => d.frame), [0, 0], 'SP clamps to maxFrame 0');

  // The shared cell [em+0x63c] stores drawn+1 and feeds the next clamp.
  const s2 = createEvtLayers3();
  s2.par.on = 1;
  s2.par.set = liveSet(0, 1);
  evtDrawParEff3(s2, env, { maxFrame: 2 });
  assert.equal(s2.par.frame, 1);
  evtDrawParEff3(s2, env, { maxFrame: 2 });
  assert.equal(s2.par.frame, 2);
  evtDrawParEff3(s2, env, { maxFrame: 2 });
  assert.equal(s2.par.frame, 3, 'drawn 2 -> stored 3');
  const last = [];
  evtDrawParEff3(s2, env, { maxFrame: 2, push: (d) => last.push(d.frame) });
  assert.deepEqual(last, [0], 'a stored cell past maxFrame clamps to 0 in the next draw');
  assert.equal(s2.par.frame, 1);

  evtReleaseLayers3(s2);
  assert.deepEqual([s2.par.on, s2.par.set], [0, null], 'EventMgr_releaseRes frees the particle layer');
});

test('[P3-S03-02] opcode 78 [1,15,7,4] runs the electrocution particles over the event frames', async () => {
  const { boot, canvas } = await bootWithParScript(1, 15, 7, 4, 0x7f);
  const control = await bootWithParScript(0, 15, 7, 4, 0x7f);
  const par = boot.session.evtLayers.par;
  assert.deepEqual({ on: par.on, x: par.x, y: par.y, definition: par.definition, container: par.container },
    { on: 1, x: 120, y: 200, definition: 'po/SPR_PO_07', container: 'po/MGR_PO_07' },
    'loadParEff: position 4 anchor, po/PAR_PO_15 set, SPR_PO_07 pair');

  const first = await boot.renderRoom();
  const flat = await control.boot.renderRoom();
  assert.equal(flat.evtPar, null, 'operand 0 frees the layer');
  assert.deepEqual(first.evtPar, { draws: 3, painted: 3, cell: 1, definition: 'po/SPR_PO_07', anchor: { x: 120, y: 200 } },
    'the first ParticleOnIdle paints the initial burst (emitter 0, all art resolved)');
  assert.notEqual(sha(canvas.px), sha(control.canvas.px), 'the event particles change the frame');
  const box = changedBox(control.canvas.px, canvas.px, LCD_W, LCD_H);
  assert.ok(box && box[1] < LCD_H / 2 && box[1] + box[3] > LCD_H / 2, `particles land around the anchor (${JSON.stringify(box)})`);

  // 127 scripted frames at the native 33 ms tick: the config re-bursts every
  // 1000 ms with a 800-1000 ms life, so hundreds of draws appear.
  const raw = Uint8Array.from(Buffer.from(PARTICLES.records['po/PAR_PO_15'], 'hex'));
  const alphas = new Set([raw[0x13], raw[0x14], raw[0x16], raw[0x17]]); // PAR_PO_15 alpha bytes [em+0x3c..0x3f]
  const draws = [];
  const painted = [];
  let xMin = Infinity; let xMax = -Infinity; let yMin = Infinity; let yMax = -Infinity;
  const orig = boot.session.drawEventParEff3.bind(boot.session);
  boot.session.drawEventParEff3 = (maxFrame, push) => orig(maxFrame, (d) => {
    draws.push(d);
    xMin = Math.min(xMin, d.x); xMax = Math.max(xMax, d.x);
    yMin = Math.min(yMin, d.y); yMax = Math.max(yMax, d.y);
    assert.ok(alphas.has(d.alpha), `alpha ${d.alpha} is one of the PAR_PO_15 fade bytes`);
    assert.equal(d.frame, 0, 'SPR_PO_07 action 0 has maxFrame 0');
    if (push) push(d);
  });
  for (let frame = 0; frame < 128; frame += 1) {
    const r = await boot.renderRoom();
    painted.push(r.evtPar?.painted ?? 0);
    boot.tick(33);
  }
  assert.ok(draws.length > 300, `the interlude emits hundreds of particles (${draws.length} draws)`);
  assert.ok(xMax - xMin > 100 && yMax - yMin > 20, `particles spread over the LCD (${xMin}..${xMax}, ${yMin}..${yMax})`);
  assert.equal(painted.reduce((a, b) => a + b, 0), draws.length, 'every draw resolves to painted sprite parts');
  assert.equal(par.frame, (draws.at(-1).frame + 1) & 0xff, 'the shared cell stores the last drawn cell + 1');

  // The scripted delay ends and op78 [0,...] frees the layer.
  let guard = 0;
  while (boot.session.evtLayers.par.on && guard < 40) {
    boot.tick(33); control.boot.tick(33);
    await boot.renderRoom(); await control.boot.renderRoom();
    guard += 1;
  }
  assert.equal(boot.session.evtLayers.par.on, 0, 'freeParEff cleared the latch');
  const after = await boot.renderRoom();
  assert.equal(after.evtPar, null, 'no particle layer once freed');
  assert.ok(after.mapFx.ops.length > 0, 'the room frame still paints');
});
