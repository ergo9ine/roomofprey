// @ts-check
import {
  rop2TextBoxWrapWidth, ROP2_TEXTBOX_SHEET, ROP2_TEXTBOX_MARKER, rop2GlyphInk,
} from '../../presentation/render/text.js';
import {
  rop2OpenTextBox, rop2TextBoxTick, rop2TextBoxKey, rop2TextBoxDrawPlan, rop2TextBoxPageCount, rop2GlyphCount, rop2DrawWalk,
} from '../../presentation/render/textbox.js';
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import {
  LOGICAL_WIDTH, LOGICAL_HEIGHT,
} from '../../../../resources/maps.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import {
  rop2MapViewRect, rop2DpRect,
} from '../../domain/cursor.js';
import {
  drawSpriteCell, resolveDrawnCell,
} from '../../presentation/render/sprite.js';
import { paintRoP2PopupFrameStyle1 } from '../../presentation/render/title.js';
import { paintWidePartOp } from '../../presentation/render/effects.js';
import {
  rop2DscBox, rop2EventMgrNameBox, rop2Css565,
} from '../../presentation/render/prim565.js';
import { paintRoP2CloseUp } from '../../presentation/render/closeup.js';
import {
  blitRop2Image, blitRop2SpritePart,
} from '../../presentation/render/index.js';
import { rop2DialogueLinesPerPage } from './dialogue-page.js';
import { rop2SceneBackdropId } from './shared.js';

/** @typedef {Record<string, any>} RoP2BootHostState */

/**
 * @param {any} tb
 * @param {any} session
 * @param {any} activePolicy
 * @returns {any}
 */
export function resetClosedSelectBoxIfNative(tb, session, activePolicy) {
  // ORIGINAL-BUG P2-S10-R4-V01 (gated under Approved ROP2-B20): EventMgr_tickMovie @0x3dfb8 select arm unconditionally calls EventMgr_tickTextBox @0x3dfc4 during fade, which remeasures closed textId=-1 and resets pageLen +0x8c and cursor to 0 (@0x3d178/@0x3d1a0)
  if (session.wait !== 'select') return;
  if (applyRoP2Patch(activePolicy, 'ROP2-B20', 'EventMgr_tickMovie:skip-closed-textbox-tick', { wait: session.wait })) return;
  tb.pageLen = 0;
  tb.cursor = 0;
}

/**
 * @param {any} tb
 * @param {any} revealed
 * @returns {any}
 */
export function previewDialogueBox(tb, revealed) {
  if (!Number.isInteger(revealed)) return tb;
  // explicit oracle override: the first `revealed` glyphs of the page
  const box = { ...tb };
  const walk = rop2DrawWalk(tb.raw, /** @type {any} */ ({ start: tb.pageStart, end: tb.pageStart + tb.pageLen, width: tb.width, pauseSkip: Infinity }));
  const g = walk.glyphs[Math.min(walk.glyphs.length, Math.max(0, revealed)) - 1];
  const gBytes = g && g.char.charCodeAt(0) > 0x7f ? 2 : 1;
  box.cursor = revealed <= 0 ? 0 : (g ? Math.min(tb.pageLen, g.rawIndex + gBytes - tb.pageStart) : tb.pageLen);
  if (revealed >= walk.glyphs.length) box.cursor = tb.pageLen;
  box.pauseSkip = Number.MAX_SAFE_INTEGER;
  return box;
}

/**
 * @param {any} session
 * @param {any} live
 * @returns {any}
 */
export function ending15TitleMatches(session, live) {
  return Boolean(live) && session.mapId === 92 && live.opcode === 42 && live.mode === 8 && live.textId === 78
    && Boolean(session.mapDelete?.on) && ((session.mapDelete.color >>> 0) & 0x00ffffff) === 0x00ffffff;
}

/**
 * @param {any} session
 * @param {any} live
 * @param {any} glyphs
 * @param {any} policy
 * @returns {any}
 */
