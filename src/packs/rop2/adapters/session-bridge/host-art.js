// @ts-check
import { siteBaseFromUrl } from '../../../../resources/assets.js';
import { getRoP2FrameSliceMs } from '../../domain/cadence.js';
import { createBitmapFont } from '../../../../platform/classic/font.js';
import { ROP2_MENU_BANKS } from '../../presentation/render/menu.js';
import { parseSpriteRecord } from '../../presentation/render/sprite.js';
import {
  drawRoP2Page, layoutRoP2Text,
} from '../../presentation/render/text.js';
import { ROP2_SUBTITLE_PHASE } from '../../presentation/render/title.js';
import { makeFrameClock } from '../ui/index.js';
import { rop2TakeTouchPoint } from '../../presentation/ui/key-latch.js';
import { readRop2WallMs } from '../state.js';
import { liveRop2Lcd, rop2InstalledElementOwner, rop2HubKwImage, applyRop2NetworkCadence, createRop2AudioPlayer } from './shared.js';

/**
 * Adapter host-context bag (read lazily so the boot sequence can fill it).
 * @param {any} c
 * @param {any} rop2Session
 * @returns {any}
 */
export function createRop2HostContext(c, rop2Session) {
  return {
    ctx: c.renderer.ctx,
    canvas: c.canvas,
    hfPen: c.state.session.hfPen,
    policy: c.patchPolicy,
    publish: /** @param {any} key @param {any} value */ (key, value) => { try { c.canvas.dataset[key] = String(value); } catch { /* expected: detached node */ } },
    mapper: {
      /** @param {any} clientX @param {any} clientY */ toLogical(clientX, clientY) {
        const rect = c.canvas.getBoundingClientRect?.();
        if (!rect || !rect.width || !rect.height) return null;
        const { lcdW, lcdH } = liveRop2Lcd(c.canvas);
        // Correctly-rounded inverse mapping (multiply-first): the old
        // (Δ/width)*240 order floored exact cell-edge taps into the previous
        // cell (see handleRoP2SoftkeyTap).
        return {
          x: Math.floor(((clientX - rect.left) * lcdW) / rect.width),
          y: Math.floor(((clientY - rect.top) * lcdH) / rect.height),
        };
      },
    },
    gameTickMs: 50, // MyTimer @ 0x68b4c: menus/title/overlays run at 20 fps
    gameplayCadence: () => getRoP2FrameSliceMs(),
    frameClock: makeFrameClock({ gameTickMs: 50 }),
    // ONE _cSprMSubTitle frame byte for the title adapter, the host OptMenu
    // overlay and the Collection hub (GameMenu_drawSubMenuTitle @ 0x46e88).
    subTitlePhase: ROP2_SUBTITLE_PHASE,
    now: () => readRop2WallMs(c), // S18-17 wall clock for the 60 s connection deadline
    // S07-01/S18-17: Network_Connect @ 0x6a000 tail-calls MyTimer_setFrameRateNet
    // @ 0x68b58; Network_Close @ 0x693dc tails into MyTimer_setFrameRateMenu
    // @ 0x68b4c. The adapter calls this only on state-2 entry/exit.
    networkCadence: /** @param {any} on */ (on) => applyRop2NetworkCadence(on),
    content: () => c.rop2.content,
    assets: () => c.state.art.hostArt,
    // KeywordDscMenu_loadKeywordImg @ 0x593b8 (GM_LoadImage ic/IMG_CU_%02d):
    // a cached image, or null while it loads (the next frame shows it).
    kwImage: /** @param {any} idx */ (idx) => rop2HubKwImage(c, idx),
    siteBase: siteBaseFromUrl(typeof c.locationHref === 'function'
      ? c.locationHref()
      : (typeof location !== 'undefined' ? location.href : '/')),
    storage: c.ports?.storage ?? undefined,
    createPlayer: /** @param {any} src */ (src) => createRop2AudioPlayer(c, src),
    globalFrame: () => (c.rop2.session?.gameFrameCount ?? 0),
    session: rop2Session,
    inGame: () => c.state.session.gameStarted && rop2InstalledElementOwner(c) !== 'OptMenu',
    elementOwner: () => rop2InstalledElementOwner(c),
    keyLatch: c.state.input.keyLatch,
    onClearTouchPoint: () => rop2TakeTouchPoint(c.state.input.keyLatch),
    onMenuFrameRenderHead: () => {
      if (c.state.session.gameStarted) return;
      if (typeof c.rop2PreGameTouchFrameHead === 'function') c.rop2PreGameTouchFrameHead({ menuHead: true });
    },
  };
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
export async function buildRop2HostArt(c) {
  const manifest = c.rop2.pack2.manifest;
  const banks = /** @type {any} */ ({});
  /** @param {string} key @param {string} name */
  async function loadHostBank(key, name) {
    const record = manifest.recordByName.get(name);
    if (!record) throw new Error(`rop2 host art: missing manifest record ${name}`);
    const list = [];
    for (const id of record.imageIds ?? []) {
      const image = manifest.imageById.get(id);
      list.push(image ? await c.renderer.loadImage(image.src, image.format) : null);
    }
    banks[key] = list;
    return list;
  }
  await loadHostBank('PRESS', 'i/IMG_PRESS');
  await loadHostBank('GRADE', 'i/IMG_GRADE_12');
  // Boot splash art (GameInfo_Initialize @ 0x38138-0x38160 / EAFrame_Initialize @ 0x38a88).
  await loadHostBank('GRADE00', 'i/IMG_GAME_GRADE_00');
  await loadHostBank('GRADE01', 'i/IMG_GAME_GRADE_01');
  await loadHostBank('LOGO', 'i/IMG_LOGO');
  await loadHostBank('STIMER', 'i/IMG_STIMER');
  await loadHostBank('GUI', 'i/IMG_GUI');
  await loadHostBank('CMENU', 'i/IMG_CMENU');
  await loadHostBank('I', 'i/IMG_I');
  await loadHostBank('GOV', 'i/IMG_GOV');
  // Collection dots/labels share the menu GMEM bank (i/IMG_GMENU); guarded so
  // host art gains no new throw path (Pack 2 fix note).
  if (manifest.recordByName.get(ROP2_MENU_BANKS.gmenu)) {
    await loadHostBank('GMEM', ROP2_MENU_BANKS.gmenu);
  }
  const rawSprites = c.rop2.pack2.sprites?.raw?.sprites ?? [];
  const sprites = /** @type {any} */ ({});
  const spriteImages = /** @type {any} */ ({});
  /** @param {string} key @param {string} definitionName @param {string} containerName @param {number | null} expectedActions */
  async function attachHostSprite(key, definitionName, containerName, expectedActions) {
    const entry = rawSprites.find(/** @param {any} item */ (item) => item.name === definitionName && item.payloadHex);
    if (!entry) throw new Error(`rop2 host art: missing sprite payload ${definitionName}`);
    const rec = parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, { policy: c.patchPolicy });
    if (Number.isInteger(expectedActions) && rec.actions.length !== expectedActions) {
      throw new Error(`rop2 host art: ${definitionName} actions ${rec.actions.length} != ${expectedActions}`);
    }
    sprites[key] = rec;
    spriteImages[key] = await loadHostBank(`${key}_CONTAINER`, containerName);
  }
  await attachHostSprite('TITLE', 's/SPR_TITLE', 'i/IMG_TITLE', 4);
  await attachHostSprite('MAIN', 's/SPR_MAIN', 'i/IMG_MAIN', 40);
  await attachHostSprite('M_SUB', 's/SPR_M_SUB', 'i/IMG_M_SUB', 11);
  // NetMenu state 2/24 SPR_CONN (NetMenu_Render @ 0x6c318/@ 0x6bd40).
  // S18-17: SPR_CONN action 0 has 4 cells (SP_getMaxFrame on the 110-byte payload).
  await attachHostSprite('CONN', 's/SPR_CONN', 'i/IMG_CONN', 1);
  await attachHostSprite('GA_OV', 's/SPR_GA_OV', 'i/IMG_GA_OV', null);
  // Collection CharInfo portraits share the menu CH_%02d pairs
  // (s/SPR_CH_%02d + i/IMG_CH_%02d); attached per-pair only when both halves
  // exist, so a missing pair stays an audit miss, never a throw.
  const portraitIds = (c.rop2.content?.chars ?? []).map(/** @param {any} ch */ (ch) => ch?.id).filter(/** @param {any} id */ (id) => Number.isInteger(id));
  for (const charId of portraitIds) {
    const key = `CH_${String(charId).padStart(2, '0')}`;
    const entry = rawSprites.find(/** @param {any} item */ (item) => item.name === `s/SPR_${key}` && item.payloadHex);
    if (!manifest.recordByName.get(`i/IMG_${key}`) || !entry) continue;
    spriteImages[key] = await loadHostBank(key, `i/IMG_${key}`);
    sprites[key] = parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, { policy: c.patchPolicy });
  }
  let font = null;
  const glyphsJson = await c.fetchJson('font-glyphs.json').catch(() => null);
  if (glyphsJson && Array.isArray(glyphsJson.koreanBytes) && glyphsJson.koreanBytes.length === 2350 * 22) {
    font = { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page };
  }
  return { banks, sprites, spriteImages, font };
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
export function ensureRop2HostArt(c) {
  if (c.state.art.hostArt) return Promise.resolve(c.state.art.hostArt);
  if (!c.state.art.hostArtPromise) {
    c.state.art.hostArtPromise = buildRop2HostArt(c)
      .then((art) => { c.state.art.hostArt = art; return art; })
      .catch((error) => { c.state.art.hostArtPromise = null; throw error; });
  }
  return c.state.art.hostArtPromise;
}
