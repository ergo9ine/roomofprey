// @ts-check
/**
 * Pack-2 host inspect console — Inspect harness buttons (dialogue/verbs/minigame) bound through the session signal where available.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { openRoP2Notebook } from './notebook.js';
import { mountRop2RouteConsole } from './route-controls.js';
import { routeStep } from './route-publish.js';

/**
 * INSPECT-only harness controls: mounted once a run has started (new game via
 * #rop2-start OR the native title, or a continue landing).
 * @param {any} c
 * @returns {void}
 */
export function mountRoP2InspectHarness(c) {
  if (c.canvas.dataset.rop2RouteConsole === 'mounted') return; // idempotent
  mountRop2InspectDialogueButton(c);
  mountRop2InspectVerbButtons(c);
  mountRop2RouteConsole(c.rop2, {
    routeStep: (fn, label) => routeStep(c, fn, label),
    canvas: c.canvas,
    persist: () => c.persistRoP2Profile(),
    status: (message) => c.rop2Status(message),
  });
}

/**
 * @param {any} c
 * @returns {void}
 */
export function mountRop2InspectDialogueButton(c) {
  const dialogue = c.mkButton('rop2-dialogue', 'dialogue', '대화');
  if (!dialogue || typeof dialogue.addEventListener !== 'function') return;
  const signal = c.sessionSignal ?? new AbortController().signal;
  dialogue.addEventListener('click', () => {
    // The inspect control must reproduce a FRESH opening drain: startNewGame
    // re-seeds the run switch banks (native initSwitch), so the re-entered
    // first scene is the intro arm again.
    try {
      if (c.rop2.session.wait !== null || c.rop2.session.busy) c.rop2.runToIdle();
      c.rop2.session.startNewGame();
    } catch (/** @type {any} */ error) {
      c.canvas.dataset.rop2DialogueError = String(error?.message ?? error);
      return;
    }
    c.rop2.drainOpening({ holdDialogue: true, alreadyEntered: true }).then(/** @param {any} held */ (held) => {
      c.canvas.dataset.rop2DialogueState = held.held ? 'held' : 'idle';
      c.canvas.dataset.rop2DialogueSprites = String(held.room.spritesDrawn);
      c.canvas.dataset.rop2DialogueText = held.dialogue ? held.dialogue.rawText : '';
      c.canvas.dataset.rop2DialogueGlyphs = String(held.rendered.drawn);
      c.canvas.dataset.rop2DialoguePages = String(held.rendered.pageCount ?? 1);
      c.canvas.dataset.rop2DialogueHasMore = held.rendered.hasMore ? '1' : '0';
      c.canvas.dataset.rop2Band = JSON.stringify(held.room?.hudBand ?? null);
    }).catch(/** @param {any} err */ (err) => { c.canvas.dataset.rop2DialogueError = String(err?.message || err); });
  }, { signal });
}

/**
 * @param {any} c
 * @returns {void}
 */
export function mountRop2InspectVerbButtons(c) {
  const signal = c.sessionSignal ?? new AbortController().signal;
  const investigate = c.mkButton('rop2-investigate', 'inspect', '조사');
  if (investigate && typeof investigate.addEventListener === 'function') investigate.addEventListener('click', async () => {
    const r = await c.rop2.investigate(3);
    c.canvas.dataset.rop2Investigate = r.dispatched && r.idle ? 'idle' : `wait:${r.idle ? 'idle' : 'busy'}`;
    c.canvas.dataset.rop2InvestigateEffects = r.effects.join(',');
  }, { signal });
  const minigame = c.mkButton('rop2-minigame', 'minigame', '미니게임(op20)');
  if (minigame && typeof minigame.addEventListener === 'function') minigame.addEventListener('click', () => mountRop2InspectMinigame(c), { signal });
  const notebook = c.mkButton('rop2-notebook', 'notebook', '노트');
  if (notebook && typeof notebook.addEventListener === 'function') notebook.addEventListener('click', () => {
    // The harness note control opens the NATIVE menu; queued behind taps so
    // input never races.
    c.state.menu.tapQueue.push(async () => {
      if (c.state.menu.active.isOpen()) c.state.menu.active.close();
      await c.openRoP2NativeMenu();
    });
    void c.drainRoP2MenuTapQueue();
  }, { signal });
  const notebookDom = c.mkButton('rop2-notebook-dom', 'notebook-dom', '노트(DOM 미러)');
  if (notebookDom && typeof notebookDom.addEventListener === 'function') notebookDom.addEventListener('click', () => {
    openRoP2Notebook(c.rop2, c.canvas, { inspect: c.INSPECT });
  }, { signal });
}

/**
 * Harness TRIGGER ONLY: drive scene 92 to its real op20 handoff. The mounted
 * minigame surface owns everything from wait='minigame' on; the verdict is
 * played by the caller's inputs, never auto-succeeded.
 * @param {any} c
 * @returns {void}
 */
export function mountRop2InspectMinigame(c) {
  // Re-fire safe: a focused button's Enter would otherwise re-enter a scene
  // while the handoff wait still owns the session.
  if (c.rop2.session.wait === 'minigame' || c.state.mini.active) return;
  try {
    const launch = c.rop2.driveToMinigame(92);
    if (!launch) { c.canvas.dataset.rop2MiniOutcome = 'no-op20'; return; }
    void c.mountRop2Minigame();
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2MiniError = String(error?.message ?? error);
  }
}
