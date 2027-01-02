// @ts-check
/**
 * Pack1 UM_Random (ARM32 0x5e474) / UM_Rand (0x5e4f8).
 *
 * The original guest ships this 31-word .data table at 0x77f14, with front
 * and rear pointers at indices 3 and 0. It adds two uint32 words, writes
 * back the sum, then returns sum >>> 1. There is no clock/OS seed call here.
 * This is the original initial state, NOT a seed chosen to fit an audit.
 *
 * Native onStartApp and MiniGame_LoadMiniGame do not reset this stream.
 * Camera shake and wall shake consume the SAME process-lifetime stream.
 * Use the singleton in the app; the factory models a new guest process for
 * isolated tests/hosts, not a new room, game, minigame, or save/load operation.
 */
export const PACK1_NATIVE_RANDOM_INITIAL = Object.freeze([
  0x9a319039, 0x32d9c024, 0x9b663182, 0x5da1f342, 0xde3b81e0,
  0xdf0a6fb5, 0xf103bc02, 0x48f340fb, 0x7449e56b, 0xbeb1dbb0,
  0xab5c5918, 0x946554fd, 0x8c2e680f, 0xeb3d799f, 0xb11ee0b7,
  0x2d436b86, 0xda672e2a, 0x1588ca88, 0xe369735d, 0x904f35f7,
  0xd7158fd6, 0x6fa6f051, 0x616e6b96, 0xac94efdc, 0x36413f93,
  0xc622c298, 0xf5a42ab8, 0x8a88d77b, 0xf5ad9d0e, 0x8999220b,
  0x27fb47b9,
]);

export function createPack1NativeRandom() {
  return createNativeRandomStream(PACK1_NATIVE_RANDOM_INITIAL, 3, 0, 0);
}

// Only the original initial state or an existing stream's private state can
// enter here. Audit forks may copy earned history, never install a chosen seed.
function createNativeRandomStream(/** @type {any} */ initialWords, /** @type {any} */ initialFront, /** @type {any} */ initialRear, /** @type {any} */ initialDraws) {
  const words = Uint32Array.from(initialWords);
  let front = initialFront, rear = initialRear, draws = initialDraws;
  const next = () => {
    const value = (words[front] + words[rear]) >>> 0;
    words[front] = value;
    front = (front + 1) % 31;
    rear = (rear + 1) % 31;
    draws += 1;
    return value >>> 1;
  };
  return Object.freeze({
    next,
    range(/** @type {any} */ lo, /** @type {any} */ hi) {
      // Pack1 callers currently use [-5,0] and [-5,5]. Fail closed outside
      // the native signed-int, positive-width modulo domain.
      const width = hi - lo + 1;
      if (!Number.isInteger(lo) || !Number.isInteger(hi)
        || lo < -0x80000000 || hi > 0x7fffffff || width < 1 || width > 0x7fffffff) {
        throw new RangeError('Pack1 native random requires an inclusive int32 range with positive signed width');
      }
      return lo + (next() % width);
    },
    snapshot() { return { words: Array.from(words), front, rear, draws }; },
    clone() { return createNativeRandomStream(words, front, rear, draws); },
  });
}

export const pack1NativeRandom = createPack1NativeRandom();
