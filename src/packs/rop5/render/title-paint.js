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
import { ROP5_TEXT_OUTLINE_WIDTH } from './text.js';
import { ROP5_FONT_SLOTS, paintRop5TextBlock } from './typography.js';

/** Canonical Pack-5 design framebuffer size (`1_43.bin` header 960x640). */
export const ROP5_DESIGN_SURFACE = Object.freeze({ width: 960, height: 640 });

const RBB_SPRITE_SET = 464;
const ROP5_COMPOSITE_CACHE_LIMIT = 64;
const ROP5_COMPOSITE_CACHE = new Map();

/**
 * `1_43.bin` RightBottom button geometry (authored 960x640 anchor 0x88 =
 * right|bottom). `panel` is the registered visual panel (reg 78/80, 339x101);
 * `touch` is the wired click panel (reg 98/99, 339x59). The sprite frames are
 * only 140x29 tall at the panel's top edge, so the touch rows are the clean
 * visual/hover band and they leave a 29px gap when save data shows both.
 */
export const ROP5_INTRO_RBB = Object.freeze({
  1: Object.freeze({
    panel: Object.freeze({ x: -339, y: -106, w: 339, h: 101 }),
    touch: Object.freeze({ x: -339, y: -84, w: 339, h: 59 }),
  }),
  2: Object.freeze({
    panel: Object.freeze({ x: -339, y: -194, w: 339, h: 101 }),
    touch: Object.freeze({ x: -339, y: -172, w: 339, h: 59 }),
  }),
});

/** Native anchored rect for RightBottomBtn1 (`which=1`) / Btn2 (`which=2`). */
export function rop5IntroRbbRect(which, part = 'panel', surface = null) {
  const spec = ROP5_INTRO_RBB[which === 2 ? 2 : 1];
  const box = spec[part === 'touch' ? 'touch' : 'panel'];
  const w = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : ROP5_DESIGN_SURFACE.width;
  const h = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : ROP5_DESIGN_SURFACE.height;
  return Object.freeze({ x: w + box.x, y: h + box.y, w: box.w, h: box.h });
}

/** Vertical gap between the two native touch rows (Btn2 bottom -> Btn1 top). */
export function rop5IntroRbbGap(surface = null) {
  const top = rop5IntroRbbRect(2, 'touch', surface);
  const bottom = rop5IntroRbbRect(1, 'touch', surface);
  return bottom.y - (top.y + top.h);
}

function intersectRect(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  if (right <= x || bottom <= y) return null;
  return { x, y, w: right - x, h: bottom - y };
}

/**
 * Hover band for an Intro panel. RBB1/RBB2 use the intersection of the
 * registered panel with its native touch row, so the two hover glows can never
 * overlap and the vertical gap stays the authored 29px (`P5-UI-25`).
 */
export function rop5IntroHoverRect(reg, rect, surface = null) {
  if (!rect) return null;
  if (reg === 78) return intersectRect(rect, rop5IntroRbbRect(1, 'touch', surface)) ?? { ...rect };
  if (reg === 80) return intersectRect(rect, rop5IntroRbbRect(2, 'touch', surface)) ?? { ...rect };
  return { ...rect };
}

/** Desktop hover treatment: cool glow tint + bright 1px ring. */
export const ROP5_INTRO_HOVER_STYLE = Object.freeze({
  fill: 'rgba(143,216,255,0.22)',
  ring: 'rgba(175,233,255,0.85)',
  inset: 1,
  lineWidth: 1,
});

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

function rowsDataView(rows) {
  if (!rows) return null;
  if (rows instanceof DataView) return rows;
  if (ArrayBuffer.isView(rows)) return new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  if (rows instanceof ArrayBuffer) return new DataView(rows);
  if (Array.isArray(rows)) return new DataView(new Uint8Array(rows).buffer);
  return null;
}

function readSet39Text(tables, row) {
  const sheet = tables?.sheets?.SET_39;
  if (!sheet || sheet.stride !== 4) return null;
  const dv = rowsDataView(sheet.rows);
  if (!dv) return null;
  const rawCount = Number(sheet.count);
  const count = Number.isInteger(rawCount) ? rawCount : Math.floor(dv.byteLength / 4);
  if (row < 0 || row >= count || row * 4 + 4 > dv.byteLength) return null;
  try {
    const off = dv.getUint32(row * sheet.stride, true);
    const text = getRoP5Text(tables, 'pool', off);
    return typeof text === 'string' ? text : null;
  } catch {
    return null;
  }
}

/**
 * Native `DrawTitleGameVer` (`@0x177940`) paints `GetAppVersionStr()`
 * (`'1.0.0'` in the APK, N024 of `title_b_idle`), never a SET_39 string.
 * The SET_39 rows (267+1 = `'v 20'` in the shipped tables) are kept only
 * as a legacy text source: an explicit `appVersion` wins, a meaningful
 * SET_39 join is preserved, and the `'v 20'`/empty/missing placeholder
 * formats as the app version unless `useAppVersion: false` opts out.
 */
const TITLE_APP_VERSION_FALLBACK = '1.0.0';
const TITLE_VERSION_TABLE_PLACEHOLDER = 'v 20';