export function ending15TitleContrast(session, live, glyphs, policy) {
  // Approved ROP2-B26 (P2-24): only this live ending-15 title on the white
  // mapDelete fill repaints its white suffix black; the orange number stays.
  if (!ending15TitleMatches(session, live)) return false;
  if (!glyphs.some(/** @type {(g: any) => any} */ ((g) => g.color === '#ffffff' && g.char !== ' '))) return false;
  return applyRoP2Patch(policy, 'ROP2-B26', 'EventMgr_drawText:ending15-title-contrast', {
    mapId: session.mapId, opcode: live.opcode, mode: live.mode, textId: live.textId,
  });
}

/**
 * @param {any} view
 * @returns {any}
 */
export function dialoguePaintView({ tb, plan, dsc, drawn, marker, chrome, face, nameBox, closeup }) {
  return {
    drawn, pageIndex: tb.page, pageCount: rop2TextBoxPageCount(tb.raw, tb.width, tb.maxLines), hasMore: tb.pageStart + tb.pageLen < tb.total,
    dsc, marker, revealed: drawn, revealComplete: !plan.proceeding, glyphs: rop2GlyphCount(tb.raw, tb.pageStart, tb.pageStart + tb.pageLen, tb.width),
    paused: tb.pauseState === 1, flag: plan.flag, chrome,
    face, nameBox, closeup,
    origin: {
      x: plan.text.x, y: plan.text.y, align: ['left', 'center', 'right'][plan.text.anchor],
      lines: plan.lines,
    },
    popup: plan.popup ? { x: plan.popup.x, y: plan.popup.y, w: plan.popup.w, h: plan.popup.h, alphaPct: plan.popup.alphaPct } : null,
    color: plan.color ?? '#ffffff',
    penColor: plan.penColor ?? plan.color ?? '#ffffff',
  };
}

/**
 * @param {any} session
 * @param {any} dialogueBox
 * @param {any} live
 * @returns {any}
 */
export function dialoguePaintDsc(session, dialogueBox, live) {
  const liveDsc = Number.isInteger(session.textDsc) ? session.textDsc : 0; // _eventManager+0xbe
  return live && dialogueBox.frameDscOwner === live && dialogueBox.frameDscAfter === liveDsc
    ? dialogueBox.frameDsc
    : liveDsc;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} live
 * @param {any} tb
 * @param {any} pauseBeforeDraw
 * @returns {any}
 */
export function stepDialogueFacesImpl(S, live, tb, pauseBeforeDraw) {
  const { dialogueFaceArt, faceView, session, textMainFrame } = S;
  faceView.owner = live;
  if (!live || live.opcode !== 39 || !live.face || typeof session.faceFrame !== 'function') {
    faceView.draws = [];
    return false;
  }
  const f = live.face;
  // +0xac = s8(op0) % 100 (@0x3e564-0x3e57c) must equal slot A's face for
  // the talking motion (@0x3cdb0/@0x3d0c8).
  const speaking = (f.a % 100) === f.faceId && tb !== null && tb.cursor < tb.pageLen && pauseBeforeDraw !== 1;
  const draws = session.faceFrame({ speaking, frameOdd: (textMainFrame() & 1) === 1 });
  for (const d of draws) {
    if (faceView.enters.get(d.face) !== d.enter) {
      faceView.enters.set(d.face, d.enter);
      faceView.cells.set(d.face, 0); // loadFace → SP_loadSpResS: a fresh sprite
    }
    const art = dialogueFaceArt.get(d.face);
    const raw = faceView.cells.get(d.face) ?? 0;
    const drawn = art ? resolveDrawnCell(art.record, d.action, 0, raw).drawnCell : raw; // SP_drawSpriteEff clamp @0x71a88-0x71ad0
    d.cell = drawn;
    faceView.cells.set(d.face, drawn + (d.cellStep ? 1 : 0));
  }
  faceView.draws = draws;
  return draws.length > 0;
}

