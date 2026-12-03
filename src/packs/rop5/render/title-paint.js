/** RoP5 Title (Form 44 `cGameMainMenuIntro`) layout, visibility, and panel painters.
 *
 * Implements the canonical 960x640 design-space uniform canvas transform (`P5-3`),
 * settled `StartUp` (`0x159574`) single-active-state group visibility (`P5-2`),
 * and the Form 44 `OnDraw` panel painters (`pnlBGLayer`, `pnlCharcterFace`,
 * `pnlChapterTitle`, `pnlPartNumber`, `pnlChapterNumber`, `pnlSummaryText_*`,
 * `pnlComlateRateText`, and `RightBottomBtn1/2`).
 *
 * @module render/rop5/title-paint
 */
import { getRoP5Text } from '../core/tables.js';
import { describeRoP5Cut, describeRoP5Frame, paintRoP5Frame, parseRoP5SpriteSet } from './sprite.js';

/** Canonical Pack-5 design framebuffer size (`1_43.bin` header 960x640). */
export const ROP5_DESIGN_SURFACE = Object.freeze({ width: 960, height: 640 });

const RBB_SPRITE_SET = 464;

function imageKey(imgSet, img) {
  return `${imgSet}/${img}`;
}

/**
 * Execute `fn` on `ctx2d` under a uniform scale mapping canonical
 * `(designW x designH)` design space onto the live backing canvas
 * `(canvas.width x canvas.height)`. Falls back to identity when `ctx2d`
 * lacks `setTransform` or backing canvas dimensions (unit mock contexts).
 */
export function rop5WithDesignTransform(ctx2d, designW, designH, fn) {
  const cw = ctx2d?.canvas?.width;
  const ch = ctx2d?.canvas?.height;
  const canTransform = typeof ctx2d?.setTransform === 'function'
    && Number.isFinite(cw) && cw > 0
    && Number.isFinite(ch) && ch > 0
    && Number.isFinite(designW) && designW > 0
    && Number.isFinite(designH) && designH > 0;
  if (!canTransform) return fn();
  ctx2d.save();
  try {
    ctx2d.setTransform(cw / designW, 0, 0, ch / designH, 0, 0);
    return fn();
  } finally {
    ctx2d.restore();
  }
}

function safePoolText(tables, offset) {
  if (!tables || !Number.isInteger(offset) || offset < 0) return '';
  try {
    return getRoP5Text(tables, 'pool', offset);
  } catch (err) {
    void err; // out-of-range offset stays blank rather than crashing title paint
    return '';
  }
}

/**
 * Read the Form 44 chapter art/text metadata from `SET_32` (`SUBCHAPTER`).
 * Offsets match `cGameMainMenuIntro` (`0x157e44`, `0x157dc4`, `0x158364`,
 * `0x158318`, `0x1582d0`, `0x15a544`).
 */
export function rop5IntroRowMeta(tables, chapterIdx = 0) {
  const sheet = tables?.sheets?.SET_32;
  if (!sheet || sheet.stride < 0x30 || sheet.count <= 0) return null;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  let foundRow = -1;
  let fallbackRow = -1;
  for (let r = 0; r < sheet.count; r += 1) {
    const o = r * sheet.stride;
    const idx = dv.getInt16(o + 0x00, true);
    const kind = dv.getInt16(o + 0x02, true);
    if (kind === 0) continue;
    if (fallbackRow < 0) fallbackRow = r;
    if (idx === chapterIdx) {
      foundRow = r;
      break;
    }
  }
  const row = foundRow >= 0 ? foundRow : fallbackRow;
  if (row < 0) return null;
  const o = row * sheet.stride;
  return Object.freeze({
    row,
    index: dv.getInt16(o + 0x00, true),
    kind: dv.getInt16(o + 0x02, true),
    bg: dv.getInt16(o + 0x0c, true),
    chNum: dv.getInt16(o + 0x0e, true),
    title: dv.getInt16(o + 0x10, true),
    face: dv.getInt16(o + 0x12, true),
    summaryOff: dv.getUint32(o + 0x14, true),
    summary: safePoolText(tables, dv.getUint32(o + 0x14, true)),
    startMap: dv.getInt16(o + 0x18, true),
    partNum: dv.getInt16(o + 0x2a, true),
    voiceId: dv.getInt16(o + 0x2e, true),
  });
}