function titleVersionText(tables, opts = {}) {
  const rawAppVersion = typeof opts === 'string' ? opts : (opts?.appVersion ?? opts?.version);
  const appVersion = typeof rawAppVersion === 'string' ? rawAppVersion.trim() : '';
  if (appVersion) return appVersion;
  const prefix = readSet39Text(tables, 267);
  const suffix = readSet39Text(tables, 1);
  const joined = prefix === null || suffix === null ? '' : `${prefix}${suffix}`;
  if (joined.trim() !== '' && joined !== TITLE_VERSION_TABLE_PLACEHOLDER) return joined;
  if (opts?.useAppVersion === false) {
    return joined.trim() !== '' ? joined : TITLE_VERSION_TABLE_PLACEHOLDER;
  }
  return TITLE_APP_VERSION_FALLBACK;
}

/** Form 53/54 `reg 23` (`pnlVersion`) text call: DrawTitleGameVer @0x177940. */
export function rop5TitleVersionDrawCall(reg, rect, tables, opts = {}) {
  const x = Number.isFinite(rect?.x) ? rect.x : 10;
  const y = Number.isFinite(rect?.y) ? rect.y : 5;
  const w = Number.isFinite(rect?.w) && rect.w > 0 ? rect.w : 940;
  const h = Number.isFinite(rect?.h) && rect.h > 0 ? rect.h : 32;
  return {
    kind: 'panel-text',
    reg,
    role: 'pnlVersion',
    rect: { x, y, w, h },
    text: titleVersionText(tables, opts),
    fontSlot: 1,
    fontSize: ROP5_FONT_SLOTS.slot1.size,
    lineHeight: ROP5_FONT_SLOTS.slot1.height,
    align: 'center',
    valign: 'middle',
    fill: '#adbdb2',
    outline: '#edefee',
  };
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
    collectSpriteDataParts(needKeys, parsed, 0, false, fail);
    // Part/title rest panels paint data 1 when present (e.g. SET_545 opaque
    // white title); preload that cut's images too so nothing paints missing.
    const isRestPanel = id === introMeta?.partNum || id === introMeta?.title;
    if (isRestPanel && parsed?.spriteDatas.length > 1) {
      collectSpriteDataParts(needKeys, parsed, 1, false, fail);
    }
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
  const kind = (menu?.b22c === 1 || menu?.b22c === 2 || menu?.b22c === 3)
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
    61, // voice badge sprite REST (464[58], native N028..N030)
    64, // voice badge text ('음성 적용중', native N031)
    77, // pnlTutorial
    78, // RightBottomBtn1 visual panel
    79, // RightBottomBtn1 label panel
    94, // pnlTutorial2
    96, // touch root container
    97, // pnlTouch_CancelBtn
    98, // pnlTouch_RightBottomBtn1
  ]);
  if (kind === 1) {
    shown.add(35); // g6 completion badge REST (464[25])
    shown.add(38); // pnlComlateRateText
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
  const planned = describeRoP5Cut(parsed, pt, cut, { set: setId, flipArg: 0, dataUnknown1: data.unknown1 });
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
    return { ...part, image: key, rawImageIdx: part.image };
  });
  const bounds = parts.length > 0 && Number.isFinite(minX)
    ? { minX, minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) }
    : { minX: 0, minY: 0, w: 1, h: 1 };
  return { parts, frame: planned.frameIdx, bounds, missingImages };
}

function runtimeAnimOf(ctx, slot) {
  if (!slot || !ctx?.runtimeAnims) return null;
  const anims = ctx.runtimeAnims;
  if (typeof anims.get === 'function') return anims.get(slot) ?? null;
  return anims[slot] ?? null;
}

function resolvePanelSpriteAnim(ctx, { slot, dataIdx, useRuntime }) {
  const live = useRuntime === false ? null : runtimeAnimOf(ctx, slot);
  if (!live) return { dataIdx, cutIdx: 0 };
  const chosenDataIdx = Number.isInteger(live.dataIdx) ? live.dataIdx : dataIdx;
  let liveCut = 0;
  if (Number.isInteger(live.cutIdx)) liveCut = live.cutIdx;
  else if (Number.isInteger(live.anim?.cutIdx)) liveCut = live.anim.cutIdx;
  return { dataIdx: chosenDataIdx, cutIdx: Math.max(0, liveCut) };
}

function panelSpriteBgHeight(ctx, rect) {
  if (Number.isFinite(ctx.surface?.height) && ctx.surface.height > 0) return ctx.surface.height;
  if (Number.isFinite(rect.h) && rect.h > 0) return rect.h;
  return ROP5_DESIGN_SURFACE.height;
}

// [P5-G20] integer snap: the panel origin and the cover/fit scale land on
// device integers (scale on a 1/256 grid). A fractional origin/scale put
// split-tile borders (the face sprite's dy=0/dy=400 tiles, the BG mosaic
// rows) at fractional device pixels, and the resampling between tiles
// read as a 1px dark seam + dimmed title art.
function resolvePanelSpriteAnchor(ctx, rect, bounds, fitMode) {
  const originX = Number.isFinite(ctx.origin?.x) ? ctx.origin.x : 0;
  const originY = Number.isFinite(ctx.origin?.y) ? ctx.origin.y : 0;
  const baseX = originX + rect.x;
  const baseY = originY + rect.y;
  let scale = 1;
  let drawX = Math.round(baseX);
  let drawY = Math.round(baseY);
  if (fitMode === 'cover') {
    scale = Math.max(rect.w / bounds.w, rect.h / bounds.h);
    drawX = Math.round(baseX + (rect.w - bounds.w * scale) / 2);
    drawY = Math.round(baseY + (rect.h - bounds.h * scale) / 2);
  } else if (fitMode === 'fit-height') {
    scale = Math.min(1, rect.h / bounds.h);
    drawY = Math.round(baseY + Math.max(0, rect.h - bounds.h * scale));
  } else if (fitMode === 'center-y') {
    // 1:1 unscaled: bottom-align when the portrait fits, centre when it
    // overflows (a 633x768 portrait on a 640px panel lands at y=-64).
    const offsetY = rect.h >= bounds.h
      ? rect.h - bounds.h
      : ((rect.h - bounds.h) >> 1);
    drawY = Math.round(baseY + offsetY);
  } else if (fitMode === 'bg') {
    // cGameMainMenu_BackGround::Draw @0x157380: viewH/768 uniform scale at
    // integer percent (640 -> 83%: 425px tiles), centred on both axes so
    // the 1536x768 backdrop lands at (-157, 1) on the 960x640 surface.
    const viewH = panelSpriteBgHeight(ctx, rect);
    scale = Math.round((viewH / 768) * 100) / 100;
    drawX = Math.round(baseX + (rect.w - bounds.w * scale) / 2);
    drawY = Math.round(baseY + (rect.h - bounds.h * scale) / 2);
  }
  if (fitMode !== 'bg') scale = Math.round(scale * 256) / 256;
  return { drawX, drawY, scale };
}

