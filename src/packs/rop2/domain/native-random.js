// @ts-check
/**
 * Pack-2 UM_Random (ARM32 0x75e6c) / UM_Rand (0x75ef0).
 *
 * The original guest ships this 31-word .data table at 0x8d4e4, with front
 * *0x8d560 at index 3 (0x8d4f0) and rear *0x8d564 at index 0 (0x8d4e4). Each
 * draw adds the two uint32 words, writes the sum back to the front cell
 * (0x75e9c add / 0x75ea0 str), advances both pointers with wrap at end
 * *0x8bc78 = 0x8d560 back to base *0x8bc7c = 0x8d4e4, and returns sum >>> 1
 * (0x75ea8 lsr). UM_Rand(lo,hi) is lo + raw%(hi-lo+1) via __aeabi_uidivmod
 * (0x75f00 rsb / 0x75f04 add / 0x75f08 bl / 0x75f0c add) — inclusive both
 * bounds, negative lo handled by the signed add. There is no clock/OS seed
 * call (no Srand/Seed symbol; only UM_Rand calls UM_Random): the stream is
 * fixed from process start. This is the original initial state, NOT a seed
 * chosen to fit an audit.
 *
 * Native onStartApp and MiniGame_LoadMiniGame do not reset this stream.
 * Switch-50 answers, camera shake (+ its skip burn), mosaic and the
 * Timing/Balance minigame draws consume the SAME stream in call order.
 * The factory models a pristine guest process for isolated sessions; the
 * host may inject its own `(lo,hi)` function per session as before.
 */
export const PACK2_NATIVE_RANDOM_INITIAL = Object.freeze([
  0x9a319039, 0x32d9c024, 0x9b663182, 0x5da1f342, 0xde3b81e0,
  0xdf0a6fb5, 0xf103bc02, 0x48f340fb, 0x7449e56b, 0xbeb1dbb0,
  0xab5c5918, 0x946554fd, 0x8c2e680f, 0xeb3d799f, 0xb11ee0b7,
  0x2d436b86, 0xda672e2a, 0x1588ca88, 0xe369735d, 0x904f35f7,
  0xd7158fd6, 0x6fa6f051, 0x616e6b96, 0xac94efdc, 0x36413f93,
  0xc622c298, 0xf5a42ab8, 0x8a88d77b, 0xf5ad9d0e, 0x8999220b,
  0x27fb47b9,
]);

/**
 * @typedef {((lo: number, hi: number) => number) & { next: () => number }} Pack2NativeRandom
 */

/** A pristine UM_Rand function: `rand(lo,hi)` plus the raw-word `.next()`
 *  seam (UM_Random 0x75e6c) that native-vector tests pin.
 * @returns {Pack2NativeRandom} pristine-stream rand with a raw `.next()` seam
 */
export function createPack2NativeRandom() {
  const words = Uint32Array.from(PACK2_NATIVE_RANDOM_INITIAL);
  let front = 3;
  let rear = 0;
  // The native wrap compares byte pointers against the end cell; both
  // pointers advance together from a 3-word skew, so mod-31 indices are
  // exactly equivalent (the wrap arm's missing rear check can never fire).
  const next = () => {
    const value = (words[front] + words[rear]) >>> 0;
    words[front] = value;
    front = (front + 1) % 31;
    rear = (rear + 1) % 31;
    return value >>> 1;
  };
  /** @type {Pack2NativeRandom} */
  const rand = (lo, hi) => {
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || hi < lo) {
      throw new RangeError(`rop2 rng: invalid inclusive range ${lo}..${hi}`);
    }
    return lo + (next() % (hi - lo + 1));
  };
  rand.next = next;
  return rand;
}
