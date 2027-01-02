// @ts-check
/** Pure opening state/step engine (real map 105 + 106 path, exact camera).
 *
 * Starts at map 105 condition chunk 0, evaluates the actual condition AST
 * and runs the actual function instructions decoded by src/game/script.js.
 * Read-only over the input records; never mutates them and never touches
 * src/game/script.js, the renderer, or the APK.
 *
 * Verified native contracts (see .analysis/opencode/review-notes.md):
 * - NewGame starts map 105 (0x69), never map 0; fresh `_cntClear` is 0.
 * - Condition 1 [bgmId, enabled] sets BGM and always succeeds; enabled 0
 *   is a stop, never silently dropped.
 * - Condition 7 [n] succeeds iff clearCount >= n.
 * - DoInterpreteEvent queues EVERY function reference, then keeps applying
 *   subsequent conditions until false/EOF; side effects and already-queued
 *   functions survive a false. A branch succeeds when it enqueued >= 1 and
 *   later branches are then skipped; evaluation continues past a funcref.
 *   The bounded engine runs a single enqueued function and halts
 *   explicitly on multi-function queues (never silently drops nodes).
 * - Caller rule EventMgr_doInterpreteScrit 0x39064..6c: handler return 1
 *   CONTINUES to the next token, 0 BLOCKS. Opcodes 15/21 return (mode == 1):
 *   mode 1 starts the background/looping effect and CONTINUES immediately,
 *   mode 0 BLOCKS until the sprite animation completes.
 * - Effect animation (drawEffSprite 0x36718, tickEffSprite 0x366d4): the
 *   draw path skips ONLY mode -1, so mode 1 renders AND advances during ALL
 *   waits and loops (out-of-range frame resets to 0). didRender is the
 *   ACKNOWLEDGEMENT AFTER the host paints snapshot.frame: it records one
 *   paint (counter += 1, frame = counter % N) and NEVER pumps the script.
 *   A mode 0 sprite is painted N times (frames 0..N-1); a SUBSEQUENT GAME
 *   TICK with counter >= frameCount releases the sprite (null) and resumes.
 * - Effect sprites use s/RCES{id} definitions (+ s/RMES{id} images),
 *   direction 1, base 120,200; frames advance ONCE PER RENDER (didRender),
 *   never by wall time or game tick.
 * - Text controls stay raw in the view state for the renderer; text waits
 *   for user advance, and advancing runs native initTextBox semantics:
 *   text/face/speaker are cleared BEFORE the script resumes, so no stale
 *   textbox survives into a delay/image/scene/fade/popup wait.
 * - Speaker 255 suppresses the name; else index id % 100, id <= 99 left,
 *   > 99 right. Opcode 35 is textbox mode 0 with a face (setTextBoxWithFace
 *   moves r1,#0 then setTextBox).
 * - Camera (Map_MoveGapXY, handlers @ 0x3805c/70, non-skip mode only):
 *   operands are signed i16LE WORLD-CENTER targets, never scroll values.
 *   Target scroll = clamp(worldCenter - floor(displayed/2), 0, maxscroll)
 *   per axis; viewport (0,52,240,296), displayed = min(map, viewport),
 *   origin centers the smaller map, maxscroll = max(0, map - viewport).
 *   Map entry initializes scroll to the map-center target. Op 1 DIRECT
 *   blocks: first tick applies the whole clamped delta and clears effOn,
 *   the following tick resumes. Op 2 SMOOTH blocks: each tick moves each
 *   axis by sign(delta)*min(|delta|,5) (fixed 5px, no easing); only a tick
 *   that STARTS already at the goal clears effOn (and centers the cursor,
 *   unmodelled here); the following tick resumes.
 * - 47 fade: stored alpha is the INVERSE of visible overlay opacity
 *   (visible = 255 - stored). Even kinds (0 black / 2 white) run TO the
 *   scene, odd kinds (1 / 3) run scene TO black/white. Accelerated step
 *   per setScreenFade/tickAlpha; the clamp tick holds, the next clears.
 *   A zero initial step (|duration| >= 64) completes on the next tick.
 *   Duration 0 is explicitly rejected (never hangs).
 * - 55 sets one event bit (1-bit LSB-first) iff value == 1, immediate.
 * - 56 writes a 2-bit MSB-first keyword iff old value <= 1 and always
 *   returns _isSkip: a written value of 2 opens the keyword acquisition
 *   popup (type 2, id, -1) with stop-skip + sound(0,0) and waits for
 *   explicit dismiss; every other outcome blocks exactly one game tick.
 *   Old value > 1 is left unchanged (still one tick, no popup).
 * - Unsupported commands halt with map/chunk/offset/opcode diagnostics and
 *   are never auto-completed.
 *
 * Browser-safe: no Buffer/process/fs. Hex decoding is manual.
 *
 *  Implementation is split under `./opening/`; this facade re-exports
 *  the original public names unchanged.
 */
export { CAMERA_SMOOTH_STEP, DEFAULT_IMAGE_DIMENSIONS, EFFECT_BASE_X, EFFECT_BASE_Y, EFFECT_DIRECTION, MAX_AUTO_STEPS, OPENING_CONDITION_CHUNK, OPENING_MAP_ID, VIEWPORT, computeViewport, createOpeningHaltError, hexToBytes, targetScroll } from './opening/shared.js';
export { OpeningSession } from './opening/session.js';