function panelSpriteCall({ reg, role, slot, setId, dataIdx, rect, ctx, fitMode, useRuntime }) {
  if (!Number.isInteger(setId) || setId < 0) return null;
  const parsed = ctx.spriteSets.get(setId);
  if (!parsed) return null;
  const anim = resolvePanelSpriteAnim(ctx, { slot, dataIdx, useRuntime });
  const built = buildSpriteParts(parsed, setId, anim.dataIdx, anim.cutIdx, { x: 0, y: 0 }, ctx.images);
  if (!built) return null;
  const { drawX, drawY, scale } = resolvePanelSpriteAnchor(ctx, rect, built.bounds, fitMode);
  const clipBox = rop5PanelTextBox(rect);
  return {
    kind: 'panel-sprite',
    reg,
    role,
    set: setId,
    index: anim.dataIdx,
    cut: anim.cutIdx,
    frame: built.frame,
    x: drawX,
    y: drawY,
    scaleX: scale,
    scaleY: scale,
    rect: { ...rect },
    // Native panel sprites draw clipped to the anchored panel rect
    // (e.g. RBB `[621, 534, 339, 101]`, part number `[0, 0, 187, 64]`).
    clip: {
      x: (Number.isFinite(ctx.origin?.x) ? ctx.origin.x : 0) + clipBox.x,
      y: (Number.isFinite(ctx.origin?.y) ? ctx.origin.y : 0) + clipBox.y,
      w: clipBox.w,
      h: clipBox.h,
    },
    bounds: { ...built.bounds },
    parts: built.parts,
    missingImages: built.missingImages,
  };
}

/**
 * Appear-seed data fallback for a meta panel when no runtime anim is live:
 * the native settled `StartUp` capture (tick 145) still shows the appear
 * legs at cut 0 (face 472:1, title 545:2, chapter 512:1 — slide/fade FX at
 * alpha 10 in the part links). Falls back to the rest data when the parsed
 * set lacks the appear data (unit fixtures), then to data 0.
 */
function appearDataIdx(parsed, appearIdx, restIdx) {
  const len = parsed?.spriteDatas?.length ?? 0;
  if (appearIdx < len) return appearIdx;
  return restIdx < len ? restIdx : 0;
}

function panelMetaCall(reg, rect, ctx) {
  const meta = ctx.introMeta;
  if (!meta) return null;
  if (reg === 0) return panelSpriteCall({ reg, role: 'pnlBGLayer', setId: meta.bg, dataIdx: 0, rect, ctx, fitMode: 'bg' });
  if (reg === 4) {
    const dataIdx = appearDataIdx(ctx.spriteSets.get(meta.face), 1, 0);
    return panelSpriteCall({ reg, role: 'pnlCharcterFace', slot: 'face', setId: meta.face, dataIdx, rect, ctx, fitMode: 'center-y' });
  }
  if (reg === 5) {
    // SET_545 appear data 2 (fade/slide-in seed, alpha 10); rest data 1 is
    // the opaque-white title, data 0 is pitch black.
    const dataIdx = appearDataIdx(ctx.spriteSets.get(meta.title), 2, 1);
    return panelSpriteCall({ reg, role: 'pnlChapterTitle', slot: 'title', setId: meta.title, dataIdx, rect, ctx });
  }
  if (reg === 21) {
    // Fallback (no live runtime anim, e.g. the static settled frame) is
    // appear-seed data 0, whose first cut is the empty frame the numeral
    // slides in from, so no 976 glyph draws there. The stepped live
    // runtime anim (`976:0` appear -> `976:1` rest) rides when present:
    // at tick 45 the native frame draws `976:1:0` at (102, 14).
    return panelSpriteCall({ reg, role: 'pnlPartNumber', slot: 'partNum', setId: meta.partNum, dataIdx: 0, rect, ctx });
  }
  if (reg === 25) {
    const dataIdx = appearDataIdx(ctx.spriteSets.get(meta.chNum), 1, 0);
    return panelSpriteCall({ reg, role: 'pnlChapterNumber', slot: 'chNum', setId: meta.chNum, dataIdx, rect, ctx });
  }
  return null;
}

