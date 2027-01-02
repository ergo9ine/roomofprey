// @ts-check
/**
 * Pack-2 event effect layer (EventMgr_drawEffSprite 0x3be48 + the screen
 * overlays of EventMgr_Render 0x3fb08). Pure planners/painters over the VM's
 * effect cells; native decode in .analysis/rop2/opening-cinematic.md and
 * .analysis/rop2/intro-sprite-fix.md.
 *
 * Slots mirror ev+0x3c8/+0x410 (`loadEvtSpr 0x3e7b4`): { id, mot, mode, pos,
 * frame, loaded }. `loaded` is the Gbm handle check (`0x3be7c`): a record id
 * with no `i/IMG_EVT_%02d` container or no `s/SPR_EVT_%02d` definition still
 * occupies its slot (count++, op12 can match it) but never draws — the
 * fail-closed shape for the corrupt 90:53 `a=43` site.
 *
 * Wide (9-byte) parts are NOT plain blits: SP_drawSprite routes them to
 * DM_DrawEffect 0x3662c (bl 0x721f4) with flip, rotation, scale, blend and
 * alpha args, and the painter below rasterizes that call exactly (565-domain
 * blend table + byte alpha + top-left placement + flip/angle fold). Narrow
 * parts keep the plain centred drawImage path.
 */

export { EFFECT_SLOT_COUNT, EFFECT_ANCHOR, FOCUS_LINE_SPRITE, FOCUS_LINE_IMAGE, FOCUS_LINE_ANCHOR, EFFECT_WIDE_BLEND_NAMES, effectBlendTableValue, paintWidePartOp, paintRoomBackground, color24ToCss, paintFadeOverlay, rop2PercentToAlpha255, fillRectAlphaRGB565 } from './effects/shared.js';
export { effectImageRecordName, effectSpriteRecordName, createEvtSprResolver, createFocusLineResolver, effectSlotOrigin, planEffectSlots, planFocusLine, paintFocusLine, paintEffectSlots } from './effects/effect-slots.js';
export { paintMapDeleteFill, paintRoP2PTone, paintMosaicOverlay, planRoP2SkyDraw, paintRoP2SkyOps, paintRoP2FgiDraws } from './effects/screen-overlays.js';
export { cameraFxHidesRoom, planShakeBars, planCameraFxOverlays, planPinLight, paintMaskShape, paintCameraFxOverlay, paintMapDrawEffect } from './effects/camera-fx.js';
