// @ts-check
import { networkOptionRectsForPack, NETWORK_CANCEL_RECT, NETWORK_STATE0_SURFACE, NETWORK_RETURN_BGM, EXIT_INSTRUCTION, EXIT_RETURN_LABEL } from './shared.js';

/** Selection/view signature: changes exactly on menu navigation. */
export function selectionSignature(/** @type {any} */ state) {
  if (!state || state.kind !== 'network-menu') throw new TypeError('native-network-menu: state required');
  return JSON.stringify({ netState: state.netState, sel: state.sel });
}

/** Control id of the current selection for focus transfer on rebuild. */
export function selectedControlId(/** @type {any} */ state) {
  if (!state || state.kind !== 'network-menu') throw new TypeError('native-network-menu: state required');
  if (state.netState === 0) return 'network-ok';
  if (state.netState === 3 && state.owner.packId === 1) return 'cancel';
  return `network-opt-${state.sel}`;
}

/** Accessible control descriptors for the current state. */
export function describeControls(/** @type {any} */ state) {
  if (!state || state.kind !== 'network-menu') throw new TypeError('native-network-menu: state required');
  if (state.netState === 5) return Object.freeze([]);
  // S23-V01: NetMenu_Render 0x587e8 draws only bank strings on these pages (page 0: RTCM 13 '확인' at 0x58994; pages 1/2: RTCM 11/12 '예'/'아니오' at 0x58af4/0x58b44), so pack-1 controls are named with the drawn text only, never the port-only adapter sentences; packs 2-6 keep the longer descriptions.
  const pack1DrawnLabels = state.owner.packId === 1;
  const controls = [];
  if (state.netState === 0) {
    controls.push({
      id: 'network-ok',
      label: pack1DrawnLabels ? '확인' : '확인: 순위 접속 확인으로',
      rect: [...NETWORK_STATE0_SURFACE],
      role: 'button',
    });
  } else if (state.netState !== 3 || state.owner.packId !== 1) {
    const optionRects = networkOptionRectsForPack(state.netState, state.owner.packId, state.owner.inGame);
    controls.push({
      id: 'network-opt-0',
      label: pack1DrawnLabels ? '예' : (state.netState === 1 ? '예: 순위 접속 시도' : '예: 다시 접속 시도'),
      rect: [...optionRects[0]],
      role: 'button',
    });
    controls.push({
      id: 'network-opt-1',
      label: pack1DrawnLabels ? '아니오' : '아니오: 메인 선택으로',
      rect: [...optionRects[1]],
      role: 'button',
    });
  }
  if (state.netState !== 0 || state.owner.packId !== 1) {
    controls.push({ id: 'cancel', label: '취소', rect: [...NETWORK_CANCEL_RECT], role: 'button' });
  }
  return Object.freeze(controls);
}

// ---------------------------------------------------------------------------
// Explicit browser exit adapter (local instruction, truthful return)
// ---------------------------------------------------------------------------

/** Frozen exit panel model: instruction + return control, nothing else. */
export function describeExitPanel() {
  return Object.freeze({
    kind: 'exit-adapter',
    instruction: EXIT_INSTRUCTION,
    returnLabel: EXIT_RETURN_LABEL,
    closesTab: false,
    deletesSaves: false,
    usesNetwork: false,
  });
}

/** Exit adapter result for root integration (truthful local return). */
export function exitReturnIntent() {
  return Object.freeze({
    type: 'return-main',
    selection: 4,
    restoreBgm: NETWORK_RETURN_BGM,
    reason: 'exit-adapter-return',
    closesTab: false,
  });
}