function panelRbbCall(reg, rect, ctx) {
  const surface = ctx.surface && Number.isFinite(ctx.surface.width) ? ctx.surface : null;
  const nativeRect = (which) => (surface ? rop5IntroRbbRect(which, 'panel', surface) : rect);
  // Fallback (no live runtime anim) is the appear-seed data (base+1): the
  // settled Ep1 `StartUp` capture shows 464:4 cut 0 for b22d===0 at
  // (+170, 0) with link alpha 20/10, matching native N032..N033.
  if (reg === 78) {
    const base = (ctx.menu?.b22d ?? 0) !== 0 ? 11 : ((ctx.menu?.b22e ?? 0) !== 0 ? 7 : 3);
    const pressed = ctx.rbbPressed === 1;
    const dataIdx = pressed ? base + 3 : base + 1;
    // The stepped live runtime anim rides appear -> rest -> disappear
    // when not pressed (tick 45: rest `464:3` cut 17, three parts with
    // the lighter glow); without it the panel falls back to the
    // appear-seed data (base+1) cut 0 of the settled static frame.
    const live = runtimeAnimOf(ctx, 'rbb1');
    return panelSpriteCall({
      reg, role: 'RightBottomBtn1', slot: 'rbb1', setId: RBB_SPRITE_SET, dataIdx,
      rect: nativeRect(1), ctx, useRuntime: !pressed && live !== null,
    });
  }
  if (reg === 80) {
    const base = (ctx.menu?.b22e ?? 0) !== 0 ? 7 : 3;
    const pressed = ctx.rbbPressed === 2;
    const dataIdx = pressed ? base + 3 : base + 1;
    const live = runtimeAnimOf(ctx, 'rbb2');
    return panelSpriteCall({
      reg, role: 'RightBottomBtn2', slot: 'rbb2', setId: RBB_SPRITE_SET, dataIdx,
      rect: nativeRect(2), ctx, useRuntime: !pressed && live !== null,
    });
  }
  return null;
}

/**
 * Native `N31` voice-badge text box: 123x24 centred in the 123x32 panel
 * (`episode_intro_startup` clip `[0, 571, 123, 32]`, align 18), so the
 * centre stays at (61.5, 587) on the 960x640 surface.
 */
function voiceBadgeTextRect(rect, ctx) {
  const originX = Number.isFinite(ctx?.origin?.x) ? ctx.origin.x : 0;
  const originY = Number.isFinite(ctx?.origin?.y) ? ctx.origin.y : 0;
  const panel = rop5PanelTextBox(rect);
  const panelW = panel.w > 0 ? panel.w : 123;
  const panelH = panel.h > 0 ? panel.h : 32;
  const textW = Math.min(panelW, 123);
  const textH = Math.min(panelH, 24);
  return {
    x: originX + panel.x + (panelW - textW) / 2,
    y: originY + panel.y + (panelH - textH) / 2,
    w: textW,
    h: textH,
  };
}

/**
 * Build a paintable Form 44 `OnDraw` / RBB panel call for registered panel `reg`.
 * Returns `null` for structural container panels with no custom draw.
 */
export function rop5IntroPanelDrawCall(reg, rect, ctx) {
  const spriteCall = panelMetaCall(reg, rect, ctx) ?? panelRbbCall(reg, rect, ctx);
  if (spriteCall) return spriteCall;
  if (reg === 95) return panelFadeOutCall(reg, rect, ctx);
  const meta = ctx.introMeta;
  if ((reg === 9 || reg === 13) && meta?.summary) {
    const summaryFont = ctx.smallUi === true ? ROP5_FONT_SLOTS.slot0.small : ROP5_FONT_SLOTS.slot0.big;
    const box = { x: ctx.origin.x + rect.x, y: ctx.origin.y + rect.y, w: rect.w, h: rect.h };
    return {
      kind: 'panel-text',
      reg,
      role: reg === 9 ? 'pnlSummaryText_MainEP' : 'pnlSummaryText_SubEP',
      rect: box,
      // Multiline summary draws under the exact anchored panel clip
      // (`[315, 231, 645, 141]`), not the text block's padded clip.
      clip: { ...box },
      text: meta.summary,
      fontSize: summaryFont.size,
      lineHeight: summaryFont.height,
      align: 'left',
      fill: '#b8b8b8',
      outline: '#000000',
    };
  }
  if (reg === 64) {
    // Voice-applied badge text (native N31: slot1, #878787 on #000000,
    // 123x24 box centred at (61.5, 587) in the 123x32 panel).
    return {
      kind: 'panel-text',
      reg,
      role: 'pnlVoiceBadgeText',
      rect: voiceBadgeTextRect(rect, ctx),
      text: '음성 적용중',
      fontSize: ROP5_FONT_SLOTS.slot1.size,
      lineHeight: ROP5_FONT_SLOTS.slot1.height,
      align: 'center',
      valign: 'middle',
      fill: '#878787',
      outline: '#000000',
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
      fontSize: 20,
      lineHeight: 20,
      align: 'center',
      fill: '#ffffff',
      outline: '#000000',
    };
  }
  return null;
}

function panelFadeOutCall(reg, rect, ctx) {
  const pct = Number(ctx?.fadeOutAlpha);
  if (!Number.isFinite(pct) || pct <= 0) return null;
  const ox = Number.isFinite(ctx?.origin?.x) ? ctx.origin.x : 0;
  const oy = Number.isFinite(ctx?.origin?.y) ? ctx.origin.y : 0;
  const box = rop5PanelTextBox(rect);
  return {
    kind: 'fade',
    reg,
    role: 'pnlFadeOut',
    rect: { x: ox + box.x, y: oy + box.y, w: box.w, h: box.h },
    fill: '#000000',
    alpha: Math.min(1, Math.max(0, pct / 100)),
  };
}

