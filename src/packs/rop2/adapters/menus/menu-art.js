// @ts-check
/**
 * Pack-2 host menus — Menu art bank loading: banks, sprite payloads, portraits, map sprites, font and keyword images.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { createBitmapFont } from '../../../../platform/classic/font.js';
import { ROP2_MENU_BANKS } from '../../presentation/render/menu.js';
import { parseSpriteRecord } from '../../presentation/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text } from '../../presentation/render/text.js';
import { readRop2MenuPolicy } from './shared.js';

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
export async function ensureRop2MenuArt(c) {
  if (c.state.art.menuArt) return c.state.art.menuArt;
  if (!c.state.art.menuArtPromise) {
    c.state.art.menuArtPromise = loadRop2MenuArt(c).finally(() => { c.state.art.menuArtPromise = null; });
  }
  return c.state.art.menuArtPromise;
}

/**
 * S22-V01/V02: GameFrame_loadRes @ 0x44cc8 calls GameMenu_LoadRes @ 0x4a17c at
 * 0x44cfc, BEFORE Map_loadMap @ 0x44d14 — start the fetch at run start.
 * @param {any} c
 * @returns {void}
 */
export function preloadRop2MenuArt(c) {
  if (c.state.art.menuArt) return;
  void ensureRop2MenuArt(c).catch((error) => {
    c.canvas.dataset.rop2MenuArtError = String(error?.message ?? error);
  });
}

/**
 * @param {any} c
 * @param {string} key
 * @param {string} name
 * @param {number} [stop]
 * @returns {Promise<{ key: string, list: any[] }>}
 */
export async function loadRop2MenuBank(c, key, name, stop) {
  const manifest = c.rop2.pack2.manifest;
  const record = manifest.recordByName.get(name);
  if (!record) throw new Error(`rop2 menu: missing manifest record ${name}`);
  const ids = stop === undefined ? record.imageIds : record.imageIds.slice(0, stop);
  const list = await Promise.all(ids.map(/** @param {any} id */ (id) => {
    const image = manifest.imageById.get(id);
    return image ? c.renderer.loadImage(image.src, image.format) : null;
  }));
  return { key, list };
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
export async function loadRop2MenuArt(c) {
  const banks = /** @type {any} */ ({});
  const assign = /** @param {any} key @param {any} name @param {any} [stop] */ async (key, name, stop) => {
    const { list } = await loadRop2MenuBank(c, key, name, stop);
    banks[key] = list;
    return list;
  };
  await assign('GMEM', ROP2_MENU_BANKS.gmenu);
  await assign('CMENU', ROP2_MENU_BANKS.cmenu);
  await assign('I', ROP2_MENU_BANKS.item);
  await assign('GUI', 'i/IMG_GUI'); // EventMgr_drawDnArrow children 13/14 (@ 0x39ec4)
  const gmTitleImages = await assign('GM_T_IMAGES', ROP2_MENU_BANKS.gmTitle);
  const sprites = /** @type {any} */ ({});
  const spriteImages = { GM_T: gmTitleImages };
  await loadRop2MenuSpriteExtras(c, sprites, spriteImages);
  if (!sprites.GM_T) throw new Error('rop2 menu: s/SPR_GM_T payload unavailable');
  await loadRop2MenuPortraits(c, sprites, spriteImages);
  await loadRop2MenuMapSprites(c, sprites, spriteImages);
  const font = await loadRop2MenuFont(c);
  const art = { banks, sprites, spriteImages, font };
  c.state.art.menuArt = art;
  return art;
}

/**
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
export function parseRop2MenuRawSprite(c, name) {
  const rawSprites = c.rop2.pack2.sprites?.raw?.sprites ?? [];
  const entry = rawSprites.find(/** @param {any} item */ (item) => item?.name === name);
  if (!entry?.payloadHex) return null;
  return parseRop2MenuSpritePayload(c, entry);
}

/**
 * @param {any} c
 * @param {any} entry
 * @returns {any}
 */
export function parseRop2MenuSpritePayload(c, entry) {
  const bytes = Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16));
  return parseSpriteRecord(bytes, entry.name, { policy: readRop2MenuPolicy(c) });
}

/**
 * @param {any} c
 * @param {any} sprites
 * @param {any} spriteImages
 * @returns {Promise<void>}
 */
