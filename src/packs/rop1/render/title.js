// @ts-check
/** Exact title draw table (TitleFrame_Render 0x5de7c, ARM mode).
 *
 * - Background is i/RTBP (standalone close-up, loaded by
 *   LoadFrame_loadtitleBack 0x4d4bc), drawn anchor 0x12 at (120, 255).
 * - Corner is s/RPA (standalone image, _imgEvtEff 0x76bc8 from the
 *   titleinit s/RPA literal), drawn anchor 0x21 at (239, 1).
 * - Sprite origin (123, 190), group image 5 (99x7 bar) anchor 0x11 at
 *   (120, 350). The frame counter cycles 0..40.
 * - alpha 30: frame 4 draws images 3+4, frame 10 image 3, frame 13
 *   image 4 (all anchor 0x10); sprite sequence 2 always.
 * - alpha 130: frame 7 draws images 3+4 (anchor 0x10); sequence 1 always.
 * - normal alpha: sequence 0 always; all sprite draws use direction 1.
 * - version text "1.0.0" at y 250; prompt text at y 300 (native adds 50
 *   to 250). The blink test runs on the frame after increment, so the
 *   rendered frames 11/24/37 ((frame+1)%13==12) hide the prompt.
 *
 * Image indices address the s/RMT group in manifest order (7 children).
 */

export const TITLE_FRAME_COUNT = 41;
export const TITLE_VERSION_Y = 250;
export const TITLE_PROMPT_Y = 300;
export const TITLE_VERSION = '1.0.0';
export const TITLE_PROMPT = '계속 하시려면 화면을 터치해주세요!';
export const TITLE_BLINK_PERIOD = 13;
/** Blink test runs post-increment: (frame+1)%13==12 hides the prompt. */
export const TITLE_BLINK_OFF_REMAINDER = 12;
export const TITLE_CADENCE_MS = 50;

export const titleLayout = Object.freeze({
  background: Object.freeze({ record: 'i/RTBP', x: 120, y: 255, anchor: 0x12 }),
  spriteOrigin: Object.freeze({ x: 123, y: 190 }),
  bar: Object.freeze({ index: 5, x: 120, y: 350, anchor: 0x11 }),
  corner: Object.freeze({ record: 's/RPA', x: 239, y: 1, anchor: 0x21 }),
});

/**
 * @param {any} frame
 * @returns {any[]}
 */
function frameDirects(frame) {
  if (frame === 4) {
    return [
      { index: 3, x: 123, y: 191, anchor: 0x10, alpha: 30 / 255 },
      { index: 4, x: 123, y: 138, anchor: 0x10, alpha: 30 / 255 },
    ];
  }
  if (frame === 10) return [{ index: 3, x: 123, y: 156, anchor: 0x10, alpha: 30 / 255 }];
  if (frame === 13) return [{ index: 4, x: 123, y: 300, anchor: 0x10, alpha: 30 / 255 }];
  if (frame === 7) {
    return [
      { index: 3, x: 123, y: 255, anchor: 0x10, alpha: 130 / 255 },
      { index: 4, x: 123, y: 202, anchor: 0x10, alpha: 130 / 255 },
    ];
  }
  return [];
}

/** Ordered draw operations for one title frame (counter 0..40).
 *
 * `blinkTick` is the pack-1 free-running prompt tick (0-based, one step per
 * painted title frame, never wrapped at 41). When it is null the prompt
 * follows the sprite frame exactly as packs 2-6 and the APK do.
 * @param {any} frame
 * @param {any} [blinkTick]
 * @returns {any[]}
 */
export function titleDrawList(frame, blinkTick = null) {
  if (!Number.isInteger(frame) || frame < 0 || frame >= TITLE_FRAME_COUNT) {
    throw new RangeError(`title: frame must be 0..${TITLE_FRAME_COUNT - 1}`);
  }
  if (blinkTick !== null && (!Number.isInteger(blinkTick) || blinkTick < 0)) {
    throw new RangeError('title: blinkTick must be a non-negative integer or null');
  }
  /** @type {any[]} */
  const ops = [];
  for (const direct of frameDirects(frame)) {
    if (direct.alpha === 30 / 255) ops.push({ op: 'image', ...direct });
  }
  ops.push({ op: 'sprite', seq: 2, alpha: 30 / 255 });
  for (const direct of frameDirects(frame)) {
    if (direct.alpha !== 30 / 255) ops.push({ op: 'image', ...direct });
  }
  ops.push({ op: 'sprite', seq: 1, alpha: 130 / 255 });
  ops.push({ op: 'sprite', seq: 0, alpha: 1 });
  ops.push({ op: 'text', id: 'version', text: TITLE_VERSION, x: 120, y: TITLE_VERSION_Y, color: '#999999' });
  // Approved ROP1-B242 (S07-01): the APK blinks on the 41-frame sprite counter, so 41 % 13 != 0 makes one interval 15 ticks; pack 1 hides the prompt on the non-wrapping tick 12 + 13k instead.
  if (((blinkTick === null ? frame : blinkTick) + 1) % TITLE_BLINK_PERIOD !== TITLE_BLINK_OFF_REMAINDER) {
    ops.push({ op: 'text', id: 'prompt', text: TITLE_PROMPT, x: 120, y: TITLE_PROMPT_Y, color: '#ac0012' });
  }
  ops.push({ op: 'image', ...titleLayout.bar, alpha: 1 });
  ops.push({ op: 'corner', ...titleLayout.corner, alpha: 1 });
  return ops;
}
