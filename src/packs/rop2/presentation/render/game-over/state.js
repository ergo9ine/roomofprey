// @ts-check
/** game-over state — split module (see facade for the full native-source header). */
import { ROP2_GAMEOVER_TIMING, ROP2_GAMEOVER_MODAL, ROP2_GAMEOVER_REWIND, s8, require } from './shared.js';

/**
 * @typedef {object} GameOverState
 * @property {number} endingId
 * @property {number} active
 * @property {number} state
 * @property {number} counter
 * @property {number} spriteCell
 * @property {number} frame
 * @property {number | null} modalFrame
 * @property {number | null} saveStep
 * @property {boolean} saveFailed
 * @property {boolean} keyAccepted
 * @property {boolean} freed
 *
 * @typedef {object} GameOverTexts
 * @property {string} saving
 * @property {string} saved
 * @property {string} [failed]
 *
 * @typedef {object} GameOverRenderOptions
 * @property {GameOverTexts | null} [texts]
 * @property {Record<string, any> | null} [endingTitle]
 * @property {any} [policy]
 *
 * @typedef {object} GameOverPlanAtOptions
 * @property {number} [gameTickMs]
 * @property {number} [tickPhase]
 * @property {number | null} [keyElapsedMs]
 * @property {GameOverTexts | null} [texts]
 * @property {Record<string, any> | null} [endingTitle]
 * @property {any} [policy]
 *
 * @typedef {object} GameOverPlan
 * @property {string} kind
 * @property {string} phase
 * @property {number} endingId
 * @property {number} state
 * @property {number} counter
 * @property {number} frame
 * @property {number} spriteCell
 * @property {number | null} modalFrame
 * @property {number | null} saveStep
 * @property {boolean} saveFailed
 * @property {Array<Record<string, any>>} draws
 * @property {Record<string, any> | null} endingTitle
 *
 * @typedef {object} GameOverDestination
 * @property {string} kind
 * @property {number} [mapToLoad]
 * @property {number} [loadWhat]
 * @property {any} [wipe]
 * @property {boolean} [rewind]
 * @property {string} cite
 */


/** loadGameOver (0x43c98) + chageStateGameOver(0) (0x42a70). `endingId` is
 *  (s8)arg % 100 as the VM already decodes (0x3edd0 mov #0x64).
 * @param {number} endingId
 * @returns {GameOverState}
 */
export function createRoP2GameOverState(endingId) {
  require(Number.isInteger(endingId) && endingId >= 0 && endingId <= 255, `bad ending id ${endingId}`);
  return {
    endingId,
    active: 0, // em+0x45b (0xFF = inactive; 0x43cc0 strb 0)
    state: 0, // em+0x45c
    counter: 0, // em+0x45d
    spriteCell: 0, // _cSprGameOver[0x40]
    frame: 0, // frames drawn since load
    modalFrame: null, // frames of the QuikSave modal once opened
    saveStep: null, // _saveStep 3/2/1 while the modal is open
    saveFailed: false, // Approved ROP2-B02: the SaveEndSwitch write returned false
    keyAccepted: false, // QuikSave_KeyPressed → state 4 latch
    freed: false, // freeGameOver ran — a dead screen never re-steps
  };
}


/** Native s0 sprite-cell chain: SP_drawSprite clamps an out-of-range cell to
 *  0 and RETURNS it (0x72024-0x72058), the caller stores the return back, then
 *  ++ only on ticks where (MainFrame flags & 1) === 0 (0x43bc8/0x43bd4).
 * @param {number} tickPhase
 * @returns {number[]}
 */
function logoCellSequence(tickPhase) {
  const cells = [];
  let cell = 0;
  for (let k = 0; k <= ROP2_GAMEOVER_TIMING.stateLimits[0]; k += 1) {
    const drawn = s8(cell) > ROP2_GAMEOVER_TIMING.logoMaxFrame ? 0 : cell; // SP_drawSprite clamp
    cells.push(drawn);
    cell = drawn;
    if (((tickPhase + k) & ROP2_GAMEOVER_TIMING.spriteAdvanceGate) === 0) cell = (cell + 1) & 0xff;
  }
  return cells;
}


