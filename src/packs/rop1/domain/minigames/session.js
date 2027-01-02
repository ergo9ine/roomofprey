// @ts-check
/**
 * Browser-safe pure minigame rule layer: MiniGameSession / createMiniGame.
 *
 * Native contract (see .analysis/opencode/minigames-native-contract.md):
 * - IDs 0..6 only; popup 0 instructions -> confirm consumes one input and
 *   switches to -1 interaction (no game action on the same input);
 *   popup 2 success / 3 failure need explicit confirm to exit.
 * - Timer paused in instructions/results, running in interaction; expiry is
 *   a timeout outcome (host GameOver 0), never room event 11.
 * - Exit returns to the origin map and reruns entry conditions; never
 *   resumes the old VM tail. This module never touches GameSession state;
 *   it only emits a typed completion result the host/core translates.
 * - No public solve()/win() shortcut exists.
 */

export { MiniGameSession, createMiniGame } from './session/mini-game-session.js';
export { SESSION_VERSION, SUCCESS_FLAGS } from './session/shared.js';
