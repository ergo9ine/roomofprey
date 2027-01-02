// @ts-check
/**
 * Pack-1 blocking-choice owner, GO/credits terminal presentations,
 * ranking/exit overlays, and the menu-owned acquisition queue.
 *
 * This lane is the Option-A extraction of `src/app.js` L2505-L4487. It keeps
 * every original helper name so the host cutover can bind the seams on
 * `c.api` one-for-one. Cross-lane work (paint gating, chrome sync, native
 * notebook open state, title art/menu paint, audio owners, and the typed
 * completion resolvers) is always reached through `c.api.<fnName>(...)`.
 *
 * State lives in the Stage-4A buckets:
 * - `c.state.choice`   — blocking-choice owner/layer/receipts.
 * - `c.state.terminal` — GO/credits/ranking/exit owners and receipts.
 * - `c.state.acquire`  — menu acquisition queue/layer/mount generation.
 *
 * PatchPolicy ids gated here: ROP1-B20, B53, B118 (forwarded policy),
 * B134, B139, B145, B234, B239, B242, B259 and B289.
 */

export { choiceTapRow } from './choice-terminal/choice-input.js';
export { installRop1ChoiceTerminalLane } from './choice-terminal/installer.js';
