// @ts-check
/** RoP5 Episode Intro (Form 44) non-painter chapter metadata, hit-rect,
 *  active-reg, and sprite-asset loading helpers.
 *
 * Extracted from legacy `title-paint.js` so `host/boot.js`,
 * `host/boot-title.js`, `host/title-router.js`, and `host/cfl-ui-bridge.js`
 * share one canonical non-painter metadata module.
 * @module ui/rop5/intro-meta
 */

import { getRoP5Text } from '../core/tables.js';
import { parseRoP5SpriteSet } from '../render/sprite.js';
import { ROP5_DESIGN_SURFACE } from '../render/surface.js';

const RBB_SPRITE_SET = 464;
const RBB_PRELOAD_DATAS = Object.freeze([3, 6, 7, 10, 11, 14]);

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

/** Desktop hover treatment: cool glow tint + bright 1px ring. */
export const ROP5_INTRO_HOVER_STYLE = Object.freeze({
  fill: 'rgba(143,216,255,0.22)',
  ring: 'rgba(175,233,255,0.85)',
  inset: 1,
  lineWidth: 1,
});

/**
 * Native anchored rect for RightBottomBtn1 (`which=1`) / Btn2 (`which=2`).
 * @param {number} which
 * @param {'panel' | 'touch'} [part]
 * @param {{ width?: number, height?: number } | null} [surface]
 * @returns {Readonly<{ x: number, y: number, w: number, h: number }>}
 */
export function rop5IntroRbbRect(which, part = 'panel', surface = null) {
  const spec = ROP5_INTRO_RBB[which === 2 ? 2 : 1];
  const box = spec[part === 'touch' ? 'touch' : 'panel'];
  const w = Number.isFinite(surface?.width) && Number(surface?.width) > 0
    ? Number(surface?.width)
    : ROP5_DESIGN_SURFACE.width;
  const h = Number.isFinite(surface?.height) && Number(surface?.height) > 0
    ? Number(surface?.height)
    : ROP5_DESIGN_SURFACE.height;
  return Object.freeze({ x: w + box.x, y: h + box.y, w: box.w, h: box.h });
}

/**
 * Vertical gap between the two native touch rows (Btn2 bottom -> Btn1 top).
 * @param {{ width?: number, height?: number } | null} [surface]
 * @returns {number}
 */
export function rop5IntroRbbGap(surface = null) {
  const top = rop5IntroRbbRect(2, 'touch', surface);
  const bottom = rop5IntroRbbRect(1, 'touch', surface);
  return bottom.y - (top.y + top.h);
}

/**
 * @param {{ x: number, y: number, w: number, h: number }} a
 * @param {{ x: number, y: number, w: number, h: number }} b
 * @returns {{ x: number, y: number, w: number, h: number } | null}
 */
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
 * @param {number} reg
 * @param {{ x: number, y: number, w: number, h: number } | null} rect
 * @param {{ width?: number, height?: number } | null} [surface]
 * @returns {{ x: number, y: number, w: number, h: number } | null}
 */
export function rop5IntroHoverRect(reg, rect, surface = null) {
  if (!rect) return null;
  if (reg === 78) return intersectRect(rect, rop5IntroRbbRect(1, 'touch', surface)) ?? { ...rect };
  if (reg === 80) return intersectRect(rect, rop5IntroRbbRect(2, 'touch', surface)) ?? { ...rect };
  return { ...rect };
}

/** @param {any} tables @param {number} offset @returns {string} */
function safePoolText(tables, offset) {
  if (!tables || !Number.isInteger(offset) || offset < 0) return '';
  try {
    return getRoP5Text(tables, 'pool', offset);
  } catch (err) {
    void err; // out-of-range offset stays blank rather than crashing intro metadata read
    return '';
  }
}

/**
 * Read the Form 44 chapter art/text metadata from `SET_32` (`SUBCHAPTER`).
 * Offsets match `cGameMainMenuIntro` (0x157e44, 0x157dc4, 0x158364,
 * 0x158318, 0x1582d0, 0x15a544).
 * @param {any} tables
 * @param {number} [chapterIdx]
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
  const summaryOff = dv.getUint32(o + 0x14, true);
  return Object.freeze({
    row,
    index: dv.getInt16(o + 0x00, true),
    kind: dv.getInt16(o + 0x02, true),
    bg: dv.getInt16(o + 0x0c, true),
    chNum: dv.getInt16(o + 0x0e, true),
    title: dv.getInt16(o + 0x10, true),
    face: dv.getInt16(o + 0x12, true),
    summaryOff,
    summary: safePoolText(tables, summaryOff),
    startMap: dv.getInt16(o + 0x18, true),
    partNum: dv.getInt16(o + 0x2a, true),
    voiceId: dv.getInt16(o + 0x2e, true),
  });
}

/**
 * Deduplicated valid sprite set IDs needed to paint `meta`'s Form 44 panels.
 * @param {any} meta
 * @returns {number[]}
 */