/**
 * @param {any} ctx
 * @param {any} art
 * @param {any} action
 * @param {any} cell
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
export function paintFaceSprite(ctx, art, action, cell, x, y) {
  const frame = drawSpriteCell(art.record, art.images, {
    action, dir: 0, cell, x, y, firstFrame: false, bindings: 'strict',
  });
  let sticky = null;
  let painted = 0;
  for (const part of frame.parts) {
    const bank = art.images[part.image] ?? sticky;
    if (art.images[part.image]) sticky = art.images[part.image];
    const image = bank?.[part.child] ?? null;
    if (!image || !Number.isInteger(part.left) || !Number.isInteger(part.top)) continue;
    blitRop2SpritePart(ctx, part, image, { paintWidePartOp, tag: 'dialogue-face' });
    painted += 1;
  }
  return { cell: frame.drawnCell, parts: painted };
}

/** EventMgr_drawCloseUp @ 0x3c0b8 for a live op38 box: the 80% fullscreen
 *  wash + ic/IMG_CU_%02d at the native origin (src/render/rop2/closeup.js).
 *  Render runs it BEFORE drawText (@ 0x3fdfc → @ 0x3fe00), so paintDialogue
 *  calls this before faces/sheet/glyphs. Non-38 boxes and observation
 *  paints return null (Render's beq falls through to drawText-only
 *  0x3fdf4); an op38 box whose art is still in flight paints nothing
 * @param {RoP2BootHostState} S
 * @param {any} ctx
 * @param {any} live
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 *  (the [em,#0x37c] guard @ 0x3c0d8) and reports pending. */
export function paintDialogueCloseUpImpl(S, ctx, live, lcdW, lcdH) {
  const { dialogueCloseUpArt } = S;
  if (live?.opcode !== 38 || !Number.isInteger(live.closeupId)) return null;
  const img = dialogueCloseUpArt.get(live.closeupId) ?? null;
  if (!img) return { id: live.closeupId, pending: true };
  return { id: live.closeupId, ...paintRoP2CloseUp(ctx, img, lcdW, lcdH), pending: false };
}

/** Paint the frame's face draws: slot A (action, then the 0/11 overlay
 *  while it slides in) then slot B (action + the 0/11 overlay), at
 * @param {RoP2BootHostState} S
 * @param {any} ctx
 * @param {any} live
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 *  (+0xc0 = CX ± 5*slide, faceY = CY + 3*slide) anchor 0x12. */
export function paintDialogueFaceImpl(S, ctx, live, lcdW, lcdH) {
  const { dialogueBox, dialogueFaceArt, faceView, stepDialogueFaces } = S;
  if (!live?.face || !Number.isInteger(live.face.faceId)) return null;
  if (faceView.owner !== live) stepDialogueFaces(live, dialogueBox.owner === live ? dialogueBox.tb : null, dialogueBox.tb?.pauseState ?? 0);
  const cx = lcdW >> 1; // +0xc0 := _lcdG[0x48] (@0x3e16c)
  const cy = lcdH >> 1; // EventMgr_getFaceY @0x395c8 = _lcdG[0x4a]
  const out = { faceId: live.face.faceId, pending: false, parts: 0, slots: /** @type {any[]} */ ([]) };
  for (const d of faceView.draws) {
    const art = dialogueFaceArt.get(d.face);
    if (!art) { out.pending = true; continue; }
    const x = cx + d.dx;
    const y = cy + d.dy;
    const body = paintFaceSprite(ctx, art, d.action, d.cell ?? 0, x, y);
    let overlayParts = 0;
    if (d.overlay !== null) overlayParts = paintFaceSprite(ctx, art, d.overlay, 0, x, y).parts;
    out.parts += body.parts + overlayParts;
    out.slots.push({ slot: d.slot, face: d.face, action: d.action, cell: body.cell, x, y, overlay: d.overlay });
    if (d.slot === 'A') Object.assign(out, { action: d.action, cell: body.cell, x, y, slide: (d.dy / 3) | 0 });
  }
  return out;
}

/** EventMgr_drawNameBox @ 0x3b75c-0x3b7d0 text: ids > 100 (`cmp #0x64;
 *  bhi`) draw Text_getText(1, 0x21) = t/T_GM[33] ("? ? ?"), others
 * @param {RoP2BootHostState} S
 * @param {any} nameId
 * @returns {any}
 *  ItemData_CharGetName. */
export function dialogueSpeakerNameImpl(S, nameId) {
  const { content } = S;
  if (!Number.isInteger(nameId) || nameId < 0 || nameId > 0xff) return null;
  if (nameId > 100) return content?.textBanks?.['t/T_GM']?.entries?.[0x21] ?? null;
  return content?.charById?.get(nameId)?.name ?? null;
}