/** Deterministic state at an absolute frame index (0 = first drawn frame
 *  after load). `tickPhase` = the MainFrame tick parity at load (0 advances
 *  s0 on even frames). `keyFrame` = absolute frame in which an accepted key
 *  fired (a modal frame >= 1), or null. Pure recompute, no hidden state.
 * @param {number} endingId
 * @param {number} frame
 * @param {{tickPhase?: number, keyFrame?: number | null}} [opts]
 * @returns {GameOverState}
 */
export function rop2GameOverStateAt(endingId, frame, { tickPhase = 0, keyFrame = null } = {}) {
  require(Number.isInteger(frame) && frame >= 0, `bad frame ${frame}`);
  require(Number.isInteger(tickPhase), `bad tickPhase ${tickPhase}`);
  const t = ROP2_GAMEOVER_TIMING;
  const cells = logoCellSequence(tickPhase);
  if (frame < t.stateFrames[0]) {
    return { ...createRoP2GameOverState(endingId), frame, counter: frame, spriteCell: cells[frame] };
  }
  if (frame < t.stateFrames[0] + t.stateFrames[1]) {
    return { ...createRoP2GameOverState(endingId), state: 1, frame, counter: frame - t.stateFrames[0], spriteCell: 0 };
  }
  if (frame < t.preModalFrames) {
    return { ...createRoP2GameOverState(endingId), state: 2, frame, counter: frame - t.stateFrames[0] - t.stateFrames[1], spriteCell: 0 };
  }
  const modalFrame = frame - t.preModalFrames;
  const keyAt = Number.isInteger(keyFrame) ? keyFrame : null;
  if (keyAt !== null && frame > keyAt) {
    return { ...createRoP2GameOverState(endingId), state: 4, frame, counter: 0, spriteCell: 0, modalFrame, saveStep: 1, keyAccepted: true };
  }
  let saveStep = 3;
  if (modalFrame >= 2) {
    saveStep = 1; // SysMenu_ProcessSave 0x46560/0x46594 step 2 -> 1 (persists ending bank)
  } else if (modalFrame === 1) {
    saveStep = 2; // SysMenu_ProcessSave 0x4652c/0x465ac step 3 -> 2 on first QuikSave render
  }
  return {
    ...createRoP2GameOverState(endingId),
    state: 3, frame, counter: modalFrame, spriteCell: 0,
    modalFrame,
    saveStep,
  };
}


/** One rendered frame of the machine (the host calls once per due game frame,
 *  like stepRoP2Title). `frameFlags` = MainFrame_Get()->flags (bit 0 gates the
 *  s0 cell advance). Returns {state, events}. Events the host acts on:
 *  'modal-open' | 'ending-bank-persist' | 'dismissed' | 'teardown'.
 * @param {GameOverState} prev
 * @param {number} [frameFlags]
 * @returns {{state: GameOverState, events: string[]}}
 */
