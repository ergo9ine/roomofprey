/** RoP3 alpha-DOMAIN guard — the same two native scales as RoP2, re-proved
 *  in RoP3's binary (`guest3.arm32`, disassembled 2026-09-14; RoP2 authority:
 *  .analysis/rop2/spec-port/_alpha-scales.md — the verdict CARRIES OVER, both
 *  domains exist here with identical constants and the same scrambling trap).
 *
 *  - `DM_FillRectAlphaRGB @0x39260` family takes a PERCENT 0..100 — proven by
 *    the inlined `mov ip,#0xff / mul ip,r7,ip / ldr r3,=0x51EB851F (@0x394c0)
 *    / smull / lsr #5 / and #0xff` divide at 0x392b0..0x39350: alpha*255/100.
 *    0 draws nothing (`cmp r7,#0; bne` @0x39274), 100 is opaque, and there is
 *    NO CLAMP: a 0..255 byte fed into a percent slot wraps non-monotonically
 *    (0xff -> 138, 0x80 -> 70), i.e. the colour is SCRAMBLED, not merely
 *    dimmed. `DM_change255Alpha @0x3a074` is the game's own percent->byte
 *    converter (same `mul #0xff / smull /0x51EB851F(@0x3a094) / lsr #5`
 *    shape), e.g. Map_setFgiRgbType @0x7415c.
 *  - `DM_DrawEffect @0x3da44` (thin relayer, bl GM_DrawEffectClip @0x5bd60 —
 *    the GM_DrawEffect family) takes a 0..255 BYTE alpha — proven by the
 *    byte-sized load `ldrb r2,[sp,#0x70]` with the transparent skip `beq`
 *    @0x5bdc0 and the opaque fast path `cmpeq r2,#0xff` @0x5bde0.
 *    Trap (verified here too): in the SAME argument list the SCALES are
 *    percents — `cmp sb,#0x64 / cmpeq fp,#0x64` @0x5bdcc-0x5bdd0 — only the
 *    alpha is a byte. The sprite paths land in this domain: the
 *    SP_drawSpriteEff scaled alpha slot defaults 0xff at @0x8ae06.
 *
 * THE RULE enforced at every RoP3 painter call site (mirrors
 * src/render/rop2/alpha-domains.js, the pack-neutral committed pattern):
 *  - percent-domain values live in fields named `*Pct` and must be integers
 *    0..100; byte-domain values live in fields named `*255` and must be
 *    integers 0..255. Painters call `rop3AlphaFraction(op)` which picks the
 *    divisor FROM THE FIELD NAME — never from a hand-written literal — so a
 *    `/0xff` next to an `*Pct` value cannot regress.
 */

/** The two domains. max = the inclusive upper bound; divisor converts to a
 *  canvas 0..1 fraction. */
export const ROP3_ALPHA_DOMAINS = Object.freeze({
  pct: Object.freeze({ suffix: 'Pct', max: 100, divisor: 100 }),   // DM_FillRectAlphaRGB @0x39260
  byte: Object.freeze({ suffix: '255', max: 255, divisor: 255 }),  // GM_DrawEffectClip @0x5bd60
});

/** Percent 0..100 -> canvas fraction. A byte (e.g. 0xff) in a percent slot
 *  THROWS — natively it would wrap non-monotonically (0xff -> 138/255). */
export function rop3AlphaPct(value, site = 'alphaPct') {
  if (!Number.isInteger(value) || value < 0 || value > ROP3_ALPHA_DOMAINS.pct.max) {
    throw new RangeError(`rop3 alpha guard: ${site} = ${value} is not an integer PERCENT 0..100 — DM_FillRectAlphaRGB @0x39260 takes percent (x255/100, no clamp: 0xff -> 138, 0x80 -> 70 — scrambled, not dimmed)`);
  }
  return value / ROP3_ALPHA_DOMAINS.pct.divisor;
}

/** Byte 0..255 -> canvas fraction (GM_DrawEffect family slot). */
export function rop3AlphaByte(value, site = 'alpha255') {
  if (!Number.isInteger(value) || value < 0 || value > ROP3_ALPHA_DOMAINS.byte.max) {
    throw new RangeError(`rop3 alpha guard: ${site} = ${value} is not an integer BYTE 0..255 — the GM_DrawEffectClip @0x5bd60 alpha is a byte (opaque fast path cmpeq #0xff @0x5bde0)`);
  }
  return value / ROP3_ALPHA_DOMAINS.byte.divisor;
}

/** Domain from the FIELD NAME: scans the op's keys for exactly one alpha
 *  field — `*Pct` (percent) or `*255` (byte) — validates its value in that
 *  domain and returns the canvas fraction. Zero, two, or mixed matches are
 *  contract violations and throw. */
export function rop3AlphaFraction(op, site = 'draw op') {
  if (!op || typeof op !== 'object') throw new RangeError(`rop3 alpha guard: ${site} must be an object carrying one alpha field`);
  const hits = Object.entries(op).filter(([k, v]) => v !== undefined && v !== null
    && (k.endsWith('Pct') || k.endsWith('255')));
  if (hits.length === 0) {
    throw new RangeError(`rop3 alpha guard: ${site} carries no alpha field — percent-domain alphas must be named *Pct (0..100), byte-domain *255 (0..255)`);
  }
  if (hits.length > 1) {
    throw new RangeError(`rop3 alpha guard: ${site} carries ${hits.length} alpha fields (${hits.map(([k]) => k).join(', ')}) — exactly one, named by its domain`);
  }
  const [key, value] = hits[0];
  return key.endsWith('Pct') ? rop3AlphaPct(value, `${site}.${key}`) : rop3AlphaByte(value, `${site}.${key}`);
}
