// @ts-check
/**
 * Pack-1 menu focus helpers and native-layer focus modality.
 */

import {
  FOCUS_MODALITY_GAME,
  FOCUS_MODALITY_POINTER,
  FOCUS_MODALITY_TAB,
} from '../state.js';
import {
  elementOf,
  docOf,
} from './shared.js';

/* ------------------------------------------------------------------ *
 * Menu navigation and focus helpers
 * ------------------------------------------------------------------ */

/**
 * Menu-leave contract: credits/gameover waits or clean idle may leave; any
 * in-flight event or other wait refuses.
 * @param {any} snap
 * @returns {boolean}
 */
export function canLeaveToMenu(snap) {
  if (!snap || snap.error) return false;
  const live = (Array.isArray(snap.queue) ? snap.queue : []).filter(/** @type {(entry: any) => any} */ ((entry) => entry.pc < entry.length));
  const eventWaits = ['delay', 'animation', 'image', 'yield', 'yieldTo', 'camera', 'cursor',
    'effect', 'fade', 'fade44', 'shake', 'title', 'dialogue', 'popup', 'select'];
  if (live.length > 0 || eventWaits.includes(snap.wait)) return false;
  return snap.wait === null || snap.wait === 'gameover' || snap.wait === 'credits';
}

/**
 * Focus the first button inside a panel (keyboard shortcut target).
 * Reference panels without buttons fall back to the focusable section itself.
 * @param {any} panel
 * @returns {boolean}
 */
export function focusPanelButton(panel) {
  if (!panel) return false;
  if (typeof panel.querySelector === 'function') {
    const button = panel.querySelector('button');
    if (button && typeof button.focus === 'function') {
      button.focus();
      return true;
    }
  }
  try {
    panel.tabIndex = -1;
    if (typeof panel.focus === 'function') panel.focus();
    else return false;
    if (typeof panel.scrollIntoView === 'function') panel.scrollIntoView();
    return true;
  } catch {
    return false;
  }
}

/**
 * Focus the 전달 button for an owned item: the armed/selected slot's own
 * transfer button when present, else the first transfer button.
 * @param {any} panel
 * @param {number} selectedSlot
 * @returns {boolean}
 */
export function focusTransferButton(panel, selectedSlot) {
  if (!panel || typeof panel.querySelector !== 'function') return focusPanelButton(panel);
  /**
   * @param {any} slot
   * @returns {any}
   */
  const bySlot = (slot) => {
    try {
      return panel.querySelector(`button[data-action="transfer"][data-slot="${slot}"]`);
    } catch {
      return null;
    }
  };
  let button = Number.isInteger(selectedSlot) && selectedSlot >= 0 ? bySlot(selectedSlot) : null;
  if (!button) {
    try {
      button = panel.querySelector('button[data-action="transfer"]');
    } catch {
      button = null;
    }
  }
  if (button && typeof button.focus === 'function') {
    try {
      button.focus({ preventScroll: true });
    } catch {
      button.focus();
    }
    return true;
  }
  return focusPanelButton(panel);
}

/** Return keyboard focus to the game canvas after world/transfer actions. */
export function focusCanvas(c = null) {
  try {
    const canvas = elementOf(c, 'canvas', 'game');
    if (canvas && typeof canvas.focus === 'function') canvas.focus({ preventScroll: true });
  } catch {
    /* expected: host focus is best-effort; never break the game loop */
  }
}

/**
 * Minimap open focus: land on the close control without letting the browser
 * scroll the canvas out of view, then bring the canvas back into view.
 */
export function focusMinimapClose(c = null) {
  let ok = false;
  try {
    const panel = elementOf(c, 'panelMinimap', 'panel-minimap');
    const button = panel?.querySelector?.('button');
    if (button && typeof button.focus === 'function') {
      try {
        button.focus({ preventScroll: true });
      } catch {
        button.focus();
      }
      ok = true;
    }
  } catch {
    ok = false;
  }
  try {
    const canvas = elementOf(c, 'canvas', 'game');
    if (canvas && typeof canvas.scrollIntoView === 'function') {
      canvas.scrollIntoView({ block: 'start', inline: 'nearest' });
    }
  } catch {
    /* expected: scroll is best-effort; focus ownership above is what matters */
  }
  return ok;
}

/* ------------------------------------------------------------------ *
 * Native-layer focus modality (browser-ring gate)
 * ------------------------------------------------------------------ */

/**
 * Keydown -> modality transition: Tab arms the ring, any mapped native game
 * key (via the input lane's keyActionFor) moves to game modality, everything
 * else leaves the flag unchanged.
 * @param {any} event
 * @param {any} [c]
 * @returns {string | null}
 */
export function resolveKeyFocusModality(event, c = null) {
  if (!event || typeof event !== 'object') return null;
  if (event.key === 'Tab') return FOCUS_MODALITY_TAB;
  try {
    const action = typeof c?.api?.keyActionFor === 'function' ? c.api.keyActionFor(event) : null;
    if (action) return FOCUS_MODALITY_GAME;
  } catch {
    return null;
  }
  return null;
}

/** Native-layer ring visibility for a modality value: Tab only.
 * @param {any} modality
 */
export function shouldShowNativeFocusRing(modality) {
  return modality === FOCUS_MODALITY_TAB;
}

/** Apply a modality value to the root element; invalid values are ignored.
 * @param {any} root
 * @param {any} modality
 */
export function applyFocusModality(root, modality) {
  if (modality !== FOCUS_MODALITY_TAB
    && modality !== FOCUS_MODALITY_GAME
    && modality !== FOCUS_MODALITY_POINTER) return null;
  if (!root || typeof root !== 'object') return null;
  try {
    if (!root.dataset) root.dataset = {};
    root.dataset.focusModality = modality;
  } catch {
    return null;
  }
  return modality;
}

/**
 * Install the shared modality listener on the owner document: capture
 * Tab (arm) vs mapped game keys (suppress) on keydown and every pointerdown
 * (suppress). Best-effort; returns a detach handle or null.
 * @param {any} [doc]
 * @param {any} [c]
 * @returns {{ detach: () => void } | null}
 */
export function installFocusModality(doc = null, c = null) {
  const owner = doc ?? docOf(c);
  if (!owner || typeof owner.addEventListener !== 'function') return null;
  const root = owner.documentElement;
  if (!root || typeof root !== 'object') return null;
  /**
   * @param {any} event
   * @returns {any}
   */
  const onKeyDown = (event) => {
    const next = resolveKeyFocusModality(event, c);
    if (next) applyFocusModality(root, next);
  };
  const onPointerDown = () => {
    applyFocusModality(root, FOCUS_MODALITY_POINTER);
  };
  try {
    applyFocusModality(root, FOCUS_MODALITY_POINTER);
    owner.addEventListener('keydown', onKeyDown, true);
    owner.addEventListener('pointerdown', onPointerDown, true);
  } catch {
    return null;
  }
  const handle = {
    detach() {
      try {
        if (typeof owner.removeEventListener === 'function') {
          owner.removeEventListener('keydown', onKeyDown, true);
          owner.removeEventListener('pointerdown', onPointerDown, true);
        }
      } catch {
        /* expected: modality teardown is best-effort */
      }
    },
  };
  c?.addCleanup?.(() => handle.detach());
  return handle;
}
