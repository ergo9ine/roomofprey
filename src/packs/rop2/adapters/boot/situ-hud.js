// @ts-check
import {
  LINE_HEIGHT as ROP2_LINE_PITCH, layoutRoP2Text, drawRoP2Page,
} from '../../presentation/render/text.js';
import {
  LOGICAL_WIDTH, LOGICAL_HEIGHT,
} from '../../../../resources/maps.js';
import {
  ROP2_HUD_DESCRIPTOR, ROP2_HUD_SPACE_STRIP, rop2HudDrawUIPlan, ROP2_HUD_SITU, rop2SituSetDraw, rop2SituCheck, rop2SituDrawPlan, ROP2_HUD_ACTOR_BADGE, rop2ActorBadgePlan,
} from '../../../../platform/classic/native-hud.js';
import { getEachMapSitu } from '../../domain/state.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import { paintWidePartOp } from '../../presentation/render/effects.js';
import {
  dmFillRectRGB, dmFillRectAlphaRGB, dmFillRoundRectRGB,
} from '../../presentation/render/prim565.js';
import { blitRop2Image } from '../../presentation/render/index.js';
import { paintDialogueSkipLabel, paintSoftkeyBandHud } from './effects.js';

/** @typedef {Record<string, any>} RoP2BootHostState */

