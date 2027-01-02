// Test seam for the pack-4 battle lane (src/game/rop4/battle4.js): the platform environment the Unicorn oracle
// (tools/rop-audit/rop4_battle_guest.py) provides, as a JS env that records the same normalised leaf-call log.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import zlib from 'node:zlib';
import { Mem } from '../../src/packs/rop4/domain/minigames/memory.js';
import { Battle4, EM_SIZE } from '../../src/packs/rop4/application/battle.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const FIXTURES = path.join(here, '..', 'fixtures', 'rop4-parity-battle');
export const loadBattleVectors = () => JSON.parse(readFileSync(path.join(FIXTURES, 'vectors.json'), 'utf8'));
export const crc = (bytes) => zlib.crc32(bytes) >>> 0;

const s16 = (v) => ((v & 0xffff) << 16) >> 16;
const s8 = (v) => ((v & 0xff) << 24) >> 24;

/** The window of the EventMgr object (and the gauge cell block) the oracle hashes after every step. */
export const WINDOW = Object.freeze([[0xc0, 0x100], [0x310, 0x740], [0x741, 0x742], [0x751, 0x752], [0x7c5, 0x7c6]]);

export function snapshot(b, gd) {
  const parts = WINDOW.map(([a, e]) => Buffer.from(b.m.b.subarray(a, e)));
  parts.push(Buffer.from(gd.b.subarray(0x2f0, 0x300)));
  return Buffer.concat(parts);
}

/** One scenario environment; `log` receives the normalised tuples. */
export function makeBattle(log, extra = {}) {
  const view = new Mem(0x40);
  const gd = new Mem(0x2000);
  const st = { cvar: 0, scene: 2, comps: {}, sel: [0xff, -1, 0], efont: 0, maxf: {} };
  let b;
  const slotCell = (slot, o) => slot + o;
  const env = {
    patchPolicy: extra.patchPolicy ?? null,
    mark: (tag) => log.push(['E', tag]),
    view,
    gd,
    efontByteD: () => s8(st.efont),
    cvar0c: () => st.cvar | 0,
    setCvar0c(v) { st.cvar = v >>> 0; },
    selectState: () => st.sel[2] >>> 0,
    isSelectPopup: () => (s8(st.sel[0]) === 1 && (s16(st.sel[1]) === -1 || s16(st.sel[1]) > 0)),
    ui: {
      sceneIndex: () => st.scene,
      single(c) { const v = st.comps[c] ?? 0; log.push(['ug', c, v]); return v; },
      draw(c) { log.push(['ud', c]); },
      setSingle(c, v) { log.push(['us', c, v & 0xff]); },
      setAction(c, a, r) { log.push(['ua', c, s8(a), r & 0xff]); },
      setActivated(c, v) { log.push(['uv', c, v & 0xff]); },
    },
    sprite: {
      drawRes(slot, action, sub, frameOff, x, y, anchor, sA, sB) {
        const fIn = s8(b.m.u8(frameOff));
        let mx = null;
        if (b.m.u32(slot + 0x44) !== 0 && sub >= 0 && b.m.u32(slot + 0x14) !== 0) {
          mx = st.maxf[`${action},${sub}`] ?? 0;
          if (fIn > mx) b.m.w8(frameOff, 0);
        }
        log.push(['D', slot, action, sub, fIn, s8(b.m.u8(frameOff)), x | 0, y | 0, anchor | 0, s16(sA), s16(sB), mx]);
      },
      loadChar(slot, a, bb, c, d, e) {
        log.push(['L', slot, s16(a), s16(bb), s16(c), s16(d), s16(e)]);
        b.m.w32(slot + 0x14, 1);
        b.m.w32(slot + 0x44, 1);
      },
      freeAll(slot) {
        log.push(['X', slot]);
        b.m.w32(slot + 0x14, 0);
        b.m.w32(slot + 0x44, 0);
      },
      loadRes(slot, def, img) {
        if (b.m.u32(slot + 0x44) !== 0) return;
        log.push(['L2', slot, s16(def), s16(img)]);
        b.m.w32(slot + 0x14, 1);
        b.m.w32(slot + 0x44, 1);
      },
      maxFrame(slot, action, sub) {
        const v = b.m.u32(slot + 0x14) === 0 ? 0 : (st.maxf[`${s8(action)},${s8(sub)}`] ?? 0);
        log.push(['Mx', slot, s8(action), s8(sub), v]);
        return v;
      },
      drawEff(slot, gbm, action, sub, frameOff, x, y, anchor, sA, sB, flip) {
        const fIn = s8(b.m.u8(frameOff));
        let mx = null;
        if (gbm !== 0 && sub >= 0 && b.m.u32(slot + 0x14) !== 0) {
          mx = st.maxf[`${s8(action)},${s8(sub)}`] ?? 0;
          if (fIn > mx) b.m.w8(frameOff, 0);
        }
        log.push(['DE', slot, s8(action), s8(sub), fIn, s8(b.m.u8(frameOff)), x | 0, y | 0, anchor | 0, s16(sA), s16(sB), flip & 0xff, mx]);
      },
      charSprIdx: (id) => (s8(id) * 5 + 1) & 0xffff,
      charGbmIdx: (id, k) => (s8(id) * 11 + s8(k) * 3 + 2) & 0xffff,
      costume: (bo, id, k) => ((bo * 3 + s8(id) * 7 + s8(k)) & 0xff),
    },
    fillRectAlpha: (x, y, w, h, argb) => log.push(['F', x | 0, y | 0, w | 0, h | 0, argb >>> 0]),
    setMissionSwitch: (id, v) => log.push(['M', s16(id), s8(v)]),
    checkAndDoEvent: (a, c) => log.push(['E', 'cde', s8(a), s16(c)]),
    stopScript: () => log.push(['E', 'stop']),
    setDefSkip: () => log.push(['E', 'skip']),
    setMapDelete: (bo, n) => log.push(['Mdel', bo & 0xff, n | 0]),
    shake: (n) => log.push(['K', n & 0xff]),
    setTextBox: (id, mode) => log.push(['stb', s16(id), s16(mode)]),
    freeCloseImage: () => { log.push(['fci']); b.m.w32(0x74c, 0); },
    freeString: () => {},
  };
  b = new Battle4(env);
  return { b, env, st, view, gd };
}

export { Battle4, EM_SIZE };
