// @ts-check
/**
 * Minigame timer-paint consumption and typed exit delivery.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { rop1PaintOwner } from './shared.js';
import { miniTimerPaintIsCurrent } from './timer-paint.js';
import { retainMiniTimerSurface, rop1RetainMiniSurface } from './surface.js';
import { destroyMinigame } from './teardown.js';
import { consumeEntryEffects } from './after-core.js';

/**
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
export function consumeMiniTimerPaint(c, owner) {
  const receipt = owner?.pending;
  if (!owner?.mounted || owner?.presented === false || !miniTimerPaintIsCurrent(c, owner, receipt)) {
    if (owner?.mounted && owner?.presented !== false) owner.pending = null;
    return false;
  }
  try {
    if (!retainMiniTimerSurface(c, owner, receipt)) return false;
  } catch (error) {
    owner.failed = true;
    owner.pending = null;
    c.state.minigame.mg?.controller?.setActive?.(false);
    c.api?.pauseWithBoundary?.(error, owner.token);
    return true; // no ACK/teardown after a failed surface handoff
  }
  owner.consumed = true; // guard reentrant callbacks during teardown
  owner.pending = null;
  c.api?.stopTimer?.();
  onMiniExit(c, { id: owner.id, outcome: 'timeout' }, owner);
  return true;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
export function handleMiniTimerPaint(c, owner, receipt) {
  if (!miniTimerPaintIsCurrent(c, owner, receipt)) return false;
  owner.pending = receipt;
  return (owner.mounted && owner.presented !== false) ? consumeMiniTimerPaint(c, owner) : false;
}

/**
 * A host poll may consume an existing paint receipt, never invent one.
 * @param {any} c
 * @returns {boolean}
 */