/** EventMgr_drawNameBox @ 0x3b674 (called from drawTextFrame @ 0x3ca28 for
 *  op38/43 with +0xac != 0xff, op39 with face slot A): tag at y = frameY-16
 *  (@ 0x3b684); left arm (side byte 1) at x 0 with rows growing right, else
 *  the right arm at x = lcdW-57 (@ 0x3b7a4-0x3b7c0) with rows growing left;
 *  five 1px rows 0x34..0x38 wide then the 57x11 body, #5e5f5c at
 *  (80 - min(20*[+0xbe], 80))% (@ 0x3b688-0x3b6cc); the name at (x+13, y+4)
 *  white, or the '}' tint 0xc69f59 when it is the current player
 * @param {RoP2BootHostState} S
 * @param {any} ctx
 * @param {any} live
 * @param {any} dsc
 * @param {any} lcdW
 * @param {any} frameY
 * @returns {any}
 *  (_iCurPlayerIdx @ 0x3b73c-0x3b750). */
export function paintDialogueNameBoxImpl(S, ctx, live, dsc, lcdW, frameY) {
  const { dialogueSpeakerName, fontRenderable, glyphFont, session } = S;
  const op = live?.opcode;
  if (op !== 38 && op !== 39 && op !== 43) return null;
  const nameId = Number.isInteger(live.nameId) ? live.nameId : null;
  if (nameId === null) return null;
  const name = dialogueSpeakerName(nameId);
  const left = live.nameLeft === true;
  const w = 57;
  const h = 16;
  const x = left ? 0 : lcdW - w;
  const y = frameY - 16;
  const alphaPct = 80 - Math.min(20 * Math.max(0, dsc), 80);
  // The tag rows + body are five + one DM_FillRectAlphaRGB (0x3b6f4 /
  // 0x3b738) at (0x50 - min(fade, 0x50))% — prim565, 565-exact.
  const tag = rop2EventMgrNameBox(ctx, 0, frameY, left ? 1 : 0, 20 * Math.max(0, dsc));
  if (tag.x !== x || tag.y !== y || tag.pct !== alphaPct) throw new Error('rop2 boot: name tag geometry drifted from EventMgr_drawNameBox');
  let drawn = 0;
  const hero = Number.isInteger(session.game?.heroChar) ? session.game.heroChar : null;
  const color = rop2Css565(nameId === hero ? 0xc69f59 : 0xffffff); // HF_SetColor packs to 565 (@0x52c88)
  if (name && fontRenderable && glyphFont) {
    const walk = rop2DrawWalk(name, /** @type {any} */ ({ width: 1000, x: x + 13, y: y + 4, pauseSkip: Infinity }));
    for (const g of walk.glyphs) glyphFont.drawGlyph(ctx, g.char, g.x, g.y, g.color === '#ffffff' ? color : rop2GlyphInk(g.color));
    drawn = walk.glyphs.length;
  }
  return { name, nameId, side: left ? 'left' : 'right', x, y, w, h, alphaPct, drawn, color };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} ctx
 * @param {any} marker
 * @returns {any}
 */
export function paintTextMarkerImpl(S, ctx, marker) {
  const { textMainFrame } = S;
  if (!marker || !S.hudArt) return null;
  const m = ROP2_TEXTBOX_MARKER;
  const img13 = S.hudArt.get(m.child);
  const img14 = S.hudArt.get(m.blinkChild);
  if (!img13 || !img14) return null;
  const on = (textMainFrame() % m.blinkPeriod) <= m.blinkOnThrough; // @0x39efc / @0x39e64
  /** @type {any[]} */ const drawn = [];
  const put = /** @type {(img: any, child: any, x: any) => any} */ ((img, child, x) => {
    const [px, py] = applyAnchor(x, marker.y, img.width, img.height, m.anchor);
    blitRop2Image(ctx, img, px, py);
    drawn.push({ child, x: Math.round(px), y: Math.round(py) });
  });
  if (marker.kind === 'arrow') {
    // EventMgr_drawDnArrow @0x39ec4: child 14 at x+4 THEN child 13 at x,
    // only on the lit half; nothing on the other five frames.
    if (on) { put(img14, m.blinkChild, marker.x + m.blinkDx); put(img13, m.child, marker.x); }
  } else {
    // EventMgr_drawContinue @0x39e28: the lit half draws 14 then 13, the
    // other half 13 alone.
    if (on) put(img14, m.blinkChild, marker.x + m.blinkDx);
    put(img13, m.child, marker.x);
  }
  return { kind: marker.kind, x: marker.x, y: marker.y, lit: on, drawn };
}

