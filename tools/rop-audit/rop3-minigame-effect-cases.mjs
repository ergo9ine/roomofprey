#!/usr/bin/env node
// rop3-minigame-effect-cases.mjs — enumerate every distinct GM_DrawEffect /
// GM_DrawEffectClip leaf (with the DM_ChangeHSB brightness in force) that the
// pack-3 minigame port emits, by driving all 16 slots through the native-
// transliterated engine with seeded random input. The list is the input of
// tools/rop-audit/rop3-minigame-cpu.py --effects, which runs the ORIGINAL
// GM_DrawEffect(Clip) @0x5bfd0/@0x5bd60 on a real 565 framebuffer per case.
//
//   node tools/rop-audit/rop3-minigame-effect-cases.mjs [out.json]
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createMiniGame, miniFrame, miniKeyPressed, miniKeyReleased, miniTouch } from '../../src/packs/rop3/domain/minigames/index.js';

const ROOT = resolve(import.meta.dirname, '..', '..');
const OUT = process.argv[2] ?? resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/effect-cases.json');
const KEYS = [-1, -2, -3, -4, -5, -16, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 42, 35];

function lcg(seed) { let x = seed >>> 0; return () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x / 4294967296; }; }

const seen = new Map();
const sprites = new Map(); // SP_drawSprite(s/SPR_MINI_06_1) calls of the Press/Release draw
for (let slot = 0; slot < 16; slot += 1) {
  for (let seed = 0; seed < 6; seed += 1) {
    const r = lcg(slot * 977 + seed * 131 + 7);
    const ctx = { rng: (lo, hi) => lo + Math.floor(r() * (hi - lo + 1)), nowMs: 1000, backImgIdx: seed % 2 ? 4 : -1 };
    if ([0, 13, 14, 15].includes(slot)) ctx.answer = [1, 4, 7, 2];
    if (slot === 1) ctx.answer = [0, 3, 1, 5];
    let s = createMiniGame(slot, ctx); let now = 1000;
    for (let f = 0; f < 260 && !s.done; f += 1) {
      const p = r();
      if (p < 0.35) s = miniKeyPressed(s, KEYS[Math.floor(r() * KEYS.length)], now);
      else if (p < 0.6) s = miniKeyReleased(s);
      else if (p < 0.65) s = miniTouch(s, -1);
      now += 50;
      const out = miniFrame(s, now, () => '');
      s = out.state;
      const hsb = new Map();
      for (const d of out.ops) {
        if (d.k === 'restorePal') hsb.delete(`${d.src}:${d.c}`);
        else if (d.k === 'hsb') hsb.set(`${d.src}:${d.c}`, [d.h, d.s, d.b]);
        else if (d.k === 'sprite') {
          const key = JSON.stringify(d);
          if (!sprites.has(key)) sprites.set(key, { ...d, slot });
        } else if (d.k === 'eff' || d.k === 'effClip') {
          const h = hsb.get(`${d.src}:${d.c}`) ?? null;
          const { x, y, ...shape } = d;
          const key = JSON.stringify({ ...shape, hsb: h });
          if (!seen.has(key)) seen.set(key, { ...d, hsb: h, slot });
        }
      }
    }
  }
}
// DrawPopUp text (HF_SetColor + HF_DrawTextOutlineH2 / HF_DrawTextAnchorH2) for
// every slot's intro / success / failure card.
const texts = new Map();
for (let slot = 0; slot < 16; slot += 1) {
  for (const popup of ['intro', 'success', 'failure']) {
    let n = 0; const ctx = { rng: (lo, hi) => lo + (n++ % (hi - lo + 1)), nowMs: 1000 };
    if ([0, 13, 14, 15].includes(slot)) ctx.answer = [1, 4, 7, 2];
    if (slot === 1) ctx.answer = [0, 3, 1, 5];
    const s = { ...createMiniGame(slot, ctx), popup };
    let color = null;
    for (const d of miniFrame(s, 1050, () => '').ops) {
      if (d.k === 'color') color = d.rgb;
      else if (d.k === 'text' || d.k === 'textOutline') {
        const key = JSON.stringify({ ...d, color });
        if (!texts.has(key)) texts.set(key, { ...d, color, slot, popup });
      }
    }
  }
}
const cases = [...seen.values()].sort((a, b) => (a.src < b.src ? -1 : a.src > b.src ? 1 : a.c - b.c));
writeFileSync(OUT, `${JSON.stringify({ generator: 'tools/rop-audit/rop3-minigame-effect-cases.mjs', cases, texts: [...texts.values()], sprites: [...sprites.values()] }, null, 0)}\n`);
console.log('effect cases', cases.length, 'text cases', texts.size, 'sprite cases', sprites.size, '->', OUT);