function rop5PanelTextKind(call) {
  if (call.reg === 9 || call.reg === 13
    || call.role === 'pnlSummaryText_MainEP' || call.role === 'pnlSummaryText_SubEP') {
    return 'summary';
  }
  if (call.reg === 78 || call.reg === 79 || call.reg === 80 || call.reg === 81
    || call.role === 'RightBottomBtn1' || call.role === 'RightBottomBtn2') {
    return 'rbb';
  }
  return 'other';
}

function rop5PanelTextFont(kind, call, smallUi) {
  if (kind !== 'summary' && kind !== 'rbb') {
    const base = ROP5_FONT_SLOTS.slot1;
    const rawSize = Number(call.fontSize);
    const size = Number.isFinite(rawSize) && rawSize > 0 ? Math.max(1, Math.round(rawSize)) : base.size;
    if (size === base.size) return base;
    const rawHeight = Number(call.lineHeight);
    const height = Number.isFinite(rawHeight) && rawHeight > 0
      ? Math.max(size, Math.round(rawHeight))
      : size;
    return { ...base, size, height, baselineOffset: Math.round(size * 0.9) };
  }
  const big = ROP5_FONT_SLOTS.slot0.big;
  const small = ROP5_FONT_SLOTS.slot0.small;
  const boxH = Number(call.rect?.h);
  const tightBox = Number.isFinite(boxH) && boxH > 0 && boxH < big.height;
  const smallRequested = smallUi === true
    || call.smallUi === true
    || call.fontSize === small.size
    || call.lineHeight === small.height;
  return smallRequested || tightBox ? small : big;
}

function rop5PanelTextColors(kind, call) {
  if (kind === 'summary') return { fill: '#b8b8b8', outline: '#000000' };
  if (kind === 'rbb') return { fill: '#ffffff', outline: '#764500' };
  const fill = typeof call.fill === 'string' ? call.fill : '#ffffff';
  const outline = call.outline === undefined ? '#000000' : call.outline;
  return { fill, outline };
}

function rop5PanelTextMaxLines(boxH, fontSpec) {
  const height = Number.isFinite(fontSpec?.height) && fontSpec.height > 0
    ? fontSpec.height
    : Number(fontSpec?.size) || 0;
  const gap = Number.isFinite(fontSpec?.lineHeight) && fontSpec.lineHeight > 0 ? fontSpec.lineHeight : 0;
  const pitch = height + gap;
  if (!Number.isFinite(boxH) || boxH <= 0 || !(height > 0) || !(pitch > 0)) return 0;
  if (boxH < height) return 1;
  return Math.max(1, Math.floor((boxH - height) / pitch) + 1);
}

function rop5PanelTextBox(rect) {
  const r = rect && typeof rect === 'object' ? rect : {};
  const x = Number(r.x);
  const y = Number(r.y);
  const w = Number(r.w);
  const h = Number(r.h);
  return {
    x: Number.isFinite(x) ? x : 0,
    y: Number.isFinite(y) ? y : 0,
    w: Number.isFinite(w) && w > 0 ? w : 0,
    h: Number.isFinite(h) && h > 0 ? h : 0,
  };
}

function rop5PanelTextAlign(align) {
  if (align === 'center') return 'center';
  if (align === 'right') return 'right';
  return 'left';
}

function paintPanelText(ctx2d, call, opts = {}) {
  if (typeof ctx2d.fillText !== 'function') return 0;
  const baseBox = rop5PanelTextBox(call.rect);
  const kind = rop5PanelTextKind(call);
  // __DrawRightBottomBtnText @0x15a5bc draws right-aligned inside the box
  // minus its 50px right padding (x + w = 910 on regs 79/81).
  const box = kind === 'rbb'
    ? { ...baseBox, w: Math.max(1, baseBox.w - 50) }
    : baseBox;
  const font = rop5PanelTextFont(kind, call, opts.smallUi === true);
  const colors = rop5PanelTextColors(kind, call);
  const isSummary = kind === 'summary';
  const maxLines = isSummary
    ? Math.max(4, rop5PanelTextMaxLines(box.h, font))
    : rop5PanelTextMaxLines(box.h, font);
  const clip = isSummary ? false : box.w > 0 && box.h > 0;
  const lines = paintRop5TextBlock(ctx2d, {
    text: call.text,
    font,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    align: kind === 'rbb' ? 'right' : rop5PanelTextAlign(call.align),
    valign: call.valign === 'top' ? 'top' : 'middle',
    fill: colors.fill,
    outline: colors.outline,
    strokeWidth: call.outlineWidth ?? ROP5_TEXT_OUTLINE_WIDTH,
    wrap: true,
    maxLines,
    clip,
  });
  return lines > 0 ? 1 : 0;
}

/**
 * [P5-G20] paint one panel sprite: scaled calls composite 1:1 offscreen
 * (see paintPanelSpriteComposite); unit mocks without a document canvas
 * keep the snapped transform path. Extracted for the complexity gate.
 */
function paintPanelSpriteCall(ctx2d, call, lookup) {
  if (call.scaleX !== 1 || call.scaleY !== 1) {
    const composited = paintPanelSpriteComposite(ctx2d, call, lookup);
    if (composited !== null) return composited;
  }
  ctx2d.save();
  try {
    ctx2d.translate(call.x, call.y);
    if (call.scaleX !== 1 || call.scaleY !== 1) ctx2d.scale(call.scaleX, call.scaleY);
    return paintRoP5Frame(ctx2d, { parts: call.parts }, { image: lookup });
  } finally {
    ctx2d.restore();
  }
}