/** A transient fully-typed box for an observation paint (no live wait):
 * @param {RoP2BootHostState} S
 * @param {any} rawText
 * @param {any} page
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 *  the requested page, typed through, pauses walked over. */
export function observationBoxImpl(S, rawText, page, lcdW, lcdH) {
  const { policy } = S;
  const tb = rop2OpenTextBox(/** @type {any} */ ({
    raw: rawText, op: null, mode: 0,
    width: rop2TextBoxWrapWidth(null, { mode: 0, lcdW }),
    maxLines: rop2DialogueLinesPerPage(null, { lcdH }),
    policy,
  }));
  tb.pauseSkip = Number.MAX_SAFE_INTEGER;
  rop2TextBoxTick(tb, { policy });
  tb.cursor = tb.pageLen;
  for (let p = 0; p < page; p += 1) {
    if (rop2TextBoxKey(tb) !== 'page') break;
    rop2TextBoxTick(tb, { policy });
    tb.cursor = tb.pageLen;
  }
  return tb;
}

/**
 * Paint the frame's text layer exactly as EventMgr_drawText @ 0x3cb88 →
 * EventMgr_drawTextFrame @ 0x3c830 do (plan: src/render/rop2/textbox.js),
 * after the op38 close-up (EventMgr_drawCloseUp @ 0x3c0b8 runs BEFORE
 * drawText, Render @ 0x3fdfc → @ 0x3fe00):
 *   0. a live op38 box: the 80% fullscreen wash + ic/IMG_CU_%02d art;
 *   1. op39 faces (slot A then B) — only for the op39 box;
 *   2. mode 4: the 50px style-1 popup at CY-48 (alpha 60);
 *   3. flag boxes (mode <= 1, @ 0x3cc58): the DSC sheet at the frame Y
 *      (EventMgr_drawDscBox @ 0x39c18, alpha (60 - min(20*[+0xbe],60))% —
 *      the gate is the FLAG: `bne @ 0x3c85c` tests `cmp r2,#0` @ 0x3c848,
 *      the `ldrb [+0xbe]` between them sets no flags), the name tag, then
 *      the bottom chrome (select popup → GameFrame_drawGameBotUI @ 0x3ca38,
 *      else the SKIP label child 16 @ 0x3ca88);
 *   4. the HF text (white base, CTT colours) from +0x80 over +0x88 bytes;
 *   5. the corner marker (▼ DnArrow / drawContinue while paused);
 *   6. +0xbe decays once per EventMgr_Render frame (@ 0x3c9ac-0x3c9c0, stepped
 *      in tickDialogueReveal); extra transition/input repaints reuse that
 *      frame's latched pre-decrement value without consuming another step.
 * A live wait (dialogue, or the select body box) paints its native box;
 * any other call is an observation paint of `page`, fully typed.
 */
