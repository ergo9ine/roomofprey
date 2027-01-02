// @ts-check
import {
  loadManifest, siteBaseFromUrl,
} from '../../../../resources/assets.js';
import {
  loadRoP2Scenario, backgroundName,
} from '../../domain/scenario.js';
import { loadRoP2Sprites } from '../../domain/data/sprites.js';
import { loadRoP2Content } from '../../domain/data/catalogs.js';
import { decodeRoP2Font } from '../../presentation/render/font.js';
import { createBitmapFont } from '../../../../platform/classic/font.js';
import { rop2SkyHoldByte } from '../../domain/sky.js';
import { Rop2GameSession } from '../../application/vm.js';
import { ROP2_PACK } from '../../../../game/packs/rop2-pack.js';
import { LOGICAL_HEIGHT } from '../../../../resources/maps.js';
import { selectCommitKeyImpl } from './dialogue-box.js';
import { setRoomCursorItemImpl } from './room-cursor.js';
import { rop2SceneBackdropId } from './shared.js';
import { createBootState, bindBootHost, buildBootApi } from './state.js';

/** Fetch the pack's boot JSON set through the caller's base-bound fetcher. */
/**
 * @param {any} fetchJson
 * @returns {Promise<any>}
 */
export async function fetchAll(fetchJson) {
  const [manifestJson, mapsJson, spritesJson, fontJson, contentJson, glyphsJson] = await Promise.all([
    fetchJson('manifest.json'),
    fetchJson('maps.json'),
    fetchJson('sprites.json'),
    fetchJson('font.json'),
    fetchJson('content.json').catch(() => null),
    fetchJson('font-glyphs.json').catch(() => null),
  ]);
  return { manifestJson, mapsJson, spritesJson, fontJson, contentJson, glyphsJson };
}

/**
 * @param {string} hex
 * @returns {Uint8Array}
 */
export const hexToBytes = (hex) => {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.substr(i * 2, 2), 16);
  return out;
};

/**
 * Build the game-2 controller. `renderer` = shared Renderer; `fetchJson(path)`
 * reads against the game-2 dataBase; `href` = location.href; `setStatus` writes
 * the visible status line. Returns the API used by the host loop in app.js.
 * @param {{ renderer: any, fetchJson: (path: string) => Promise<any>, href: string, setStatus?: (msg: string) => void, onTimerAlarm?: any, policy?: any }} opts
 * @returns {Promise<any>}
 */
export async function createRoP2Boot({ renderer, fetchJson, href, setStatus = () => {}, onTimerAlarm = null, policy = null }) {
  const { manifestJson, mapsJson, spritesJson, fontJson, contentJson, glyphsJson } = await fetchAll(fetchJson);
  const manifest = loadManifest(manifestJson, { base: siteBaseFromUrl(href) });
  const scenario = loadRoP2Scenario(mapsJson);
  const sprites = loadRoP2Sprites(spritesJson);
  const fontAudit = decodeRoP2Font(fontJson);
  const content = contentJson ? loadRoP2Content(contentJson) : null;

  // RoP2 HNF glyph font (real RoP2 bitmaps; ASCII/codepoint/composition
  // byte-identical to RoP1, only HFK component content differs).
  let glyphFont = null;
  let fontRenderable = false;
  if (glyphsJson && Array.isArray(glyphsJson.koreanBytes) && glyphsJson.koreanBytes.length === 2350 * 22) {
    glyphFont = createBitmapFont(glyphsJson);
    fontRenderable = true;
  }

  // Sprite definition payloads (serve-ready: staged sprites.json carries
  // full `payloadHex`).
  const definitionBytes = new Map();
  for (const s of spritesJson.sprites || []) {
    if (s.kind === 'definition' && typeof s.payloadHex === 'string') {
      definitionBytes.set(s.name, hexToBytes(s.payloadHex));
    }
  }

  const imageDimensions = new Map();
  for (const record of manifestJson.records) {
    const name = record.name;
    if (!name || !name.startsWith('mt/IMG_M_')) continue;
    const id = Number(name.slice('mt/IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get((record.imageIds || [])[0]);
    if (first) imageDimensions.set(id, { w: first.width, h: first.height });
  }

  const firstScene = scenario.byScene.get(scenario.firstSceneId);
  if (!firstScene) throw new Error('rop2 boot: first scene (SCR_M_00) missing');
  const room = scenario.byRoom.get(firstScene.roomId);
  const bgRecord = backgroundName(rop2SceneBackdropId(firstScene) ?? (/** @type {any} */ (room)).imageId);

  const vmMaps = [];
  for (const scene of scenario.byScene.values()) {
    vmMaps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }

  // The mutable host state + bound impls (see createBootState/bindBootHost).
  const S = createBootState({ renderer, setStatus, onTimerAlarm, policy, manifest, scenario, sprites, fontAudit, content, glyphFont, fontRenderable, definitionBytes, imageDimensions, firstScene, room, bgRecord });
  bindBootHost(S);
  const session = new Rop2GameSession({
    maps: vmMaps, sprites: [], imageDimensions, gamePack: ROP2_PACK, clearCount: 0,
    evtSprResolver: S.evtSprResolver, focusLineResolver: S.focusLineResolver,
    // EventMgr_loadSkyImg @0x3e2f4-0x3e318: u8(sky-0 height) - u8(LIVE lcd H).
    skyHoldByte: () => rop2SkyHoldByte(S.recordDims('i/IMG_SKY_0')?.h ?? 0, renderer.ctx?.canvas?.height ?? LOGICAL_HEIGHT, { policy }),
    onTimerAlarm: onTimerAlarm ?? null, policy,
  });
  S.session = session;
  S.liveSession = session;
  S.currentCamFx = session.camFx ?? null;
  S.currentLoaderGen = session.loaderGeneration ?? null;
  (/** @type {any} */ (session)).onSetItemCursor = /** @type {(item: any, char: any) => any} */ ((item, char) => { setRoomCursorItemImpl(S, item, char); });
  (/** @type {any} */ (session)).onSelectCommitKey = /** @type {(via: any) => any} */ ((via) => { selectCommitKeyImpl(S, via); });
  void S.preloadTimerArt();
  return buildBootApi(S);
}