function rop5CompositePartSignature(parts) {
  if (!Array.isArray(parts)) return '';
  let signature = '';
  for (const part of parts) {
    const image = part?.image ?? '';
    const x = Number.isFinite(part?.x) ? part.x : 0;
    const y = Number.isFinite(part?.y) ? part.y : 0;
    const flip = part?.flip ?? 0;
    signature += `${image}@${x},${y},${flip};`;
  }
  return signature;
}

function rop5CompositeKey(call, bounds, bw, bh) {
  const setNo = call.set ?? call.setNo ?? '?';
  const dataIdx = call.index ?? call.dataIdx ?? 0;
  const cutIdx = call.cut ?? call.cutIdx ?? 0;
  const minX = Number.isFinite(bounds.minX) ? Math.round(bounds.minX * 1000) / 1000 : 0;
  const minY = Number.isFinite(bounds.minY) ? Math.round(bounds.minY * 1000) / 1000 : 0;
  return `${setNo}:${dataIdx}:${cutIdx}:${bw}x${bh}:${minX},${minY}:${rop5CompositePartSignature(call.parts)}`;
}

function rop5CompositeCacheGet(key, doc) {
  const record = ROP5_COMPOSITE_CACHE.get(key);
  if (!record || record.doc !== doc) return null;
  ROP5_COMPOSITE_CACHE.delete(key);
  ROP5_COMPOSITE_CACHE.set(key, record);
  return record;
}

function rop5CompositeCachePut(key, doc, canvas, painted) {
  ROP5_COMPOSITE_CACHE.delete(key);
  ROP5_COMPOSITE_CACHE.set(key, { doc, canvas, painted });
  while (ROP5_COMPOSITE_CACHE.size > ROP5_COMPOSITE_CACHE_LIMIT) {
    const oldest = ROP5_COMPOSITE_CACHE.keys().next().value;
    ROP5_COMPOSITE_CACHE.delete(oldest);
  }
}

function createCompositeCanvas(doc, bw, bh) {
  const canvas = doc.createElement('canvas');
  canvas.width = bw;
  canvas.height = bh;
  const octx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  return octx ? { canvas, octx } : null;
}

function paintCompositeCanvas(octx, bounds, parts, lookup) {
  if (typeof octx.save === 'function') octx.save();
  try {
    if (typeof octx.translate === 'function') octx.translate(-bounds.minX, -bounds.minY);
    return paintRoP5Frame(octx, { parts }, { image: lookup });
  } finally {
    if (typeof octx.restore === 'function') {
      try { octx.restore(); } catch { /* expected: mock ctx teardown */ }
    }
  }
}

/**
 * [P5-G20] 1:1 offscreen composite for one scaled panel sprite: parts paint
 * unscaled onto a bounds-sized canvas (tiles meet edge-to-edge), then ONE
 * integer-snapped blit lands it — no per-tile resampling seam. Offscreen
 * canvases are cached per sprite cut/bounds signature, so static frames and
 * repeated animated cuts rasterize at most once. Returns the painted part
 * count, or null when no offscreen canvas is available.
 */
function paintPanelSpriteComposite(ctx2d, call, lookup) {
  const doc = ctx2d.canvas?.ownerDocument;
  const b = call.bounds;
  if (!doc || typeof doc.createElement !== 'function' || !b) return null;
  const bw = Math.ceil(b.w);
  const bh = Math.ceil(b.h);
  if (bw <= 0 || bh <= 0 || typeof ctx2d.drawImage !== 'function') return null;
  const key = rop5CompositeKey(call, b, bw, bh);
  let record = rop5CompositeCacheGet(key, doc);
  if (!record) {
    const made = createCompositeCanvas(doc, bw, bh);
    if (!made) return null;
    let painted = 0;
    try {
      painted = paintCompositeCanvas(made.octx, b, call.parts, lookup);
    } catch {
      return null;
    }
    if (!painted) return null;
    rop5CompositeCachePut(key, doc, made.canvas, painted);
    record = { canvas: made.canvas, painted };
  }
  const dx = Math.round(call.x + b.minX * call.scaleX);
  const dy = Math.round(call.y + b.minY * call.scaleY);
  const dw = Math.max(1, Math.round(b.w * call.scaleX));
  const dh = Math.max(1, Math.round(b.h * call.scaleY));
  try {
    ctx2d.drawImage(record.canvas, dx, dy, dw, dh);
  } catch {
    return null;
  }
  return record.painted;
}

/** Bounds of a planned `kind:'sprite'` call's parts (absolute design coords). */
function spriteCallBounds(parts) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const part of parts) {
    const w = part.imgW ?? part.w ?? part.width ?? 0;
    const h = part.imgH ?? part.h ?? part.height ?? 0;
    if (!Number.isFinite(part.x) || !Number.isFinite(part.y) || !(w > 0) || !(h > 0)) return null;
    if (part.x < minX) minX = part.x;
    if (part.y < minY) minY = part.y;
    if (part.x + w > maxX) maxX = part.x + w;
    if (part.y + h > maxY) maxY = part.y + h;
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, minY, w: maxX - minX, h: maxY - minY };
}

/**
 * [Wave2] Composite one tiled `kind:'sprite'` call (e.g. the `470:0` dark
 * vignette, split horizontally at y=433) at 1x on an offscreen scratch
 * canvas, then blit it once — per-tile resampling under the design
 * transform otherwise leaves a bilinear seam at the split. Returns the
 * painted part count, or null when compositing is unavailable (unit
 * mocks without a document canvas keep the direct path).
 */
