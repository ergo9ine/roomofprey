// Test seam for the pack-4 QTE (src/game/rop4/qte4.js): the platform environment the Unicorn oracle
// (tools/rop-audit/rop4_qte_guest.py) provides, as a JS env that records the same normalised leaf-call log.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import zlib from 'node:zlib';
import { Mem } from '../../src/packs/rop4/domain/minigames/memory.js';
import { createUmRand } from '../../src/packs/rop4/domain/rng.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const QTE_FIXTURES = path.join(here, '..', 'fixtures', 'rop4-parity-qte');
export const loadQteVectors = () => JSON.parse(readFileSync(path.join(QTE_FIXTURES, 'vectors.json'), 'utf8'));
export const loadSeqs = () => JSON.parse(readFileSync(path.join(here, '..', 'fixtures', 'rop4-parity-minigames', 'sprite-seqs.json'), 'utf8'));
export const crc = (bytes) => zlib.crc32(bytes) >>> 0;

const s8 = (v) => ((v & 0xff) << 24) >> 24;
const s16 = (v) => ((v & 0xffff) << 16) >> 16;

/** The oracle environment for one scenario; `log` receives the normalised tuples. */
export function makeQteEnv(sc, seqs, log) {
  const rand = createUmRand(sc.seed);
  const touch = {
    press: { x: -1, y: -1 }, release: { x: -1, y: -1 }, drag: { x: -1, y: -1 }, dragStart: { x: -1, y: -1 }, dragFlag: 0,
  };
  const gameData = new Mem(0x2000);
  const env = {
    touch,
    gameData,
    rand(lo, hi) { log.push(['R', lo | 0, hi | 0]); return rand(lo, hi); },
    frameRect: () => ({ x: sc.rect[0], y: sc.rect[1], w: sc.rect[2], h: sc.rect[3] }),
    timerPause(b) { log.push(['G', b & 0xff]); },
    spLoad(off, def, img) { log.push(['L', off, def, img]); return { def, img }; },
    spFree(off) { log.push(['X', off]); },
    spMaxFrame(h, action, sub) {
      const row = seqs[String(h.def)][String(action)];
      if (!row || sub >= row.length) { log.push(['O', action, sub]); return 0; } // an out-of-table read: the oracle shows no outcome depends on it
      return s8(row[sub] - 1);
    },
    spDrawRes(g, h, action, sub, frameRef, x, y, anchor, sA, sB) {
      const mx = env.spMaxFrame(h, action, sub);
      let f = frameRef.value;
      if (f > mx || f < 0) { f = 0; frameRef.value = 0; }
      log.push(['D', h.def, action, sub, f, x | 0, y | 0, anchor | 0, s16(sA), s16(sB)]);
    },
    touchIsPressState: () => touch.press.x >= 0,
    touchIsReleaseState: () => touch.release.x >= 0,
    touchInitAll() {
      touch.press = { x: -1, y: -1 }; touch.release = { x: -1, y: -1 }; touch.drag = { x: -1, y: -1 }; touch.dragStart = { x: -1, y: -1 };
    },
    setTouch(t) {
      touch.press = t?.press ? { x: t.press[0], y: t.press[1] } : { x: -1, y: -1 };
      touch.release = t?.release ? { x: t.release[0], y: t.release[1] } : { x: -1, y: -1 };
    },
  };
  return env;
}

/** The recording SDKGraphics (QTE::draw reaches SpriteMgr only; the handle is opaque). */
export const makeQteGfx = () => ({});

/** The object bytes with the host-pointer cell masked (see rop4_qte_guest.py QMASK). */
export function qteSnapshot(q) {
  const b = Buffer.from(q.m.b);
  b.fill(0, 0x44, 0x48);
  return b;
}