/** Deduplicated valid sprite set IDs needed to paint `meta`'s Form 44 panels. */
export function rop5IntroPanelSpriteIds(meta) {
  if (!meta) return [];
  const raw = [meta.bg, meta.face, meta.title, meta.chNum, meta.partNum];
  return [...new Set(raw.filter((id) => Number.isInteger(id) && id >= 0))];
}

function collectSpriteDataParts(needKeys, parsed, dataIdx, allCuts, fail) {
  const data = parsed?.spriteDatas?.[dataIdx];
  if (!data) return;
  const cuts = allCuts ? data.cuts : data.cuts.slice(0, 1);
  for (const cut of cuts) {
    const frame = parsed.frames[cut.frame];
    if (!frame) {
      fail(`title hosts: sprite set ${parsed.setNo ?? '?'} data ${dataIdx} cut frame ${cut.frame} past ${parsed.frames.length}`);
    }
    for (const part of frame.parts) {
      needKeys.set(imageKey(parsed.header.imageSetNo, part.image), { set: parsed.header.imageSetNo, img: part.image });
    }
  }
}

/**
 * Load all Form 44 sprite sets (form sprite controls + active chapter OnDraw panels)
 * and resolve their needed image keys through `assets.loadImage`.
 */
export async function rop5LoadTitleSpriteAssets({
  form, introMeta, readBytes, assets, fail,
}) {
  const spriteCtrls = [];
  const collect = (control) => {
    if (control.kind === 3) spriteCtrls.push(control);
    for (const child of control.children) collect(child);
  };
  for (const top of form.children) collect(top);
  const formSetIds = [...new Set(spriteCtrls.map((c) => c.tail.spriteSetId))];
  const panelSetIds = rop5IntroPanelSpriteIds(introMeta);
  const spriteSetIds = [...new Set([...formSetIds, ...panelSetIds])].sort((a, b) => a - b);
  const spriteSetBytes = await Promise.all(
    spriteSetIds.map((id) => readBytes(`blobs/sprite.png/1_${id}.bin`)),
  );
  const spriteSets = new Map();
  for (let i = 0; i < spriteSetIds.length; i += 1) {
    const id = spriteSetIds[i];
    spriteSets.set(id, parseRoP5SpriteSet(spriteSetBytes[i], id, id === 969 ? { allowTrailing: true } : undefined));
  }
  const needKeys = new Map();
  for (const control of spriteCtrls) {
    const parsed = spriteSets.get(control.tail.spriteSetId);
    const { spriteIndex } = control.tail;
    if (spriteIndex < 0 || spriteIndex >= parsed.spriteDatas.length) {
      fail(`title hosts: sprite @${control.offset} set ${control.tail.spriteSetId} index ${spriteIndex} past ${parsed.spriteDatas.length} datas`);
    }
    collectSpriteDataParts(needKeys, parsed, spriteIndex, true, fail);
  }
  const rbbSet = spriteSets.get(RBB_SPRITE_SET);
  for (const rbbIdx of [3, 6, 7, 10, 11, 14]) collectSpriteDataParts(needKeys, rbbSet, rbbIdx, false, fail);
  for (const id of panelSetIds) {
    const parsed = spriteSets.get(id);
    const restIdx = id === introMeta?.partNum && parsed?.spriteDatas.length > 1 ? 1 : 0;
    collectSpriteDataParts(needKeys, parsed, restIdx, false, fail);
  }
  const images = new Map();
  const imagePaths = { 'hot-json': 0, container: 0 };
  const needEntries = [...needKeys.entries()];
  const loadedImages = await Promise.all(
    needEntries.map(([, { set, img }]) => assets.loadImage(set, img)),
  );
  for (let i = 0; i < needEntries.length; i += 1) {
    const image = loadedImages[i];
    imagePaths[image.path] = (imagePaths[image.path] ?? 0) + 1;
    images.set(needEntries[i][0], image);
  }
  return { spriteCtrls, spriteSets, images, imagePaths };
}

