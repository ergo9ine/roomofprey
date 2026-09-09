/** RoP2 alpha-DOMAIN guard — the two native scales, one enforced rule.
 *  Authority: .analysis/rop2/spec-port/_alpha-scales.md (settled by
 *  disassembly, three independent proofs each):
 *  - `DM_FillRectAlphaRGB @0x33d14` family (Fill/DrawRectAlphaRGB,
 *    Fill/DrawRoundRectRGB, the MenuFrame sel-rect/popup/edge helpers that
 *    forward to them) takes a PERCENT 0..100 — proven by the inlined
 *    `mov ip,#0xff / mul / ldr =0x51EB851F / smull / lsr #5` divide at
 *    0x33d64..0x33de0. 0 draws nothing, 100 is opaque, and there is NO
 *    CLAMP: a 0..255 byte fed into a percent slot wraps non-monotonically
 *    (0xff -> 138, 0x80 -> 70), i.e. the colour is SCRAMBLED, not merely
 *    dimmed. `DM_change255Alpha @0x34b04` is the game's own converter.
 *  - `GM_DrawEffect @0x4bee8` family takes a 0..255 BYTE (opaque fast path
 *    `cmpeq r3,#0xff` at 0x4bd40; blender quantises `alpha>>3` at
 *    GM_DrawImageBlendingClip565 @0x4ff78). Trap: in that same argument list
 *    the SCALES are percents — only the alpha is a byte.
 *
 * THE RULE this guard enforces at every RoP2 painter call site:
 *  - percent-domain values live in fields named `*Pct` and must be integers
 *    0..100; byte-domain values live in fields named `*255` and must be
 *    integers 0..255. The painters call `rop2AlphaFraction(op)` which picks
 *    the divisor FROM THE FIELD NAME — never from a hand-written literal —
 *    so `/0xff` next to an `*Pct` value (the bug class behind the scrambled
 *    title/select/gameover/credits/minigame alphas) cannot regress.
 */

/** The two domains. max = the inclusive upper bound; divisor converts to a
 *  canvas 0..1 fraction. */
export const ROP2_ALPHA_DOMAINS = Object.freeze({
  pct: Object.freeze({ suffix: 'Pct', max: 100, divisor: 100 }), // DM_FillRectAlphaRGB @0x33d14
  byte: Object.freeze({ suffix: '255', max: 255, divisor: 255 }), // GM_DrawEffect @0x4bee8
});

/** Percent 0..100 -> canvas fraction. A byte (e.g. 0xff) in a percent slot
 *  THROWS — natively it would wrap non-monotonically (0xff -> 138/255). */
export function rop2AlphaPct(value, site = 'alphaPct') {
  if (!Number.isInteger(value) || value < 0 || value > ROP2_ALPHA_DOMAINS.pct.max) {
    throw new RangeError(`rop2 alpha guard: ${site} = ${value} is not an integer PERCENT 0..100 — DM_FillRectAlphaRGB @0x33d14 takes percent (x255/100, no clamp: 0xff -> 138, 0x80 -> 70 — scrambled, not dimmed)`);
  }
  return value / ROP2_ALPHA_DOMAINS.pct.divisor;
}

/** Byte 0..255 -> canvas fraction (effect/blending family slot). */
export function rop2AlphaByte(value, site = 'alpha255') {
  if (!Number.isInteger(value) || value < 0 || value > ROP2_ALPHA_DOMAINS.byte.max) {
    throw new RangeError(`rop2 alpha guard: ${site} = ${value} is not an integer BYTE 0..255 — the GM_DrawEffect @0x4bee8 alpha is a byte (opaque fast path cmpeq #0xff)`);
  }
  return value / ROP2_ALPHA_DOMAINS.byte.divisor;
}

/** Domain from the FIELD NAME: scans the op's keys for exactly one alpha
 *  field — `*Pct` (percent) or `*255` (byte) — validates its value in that
 *  domain and returns the canvas fraction. Zero, two, or mixed matches are
 *  contract violations and throw. */
export function rop2AlphaFraction(op, site = 'draw op') {
  if (!op || typeof op !== 'object') throw new RangeError(`rop2 alpha guard: ${site} must be an object carrying one alpha field`);
  const hits = Object.entries(op).filter(([k, v]) => v !== undefined && v !== null
    && (k.endsWith('Pct') || k.endsWith('255')));
  if (hits.length === 0) {
    throw new RangeError(`rop2 alpha guard: ${site} carries no alpha field — percent-domain alphas must be named *Pct (0..100), byte-domain *255 (0..255)`);
  }
  if (hits.length > 1) {
    throw new RangeError(`rop2 alpha guard: ${site} carries ${hits.length} alpha fields (${hits.map(([k]) => k).join(', ')}) — exactly one, named by its domain`);
  }
  const [key, value] = hits[0];
  return key.endsWith('Pct') ? rop2AlphaPct(value, `${site}.${key}`) : rop2AlphaByte(value, `${site}.${key}`);
}