function paintTiledSpriteCall(ctx2d, call, lookup) {
  if (!Array.isArray(call.parts) || call.parts.length < 2) return null;
  const bounds = spriteCallBounds(call.parts);
  if (!bounds || bounds.w <= 0 || bounds.h <= 0) return null;
  try {
    return paintPanelSpriteComposite(ctx2d, {
      set: call.set ?? call.setNo,
      index: call.index ?? call.dataIdx,
      cut: call.cut ?? call.cutIdx,
      bounds,
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      parts: call.parts,
    }, lookup);
  } catch {
    return null;
  }
}

function rop5PaintTitleSmallUi(opts, list, designW, designH) {
  if (typeof opts?.smallUi === 'boolean') return opts.smallUi;
  if (typeof list?.smallUi === 'boolean') return list.smallUi;
  return designW < ROP5_DESIGN_SURFACE.width || designH < ROP5_DESIGN_SURFACE.height;
}

function paintTitleRectCall(ctx2d, call) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  const box = rop5PanelTextBox(call.rect ?? call);
  const rawAlpha = call.alpha === undefined ? 1 : Number(call.alpha);
  const alpha = Number.isFinite(rawAlpha) ? Math.min(1, Math.max(0, rawAlpha)) : 1;
  if (alpha <= 0) return 0;
  const canSave = typeof ctx2d.save === 'function';
  const prevAlpha = ctx2d.globalAlpha;
  if (canSave) ctx2d.save();
  try {
    ctx2d.globalAlpha = alpha;
    ctx2d.fillStyle = typeof call.fill === 'string' ? call.fill : '#000000';
    ctx2d.fillRect(box.x, box.y, box.w, box.h);
  } finally {
    ctx2d.globalAlpha = prevAlpha === undefined ? 1 : prevAlpha;
    if (canSave && typeof ctx2d.restore === 'function') ctx2d.restore();
  }
  return 1;
}

/**
 * Whether a title paint should start with the opaque black clear (native
 * Form 44 `RCT`, `P5-UI-25`). The default is restored: every list clears
 * first unless the caller opts out (`opts.clear === false`, `noClear` or
 * `overlay`, plus the list-level aliases) or the list already carries an
 * explicit `kind: 'clear'` op, which paints itself in-loop. Overlay
 * painters that draw panel calls over an already-painted tree pass
 * `{ clear: false }` (the web trace interleaves Form 44 `onDraw` panels
 * over the form tree this way).
 */
function rop5TitleListWantsClear(list, opts) {
  const suppressed = opts?.clear === false || opts?.noClear === true || opts?.overlay === true
    || opts?.skipClear === true || list?.clear === false || list?.noClear === true
    || list?.overlay === true;
  if (suppressed) return false;
  const calls = Array.isArray(list?.calls) ? list.calls : [];
  return !calls.some((call) => call?.kind === 'clear');
}

/** Sprite set/data/cut reference for one planned sprite call. */
function titleCallSpriteRef(call) {
  const sprite = call?.sprite ?? {};
  const setNo = call?.set ?? call?.setNo ?? sprite.setNo ?? null;
  const dataIdx = call?.index ?? call?.dataIdx ?? sprite.dataIdx ?? 0;
  const cutIdx = call?.cut ?? call?.cutIdx ?? sprite.cutIdx ?? 0;
  return { setNo, dataIdx, cutIdx };
}

/** Raw sprite image index for a planned part (explicit field, numeric
 *  image, or the `${imageSetNo}/${raw}` key suffix the draw lists build). */
function titlePartRawImageIdx(part) {
  if (Number.isInteger(part?.rawImageIdx)) return part.rawImageIdx;
  const image = part?.image;
  if (Number.isInteger(image)) return image;
  const suffix = typeof image === 'string' ? image.split('/').pop() : '';
  const raw = Number(suffix);
  return Number.isInteger(raw) && String(raw) === suffix ? raw : null;
}

/**
 * Prime a tagged-assets ambient sprite context for one call by accessing
 * `spriteDatas[dataIdx].cuts[cutIdx]` through `assets.spriteSet(setNo)`,
 * so the following `spriteImage` resolutions tag as `kind: 'sprite'` with
 * the right set/data/cut instead of falling back to plain images.
 */
function primeTaggedSpriteContext(assets, ref) {
  if (!assets || !Number.isInteger(ref.setNo) || typeof assets.spriteSet !== 'function') return;
  try {
    const parsed = assets.spriteSet(ref.setNo);
    void parsed?.spriteDatas?.[ref.dataIdx]?.cuts?.[ref.cutIdx];
  } catch {
    /* expected: optional asset stub or headless test map without spriteSet; tagged priming never blocks the drawables fallback */
  }
}

/** Pre-resolve one call's part drawables through tagged `assets`. */
function taggedPartDrawables(call, assets, fallbackGet) {
  const ref = titleCallSpriteRef(call);
  if (!Number.isInteger(ref.setNo) || typeof assets?.spriteImage !== 'function') return null;
  primeTaggedSpriteContext(assets, ref);
  const byKey = new Map();
  for (const part of call.parts ?? []) {
    const key = part?.image;
    if (byKey.has(key)) continue;
    const raw = titlePartRawImageIdx(part);
    const drawable = raw === null ? null : assets.spriteImage(ref.setNo, raw);
    byKey.set(key, drawable ?? fallbackGet(key));
  }
  return byKey;
}

