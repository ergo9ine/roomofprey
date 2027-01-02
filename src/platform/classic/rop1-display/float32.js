// @ts-check
/** Shared float32 rounding scratch (leaf). */

export const f = Math.fround;

export const floatBits = new Float32Array(1);

export const floatWords = new Uint32Array(floatBits.buffer);