/**
 * Settled `cGameMainMenuIntro::StartUp` (`0x159574`) visible registered controls.
 * Ensures at most ONE state per `ROP5_INTRO_VIS_GROUPS` sprite group is active,
 * keeps offline-unneeded currency/voice controls hidden, and exposes `RBB2`
 * only when a non-clear continue save exists (`menu.b22d !== 0`).
 */
export function rop5IntroActiveRegs(menu, meta) {
  const kind = (menu?.b22c === 2 || menu?.b22c === 3)
    ? menu.b22c
    : ((meta?.kind === 2 || meta?.kind === 3) ? meta.kind : 1);
  const hasContinue = (menu?.b22d ?? 0) !== 0;
  const shown = new Set([
    0, // pnlBGLayer
    1, // g1 mid-stripe REST (464[31])
    4, // pnlCharcterFace
    5, // pnlChapterTitle
    kind === 1 ? 6 : 10, // g2 summary bar REST (464[28])
    kind === 1 ? 9 : 13, // pnlSummaryText_MainEP / SubEP
    14, // g0 Cancel REST (263[0])
    18, // g3 EPISODE banner REST (464[0])
    kind === 1 ? 26 : (kind === 2 ? 29 : 32), // g4 chapter badge REST
    35, // g6 completion badge REST (464[25])
    38, // pnlComlateRateText
    77, // pnlTutorial
    78, // RightBottomBtn1 visual panel
    79, // RightBottomBtn1 label panel
    94, // pnlTutorial2
    96, // touch root container
    97, // pnlTouch_CancelBtn
    98, // pnlTouch_RightBottomBtn1
  ]);
  if (kind === 1) {
    shown.add(21); // pnlPartNumber
    shown.add(22); // g5 gold part corner REST (464[44])
    shown.add(25); // pnlChapterNumber
  }
  if (hasContinue) {
    shown.add(80); // RightBottomBtn2 visual panel
    shown.add(81); // RightBottomBtn2 label panel
    shown.add(99); // pnlTouch_RightBottomBtn2
  }
  return shown;
}

function buildSpriteParts(parsed, setId, dataIdx, cutIdx, pt, images) {
  if (!parsed) return null;
  const data = parsed.spriteDatas?.[dataIdx];
  if (!data || !data.cuts?.length) return null;
  const cut = data.cuts[Math.min(cutIdx, data.cuts.length - 1)];
  const planned = describeRoP5Cut(parsed, pt, cut, { set: setId, flipArg: 0 });
  if (!planned) return null;
  const dims = {
    get: (i) => {
      const found = images.get(imageKey(parsed.header.imageSetNo, i));
      return found ? { w: found.w, h: found.h } : null;
    },
  };
  const framed = describeRoP5Frame(parsed, planned.frameIdx, {
    mode: 'fx',
    set: setId,
    fx: planned.fx,
    flipXbit: planned.flipXbit,
    pt,
    extra: planned.cutExtra,
    images: dims,
  });
  let missingImages = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const parts = framed.parts.map((part) => {
    const key = imageKey(parsed.header.imageSetNo, part.image);
    const img = images.get(key);
    if (!img) missingImages += 1;
    const w = img ? img.w : 0;
    const h = img ? img.h : 0;
    if (part.x < minX) minX = part.x;
    if (part.y < minY) minY = part.y;
    if (part.x + w > maxX) maxX = part.x + w;
    if (part.y + h > maxY) maxY = part.y + h;
    return { ...part, image: key };
  });
  const bounds = parts.length > 0 && Number.isFinite(minX)
    ? { minX, minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) }
    : { minX: 0, minY: 0, w: 1, h: 1 };
  return { parts, frame: planned.frameIdx, bounds, missingImages };
}