/** Decode i/IMG_GUI children 0..4 (quick icons), 12 (MENU label), 13/14
 *  (the Dn-arrow next-page marker pair @ 0x39ec4) and 16 (SKIP label)
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 *  through the shared renderer loader. Idempotent. */
export async function ensureHudArtImpl(S) {
  const { manifest, renderer } = S;
  if (S.hudArt) return S.hudArt;
  const record = manifest.recordByName.get(ROP2_HUD_DESCRIPTOR.uiRecord);
  if (!record) throw new Error(`rop2 boot: missing manifest record ${ROP2_HUD_DESCRIPTOR.uiRecord}`);
  const need = [0, 1, 2, 3, 4, ROP2_HUD_SITU.child, ROP2_HUD_ACTOR_BADGE.child, 12, 13, 14, 16];
  const art = new Map();
  for (const index of need) {
    const image = manifest.imageById.get((record.imageIds || [])[index]);
    if (!image) throw new Error(`rop2 boot: ${ROP2_HUD_DESCRIPTOR.uiRecord}[${index}] has no image`);
    const want = ROP2_HUD_DESCRIPTOR.childDims[index];
    if (image.width !== want.w || image.height !== want.h) {
      throw new Error(`rop2 boot: ${ROP2_HUD_DESCRIPTOR.uiRecord}[${index}] is ${image.width}x${image.height}, need ${want.w}x${want.h}`);
    }
    art.set(index, await renderer.loadImage(image.src, image.format));
  }
  S.hudArt = art;
  return art;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 */
export async function ensureSpaceStripArtImpl(S) {
  const { manifest, renderer } = S;
  if (S.spaceStripArt) return S.spaceStripArt;
  const record = manifest.recordByName.get(ROP2_HUD_SPACE_STRIP.record);
  if (!record) throw new Error(`rop2 boot: missing manifest record ${ROP2_HUD_SPACE_STRIP.record}`);
  const image = manifest.imageById.get((record.imageIds || [])[ROP2_HUD_SPACE_STRIP.child]);
  if (!image) throw new Error(`rop2 boot: ${ROP2_HUD_SPACE_STRIP.record}[0] has no image`);
  if (image.width !== ROP2_HUD_SPACE_STRIP.w || image.height !== ROP2_HUD_SPACE_STRIP.h) {
    throw new Error(`rop2 boot: ${ROP2_HUD_SPACE_STRIP.record}[0] is ${image.width}x${image.height}, need ${ROP2_HUD_SPACE_STRIP.w}x${ROP2_HUD_SPACE_STRIP.h}`);
  }
  S.spaceStripArt = await renderer.loadImage(image.src, image.format);
  return S.spaceStripArt;
}

/** Cursor_doingOkKey @ 0x30dd4: 0x30e2c mov r2,#4 / 0x30e34 strb r2,[_iSpaceFrm]
 *  runs INSIDE GameFrame_Render's Map_drawMap (@ 0x45858 -> Cursor_drawCursor
 *  0x5f6e4 -> 0x31124/0x31170 Cursor_doingOkKey), i.e. BEFORE the same
 *  frame's drawUI @ 0x4585c. That frame therefore reads 4 (alpha 95) and
 *  stores 3. The host dispatches the OK from the same slice's cursor walk,
 *  so the slice is marked as the drawn frame; if nothing repaints it (the
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  event owns the paint), the next GameFrame frame starts at 3. */
export function noteSpaceFlashImpl(S) {
  S.spaceFrm = ROP2_HUD_SPACE_STRIP.flashFrames;
  S.spaceDrawnFrame = S.roomFrameSerial;
  S.spaceStepOwed = true;
  return S.spaceFrm;
}

/** Settle an owed GameFrame_drawUI @ 0x42c80-0x42c90 decrement before
 *  MiniGame_Render @ 0x686f0 samples the shared _iSpaceFrm byte: the room
 *  OK frame's GameFrame_Render @ 0x45858->@ 0x4585c already painted alpha 95
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  and stored 3, while EventMgr_Render never called drawUI. */
export function settleSpaceFlashImpl(S) {
  if (S.spaceStepOwed) {
    if (S.spaceFrm > 0) S.spaceFrm -= 1;
    S.spaceStepOwed = false;
  }
  return S.spaceFrm;
}

/** One drawUI step on the shared byte for a MINIGAME frame: MiniGame_Render
 *  calls the same drawUI @ 0x686f0, which steps _iSpaceFrm once per call
 *  (@ 0x42c80-0x42c90 `subgt` while > 0). The minigame host calls this once
 *  per frame that paints the HUD, AFTER the paint (drawUI reads, blits
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  both strips at one alpha, then steps). Returns the live counter. */
export function stepSpaceFlashImpl(S) {
  if (S.spaceStepOwed) {
    if (S.spaceFrm > 0) S.spaceFrm -= 1;
    S.spaceStepOwed = false;
  }
  if (S.spaceFrm > 0) S.spaceFrm -= 1;
  return S.spaceFrm;
}

/** EventMgr_Render @ 0x3fb08: 0x3fb5c bl EventMgr_tickEvent @ 0x3fa04, then
 *  0x3fb60 cmp r0,#0 / 0x3fb64 beq 0x3fc98 — the frame that finishes the
 *  event returns BEFORE any draw (the three SetElementFunc exits
 *  0x3fa84/0x3fae0/0x3faf4 return 0). The host calls this on that slice so
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  the strips keep the event frame's black bars for one more frame. */
export function noteEventReturnFrameImpl(S) {
  S.spaceReturnFrame = S.roomFrameSerial;
  return S.spaceReturnFrame;
}

/** One GameFrame_drawUI call on the live canvas words. Idle owner only. */
/**
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 */
export async function paintDrawUIImpl(S) {
  const { canvas, ensureSpaceStripArt } = S;
  // EventMgr_Render draws nothing on the event-finishing frame: no read,
  // no store (@0x3fb64 -> @0x3fc98).
  if (S.roomFrameSerial === S.spaceReturnFrame) {
    return { skipped: true, spaceFrm: S.spaceFrm, eventReturn: true };
  }
  // The previous drawn frame's store (@0x42c8c) lands before this frame's
  // read: a repaint of the SAME frame keeps the value it already drew.
  if (S.spaceStepOwed && S.roomFrameSerial !== S.spaceDrawnFrame) {
    if (S.spaceFrm > 0) S.spaceFrm -= 1;
    S.spaceStepOwed = false;
  }
  const ctx = canvas();
  const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
  const lcdH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
  const img = await ensureSpaceStripArt();
  const plan = rop2HudDrawUIPlan(lcdW, lcdH, { spaceFrm: S.spaceFrm, strip: { w: img.width, h: img.height } });
  if (plan.skipped) {
    S.spaceStepOwed = false;
    return { skipped: true, spaceFrm: S.spaceFrm };
  }
  for (const bar of plan.bars) {
    ctx.fillStyle = bar.rgb;
    ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
  }
  const hasPixels = typeof ctx.getImageData === 'function' && typeof ctx.putImageData === 'function';
  for (const s of plan.strips) {
    if (s.alpha255 !== 0xff && hasPixels) {
      // GM_DrawEffectClip sends blend slot 0 + alpha < 255 (@0x4bd48 bne)
      // to GM_DrawImageBlendingClip565 @0x4ff78: the per-pixel 565
      // table-0 + byte-alpha lerp — paintWidePartOp is that exact leaf
      // (blend = part.scale, flip = part.mode, alpha = part.alpha255).
      paintWidePartOp(ctx, {
        left: s.x, top: s.y, boxW: s.w, boxH: s.h,
        scale: 0, alpha255: s.alpha255, angle: 0, mode: s.vflip ? 4 : 0x10,
        effectParams: {}, child: 0,
      }, img, undefined, 'drawUI');
      continue;
    }
    // alpha 255 is the native plain copy leaf (@0x4bd4c b #0x4afb4), a
    // drawImage; without pixel access the same blit is the audited fallback.
    blitRop2Image(ctx, img, s.x, s.y, { flipV: Boolean(s.vflip), alpha255: s.alpha255 });
  }
  const drawnFrm = S.spaceFrm;
  S.spaceDrawnFrame = S.roomFrameSerial;
  S.spaceStepOwed = true; // @0x42c88 `subgt r3,r3,#1` after both blits
  return { skipped: false, spaceFrm: drawnFrm, alpha255: plan.strips[0].alpha255, strips: plan.strips.map((s) => ({ x: s.x, y: s.y, vflip: s.vflip })) };
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function situMapBitImpl(S) {
  const { session } = S;
  try { return getEachMapSitu(session.game, session.rop2RoomId ?? session.mapId) === 1 ? 1 : 0; } catch { return 0; }
}

/** One MainFrame frame for the badge. `gameFrame` = the GameFrame element
 *  owns the frame (false while a QuickMenu/GameMenu element replaced it).
 *  Returns true when the drawn badge changed (the idle frame owes a
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  repaint). */
export function tickGameFrameSituImpl(S, { gameFrame = true } = {}) {
  const { session, situ, situFeed, situMapBit } = S;
  const before = JSON.stringify(rop2SituDrawPlan(situ, 240, 400));
  if (session.camFx !== situFeed.block) {
    situFeed.block = session.camFx;
    rop2SituSetDraw(situ, situMapBit());
  }
  const fx = Array.isArray(session.effects) ? session.effects : [];
  if (fx !== situFeed.effects || fx.length < situFeed.seen) { situFeed.effects = fx; situFeed.seen = 0; }
  for (let i = situFeed.seen; i < fx.length; i += 1) {
    if (fx[i]?.type === 'situSwitch') rop2SituSetDraw(situ, fx[i].value === 1 ? 1 : 0);
  }
  situFeed.seen = fx.length;
  const idle = gameFrame && session.wait === null
    && !(Array.isArray(session.funcQueue) && session.funcQueue.length > 0);
  if (idle && !situFeed.idle && situ.on !== 0) rop2SituSetDraw(situ, 1);
  situFeed.idle = idle;
  // GameFrame_checkSitu @0x4356c mode 2 reads MainFrame_Get()[0] (0x435d0)
  // and advances the dots only when `counter & 7 == 0` (0x435d4-0x435e4) —
  // the SAME shared word MainFrame_Process @0x5bf9c increments and wraps
  // (old > 1000 -> 0 @0x5bfc0-0x5bfc8), not a private badge clock.
  if (idle) rop2SituCheck(situ, session.gameFrameCount | 0);
  return idle && JSON.stringify(rop2SituDrawPlan(situ, 240, 400)) !== before;
}

/** GameFrame_SetElementFunc @ 0x432f4: every element-reinstall handoff runs
 *  `ldrb [_isSituOn]` (@ 0x43320) and, when non-zero, `mov r0,#1` @ 0x4332c
 *  `bl GameFrame_setSituDraw` @ 0x43330 — unconditionally, whether or not
 *  GameMenu_Render ever drew a frame. setSituDraw @ 0x43298 stores
 *  slide=9/mode=1 while the badge is already shown (@ 0x432d0-0x432e4), so
 *  the next GameFrame_Process checkSitu @ 0x4356c steps slide to 8
 *  (@ 0x435b0) and the next render draws the backing at x=-24 with alpha
 *  10 before sliding in. Callers (xref 0x432f4): EventMgr_tickEvent x3,
 *  EventMgr_onMsgMapLoaded, GameData_LoadGame, QuikSave_KeyPressed,
 *  GameMenu_Close @ 0x4997c, ItemPop_setUseItemMode @ 0x588ac and
 *  QuickMenu_PassKey/Close @ 0x6f934/@ 0x6f990. The host calls this at the
 *  matching handoffs; unlike the sampled busy->idle edge in
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  tickGameFrameSitu it also rearms a menu closed inside one frame. */
export function noteGameFrameSetElementImpl(S) {
  const { situ } = S;
  if (situ.on !== 0) rop2SituSetDraw(situ, 1);
  return { on: situ.on, mode: situ.mode, slide: situ.slide };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [situOverride]
 * @returns {Promise<any>}
 */
export async function paintGameSituationImpl(S, situOverride = S.situ) {
  const { canvas, ensureHudArt } = S;
  const ctx = canvas();
  const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
  const lcdH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
  const plan = rop2SituDrawPlan(situOverride, lcdW, lcdH);
  if (!plan) return null;
  const art = await ensureHudArt();
  ctx.save();
  dmFillRectAlphaRGB(ctx, plan.back.x, plan.back.y, plan.back.w, plan.back.h, plan.back.alphaPct, plan.back.rgb); // DM_FillRectAlphaRGB PERCENT, 565-exact
  const icon = art.get(plan.icon.child);
  const [ix, iy] = applyAnchor(plan.icon.x, plan.icon.y, icon.width, icon.height, plan.icon.anchor);
  blitRop2Image(ctx, icon, ix, iy);
  for (const d of plan.dots) dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.rgb); // opaque DM_FillRectRGB, 565-exact colour
  ctx.restore();
  return { x: plan.back.x, alphaPct: plan.back.alphaPct, dots: plan.dots.length, mode: situOverride.mode };
}

/** drawUIBack(0, 0x1e, 3) @ 0x45874: the actor badge while the item-use
 * @param {RoP2BootHostState} S
 * @param {any} [gameOverride]
 * @returns {Promise<any>}
 *  actor is not the hero (plan in native-hud.js rop2ActorBadgePlan). */
export async function paintActorBadgeImpl(S, gameOverride = S.session.game) {
  const { canvas, content, ensureHudArt, fontRenderable, glyphFont } = S;
  const plan = rop2ActorBadgePlan(gameOverride);
  if (!plan) return null;
  const ctx = canvas();
  const art = await ensureHudArt();
  const icon = art.get(plan.icon.child);
  const [ix, iy] = applyAnchor(plan.icon.x, plan.icon.y, icon.width, icon.height, plan.icon.anchor);
  blitRop2Image(ctx, icon, ix, iy);
  const name = content?.charById?.get(plan.actor)?.name ?? '';
  let drawn = 0;
  if (name && fontRenderable && glyphFont) {
    const page = layoutRoP2Text(name, { width: 1000, maxLines: 1, defaultColor: plan.name.color }).pages[0];
    drawn = drawRoP2Page(ctx, glyphFont, page, plan.name.x, plan.name.y, { lineHeight: ROP2_LINE_PITCH });
  }
  return { actor: plan.actor, icon: { x: ix, y: iy }, name, drawn };
}

/** GameFrame_drawQuickIcon @ 0x44384: DM_FillRoundRectRGB (x, y, size,
 *  size, r, PERCENT, rgb) — the integer-arc native, 565-exact. `alpha` is
 *  the descriptor's percent fraction (0x64/100).
 *  @param {RoP2BootHostState} S @param {any} ctx @param {any} box */
export function paintRoundedBackingImpl(S, ctx, box) {
  dmFillRoundRectRGB(ctx, box.x, box.y, box.size, box.size, box.radius, Math.round(box.alpha * 100), box.rgb);
}

/**
 * Paint the native bottom softkey band for the current owner. The owner
 * decides the branch exactly like the binary dispatches:
 *  - room idle (GameFrame owner): kind2 band fill (0x444a0) + the five
 *    kind1 quick icons with rounded backings (0x44624..0x446b8, alpha
 *    0x64) + child 12 MENU label at (238,392) anchor 0x21 (0x444c4);
 *  - select popup (EventMgr_drawTextFrame 0x3ca38 → drawGameBotUI):
 *    band fill + MENU label, NO icon row (kind1 skipped @ 0x44bd8);
 *  - dialogue/popup (0x3ca88..0x3cab4): child 16 SKIP label at
 *    (211,392) anchor 9 only — no band fill, no icons.
 * Returns the paint audit published to the host dataset.
 * @param {RoP2BootHostState} S
 * @param {any} [hold]
 * @param {any} [sessionOverride]
 * @returns {Promise<any>}
 */
export async function paintSoftkeyBandImpl(S, hold = false, sessionOverride = S.session) {
  const { ensureHudArt, softkeyBand } = S;
  const art = await ensureHudArt();
  return softkeyBand(art, 'room', hold, sessionOverride);
}

/** The chrome EventMgr_drawTextFrame paints AFTER the DSC sheet and the
 *  name tag (@ 0x3ca2c-0x3cab4): the select popup's GameFrame_drawGameBotUI
 * @param {RoP2BootHostState} S
 * @param {any} ctx
 * @param {any} art
 * @returns {any}
 *  or the SKIP label. Called by paintDialogue for a live flag box. */
export function paintTextFrameChromeImpl(S, ctx, art) {
  const { softkeyBand } = S;
  return softkeyBand(art, 'textFrame');
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} art
 * @param {any} phase
 * @param {any} [hold]
 * @param {any} [s]
 * @returns {any}
 */
export function softkeyBandImpl(S, art, phase, hold = false, s = S.session) {
  const { canvas, paintRoundedBacking } = S;
  const ctx = canvas();
  const d = ROP2_HUD_DESCRIPTOR;
  // S11-05: on the confirming GameFrame render (hold === true),
  // GameFrame_drawGameBotUI @0x44bb0 still runs at @0x45860: only
  // EventMgr_isSelectPopup @0x44bcc skips the 5 quick icons (@0x44be0),
  // while @0x44c0c..0x44c20 unconditionally paints the band + MENU label.
  const wait = hold ? (s.wait === 'select' ? 'select' : null) : s.wait;
  const queueBusy = !hold && Array.isArray(s.funcQueue) ? s.funcQueue.length > 0 : false;
  const selectPopupOnFrame = wait === 'select' || (!hold && s.selectRetiredThisFrame === true);
  const retainedSelectTalk = !hold && !selectPopupOnFrame
    && s.dialogue !== null
    && s.dialogue.fromSelect === true
    && s.dialogue.closed !== true;
  if ((wait === 'dialogue' && s.dialogue !== null) || retainedSelectTalk) {
    // EventMgr_drawTextFrame hangs the SKIP soft label on the FLAG
    // (mode <= 1, drawText @0x3cc58; `bne @0x3c85c` tests `cmp r2,#0`
    // @0x3c848 — the +0xbe byte loaded between them only sets the sheet
    // alpha) and paints it after the DSC sheet (@0x3c9e4 → @0x3ca88), so
    // the room pass defers it to paintDialogue. Position LIVE:
    // (_lcdG[0x4c]-29, _lcdG[0x4e]-8) @0x3ca94-0x3cab4.
    return paintDialogueSkipLabel(ctx, art, s.dialogue, phase, d);
  }
  const isSelect = selectPopupOnFrame;
  if (!isSelect && (wait !== null || queueBusy)) {
    return { owner: 'event-none' }; // active non-framed EventMgr phase: no bot UI
  }
  if (phase === 'textFrame' && !isSelect) return { owner: 'idle', painted: 'room' };
  // The select popup's band is drawn by its BODY box's drawTextFrame
  // (setSelect @0x3c710 → mode 0 flag box → @0x3ca38 drawGameBotUI),
  // after that box's DSC sheet: the room pass only measures it unless this
  // is the held confirming GameFrame pass (where paintDialogue is deferred).
  const paint = !isSelect || hold || phase === 'textFrame';
  return paintSoftkeyBandHud(ctx, art, isSelect, paint, phase, paintRoundedBacking);
}
