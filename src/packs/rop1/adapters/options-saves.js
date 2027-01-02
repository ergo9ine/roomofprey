// @ts-check
/**
 * Pack-1 (`검은방`) host options, save/checkpoint, playtime and gas-timer lane.
 *
 * Wave 4 Stage 4B-1 lifts the option/save/quit-save/load/timer owners out of
 * `src/app.js` (slices L4488-4506, L4555-4583, L4590-4875, L5844-6350,
 * L10801-11311, L14347-14524, L17280-17560 and L18000-18240) into a single
 * installer lane. Every mutable host field keeps its original name under
 * `c.state` (`options`, `quicksave`, `timers`, `session`, `title`, ...);
 * cross-lane work is reached through `c.api.<fn>(...)` and never through a
 * module-level singleton.
 *
 * PatchPolicy is gated at this extraction boundary: `'patched'` reproduces the
 * shipped app.js behaviour exactly, while `strict-original` follows the APK
 * arms recorded by the `ROP1-Bxx` catalog (`nativeBehavior`) and emits no
 * `patchFired` telemetry.
 *
 * Approved ROP1-B* comments are preserved verbatim at their extraction sites.
 *
 * Implementation split into `./options-saves/` submodules; this facade is
 * the canonical public entrypoint and re-exports every original name.
 */
export {
  quickSaveOwnsInput,
  quickSavePhase,
  stampQuickSavePaint,
} from './options-saves/shared.js';
export {
  applyOptionsLive,
  commitOptionsTransaction,
  handleGameoverResolveClock,
  isNewCycleGameoverResolve,
  isOptionsAudioHeld,
  liveVmEndingBytes,
  previewMenuSound,
  runOptionIntents,
  sanitizeOptionValues,
  setBgmEnabled,
  setGameFps,
  stopBgmPlayback,
  unionEndingBytes,
  volumeLevelFromPercent,
} from './options-saves/options-live.js';
export {
  processNativeQuitSaveRender,
  quitMenuSave,
} from './options-saves/quit-save.js';
export {
  ackQuickSave,
  failQuickSave,
  pendingQuickSaveIsCurrent,
  processQuickSaveOpen,
  processQuickSaveRender,
  quickSaveIsCurrent,
  requestQuickSave,
  requestQuickSavePaint,
} from './options-saves/quick-save.js';
export {
  currentProfile,
  currentProfileSafe,
  mapTitleText,
  roomFloorForMap,
} from './options-saves/profile-text.js';
export {
  shouldResumeTimer,
  timerRemainingMs,
} from './options-saves/timers.js';
export {
  isAcquisitionConfirmEvent,
  tickTimer,
  timerStatusText,
} from './options-saves/tick-timers.js';
export { loadFromSlot } from './options-saves/load-game.js';
export {
  afterResume,
  backToTitle,
  enterGame,
} from './options-saves/enter-game.js';
export {
  beginRoomTimerPaint,
  commitQuickSavePaint,
  retireNotebookDispatchOwner,
  retireQuickSaveOnCursorEvent,
  roomCompletionHold,
} from './options-saves/render-seams.js';
export { installRop1OptionsSavesLane } from './options-saves/installer.js';