/**
 * Image lookup for one sprite/panel-sprite call. When the caller supplies
 * tagged `assets` (`opts.assets`, else `list.assets`, else `call.assets`),
 * parts resolve via `spriteSet`/`spriteImage` so trace recorders see
 * sprite ops; otherwise the plain `drawables` Map lookup paints unchanged.
 */
function titleCallImageLookup(call, assets, drawables, onMissing) {
  const fromMap = (key) => (typeof drawables?.get === 'function' ? drawables.get(key) ?? null : null);
  const fallback = (key) => {
    const found = fromMap(key);
    if (!found) onMissing();
    return found;
  };
  if (!assets) return fallback;
  const tagged = taggedPartDrawables(call, assets, fromMap);
  if (!tagged) return fallback;
  return (key) => {
    if (!tagged.has(key)) return fallback(key);
    const found = tagged.get(key);
    if (!found) onMissing();
    return found;
  };
}

/** Paint one title call; returns the painted part count, or null for a
 *  structural panel call with no paint branch. */
function paintOneTitleCall(ctx2d, call, lookupFor, smallUi, designW, designH) {
  if (call.kind === 'sprite' && call.parts) {
    const lookup = lookupFor(call);
    const composited = paintTiledSpriteCall(ctx2d, call, lookup);
    return composited !== null
      ? composited
      : paintRoP5Frame(ctx2d, { parts: call.parts }, { image: lookup });
  }
  if (call.kind === 'panel-sprite' && call.parts) return paintPanelSpriteCall(ctx2d, call, lookupFor(call));
  if (call.kind === 'panel-text') return paintPanelText(ctx2d, call, { smallUi });
  if (call.kind === 'rect' || call.kind === 'fade' || call.kind === 'clear') {
    return paintTitleRectCall(ctx2d, call.kind === 'clear' && !call.rect
      ? { ...call, rect: { x: 0, y: 0, w: designW, h: designH } }
      : call);
  }
  return null;
}

/** Paint `paint()` under the call's exact canvas clip when it carries one
 *  (`call.clip`, the anchored panel/control rect); contexts without a
 *  path/clip API (unit mocks) paint unclipped, as before. */
function paintTitleCallWithClip(ctx2d, call, paint) {
  const box = rop5PanelTextBox(call?.clip);
  const canClip = box.w > 0 && box.h > 0
    && typeof ctx2d?.beginPath === 'function' && typeof ctx2d?.rect === 'function'
    && typeof ctx2d?.clip === 'function' && typeof ctx2d?.save === 'function';
  if (!canClip) return paint();
  ctx2d.save();
  try {
    ctx2d.beginPath();
    ctx2d.rect(box.x, box.y, box.w, box.h);
    ctx2d.clip();
    return paint();
  } finally {
    if (typeof ctx2d.restore === 'function') ctx2d.restore();
  }
}

/** Paint a Form 44 `drawList()` onto `ctx2d` under canonical 960x640 scaling.
 *  Hover/pressed feedback belongs to cursor affordance and native sprite state
 *  selection, never a synthetic overlay (`P5-UI-25`). Sprite parts resolve
 *  through tagged `assets` when supplied (`opts.assets` / `list.assets` /
 *  `call.assets`), else through the `drawables` Map. */
export function rop5PaintTitleCalls(ctx2d, list, drawables, opts = {}) {
  const designW = list.designSize?.width ?? ROP5_DESIGN_SURFACE.width;
  const designH = list.designSize?.height ?? ROP5_DESIGN_SURFACE.height;
  const smallUi = rop5PaintTitleSmallUi(opts, list, designW, designH);
  let painted = 0;
  let panels = 0;
  let missing = 0;
  const onMissing = () => { missing += 1; };
  const lookupFor = (call) => titleCallImageLookup(
    call, opts?.assets ?? list?.assets ?? call?.assets ?? null, drawables, onMissing,
  );
  const wantsClear = rop5TitleListWantsClear(list, opts);
  rop5WithDesignTransform(ctx2d, designW, designH, () => {
    if (wantsClear) {
      paintTitleRectCall(ctx2d, {
        rect: { x: 0, y: 0, w: designW, h: designH }, fill: '#000000', alpha: 1,
      });
    }
    for (const call of list.calls) {
      const paintedOne = paintTitleCallWithClip(ctx2d, call, () => paintOneTitleCall(
        ctx2d, call, lookupFor, smallUi, designW, designH,
      ));
      if (paintedOne === null) panels += 1;
      else painted += paintedOne;
    }
  });
  return { painted, skipped: { panels, missing }, hovers: 0 };
}

/**
 * Paint a title draw list without the synthetic full-frame clear: the live
 * boot host clears once at frame start, so its per-form paint must not emit
 * a second opaque rect (native Form 53 frames carry no clear op; Form 44's
 * only full-screen rect is the draw-list's own bg-fade call). Tagged sprite
 * resolution is identical to `rop5PaintTitleCalls`: `assets` resolves as
 * `opts.assets ?? list.assets ?? call.assets` (first tagged call wins when
 * only call-level assets are supplied). Accepts a bare calls array too.
 */
export function paintTitleCallsNoClear(ctx2d, list, drawables, opts = {}) {
  const normList = Array.isArray(list) ? { calls: list } : list;
  const callAssets = (normList?.calls ?? []).find((call) => call?.assets)?.assets ?? null;
  const assets = opts?.assets ?? normList?.assets ?? callAssets ?? null;
  return rop5PaintTitleCalls(ctx2d, normList, drawables, {
    ...opts, clear: false, ...(assets ? { assets } : {}),
  });
}

export const rop5PaintTitleCallsNoClear = paintTitleCallsNoClear;
