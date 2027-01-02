// @ts-check
/** Normal-tick wait handlers for the Pack 1 VM. */

/** @param {any} s */
function tickNormalDelay(s) {
  s.delayTicks -= 1;
  if (s.delayTicks <= 0) {
    s.delayTicks = 0;
    s.wait = null;
    s.pump();
  }
}

/** @param {any} s */
function tickNormalClearWait(s) {
  s.wait = null;
  s.pump();
}

/** @param {any} s */
function tickNormalYieldTo(s) {
  const action = s.yieldTo;
  s.yieldTo = null;
  s.wait = null;
  s.fireYieldAction(action);
}

export const TICK_NORMAL_HANDLERS = new Map([
  ['delay', tickNormalDelay],
  ['image', tickNormalClearWait],
  ['yield', tickNormalClearWait],
  ['effect', tickNormalClearWait],
  ['cursor', (/** @type {any} */ s) => s.progressCursor()],
  ['camera', (/** @type {any} */ s) => s.progressCamera()],
  ['mapEffect', (/** @type {any} */ s) => s.progressMapFx()],
  ['focus', (/** @type {any} */ s) => s.progressFocus()],
  ['fade', (/** @type {any} */ s) => s.progressFade()],
  ['fade44', (/** @type {any} */ s) => s.progressScreenAlpha()],
  ['shake', (/** @type {any} */ s) => s.progressShake()],
  ['title', (/** @type {any} */ s) => s.progressTitle()],
  ['yieldTo', tickNormalYieldTo],
  ['dialogue', (/** @type {any} */ s) => s.consumeNativeWaitAck()],
  ['popup', (/** @type {any} */ s) => s.consumeNativeWaitAck()],
  ['select', () => undefined],
  ['animation', () => undefined],
  ['minigame', () => undefined],
  ['gameover', () => undefined],
  ['credits', () => undefined],
]);
