// Test seam for the pack-4 MiniGame engine (src/game/rop4/minigame4): the platform environment the Unicorn oracle
// (tools/rop-audit/rop4_mini_guest.py) provides, as a JS env that records the same normalised leaf-call log.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import zlib from 'node:zlib';
import { Mem } from '../../src/packs/rop4/domain/minigames/memory.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const FIXTURES = path.join(here, '..', 'fixtures', 'rop4-parity-minigames');
export const loadVectors = () => JSON.parse(readFileSync(path.join(FIXTURES, 'vectors.json'), 'utf8'));
export const loadSeqs = () => JSON.parse(readFileSync(path.join(FIXTURES, 'sprite-seqs.json'), 'utf8'));

const s16 = (v) => ((v & 0xffff) << 16) >> 16;
const s8 = (v) => ((v & 0xff) << 24) >> 24;
export const crc = (bytes) => zlib.crc32(bytes) >>> 0;
const hex = (bytes) => Buffer.from(bytes).toString('hex');

/** The oracle environment for one scenario; `log` receives the normalised tuples. */
export function makeEnv(sc, gbmSizes, seqs, log, extra = {}) {
  let clock = sc.clock0 >>> 0;
  let seed = sc.seed >>> 0;
  const touch = {
    press: { x: -1, y: -1 }, release: { x: -1, y: -1 }, drag: { x: -1, y: -1 }, dragStart: { x: -1, y: -1 }, dragFlag: 0,
  };
  const switches = Object.fromEntries(Object.entries(sc.switches).map(([k, v]) => [Number(k), v]));
  const popup = { auto: -1, touch: -1 };
  let menuGate = 0; // EventMgr +0x7c4 (the menu gate of MiniGame::onReleasedComponent)
  const gameData = new Mem(0x2000);
  gameData.copy(0x1840, Buffer.from(sc.gd ?? '00'.repeat(0x40), 'hex'));
  const env = {
    patchPolicy: extra.patchPolicy ?? null,
    inGame: sc.inGame,
    menuGate: () => menuGate,
    setMenuGate(v) { menuGate = v; },
    screen: { w: 400, h: 240 },
    centre: () => ({ x: 180, y: 120 }),
    touch,
    popupScript: popup,
    gameData,
    setClock(v) { clock = v >>> 0; },
    now: () => clock | 0,
    rand(lo, hi) {
      log.push(['R', lo | 0, hi | 0]);
      seed = (Math.imul(seed, 0x41c64e6d) + 0x3039) >>> 0;
      const range = (hi - lo + 1) | 0;
      return ((seed >>> 16) % range) + lo;
    },
    playSound(id, a, b) { log.push(['S', s16(id), a | 0, b | 0]); },
    getSwitchEvent: (id) => switches[id] ?? 0,
    finishMiniGame(win) { log.push(['V', win & 0xff]); },
    gbmLoad(res) {
      log.push(['M', res]);
      return gbmSizes[String(res)].map(([w, h], i) => ({ w, h, key: (res << 8) | i }));
    },
    spLoad(off, def, img) { log.push(['L', off, def, img]); return { def, img }; },
    spFree(off) { log.push(['X', off]); },
    spMaxFrame(h, action, sub) { return s8(seqs[String(h.def)][String(action)][sub] - 1); },
    spDrawRes(g, h, action, sub, frameRef, x, y, anchor, sA, sB) {
      const mx = env.spMaxFrame(h, action, sub);
      let f = frameRef.value;
      if (f > mx || f < 0) { f = 0; frameRef.value = 0; }
      log.push(['D', h.def, action, sub, f, x | 0, y | 0, anchor | 0, s16(sA), s16(sB)]);
    },
    spDrawPlain(g, h, action, sub, frameRef, x, y, anchor) {
      const mx = env.spMaxFrame(h, action, sub);
      let f = frameRef.value;
      if (f > mx || f < 0) { f = 0; frameRef.value = 0; }
      log.push(['d', h.def, action, sub, f, x | 0, y | 0, anchor | 0]);
    },
    textFor: () => ({
      setColor(c) { log.push(['C', c | 0]); },
      drawText(x, y, bytes) { log.push(['T', x | 0, y | 0, hex(bytes)]); },
    }),
    newPopup: () => ({
      freePop() { log.push(['P', 'free']); },
      drawPopup() { log.push(['P', 'draw']); },
      autoClosePopup() { log.push(['P', 'auto']); return popup.auto; },
      touchProc() { log.push(['P', 'touch']); return popup.touch; },
      initPop(...a) { log.push(['P', 'init', ...a]); },
    }),
    pageSetMiniGameState(v) { log.push(['Q', s8(v)]); },
    saveMiniGame() { log.push(['Z']); },
    touchIsReleaseState: () => touch.release.x >= 0,
    touchIsMoveState: () => touch.drag.x >= 0,
    touchInitAll() {
      touch.press = { x: -1, y: -1 }; touch.release = { x: -1, y: -1 }; touch.drag = { x: -1, y: -1 }; touch.dragStart = { x: -1, y: -1 };
    },
  };
  return env;
}

/** The recording SDKGraphics: DrawEffectClip is the only draw leaf the bodies call. */
export function makeGfx(log) {
  return {
    drawEffectClip(img, x, y, w, h, sx, sy, p1, p2, code, alpha, mode, angle, anchor) {
      log.push(['E', x | 0, y | 0, w | 0, h | 0, sx | 0, sy | 0, p1 | 0, p2 | 0, code & 0xff, alpha & 0xff, mode & 0xff, angle | 0, anchor | 0, img.key]);
    },
    fillRectArgb(x, y, w, h, argb) { log.push(['F', x | 0, y | 0, w | 0, h | 0, argb >>> 0]); },
  };
}

/** The object bytes with the host-pointer cells masked (see rop4_mini_guest.py MASK). */
export function maskedSnapshot(mg) {
  const b = Buffer.from(mg.m.b);
  const mask = [[0x10, 4], [0x34c, 4], ...[0x148, 0x1b0, 0x1f8, 0x240, 0x288, 0x304].map((r) => [r + 0x44, 4])];
  for (const [o, n] of mask) b.fill(0, o, o + n);
  return b;
}

/** The object bytes + the 0x40-byte GameData minigame record (+0x1840), as the oracle snapshot. */
export function fullSnapshot(mg, env) {
  return Buffer.concat([maskedSnapshot(mg), Buffer.from(env.gameData.b.slice(0x1840, 0x1880))]);
}
