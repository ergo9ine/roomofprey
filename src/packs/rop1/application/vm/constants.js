// @ts-check
/** Pack 1 VM constants and approved overlay tables. */
import { getPack1ScriptOverlayConstants } from '../../../../platform/contracts/patch-overlays.js';

/** Pack 1 script-overlay constants via the platform provider contract
 * (real arrays once Pack 1 registers its provider; frozen empty
 * fallbacks before registration). Internal reads below look these up
 * dynamically per call via `getPack1ScriptOverlayConstants()`. */
export const APPROVED_CORRECTED_INSTRUCTION_SITES = getPack1ScriptOverlayConstants().APPROVED_CORRECTED_INSTRUCTION_SITES;
export const APPROVED_SIDE_EFFECTS = getPack1ScriptOverlayConstants().APPROVED_SIDE_EFFECTS;
export const APPROVED_CHOICE_LABEL_CORRECTIONS = getPack1ScriptOverlayConstants().APPROVED_CHOICE_LABEL_CORRECTIONS;

/** NEW GAME starts on map 105 (LoadFrame_Process 0x4d868). */
export const NEW_GAME_MAP_ID = 105;

/** Map-entry condition chunk and trigger (onMsgMapEvent 0x397c4). */
export const ENTRY_CONDITION_CHUNK = 0;
export const TRIGGER_ENTRY = 255;
export const TRIGGER_INSPECT = 1;

/** Timer-expiry event chunk/bit (GameFrame_drawTimer 0x3d620). */
export const TIMER_EVENT_CHUNK = 11;

/**
 * Native player-cursor deadzones (Cursor_InitCursorValue 0x30da8..dd0):
 * viewport-relative bounds around the displayed map area. While the cursor
 * stays inside, only it moves; past a deadzone edge the camera follows by
 * the same applied delta (ordinary move option 0), clamped to maxscroll.
 */
export const PLAYER_DEADZONE_X = 40;
export const PLAYER_DEADZONE_Y = 20;

/** Native cursor world bounds per axis: 4 .. mapSize - 10. */
export const PLAYER_CURSOR_MIN = 4;
export const PLAYER_CURSOR_MAX_MARGIN = 10;

export const TIMER_EVENT_BIT = 110;

/** Title counter initial value (op28, _mapTitleFrame = 23). */
export const TITLE_INITIAL = 23;

/** Effect sprite anchor: direction 1, base position. */
export const EFFECT_BASE_X = 120;
export const EFFECT_BASE_Y = 200;
export const EFFECT_DIRECTION = 1;

/** State snapshot version for serialize()/deserialize(). */
export const VM_VERSION = 1;

/** Room-checkpoint version for exportCheckpoint()/importCheckpoint(). */
export const CHECKPOINT_VERSION = 1;

/**
 * Minigame success event bits by ID (MINIGAME_SUC_SWITCH table at 0x6e6a4,
 * native bytes [104, 105, 106, 107, 108, 109, 109]).
 */
export const MINIGAME_SUCCESS_FLAGS = Object.freeze([104, 105, 106, 107, 108, 109, 109]);

/** Minigame origin maps by ID (reloaded after the handoff). */
export const MINIGAME_ORIGIN_MAPS = Object.freeze([17, 19, 20, 22, 22, 25, 25]);

/** Valid minigame completion outcomes. */
export const MINIGAME_OUTCOMES = Object.freeze(['success', 'failure', 'return', 'timeout']);

/** GameOver kinds with distinct progression outcomes (0x3ded0/0x3e41c). */
export const GAMEOVER_RETRY_MAP = 16;

export const PACK1_SKIP_YIELD_WAITS = new Set(['animation', 'image', 'yield', 'yieldTo', 'title']);
export const PATCH_STATE_CHANNELS = Object.freeze(['state']);
export const PATCH_STATE_PATHS = Object.freeze(['state']);
export const PATCH_VISUAL_CHANNELS = Object.freeze(['visual']);
export const PATCH_VISUAL_PATHS = Object.freeze(['visual.framebuffer', 'visual.draws']);
