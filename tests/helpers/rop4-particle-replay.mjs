/** Replays one tools/rop-audit/rop4-particle-cpu.py case through src/game/rop4/particle4.js
 *  and returns the same chained digest the Unicorn run produced (see the generator's
 *  docstring): state bytes = Particle header (pointer words zero) + every PartTarget
 *  (+0x10 pointer zero) with its animations + the FxUtil table and value. */
import { createHash } from 'node:crypto';
import * as P from '../../src/packs/rop4/domain/particles.js';

const sha = (...bufs) => { const h = createHash('sha256'); for (const b of bufs) h.update(b); return h.digest(); };

export function snapshotParticle(p, fx) {
  const parts = [p.b];
  const dv = new DataView(p.b.buffer, p.b.byteOffset, p.b.byteLength);
  const n = dv.getInt32(0x20, true);
  for (let i = 0; i < Math.max(n, 0); i += 1) {
    const t = p.targets[i];
    const tb = Uint8Array.from(t.b);
    tb.fill(0, 0x10, 0x14);
    parts.push(tb);
    const cnt = t.v.getInt32(0x18, true);
    for (let j = 0; j < cnt; j += 1) parts.push(t.anims[j].b);
  }
  parts.push(new Uint8Array(fx.table.buffer, fx.table.byteOffset, 1024));
  const v = new Uint8Array(4);
  new DataView(v.buffer).setUint32(0, fx.value, true);
  parts.push(v);
  return Buffer.concat(parts.map((x) => Buffer.from(x.buffer, x.byteOffset, x.byteLength)));
}

export function logBytes(log) {
  const b = Buffer.alloc(log.length * 20);
  log.forEach((c, i) => { for (let k = 0; k < 5; k += 1) b.writeInt32LE(c[k] | 0, i * 20 + k * 4); });
  return b;
}

/** Native replay of Objects::DrawObject kind 5: ResetTarget when +0xd, Process, Paint. */
export function stepParticle(p, offs) {
  if (p.b[0xd] !== 0) P.resetTarget(p);
  P.processParticle(p);
  P.paintParticle(p, offs[0], offs[1]);
}

export function replayParticleCase(c) {
  const raw = Uint8Array.from(Buffer.from(c.res, 'hex'));
  const fx = P.createFx();
  let log = [];
  const p = P.createParticle(raw, (u, i, x, y, b, a) => log.push([i, x, y, b, a]), null, fx);
  if (!p) return { null: true };
  let chain = Buffer.alloc(32);
  const links = [];
  const full = [];
  const firstLogs = [];
  const frames = c.frames ?? 0;
  const add = (n, snap) => {
    chain = sha(chain, sha(snap, logBytes(log)));
    if (n % 10 === 0) links.push(chain.toString('hex').slice(0, 16));
  };
  const snap0 = snapshotParticle(p, fx);
  add(0, snap0);
  const want = c.full?.length ?? 0;
  if (want) full.push(snap0.toString('hex'));
  let drawn = 0;
  for (let f = 0; f < frames; f += 1) {
    log = [];
    stepParticle(p, c.offs ?? [0, 0]);
    const snap = snapshotParticle(p, fx);
    add(f + 1, snap);
    drawn += log.length;
    if (f < want - 1) { full.push(snap.toString('hex')); firstLogs.push(log); }
  }
  return { chain: { links, final: chain.toString('hex').slice(0, 16), frames: frames + 1 }, drawn, full, firstLogs };
}

/* ------------------------------------------------------------------ rooms */
import { createParObjects4, drawParObjects4 } from '../../src/packs/rop4/domain/room-particles.js';

function particleBytes(p) {
  const fx = { table: new Uint32Array(0), value: 0 };
  void fx;
  const parts = [p.b];
  const dv = new DataView(p.b.buffer, p.b.byteOffset, p.b.byteLength);
  const n = dv.getInt32(0x20, true);
  for (let i = 0; i < Math.max(n, 0); i += 1) {
    const t = p.targets[i];
    const tb = Uint8Array.from(t.b);
    tb.fill(0, 0x10, 0x14);
    parts.push(tb);
    const cnt = t.v.getInt32(0x18, true);
    for (let j = 0; j < cnt; j += 1) parts.push(t.anims[j].b);
  }
  return Buffer.concat(parts.map((x) => Buffer.from(x.buffer, x.byteOffset, x.byteLength)));
}

/** Replays one `rooms` case of rop4-particle-cpu.py: the room's par objects through
 *  drawParObjects4 (DrawObjects kind 5) under the same camera / show / option schedule. */
export function replayRoomCase(room, tableOf) {
  const fx = P.createFx();
  const log = [];
  const po = createParObjects4(room.par.map(([x, y, imgIdx]) => ({ x, y, imgIdx })), tableOf,
    (item, x, y, a255) => log.push([item.index, x, y, a255, item.ctr]), fx);
  const state = () => {
    const v = new Uint8Array(4);
    new DataView(v.buffer).setUint32(0, fx.value, true);
    return Buffer.concat([...po.items.map((it) => particleBytes(it.particle)), Buffer.from(fx.table.buffer, 0, 1024), Buffer.from(v)]);
  };
  let chain = Buffer.alloc(32);
  const links = [];
  const add = (n) => {
    chain = sha(chain, sha(state(), logBytes(log)));
    if (n % 10 === 0) links.push(chain.toString('hex').slice(0, 16));
  };
  log.length = 0;
  add(0);
  let cfg = null;
  let ran = 0;
  for (let f = 0; f < room.frames; f += 1) {
    if (f % 20 === 0) {
      const [cx, cy, sx, sy, enabled, ...shows] = room.sched[f / 20];
      cfg = { cx, cy, sx, sy, enabled, shows };
    }
    log.length = 0;
    ran += drawParObjects4(po, {
      enabled: cfg.enabled !== 0,
      show: (idx) => cfg.shows[idx] !== 0,
      cam: { curX: cfg.cx, curY: cfg.cy },
      right: cfg.cx + 360,
      bottom: cfg.cy + 240,
      offX: -cfg.cx,
      offY: -cfg.cy,
      shakeX: cfg.sx,
      shakeY: cfg.sy,
    });
    add(f + 1);
  }
  return { chain: { links, final: chain.toString('hex').slice(0, 16), frames: room.frames + 1 }, ran };
}