/** The live Map show rect [camera+8..0xe] for the painted room (the
 *  Map_initVar @ 0x5c334 per-map derivation over the LIVE DP words): box
 *  modes 5..8 and the right-anchored X of modes 3/7/8 sit on this rect
 *  (EventMgr_drawText @ 0x3cd70/@ 0x3cbe8/@ 0x3c8d8 via Map_getShowX/Y/W/H),
 *  never the DP box. Falls back to the DP rect while the room background
 * @param {RoP2BootHostState} S
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 *  size is unstaged. */
export function dialogueShowRectImpl(S, lcdW, lcdH) {
  const { imageDimensions, scenario } = S;
  const dp = rop2DpRect(lcdW, lcdH);
  const dims = imageDimensions.get(rop2SceneBackdropId(scenario.byScene.get(S.currentSceneId)) ?? S.currentRoom?.imageId);
  if (!dims) return dp;
  const view = rop2MapViewRect(dims.w, dims.h, /** @type {any} */ (dp));
  return { x: view.showX, y: view.showY, w: view.showW, h: view.showH };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} live
 * @param {any} rawText
 * @param {any} page
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 */
export function dialogueBoxForPaintImpl(S, live, rawText, page, lcdW, lcdH) {
  const { dialogueBox, observationBox, session, syncDialogueBox } = S;
  let tb;
  if (live) {
    tb = syncDialogueBox().tb;
    if (dialogueBox.frameView && session.wait === 'select' && session.select?.timeoutFrame === true) tb = dialogueBox.frameView;
  } else {
    tb = observationBox(rawText, Math.max(0, page | 0), lcdW, lcdH);
  }
  // initTextBox ended the talk state (+0x7e = -1): EventMgr_Render skips
  // drawText (@0x3fbec) — no sheet, faces, name, glyphs, and no +0xbe decay.
  if (!tb || (live && tb.closed)) return null;
  return tb;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} rawText
 * @returns {any}
 */
export function paintDialogueImpl(S, rawText, { revealed = null, page = 0 } = {}) {
  const { canvas, dialogueBox, dialogueBoxForPaint, dialogueShowRect, fontRenderable, glyphFont, liveTextOwner, paintDialogueCloseUp, paintDialogueFace, paintDialogueNameBox, paintTextFrameChrome, paintTextMarker, policy, session } = S;
  const ctx = canvas();
  const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
  const lcdH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
  const owner = liveTextOwner();
  const onLive = owner !== null && owner.rawText === rawText;
  const live = onLive ? owner : null;
  const dsc = dialoguePaintDsc(session, dialogueBox, live);
  const noView = {
    drawn: 0, pageIndex: 0, pageCount: 0, hasMore: false, dsc,
    revealed: 0, revealComplete: true, face: null, nameBox: null, origin: null, popup: null, closeup: null,
  };
  if (typeof rawText !== 'string') return noView;
  const stagedBox = dialogueBoxForPaint(live, rawText, page, lcdW, lcdH);
  if (!stagedBox) return noView;
  const tb = previewDialogueBox(stagedBox, revealed);
  const plan = rop2TextBoxDrawPlan(tb, /** @type {any} */ ({ lcdW, lcdH, show: dialogueShowRect(lcdW, lcdH), policy }));
  // Render order screen-effect → close-up → text (@0x3fde0 → @0x3fdfc →
  // @0x3fe00): the room pass already painted, the close-up goes before the
  // faces/sheet/glyphs below, and the host overlays ride after this call.
  const closeup = live ? paintDialogueCloseUp(ctx, live, lcdW, lcdH) : null;
  const face = live ? paintDialogueFace(ctx, live, lcdW, lcdH) : null;
  if (plan.popup) paintRoP2PopupFrameStyle1(ctx, plan.popup);
  let nameBox = null;
  let chrome = null;
  if (plan.flag) {
    const sheet = ROP2_TEXTBOX_SHEET;
    // EventMgr_drawDscBox @0x39c18: the seven DM_FillRectAlphaRGB fills in
    // guest order (sheet.fills) at (60 - min(20*[+0xbe], 60))% — 565-exact.
    rop2DscBox(ctx, plan.frameY, sheet.alphaPct(dsc));
    if (live) nameBox = paintDialogueNameBox(ctx, live, dsc, lcdW, plan.frameY);
    if (live && S.hudArt) chrome = paintTextFrameChrome(ctx, S.hudArt);
  }
  let drawn = 0;
  if (fontRenderable && glyphFont) {
    const endingTitleContrast = ending15TitleContrast(session, live, plan.glyphs, policy);
    for (const g of plan.glyphs) {
      const ink = endingTitleContrast && g.color === '#ffffff' ? rop2GlyphInk('#000000') : rop2GlyphInk(g.color);
      glyphFont.drawGlyph(ctx, g.char, g.x, g.y, ink); // HF 565 pen (@0x52c88)
    }
    drawn = plan.glyphs.length;
  }
  const marker = paintTextMarker(ctx, plan.marker);
  return dialoguePaintView({ tb, plan, dsc, drawn, marker, chrome, face, nameBox, closeup });
}