export function checkMiniRoomExpiry(c) {
  const owner = c.state.minigame.mg?.timerPaintOwner;
  return owner ? consumeMiniTimerPaint(c, owner) : false;
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
export function miniExitDeliveryIsCurrent(c, owner) {
  const store = c.state.session;
  const mini = c.state.minigame.mg;
  return !!owner && !!mini && !!store.session && owner === mini.timerPaintOwner
    && owner.mounted && owner.sessionRef === store.session && owner.token === store.request
    && c.gate?.isCurrent?.(owner.token) === true
    && owner.miniSession === mini.session && owner.id === mini.id && !owner.failed
    && store.session.wait === 'minigame' && store.session.pendingRequest?.type === 'minigame'
    && store.session.pendingRequest.id === owner.id;
}

/**
 * @param {any} c
 * @param {any} delivery
 * @returns {boolean}
 */
export function retainMiniExitSurface(c, delivery) {
  const mini = c.state.minigame.mg;
  const owner = delivery?.owner ?? mini?.timerPaintOwner;
  if (!miniExitDeliveryIsCurrent(c, owner) || owner.consumed) return false;
  const source = mini.view.currentCanvas?.();
  const receipt = delivery?.receipt;
  const nativeExitOwner = ([0, 2, 3, 4, 5, 6].includes(mini.id) && mini.controller?.nativeKeyRender === true)
    || (mini.id === 1 && mini.controller?.nativeDryerInput === true);
  if (receipt != null && (receipt.kind !== 'native-key-render-exit' || !nativeExitOwner
    || receipt.controller !== mini.controller
    || receipt.session !== mini.session || receipt.canvas !== source)) {
    throw new Error('미니게임 종료 화면의 입력·렌더 소유권이 일치하지 않습니다.');
  }
  return rop1RetainMiniSurface(
    c,
    source,
    '미니게임 종료 화면의 크기가 240×400이 아닙니다.',
    '미니게임 종료 화면을 읽지 못했습니다.',
  );
}

/**
 * @param {any} c
 * @param {any} mini
 * @param {any} result
 * @param {number} token
 * @param {any} timerPaintOwner
 * @returns {any}
 */
function rop1MiniExitState(c, mini, result, token, timerPaintOwner) {
  const pendingId = mini.id;
  const retainedTimerSurface = timerPaintOwner !== null && timerPaintOwner === mini.timerPaintOwner
    && timerPaintOwner.consumed && result?.outcome === 'timeout';
  if (!result || typeof result !== 'object' || result.id !== pendingId) {
    c.api?.pauseWithBoundary?.(new Error(`미니게임 결과 ${String(result?.id)}번이 대기 ${pendingId}번과 다릅니다.`), token);
    return null;
  }
  if (!['success', 'failure', 'return', 'timeout'].includes(result.outcome)) {
    c.api?.pauseWithBoundary?.(new Error(`미니게임 결과 ${String(result.outcome)}가 범위를 벗어났습니다.`), token);
    return null;
  }
  return { retainedTimerSurface, retainedExitSurface: false };
}

/**
 * @param {any} c
 * @param {any} session
 * @param {any} delivery
 * @param {number} token
 * @param {any} state
 * @returns {boolean}
 */
function rop1RetainMiniExitBeforeResolve(c, session, delivery, token, state) {
  if (session.gamePack.id !== 1) return true;
  try {
    state.retainedExitSurface = retainMiniExitSurface(c, delivery);
    if (!state.retainedExitSurface) return false;
    c.api?.pauseTimer?.();
    return true;
  } catch (error) {
    const mini = c.state.minigame.mg;
    if (mini) mini.timerPaintOwner.failed = true;
    mini?.controller?.setActive?.(false);
    c.api?.pauseTimer?.();
    c.api?.pauseWithBoundary?.(error, token);
    return false;
  }
}

/**
 * @param {any} c
 * @param {any} session
 * @param {any} result
 * @param {number} token
 * @param {any} state
 * @returns {void}
 */
function rop1DeliverMiniExit(c, session, result, token, state) {
  destroyMinigame(c);
  if (result.outcome === 'timeout' && !state.retainedTimerSurface) c.api?.stopTimer?.();
  try {
    session.resolveMinigame({ id: result.id, outcome: result.outcome });
  } catch (error) {
    c.api?.pauseWithBoundary?.(error, token);
    return;
  }
  // Pack1 reserves loader7 here. Its room Process/Render is next frame,
  // not a second paint owned by the retiring minigame ACK.
  consumeEntryEffects(c, token);
  c.state.chrome.lastPanelSig = null;
  c.api?.syncChrome?.();
  // GameOver_OnMsgOpen reserves loader9; its call chain does not render the
  // terminal frame. Keep the completed mini until that owner really paints.
  if (!state.retainedTimerSurface && !state.retainedExitSurface && !rop1PaintOwner(c)?.busy?.()) c.api?.renderGame?.(token);
  // No success toast: native MiniGame_Render draws only cache, picture,
  // sprites, popup and timer (0x55000..0x55038); the origin-room reload
  // restarts the room track through the normal markRoomTransition path.
}

/**
 * Typed minigame exit through the atomic core handoff: the actual pack
 * result (id + outcome, never a fabricated flag) goes to
 * `resolveMinigame`, which validates, sets only the native success bit,
 * and reloads the origin room via entry. Timeout raises GameOver kind 0
 * inside the core; the host then resolves it through the game-over
 * panel. No host flag writes, no transplants, no fake success.
 * @param {any} c
 * @param {any} result
 * @param {any} [timerPaintOwner]
 * @param {any} [delivery]
 * @returns {void}
 */
export function onMiniExit(c, result, timerPaintOwner = null, delivery = null) {
  const mini = c.state.minigame.mg;
  const session = c.state.session.session;
  if (!mini || !session) return;
  if (delivery !== null && !miniExitDeliveryIsCurrent(c, delivery.owner)) return;
  const token = c.state.session.request;
  const state = rop1MiniExitState(c, mini, result, token, timerPaintOwner);
  if (!state) return;
  if (result.outcome !== 'timeout' && !rop1RetainMiniExitBeforeResolve(c, session, delivery, token, state)) return;
  rop1DeliverMiniExit(c, session, result, token, state);
}
