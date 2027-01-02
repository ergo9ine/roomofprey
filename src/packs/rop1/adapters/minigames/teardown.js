// @ts-check
/**
 * Minigame teardown choke point.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { restoreMini } from '../../presentation/minigames/present.js';

/**
 * @param {any} c
 * @returns {void}
 */
export function destroyMinigame(c) {
  c.state.minigame.miniLoaderOwner = null;
  const panelMinigame = c.state.dom.panelMinigame;
  const mini = c.state.minigame.mg;
  if (!mini) {
    if (panelMinigame) panelMinigame.hidden = true;
    return;
  }
  // Restore the primary surface before tearing down the view, so exit,
  // title, new-game, and session swaps all land back on the room canvas.
  if (mini.presentation) {
    restoreMini(
      {
        frameWrap: c.state.dom.frameWrap,
        gameCanvas: c.state.dom.canvas,
        panels: c.state.dom.panels,
        miniPanel: panelMinigame,
      },
      mini.presentation,
    );
    mini.presentation = null;
  }
  try {
    mini.view.destroy();
  } catch {
    /* expected: cleanup must never break the frame loop */
  }
  c.state.minigame.mg = null;
  if (panelMinigame) panelMinigame.hidden = true;
}