export async function loadRop2MenuSpriteExtras(c, sprites, spriteImages) {
  const rawSprites = c.rop2.pack2.sprites?.raw?.sprites ?? [];
  for (const entry of rawSprites) {
    if (!entry?.payloadHex) continue;
    if (entry.name === 's/SPR_GM_T') sprites.GM_T = parseRop2MenuSpritePayload(c, entry);
    if (entry.name === 's/SPR_M_SUB') {
      sprites.M_SUB = parseRop2MenuSpritePayload(c, entry);
      const msub = c.rop2.pack2.manifest.recordByName.get('i/IMG_M_SUB');
      spriteImages.M_SUB = await loadRop2MenuImageList(c, msub?.imageIds ?? []);
    }
    if (entry.name === 's/SPR_CONN') {
      // S18-17: NetMenu state-24 connecting strip (SPR_CONN action 0, cell 0..3).
      sprites.CONN = parseRop2MenuSpritePayload(c, entry);
      const rec = c.rop2.pack2.manifest.recordByName.get('i/IMG_CONN');
      spriteImages.CONN = await loadRop2MenuImageList(c, rec?.imageIds ?? []);
    }
  }
}

/**
 * @param {any} c
 * @param {number[]} ids
 * @returns {Promise<any[]>}
 */
export async function loadRop2MenuImageList(c, ids) {
  return Promise.all(ids.map((id) => {
    const image = c.rop2.pack2.manifest.imageById.get(id);
    return image ? c.renderer.loadImage(image.src, image.format) : null;
  }));
}

/**
 * CharInfoMenu_Init 0x2f4b4/0x2f4c8 loads the SELECTED char's portrait pair
 * s/SPR_CH_%02d + i/IMG_CH_%02d; every catalog char's pair is preloaded.
 * @param {any} c
 * @param {any} sprites
 * @param {any} spriteImages
 * @returns {Promise<void>}
 */
export async function loadRop2MenuPortraits(c, sprites, spriteImages) {
  const portraitIds = (c.rop2.content?.chars ?? []).map(/** @param {any} ch */ (ch) => ch?.id).filter(/** @param {any} id */ (id) => Number.isInteger(id));
  for (const charId of portraitIds) {
    const key = `CH_${String(charId).padStart(2, '0')}`;
    const { list } = await loadRop2MenuBank(c, key, `i/IMG_${key}`);
    spriteImages[key] = list;
    const rec = parseRop2MenuRawSprite(c, `s/SPR_${key}`);
    if (!rec) throw new Error(`rop2 menu: s/SPR_${key} payload unavailable`);
    sprites[key] = rec;
  }
}

/**
 * MiniMap_LoadRes @ 0x46f4c: s/SPR_MAP_%d + i/IMG_MAP_%d per floor.
 * @param {any} c
 * @param {any} sprites
 * @param {any} spriteImages
 * @returns {Promise<void>}
 */
export async function loadRop2MenuMapSprites(c, sprites, spriteImages) {
  for (let floor = 0; floor < 5; floor += 1) {
    const key = `MAP_${floor}`;
    const rec = parseRop2MenuRawSprite(c, `s/SPR_${key}`);
    if (!rec) continue;
    const { list } = await loadRop2MenuBank(c, key, `i/IMG_${key}`);
    spriteImages[key] = list;
    sprites[key] = rec;
  }
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
export async function loadRop2MenuFont(c) {
  const glyphsJson = await c.fetchJson('font-glyphs.json').catch(() => null);
  if (glyphsJson && Array.isArray(glyphsJson.koreanBytes) && glyphsJson.koreanBytes.length === 2350 * 22) {
    return { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page };
  }
  return null;
}

/**
 * KeywordDscMenu_loadKeywordImg @ 0x593b8: GM_LoadImage("ic/IMG_CU_%02d").
 * @param {any} c
 * @param {number} idx
 * @returns {Promise<void>}
 */
export async function ensureRop2KeywordImage(c, idx) {
  const art = c.state.art.menuArt ?? await ensureRop2MenuArt(c);
  art.kwImages ??= [];
  if (art.kwImages[idx]) return;
  const m = c.rop2.pack2.manifest;
  const rec = m.recordByName.get(`ic/IMG_CU_${String(idx).padStart(2, '0')}`);
  const image = rec ? m.imageById.get((rec.imageIds ?? [])[0]) : null;
  if (image) art.kwImages[idx] = await c.renderer.loadImage(image.src, image.format);
}
