/** [rop3-parity-room] Room objects: Objects_drawObject @0x83abc /
 *  Objects_setMotion @0x83694 / Objects_setShow @0x83680 under Unicorn
 *  (tools/rop-audit/rop3-objects-cpu.py) replayed through the room planner
 *  (src/render/rop3/room.js planRoomSprites3 with the native options the
 *  boot.js painter passes).
 *
 *  Pins:
 *   - the frame step lives INSIDE Objects_drawObject: an object Map_drawMap's
 *     cull walk skips is never called, so it keeps its frame (advanceOnly);
 *   - a hidden object ([+0xa] = 0) returns before the draw: no draw, no step;
 *   - kind-3 frames live on the base sprite RESOURCE (+0x44 of the 0x48-stride
 *     table): placements of one resource share it and each drawn one steps it;
 *   - kind-1 frames live on the record (+0x1a), stepped on even MainFrame
 *     counters only;
 *   - Objects_setMotion writes action/hold and zeroes the frames;
 *   - an out-of-range kind-3 action returns before the draw (@0x83d54);
 *   - SP_drawSprite stores back the CLAMPED frame (no port first-frame
 *     substitution). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { planRoomSprites3 } from '../src/render/rop3/room.js';

const FIX = new URL('./fixtures/rop3-parity-room-objects/native-vectors.json', import.meta.url);
const fixture = JSON.parse(fs.readFileSync(FIX, 'utf8'));
const sj = JSON.parse(fs.readFileSync(new URL('../public/assets3/sprites.json', import.meta.url), 'utf8'));
const defs = new Map(sj.sprites.filter((s) => s.kind === 'definition').map((s) => [s.name, Uint8Array.from(Buffer.from(s.payloadHex, 'hex'))]));
const CHILDREN = Array.from({ length: 256 }, () => ({ width: 8, height: 8 }));

const room = {
  sprites: fixture.sprites.map(([resourceId, x, y]) => ({ resourceId, x, y })),
  objects: { default: [], bottom: [], top: fixture.overlays.map(([b, x, y], j) => ({ offset: j, resourceIndex: b, x, y })) },
  imageResources: fixture.overlays.map(([b]) => b),
};

function replay(c) {
  const motionStates = new Map();
  const motion = new Map();
  const shown = new Map();
  let gen = 0;
  const out = [];
  const spKey = (i) => `sp:${i}:${room.sprites[i].resourceId}`;
  const ovKey = (j) => { const o = room.objects.top[j]; return `ov:top:${o.offset}:${o.y}:${o.resourceIndex}`; };
  const opts = (extra) => ({
    parseDefinition: (n) => defs.get(n) ?? null,
    containerChildren: () => CHILDREN,
    motionStates,
    objectMotion: (k, i) => motion.get(`${k}:${i}`) ?? null,
    objectShown: (k, i) => shown.get(`${k}:${i}`) !== 0,
    sharedSpriteCell: true,
    ...extra,
  });
  for (const step of c.steps) {
    const log = [];
    if (step[0] === 'motion') {
      const [, kind, idx, action, hold] = step;
      motion.set(`${kind}:${idx}`, { action, hold: hold & 0xff, gen: (gen += 1) });
      // the reset lands the next time the painter plans the object
      planRoomSprites3(room, opts({ advance: false }));
    } else if (step[0] === 'show') {
      shown.set(`${step[1]}:${step[2]}`, step[3]);
    } else {
      const [, frameNo, drawn] = step;
      const before = new Map([...motionStates].map(([k, v]) => [k, v.cell]));
      const plans = planRoomSprites3(room, opts({ advance: true, frameCount: frameNo, advanceOnly: new Set(drawn.map(([k, i]) => `${k}:${i}`)) }));
      // the native draw log, in the walk order, for the drawn + shown + in-range objects
      const drawnSet = new Set(drawn.map(([k, i]) => `${k}:${i}`));
      for (const [kind, idx] of drawn) {
        const key = kind === 3 ? spKey(idx) : ovKey(idx);
        const plan = plans.find((p) => p.key === key);
        if (!plan || plan.drawnCell === null || plan.drawnCell === undefined) continue;
        const act = motion.get(`${kind}:${idx}`)?.action ?? 0;
        const cellKey = kind === 3 ? `res3:${room.sprites[idx].resourceId}` : key;
        // the frame argument of the FIRST draw of a counter this frame (a
        // later placement of a shared resource reads the stepped counter: its
        // returned frame and the final +0x44 pin that)
        const first = !log.some((e) => e.cellKey === cellKey);
        const arg = first ? (((before.get(cellKey) ?? 0) << 24) >> 24) : null;
        log.push({ entry: [kind, idx, act, arg, plan.drawnCell], cellKey });
        assert.ok(drawnSet.has(`${kind}:${idx}`));
      }
    }
    const recs = [];
    room.sprites.forEach((s, i) => {
      const m = motion.get(`3:${i}`);
      recs.push([3, i, shown.get(`3:${i}`) ?? 1, m?.action ?? 0, motionStates.get(spKey(i))?.hold ?? 1]);
    });
    room.objects.top.forEach((o, j) => {
      const m = motion.get(`1:${j}`);
      const st = motionStates.get(ovKey(j));
      recs.push([1, j, shown.get(`1:${j}`) ?? 1, m?.action ?? 0, st?.hold ?? 1, st?.cell ?? 0]);
    });
    const res = {};
    for (const s of room.sprites) res[String(s.resourceId)] = motionStates.get(`res3:${s.resourceId}`)?.cell ?? 0;
    out.push([recs, res, log.map((e) => e.entry)]);
  }
  return out;
}

const nativeView = (t) => {
  const [[recs, res], log] = t;
  // kind-3 records: [+0x1a] is written only by Objects_setMotion (always 0)
  // and never read by the kind-3 draw — compare show/action/hold.
  const seen = new Set();
  const view = log.map(([kind, idx, act, arg, ret]) => {
    const k = kind === 3 ? `r${fixture.sprites[idx][0]}` : `o${idx}`;
    const first = !seen.has(k);
    seen.add(k);
    return [kind, idx, act, first ? arg : null, ret];
  });
  return [recs.map((r) => (r[0] === 3 ? r.slice(0, 5) : r)), res, view];
};

test('Objects_drawObject / setMotion / setShow: planner state + draw log == native, every step (400 cases)', () => {
  let steps = 0;
  for (const [ci, c] of fixture.cases.entries()) {
    const js = replay(c);
    for (let i = 0; i < c.steps.length; i += 1) {
      assert.deepEqual(js[i], nativeView(c.trace[i]), `case ${ci} step ${i} ${JSON.stringify(c.steps[i])}`);
      steps += 1;
    }
  }
  assert.ok(steps > 10000, `${steps} steps`);
});

test('the fixture exercises culling, hiding, shared resources and resets', () => {
  let culledKept = 0; let sharedDouble = 0; let hidden = 0; let resets = 0;
  for (const c of fixture.cases) {
    c.steps.forEach((s, i) => {
      if (s[0] === 'motion') resets += 1;
      if (s[0] === 'show' && s[3] === 0) hidden += 1;
      if (s[0] !== 'frame') return;
      const drawn = s[2];
      if (drawn.length < 7) culledKept += 1;
      const log = c.trace[i][1];
      if (log.filter((e) => e[0] === 3 && (e[1] === 0 || e[1] === 2)).length === 2) sharedDouble += 1;
    });
  }
  assert.ok(culledKept > 1000 && sharedDouble > 200 && hidden > 200 && resets > 400, JSON.stringify({ culledKept, sharedDouble, hidden, resets }));
});

test('SP_drawSpriteEff per-part override (@0x8ac54-0x8ac90): effect/alpha -1 keep the part, else the effect path', async () => {
  const { rop3SpriteEffPart } = await import('../src/render/rop3/room.js');
  const narrow = { op: 'drawImage', child: 2, left: 10, top: 20, x: 14, y: 24, width: 8, height: 8, mode: 0x10 };
  const wide = { op: 'drawEffect', child: 3, left: 0, top: 0, scale: 5, alpha255: 0x80, angle: 0, effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: 0x80 } };
  // both -1: the plain path (@0x8ab08), parts untouched
  assert.equal(rop3SpriteEffPart(narrow, -1, -1), narrow);
  assert.equal(rop3SpriteEffPart(wide, -1, -1), wide);
  // particle: effect -1 + alpha -> narrow = DM_DrawEffect blend 0 (@0x8aed8), alpha (@0x8ae08)
  const n1 = rop3SpriteEffPart(narrow, -1, 0x40);
  assert.equal(n1.op, 'drawEffect'); assert.equal(n1.scale, 0); assert.equal(n1.alpha255, 0x40); assert.equal(n1.effectParams.arg7, 0x40);
  // ... wide keeps its own blend (@0x8ace0), takes the alpha (@0x8acb4)
  const w1 = rop3SpriteEffPart(wide, -1, 0x40);
  assert.equal(w1.scale, 5); assert.equal(w1.alpha255, 0x40); assert.equal(w1.effectParams.arg7, 0x40);
  // reverse object: effect 0x11, alpha 0xff
  const n2 = rop3SpriteEffPart(narrow, 0x11, 0xff);
  assert.equal(n2.scale, 0x11); assert.equal(n2.alpha255, 0xff);
  const w2 = rop3SpriteEffPart(wide, 0x11, 0xff);
  assert.equal(w2.scale, 0x11); assert.equal(w2.alpha255, 0xff);
  // effect given, alpha -1: narrow alpha defaults to 0xff (@0x8ae04), wide keeps its alpha byte (@0x8acc0)
  assert.equal(rop3SpriteEffPart(narrow, 0x11, -1).alpha255, 0xff);
  assert.equal(rop3SpriteEffPart(wide, 0x11, -1).alpha255, 0x80);
});

test('SP_drawSprite/SP_drawSpriteEff return the CLAMPED frame for a zeroed cell word (Unicorn), stored back by the caller', async () => {
  const { resolveRuntimeTarget3 } = await import('../src/render/rop3/sprite.js');
  assert.ok(fixture.spZeroWordReturn.length >= 40);
  for (const [maxFrame, frame, dir, ret, retEff] of fixture.spZeroWordReturn) {
    assert.equal(ret, retEff, 'both draws return the same frame');
    // action 0's dir 0 has cellCount maxFrame+1 but NO parsed cells (every
    // word zero); action 1 holds the blob-offset-0 cell the zero word reads
    const rec = {
      header: { actionCount: 2 },
      actions: [
        { empty: false, dirCount: 1, dirs: [{ cellCount: (maxFrame + 1) & 0xff, cells: [] }] },
        { empty: false, dirCount: 1, dirs: [{ cellCount: 1, cells: [{ blobOffset: 0, parts: [], partCount: 0 }] }] },
      ],
    };
    const rt = resolveRuntimeTarget3(rec, 0, dir, frame);
    assert.equal(rt.drawnCell, ret, `maxFrame ${maxFrame} frame ${frame} dir ${dir}`);
  }
});