function panelSpriteCall({ reg, role, setId, dataIdx, rect, ctx, fitMode = 'none' }) {
  if (!Number.isInteger(setId) || setId < 0) return null;
  const parsed = ctx.spriteSets.get(setId);
  if (!parsed) return null;
  const built = buildSpriteParts(parsed, setId, dataIdx, 0, { x: 0, y: 0 }, ctx.images);
  if (!built || built.parts.length === 0) return null;
  let scale = 1;
  let drawX = ctx.origin.x + rect.x;
  let drawY = ctx.origin.y + rect.y;
  if (fitMode === 'cover') {
    scale = Math.max(rect.w / built.bounds.w, rect.h / built.bounds.h);
    drawX = ctx.origin.x + rect.x + Math.round((rect.w - built.bounds.w * scale) / 2);
    drawY = ctx.origin.y + rect.y + Math.round((rect.h - built.bounds.h * scale) / 2);
  } else if (fitMode === 'fit-height') {
    scale = Math.min(1, rect.h / built.bounds.h);
    drawX = ctx.origin.x + rect.x;
    drawY = ctx.origin.y + rect.y + Math.max(0, Math.round(rect.h - built.bounds.h * scale));
  }
  return {
    kind: 'panel-sprite',
    reg,
    role,
    set: setId,
    index: dataIdx,
    cut: 0,
    frame: built.frame,
    x: drawX,
    y: drawY,
    scaleX: scale,
    scaleY: scale,
    rect: { ...rect },
    parts: built.parts,
    missingImages: built.missingImages,
  };
}

function panelMetaCall(reg, rect, ctx) {
  const meta = ctx.introMeta;
  if (!meta) return null;
  if (reg === 0) return panelSpriteCall({ reg, role: 'pnlBGLayer', setId: meta.bg, dataIdx: 0, rect, ctx, fitMode: 'cover' });
  if (reg === 4) return panelSpriteCall({ reg, role: 'pnlCharcterFace', setId: meta.face, dataIdx: 0, rect, ctx, fitMode: 'fit-height' });
  if (reg === 5) return panelSpriteCall({ reg, role: 'pnlChapterTitle', setId: meta.title, dataIdx: 0, rect, ctx });
  if (reg === 21) {
    const parsed = ctx.spriteSets.get(meta.partNum);
    const dataIdx = parsed && parsed.spriteDatas.length > 1 ? 1 : 0;
    return panelSpriteCall({ reg, role: 'pnlPartNumber', setId: meta.partNum, dataIdx, rect, ctx });
  }
  if (reg === 25) return panelSpriteCall({ reg, role: 'pnlChapterNumber', setId: meta.chNum, dataIdx: 0, rect, ctx });
  return null;
}

function panelRbbCall(reg, rect, ctx) {
  if (reg === 78) {
    const base = ctx.menu.b22d !== 0 ? 11 : (ctx.menu.b22e !== 0 ? 7 : 3);
    const dataIdx = base + (ctx.rbbPressed === 1 ? 3 : 0);
    return panelSpriteCall({ reg, role: 'RightBottomBtn1', setId: RBB_SPRITE_SET, dataIdx, rect, ctx });
  }
  if (reg === 80) {
    const base = ctx.menu.b22e !== 0 ? 7 : 3;
    const dataIdx = base + (ctx.rbbPressed === 2 ? 3 : 0);
    return panelSpriteCall({ reg, role: 'RightBottomBtn2', setId: RBB_SPRITE_SET, dataIdx, rect, ctx });
  }
  return null;
}

/**
 * Build a paintable Form 44 `OnDraw` / RBB panel call for registered panel `reg`.
 * Returns `null` for structural container panels with no custom draw.
 */
export function rop5IntroPanelDrawCall(reg, rect, ctx) {
  const spriteCall = panelMetaCall(reg, rect, ctx) ?? panelRbbCall(reg, rect, ctx);
  if (spriteCall) return spriteCall;
  const meta = ctx.introMeta;
  if ((reg === 9 || reg === 13) && meta?.summary) {
    return {
      kind: 'panel-text',
      reg,
      role: reg === 9 ? 'pnlSummaryText_MainEP' : 'pnlSummaryText_SubEP',
      rect: { x: ctx.origin.x + rect.x, y: ctx.origin.y + rect.y, w: rect.w, h: rect.h },
      text: meta.summary,
      fontSize: 18,
      lineHeight: 28,
      align: 'left',
      fill: '#f2f4f8',
      outline: '#0b0e14',
    };
  }
  if (reg === 38) {
    const pct = Number.isFinite(ctx.completionRate) ? Math.max(0, Math.min(100, Math.round(ctx.completionRate))) : 0;
    return {
      kind: 'panel-text',
      reg,
      role: 'pnlComlateRateText',
      rect: { x: ctx.origin.x + rect.x, y: ctx.origin.y + rect.y, w: rect.w, h: rect.h },
      text: `${pct}%`,
      fontSize: 15,
      lineHeight: 20,
      align: 'center',
      fill: '#f4e8c1',
      outline: '#0b0e14',
    };
  }
  return null;
}

