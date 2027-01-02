// @ts-check
/**
 * Pack 1 canonical game VM: GameSession runs actual map bytecode over
 * recovered map data for all 71 maps by directly composing the pure,
 * pack-neutral EventMgr core (`src/platform/event-vm/vm-core.js`) with
 * Pack 1's declarative script/bytecode overlay layer
 * (`src/platform/contracts/patch-overlays.js` + `patch-policy.js`).
 *
 * Contracts implemented (see .analysis/opencode/full-vm-conditions.md and
 * full-vm-dispatch.md; map-0 specifics in room0-native-contract.md):
 * - Map entry evaluates condition chunk 0 with trigger type 255; OK/inspect
 *   dispatches trigger 1 with the object's event id; map edges dispatch
 *   trigger 255 with the edge-mapped event id; opcode 20 redispatches
 *   trigger 255 with its signed operand.
 * - Condition streams queue EVERY function reference and keep evaluating
 *   subsequent conditions until false/EOF; side effects and queued
 *   functions survive a false. Branch tables stop at the first alternative
 *   that enqueued >= 1 function (enqueue-based win).
 * - Caller rule: handler return 1 continues in the same pump, 0 yields.
 * - Opcode 25 is deferred: it stores a pending map id and yields; the map
 *   loads only after the queue drains (plus the status-recheck lifecycle).
 * - Opcode 20 replaces the event; opcodes 18/19 raise typed gameover/minigame
 *   handoffs on the next tick and never auto-succeed. Choices (50/51) block
 *   on an explicit validated selection that sets the corresponding quest bit.
 * - Title (28) needs 24 render acknowledgements (counter 23 -> -1); ticks
 *   wait while the counter is >= 0. Condition 15 suppresses the title.
 * - PatchPolicy (`patchMode: 'patched' | 'strict-original'`, `policy`,
 *   `onPatchFired`) governs every Pack 1 approved script/behavioral overlay.
 *
 * Browser-safe: no DOM/Audio/Buffer/process/fs.
 */

import '../domain/patches/index.js';

export { GameHaltError, normalizeCharacterData } from './vm/shared.js';
export { APPROVED_CORRECTED_INSTRUCTION_SITES, APPROVED_SIDE_EFFECTS, APPROVED_CHOICE_LABEL_CORRECTIONS, NEW_GAME_MAP_ID, ENTRY_CONDITION_CHUNK, TRIGGER_ENTRY, TRIGGER_INSPECT, TIMER_EVENT_CHUNK, PLAYER_DEADZONE_X, PLAYER_DEADZONE_Y, PLAYER_CURSOR_MIN, PLAYER_CURSOR_MAX_MARGIN, TIMER_EVENT_BIT, TITLE_INITIAL, EFFECT_BASE_X, EFFECT_BASE_Y, EFFECT_DIRECTION, VM_VERSION, CHECKPOINT_VERSION, MINIGAME_SUCCESS_FLAGS, MINIGAME_ORIGIN_MAPS, MINIGAME_OUTCOMES, GAMEOVER_RETRY_MAP } from './vm/constants.js';
export { applyCursorDelta, playerMoveStep, isWorldPointOnMap, isWorldPointInDisplayedMap } from './vm/cursor.js';
export { GameSession } from './vm/game-session.js';