export function advanceRoP2GameOver(prev, frameFlags = 0) {
  if (prev.freed) return { state: prev, events: [] };
  const state = { ...prev };
  const events = /** @type {string[]} */ ([]);
  const limit = ROP2_GAMEOVER_TIMING.stateLimits[state.state];
  const next = (state.counter + 1) & 0xff; // 0x43a88
  if (state.state === 0) {
    // SP_drawSprite clamps an out-of-range cell to 0 and returns it
    // (0x72024-0x72058), the caller stores the return back.
    const drawn = state.spriteCell > ROP2_GAMEOVER_TIMING.logoMaxFrame ? 0 : state.spriteCell;
    state.spriteCell = drawn; // 0x43bb8 str ret
    if ((frameFlags & ROP2_GAMEOVER_TIMING.spriteAdvanceGate) === 0) state.spriteCell = (drawn + 1) & 0xff; // 0x43bc8/0x43bd4
  } else if (state.state === 1 || state.state === 2) {
    state.spriteCell = 0; // action1 has a single cell: returned(0)+1, always redrawn as 0 (0x43c30)
  }
  state.frame += 1;
  if (state.state === 3) {
    // 0x43a4c limit 0: counter keeps ticking but the transition branch does
    // NOTHING — state 3 waits for the QuikSave key (0x43ab8 routes only s<=2).
    state.counter = next; // 0x43a94
    if (Number.isInteger(state.modalFrame)) {
      state.modalFrame = /** @type {number} */ (state.modalFrame) + 1;
      if (state.modalFrame === 1 && state.saveStep === 3) {
        state.saveStep = 2; // SysMenu_ProcessSave 0x4652c/0x465ac: 3 -> 2 on first QuikSave render
      } else if (/** @type {number} */ (state.modalFrame) >= ROP2_GAMEOVER_MODAL.persistsEndingBankAtModalFrame && state.saveStep !== 1) {
        state.saveStep = 1; // SysMenu_ProcessSave 0x46560/0x46594: 2 -> 1 + write on following render
        events.push('ending-bank-persist');
      }
    }
    return { state, events };
  }
  if (limit < 0 || limit >= next) {
    state.counter = next; // stay (0x43a9c bge 0x43c4c)
    return { state, events };
  }
  // transition frame (the limit+1'th draw already happened via the plan)
  if (state.state <= 1) {
    state.state += 1;
    state.counter = 0;
    state.spriteCell = 0; // chageStateGameOver zeroes cell (0x42a94)
  } else if (state.state === 2) {
    state.state = 3; // 0x43c3c chageStateGameOver(3)
    state.counter = 0;
    state.spriteCell = 0;
    state.modalFrame = 0; // QuikSave_OnMsgOpen(1) 0x43c48: saveStep 3, 'saving' paints this frame (ProcessSave 3→2 ran at the top of QuikSave_Render)
    state.saveStep = 3;
    events.push('modal-open');
  } else if (state.state === 4) {
    state.freed = true; // GameFrame_freeGameOver 0x43710
    state.active = 0xff;
    events.push('teardown');
    return { state, events };
  }
  return { state, events };
}


/** Key/touch delivery. Natively INERT while the modal is open but not yet at
 *  saveStep 1 (QuikSave_KeyPressed 0x45aa4) and inert for every non-modal
 *  gameover frame (EventMgr_KeyPressed 0x3d2cc). Returns {state, accepted}.
 * @param {GameOverState} prev
 * @returns {{state: GameOverState, accepted: boolean}}
 */
export function rop2GameOverKeyPress(prev) {
  if (prev.freed) return { state: prev, accepted: false };
  if (prev.state === 3 && prev.saveStep === 1) {
    return { state: { ...prev, state: 4, counter: 0, spriteCell: 0, keyAccepted: true }, accepted: true }; // 0x45aec strb #4,[em+0x45c]
  }
  return { state: prev, accepted: false };
}


/** Where the terminal hands control back (GameFrame_freeGameOver 0x43710).
 * @param {number} endingId
 * @returns {GameOverDestination}
 */
export function rop2GameOverDestination(endingId) {
  require(Number.isInteger(endingId) && endingId >= 0 && endingId <= 29, `bad ending id ${endingId}`);
  if (endingId >= ROP2_GAMEOVER_REWIND.ids[0] && endingId <= ROP2_GAMEOVER_REWIND.ids[6]) {
    return Object.freeze({
      kind: 'rewind',
      mapToLoad: ROP2_GAMEOVER_REWIND.mapToLoad,
      loadWhat: ROP2_GAMEOVER_REWIND.loadWhat,
      wipe: ROP2_GAMEOVER_REWIND.wipe,
      cite: 'GameFrame_freeGameOver 0x43758-0x43788 + initTimeGameOver 0x435ec',
    });
  }
  return Object.freeze({ kind: 'script-resume', rewind: false, cite: 'freeGameOver 0x4378c else-branch: release art, script resumes (tickMovie 0x3dfd0 unblocks when active==0xFF)' });
}