function wrapLines(ctx2d, text, maxWidth) {
  const paragraphs = String(text ?? '').split(/\r?\n/);
  const lines = [];
  const canMeasure = typeof ctx2d.measureText === 'function' && maxWidth > 0;
  for (const para of paragraphs) {
    if (!canMeasure || !para) {
      lines.push(para);
      continue;
    }
    let cur = '';
    for (const ch of para) {
      const next = cur + ch;
      if (cur && ctx2d.measureText(next).width > maxWidth) {
        lines.push(cur);
        cur = ch === ' ' ? '' : ch;
      } else {
        cur = next;
      }
    }
    if (cur || para.length === 0) lines.push(cur);
  }
  return lines;
}

function paintPanelText(ctx2d, call) {
  if (typeof ctx2d.fillText !== 'function') return 0;
  ctx2d.save();
  try {
    ctx2d.font = `bold ${call.fontSize}px "RoP5NanumGothic", sans-serif`;
    ctx2d.textBaseline = 'top';
    ctx2d.textAlign = call.align === 'center' ? 'center' : 'left';
    const padX = call.align === 'center' ? 0 : 12;
    const maxW = Math.max(16, call.rect.w - padX * 2);
    const lines = wrapLines(ctx2d, call.text, maxW);
    const totalH = lines.length * call.lineHeight;
    const baseX = call.align === 'center'
      ? call.rect.x + Math.round(call.rect.w / 2)
      : call.rect.x + padX;
    const baseY = call.rect.y + Math.max(0, Math.round((call.rect.h - totalH) / 2));
    for (let i = 0; i < lines.length; i += 1) {
      const y = baseY + i * call.lineHeight;
      if (typeof ctx2d.strokeText === 'function') {
        ctx2d.lineWidth = 3;
        ctx2d.strokeStyle = call.outline;
        ctx2d.strokeText(lines[i], baseX, y);
      }
      ctx2d.fillStyle = call.fill;
      ctx2d.fillText(lines[i], baseX, y);
    }
    return lines.length > 0 ? 1 : 0;
  } finally {
    ctx2d.restore();
  }
}

/** Paint a Form 44 `drawList()` onto `ctx2d` under canonical 960x640 scaling. */
export function rop5PaintTitleCalls(ctx2d, list, drawables) {
  const designW = list.designSize?.width ?? ROP5_DESIGN_SURFACE.width;
  const designH = list.designSize?.height ?? ROP5_DESIGN_SURFACE.height;
  let painted = 0;
  let panels = 0;
  let missing = 0;
  const lookup = (key) => {
    const found = drawables.get(key) ?? null;
    if (!found) missing += 1;
    return found;
  };
  rop5WithDesignTransform(ctx2d, designW, designH, () => {
    if (typeof ctx2d.fillRect === 'function') {
      ctx2d.fillStyle = '#000000';
      ctx2d.fillRect(0, 0, designW, designH);
    }
    for (const call of list.calls) {
      if (call.kind === 'sprite' && call.parts) {
        painted += paintRoP5Frame(ctx2d, { parts: call.parts }, { image: lookup });
      } else if (call.kind === 'panel-sprite' && call.parts) {
        ctx2d.save();
        try {
          ctx2d.translate(call.x, call.y);
          if (call.scaleX !== 1 || call.scaleY !== 1) ctx2d.scale(call.scaleX, call.scaleY);
          painted += paintRoP5Frame(ctx2d, { parts: call.parts }, { image: lookup });
        } finally {
          ctx2d.restore();
        }
      } else if (call.kind === 'panel-text') {
        painted += paintPanelText(ctx2d, call);
      } else {
        panels += 1;
      }
    }
  });
  return { painted, skipped: { panels, missing } };
}
