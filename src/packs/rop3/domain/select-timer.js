// @ts-check
/* The countdown seconds drawSTimer derives (@0x48db8-0x48e84): remaining =
 *  limit - elapsed (64-bit ms), 0 unless limit > elapsed, then
 *  (remaining % 3600000 % 60000) / 1000 truncated — FLOOR seconds, so the
 *  select expires once less than one second remains (s16 seconds <= 0).
 *  ORIGINAL-BUG P3-S18-05: the original tests the DISPLAYED floor seconds,
 *  so it confirms with up to 999 real ms still on the clock. */
/**
 * @param {any} limitMs
 * @param {any} elapsedMs
 */
export function rop3STimerSeconds(limitMs, elapsedMs) {
  if (!(limitMs > elapsedMs)) return 0;
  const rem = limitMs - elapsedMs;
  return Math.trunc(((rem % 3600000) % 60000) / 1000);
}
