// @ts-check
/* Pack-3 EVENT close-up (op52/op53) — pure, imports nothing, Pack-3 only.
 *
 *  EventMgr_loadCloseImage @0x4a4ac (op52 @0x4a744, op53 @0x4a5e0) formats the
 *  record name "%s%02d" @0x9fb68 over "ic/IMG_CU_" @0x9fe98 and loads
 *  Gbm_CreateGbmData(_cCloseUpFrame, "ic/MGR_CU") @0x9fea8; DM_makeOffScreenBuffer
 *  @0x4a504 snapshots the Map_drawMap(0) @0x4a50c and DM_BoxBlurLCD(lcd, 1)
 *  @0x4a520 blurs it (n < 2 raised to 2 @0x3c2d8).
 *
 *  EventMgr_drawCloseUp @0x4684c runs in EventMgr_Render @0x4bfe4 for ev[8] in
 *  {52,53} (@0x4c100-@0x4c10c), never under skip (@0x4c034-@0x4c03c), and only
 *  when an image is loaded (@0x46864-@0x4686c). It re-blits the blurred snapshot
 *  over the whole LCD (MC_grpCopyFrameBuffer @0x468c8) every frame, then tail
 *  calls GameFrame_drawCloseUpImage @0x50b64 (the notebook's own transcription).
 *
 *  Geometry @0x4684c: x = (lcdW-w)>>1 (rsb @0x468b4, asr @0x468cc);
 *  y = CY-((h+0x4b)>>>1) (add @0x46888, sub..lsr @0x468a4);
 *  CY = s16(lcdH)>>1 (DM_Initialize @0x3f644/@0x3f65c); both truncated to s16
 *  (@0x468d0-@0x468dc). With the staged 113x113 art at 240x400 that is (63,106).
 */

export const ROP3_CLOSEUP_PREFIX = 'ic/IMG_CU_';   // @0x9fe98, formatted "%s%02d" @0x9fb68
export const ROP3_CLOSEUP_FRAME = 'ic/MGR_CU';     // @0x9fea8 -> _cCloseUpFrame @0xbcbd8
export const ROP3_CLOSEUP_BLUR_ARG = 1;            // DM_BoxBlurLCD(lcd, 1) @0x4a514 (raised to 2 @0x3c2d8)

/** The staged record name for a close-up image id (u8). */
export function rop3CloseUpRecordName(/** @type {any} */ id) {
  return `${ROP3_CLOSEUP_PREFIX}${String(id & 0xff).padStart(2, '0')}`;
}

/* EventMgr_drawCloseUp's (x, y) @0x4684c, both truncated to s16. */
export function rop3CloseUpOrigin(/** @type {any} */ lcdW, /** @type {any} */ lcdH, /** @type {any} */ imgW, /** @type {any} */ imgH) {
  const x = ((lcdW | 0) - (imgW & 0xffff)) >> 1;
  const y = ((((lcdH | 0) << 16) >> 16) >> 1) - (((imgH & 0xffff) + 0x4b) >>> 1);
  return { x: (x << 16) >> 16, y: (y << 16) >> 16 };
}

/* GameFrame_drawCloseUpImage(x, y) @0x50b64 as main-menu painter ops
 *  (gbm anchor 9 = top-left). Identical to notebook.js's transcription. */
export function describeRoP3CloseUpImage(/** @type {any} */ x, /** @type {any} */ y) {
  return [
    { kind: 'gbm', record: 'ic/MGR_CU', child: 0, x: x - 3, y: y - 10, anchor: 9 },                               // @0x50b9c
    { kind: 'rect', x, y, w: 0x71, h: 0x71, color: 0 },                                                           // @0x50bcc
    { kind: 'gbm', record: 'ic/IMG_CU', child: 0, x, y, anchor: 9, flip: 0x10, blend: 0, alpha255: 0xff },         // @0x50c34
    { kind: 'gbm', record: 'ic/MGR_CU', child: 1, x: x + 0x26, y: y - 0x26, anchor: 9, flip: 0x10, blend: 3, alpha255: 0xff }, // @0x50cac
  ];
}

/* EventMgr_Render's drawCloseUp gate: never under skip (@0x4c034-@0x4c03c);
 *  ev[8] in {52,53} (@0x4c100-@0x4c10c) AND _imgCloseUp loaded
 *  (@0x46864-@0x4686c). ev[8]==52 with a loaded image is exactly "the op52 text
 *  box is up" (tickMovie @0x49fdc busy while talking; the last-page OK runs
 *  initTextBox -> freeCloseImage @0x48c84/@0x48b94). ev[8]==53 with a loaded
 *  image is exactly the op53 park (hold 'closeUp' / counted 'delay' / b1<=0
 *  'yield'; freed @0x4a084 on the tick that ends it). Returns the live load or
 *  null. */
export function rop3CloseUpLive(/** @type {any} */ { wait, dialogueOpcode, latchedOpcode, skipping, load }) {
  if (skipping || !load || !Number.isInteger(load.image)) return null;
  if (wait === 'dialogue' && dialogueOpcode === 52) return load;
  if (latchedOpcode === 53 && (wait === 'closeUp' || wait === 'delay' || wait === 'yield')) return load;
  return null;
}