export function rop5IntroPanelSpriteIds(meta) {
  if (!meta) return [];
  const raw = [meta.bg, meta.face, meta.title, meta.chNum, meta.partNum];
  return [...new Set(raw.filter((id) => Number.isInteger(id) && id >= 0))];
}

/** @param {any} menu @param {any} meta @returns {1 | 2 | 3} */
function resolveIntroChapterKind(menu, meta) {
  if (menu?.b22c === 1 || menu?.b22c === 2 || menu?.b22c === 3) return menu.b22c;
  if (meta?.kind === 2 || meta?.kind === 3) return meta.kind;
  return 1;
}

/** @param {1 | 2 | 3} kind @returns {number} */
function chapterBadgeRestReg(kind) {
  if (kind === 1) return 26;
  return kind === 2 ? 29 : 32;
}

/**
 * Settled `cGameMainMenuIntro::StartUp` (0x159574) visible registered controls.
 * Ensures at most ONE state per `ROP5_INTRO_VIS_GROUPS` sprite group is active,
 * keeps offline-unneeded currency/voice controls hidden, and exposes `RBB2`
 * only when a non-clear continue save exists (`menu.b22d !== 0`).
 * @param {any} menu
 * @param {any} meta
 * @returns {Set<number>}
 */
export function rop5IntroActiveRegs(menu, meta) {
  const kind = resolveIntroChapterKind(menu, meta);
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
    chapterBadgeRestReg(kind), // g4 chapter badge REST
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

/** @param {number} imgSet @param {number} img @returns {string} */
function imageKey(imgSet, img) {
  return `${imgSet}/${img}`;
}

/** @param {any} form @returns {any[]} */
function collectSpriteControls(form) {
  /** @type {any[]} */
  const spriteCtrls = [];
  /** @param {any} control */
  const collect = (control) => {
    if (control.kind === 3) spriteCtrls.push(control);
    for (const child of control.children) collect(child);
  };
  for (const top of form.children) collect(top);
  return spriteCtrls;
}

/**
 * @param {Map<string, { set: number, img: number }>} needKeys
 * @param {any} parsed
 * @param {number} dataIdx
 * @param {boolean} allCuts
 * @param {(msg: string) => never} fail
 */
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
      needKeys.set(
        imageKey(parsed.header.imageSetNo, part.image),
        { set: parsed.header.imageSetNo, img: part.image },
      );
    }
  }
}

/**
 * @param {any[]} spriteCtrls
 * @param {Map<number, any>} spriteSets
 * @param {number[]} panelSetIds
 * @param {any} introMeta
 * @param {(msg: string) => never} fail
 * @returns {Map<string, { set: number, img: number }>}
 */
function collectNeededTitleImages(spriteCtrls, spriteSets, panelSetIds, introMeta, fail) {
  /** @type {Map<string, { set: number, img: number }>} */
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
  for (const rbbIdx of RBB_PRELOAD_DATAS) collectSpriteDataParts(needKeys, rbbSet, rbbIdx, false, fail);
  for (const id of panelSetIds) {
    const parsed = spriteSets.get(id);
    collectSpriteDataParts(needKeys, parsed, 0, false, fail);
    const isRestPanel = id === introMeta?.partNum || id === introMeta?.title;
    if (isRestPanel && parsed?.spriteDatas.length > 1) {
      collectSpriteDataParts(needKeys, parsed, 1, false, fail);
    }
  }
  return needKeys;
}

/**
 * Load all Form 44/53/54 sprite sets (form sprite controls + active chapter
 * OnDraw panels) and resolve their needed image keys through `assets.loadImage`.
 * @param {{ form: any, introMeta: any, readBytes: (rel: string) => Promise<Uint8Array>, assets: any, fail: (msg: string) => never }} args
 */
export async function rop5LoadTitleSpriteAssets({
  form, introMeta, readBytes, assets, fail,
}) {
  const spriteCtrls = collectSpriteControls(form);
  const formSetIds = [...new Set(spriteCtrls.map((c) => c.tail.spriteSetId))];
  const panelSetIds = rop5IntroPanelSpriteIds(introMeta);
  const spriteSetIds = [...new Set([...formSetIds, ...panelSetIds])].sort((a, b) => a - b);
  const spriteSetBytes = await Promise.all(
    spriteSetIds.map((id) => readBytes(`blobs/sprite.png/1_${id}.bin`)),
  );
  const spriteSets = new Map();
  for (let i = 0; i < spriteSetIds.length; i += 1) {
    const id = spriteSetIds[i];
    spriteSets.set(
      id,
      parseRoP5SpriteSet(spriteSetBytes[i], id, id === 969 ? { allowTrailing: true } : undefined),
    );
  }
  const needKeys = collectNeededTitleImages(spriteCtrls, spriteSets, panelSetIds, introMeta, fail);
  const images = new Map();
  /** @type {Record<string, number>} */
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
