// @ts-check
/**
 * Pack-4 front-end runtime: the shipped GameImpl frame manager (src/ui/rop4/framehost.js) running the ported title / menu / game-start /
 * slot / option / help frames (src/ui/rop4/frames/*) as something a page can run: asset preload (UI sprite defs, image containers, UI
 * data, text bank), one native frame per `tick()` (GameImpl::update + draw, the PreRender / UIRender / PostRender order), pointer / key
 * input exactly like GameImpl::appPointer* / appKey* (latched, handled at the start of the next update), `paint(rgba)` over a 400x240
 * RGBA frame, and the platform requests the frames make (`takeRequests`: PlaySound / StopSound / SM_* / Vibrate / Exit / SetMaxFPS /
 * RotateFramebuffer / FS_SaveOptionData / ChangeFrame ...), which the page maps to audio, storage and the game start.
 *
 * Pack-4 server pages (BuyCollection 20..22, Community 23, Contact 24, MiniGamePage 26, Redeem 29)
 * are full local frame ports in `src/packs/rop4/ui/frames/*`, backed by `offline-service.js` (`ROP4-D01`).
 *
 * No DOM; `fetchJson(path)` is the page's loader (path relative to the assets root, e.g. 'ui/uidata.json').
 */
import { createFrameHost, BaseFrame, ROP4_FRAME_SCENE, FRAME } from './frame-controller.js';
import { createUiAssets } from '../assets/ui-assets.js';
import { createUiStrings } from './ui-text.js';
import { createOpPainter } from '../render/op-painter.js';
import { ROP4_FRAME_FACTORIES } from './frames/index.js';
import { TITLE_CONTAINERS, TITLE_DEFS } from './frames/title.js';
import { MENU_CONTAINERS, MENU_DEFS } from './frames/menu.js';
import { GS_CONTAINERS } from './frames/game-start.js';
import { HELP_MERGER } from './frames/help.js';
import { GH_CONTAINERS, GH_DEFS } from './frames/game-hud.js';
import { inventoryAssets } from './frames/inventory.js';
import { POPUP_CONTAINERS, POPUP_DEFS } from './big-popup.js';
import {
  COLLECT_FACTORIES, COLLECT_SCENES, collectAssets,
  A_FACTORIES, A_SCENES, aAssets,
  B_FACTORIES, B_SCENES, bAssets,
  C_FACTORIES, C_SCENES, cAssets,
} from './frames/collection-registry.js';
import { createBuyCollection } from './frames/buy-collection.js';
import { createCommunity } from './frames/community.js';
import { createContact, CONTACT_CONTAINERS } from './frames/contact.js';
import { createMiniGamePage } from './frames/minigame-page.js';
import { createRedeem, REDEEM_CONTAINERS } from './frames/redeem.js';
import { createRoP4OfflineService } from './offline-service.js';
import { createPageHooks } from './page-hooks.js';
import { ROP4_UI_DEF_BASE, ROP4_UI_CONTAINER_BASE } from '../render/ui-sprite.js';

/** GameImpl::CreateFrame: 20/21/22 share BuyCollection; every server page remains in the native frame stack. */
export const ONLINE_FACTORIES = Object.freeze({
  20: createBuyCollection, 21: createBuyCollection, 22: createBuyCollection, 23: createCommunity,
  24: createContact, 26: createMiniGamePage, 29: createRedeem,
});

/** A frame the runtime does not run itself (the game, the collection frames, ...): creating it (GameImpl::CreateFrame) emits an
 *  `ExternalFrame` request and the page takes over until it hands control back with a ReturnFrame. */
export class ExternalFrame extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) { super(host, id); host.request('ExternalFrame', id); }
}

/** The UI scenes of the ported frames (framehost ROP4_FRAME_SCENE): title, menu, game start, slot picker, options, help, save slot, then the
 *  collection / notebook frames (CharMenu 4; ProfileBase / CollectDetail / Keyword 5..7; ColEnd / Mission / Timeline / MiniMap 8..11; the costume pages 17..20). */
const SCENES = Object.freeze([25, 12, 13, 14, 15, 21, 16, 22, 23, 26, ...COLLECT_SCENES, ...A_SCENES, ...B_SCENES, ...C_SCENES, 0, 3]); // 0: the in-game HUD (GameFrame, frames/gamehud.js), 3: the Inventory (frames/inventory.js)

/** The merged-image containers and extra defs the frames load beyond their scenes' arts (every `LoadGbmMerGer` / `SP_LoadSpriteRes` of the ports). */
const EXTRA_CONTAINERS = Object.freeze([...TITLE_CONTAINERS, ...MENU_CONTAINERS, ...GS_CONTAINERS, HELP_MERGER, ...POPUP_CONTAINERS, ...GH_CONTAINERS, ...inventoryAssets().containers, ...CONTACT_CONTAINERS, ...REDEEM_CONTAINERS]);
const EXTRA_DEFS = Object.freeze([...TITLE_DEFS, ...MENU_DEFS, ...POPUP_DEFS, ...GH_DEFS]);

async function preloadFrontEndAssets(/** @type {any} */ assets, /** @type {any} */ content) {
  const missing = [];
  const collect = [collectAssets(), aAssets(content), bAssets(), cAssets()];
  // every art of the scenes (their sprite defs and the image containers the defs name)
  const arts = new Set();
  for (const sc of SCENES) for (const c of assets.uiData.pages[sc].comps) if (c.art) arts.add(c.art);
  const names = new Set([...EXTRA_CONTAINERS, ...collect.flatMap((/** @type {any} */ a) => a.containers)]);
  for (const a of arts) {
    try {
      await assets.preloadDefs([a + ROP4_UI_DEF_BASE]);
      for (const rel of assets.def(a + ROP4_UI_DEF_BASE).relImages) names.add(`df${ROP4_UI_CONTAINER_BASE + rel}_0`);
    } catch { missing.push(`art ${a}`); }
  }
  for (const id of [...EXTRA_DEFS, ...collect.flatMap((/** @type {any} */ a) => a.defs)]) {
    try { await assets.preloadDefs([id]); for (const rel of assets.def(id).relImages) names.add(`df${ROP4_UI_CONTAINER_BASE + rel}_0`); } catch { missing.push(`def ${id}`); }
  }
  for (const n of names) { try { await assets.preloadContainers([n]); } catch { missing.push(n); } }
  return missing;
}

function resolveFrontEndServices(/** @type {any} */ { services, fetchJson, root, font, now, content }) {
  const storage = typeof services.storage === 'function' ? services.storage() : services.storage ?? null;
  const offlineService = services.offlineService === false ? null : services.offlineService ?? createRoP4OfflineService({ storage, policy: services.patchPolicy ?? null });
  const pages = services.pages ?? createPageHooks({ fetchJson, root, font, now: now ?? (() => performance.now()), storage, content, patchPolicy: services.patchPolicy ?? null,
    recordMiniGame: (/** @type {any} */ record) => offlineService?.records.record('mini', record),
  });
  return { storage, offlineService, pages };
}

export async function createFrontEnd(/** @type {any} */ { fetchJson, root = 'assets4', font = null, now = null, services = {}, lcd = { w: 400, h: 240 }, factories = {} }) {
  const assets = createUiAssets({ fetchJson, root });
  await assets.preloadCore();
  const strings = createUiStrings(await fetchJson(`${root}/ui/strings.json`));
  // the served catalog (the keyword / profile pictures the CollectDetail page loads depend on it)
  const content = services.content ?? await fetchJson(`${root}/content.json`).catch(() => null);
  const missing = await preloadFrontEndAssets(assets, content);
  const { offlineService, pages } = resolveFrontEndServices({ services, fetchJson, root, font, now, content });
  await pages.ready();
  const localServices = { ...services, offlineService, pages };
  const painter = createOpPainter({ assets, font, w: lcd.w, h: lcd.h });
  const table = { ...ROP4_FRAME_FACTORIES, ...COLLECT_FACTORIES, ...A_FACTORIES, ...B_FACTORIES, ...C_FACTORIES, ...ONLINE_FACTORIES, ...factories };
  for (let id = 0; id <= FRAME.POPUP; id += 1) if (!table[id]) table[id] = (/** @type {any} */ h, /** @type {any} */ i) => new ExternalFrame(h, i);
  const host = createFrameHost({
    data: assets.uiData, sprites: assets.sprites, images: assets, strings, services: localServices, now,
    factories: table, screen: { w: lcd.w, h: lcd.h },
  });
  localServices.attach?.(host); // the device seams that need the host (the in-game flag cGVar[0xa])
  /** @type {any} */ let ops = [];
  /** @type {any} */ const requests = [];

  const fe = {
    host,
    missing,
    /** @this {any} */ get ops() { return ops; },
    /** @this {any} */ get frame() { return host.frame; },
    /** @this {any} */ get frameName() { return host.frame ? host.frame.constructor.name : null; },
    /** @this {any} */ get fps() { return host.fps; },
    /** Frame period in ms of SDKMIDlet::run 0x741c0: 1000 / maxFPS, integer division (__divsi3). */
    /** @this {any} */ get periodMs() { return Math.trunc(1000 / host.fps); },

    /** GameImpl::dynamic_ctor 0x98b50 requests (1, TitleFrame); a returning player starts on another frame (`idx`). */
    /** @this {any} */ start(/** @type {any} */ idx = FRAME.TITLE) {
      host.cVar.gfxReady = true;
      host.cVar.op = 1; host.cVar.idx = idx;
      host.framemgrProc();
      ops = [];
    },
    /** One native frame; the platform requests of the frame are queued for `takeRequests`. */
    /** @this {any} */ tick() {
      host.update();
      ops = structuredClone(host.draw());
      const r = host.takeRequests();
      if (r.length) requests.push(...r);
      return ops;
    },
    /** @this {any} */ takeRequests() { const r = requests.splice(0, requests.length); return r; },
    /** @this {any} */ pointer(/** @type {any} */ kind, /** @type {any} */ x, /** @type {any} */ y) { host.pointer(kind, x, y); const r = host.takeRequests(); if (r.length) requests.push(...r); },
    /** @this {any} */ key(/** @type {any} */ kind, /** @type {any} */ code) { host.key(kind, code); const r = host.takeRequests(); if (r.length) requests.push(...r); },
    /** Blit the last frame's draw list into `rgba` (Uint8ClampedArray w*h*4). */
    /** @this {any} */ paint(/** @type {any} */ rgba) { painter.paint(rgba, ops); },
    /** Composite a draw list over `rgba` that already holds a painted frame (the in-game HUD over the room). */
    /** @this {any} */ paintOver(/** @type {any} */ rgba, /** @type {any} */ list) { painter.paintOver(rgba, list); },
    /** Blit the last frame's draw list directly into an RGB565 framebuffer (zero RGBA round-trip). */
    /** @this {any} */ paintFb(/** @type {any} */ targetFb) { painter.paintFb(targetFb, ops); },
    /** Composite a draw list directly over an RGB565 framebuffer (the in-game HUD over the room). */
    /** @this {any} */ paintOverFb(/** @type {any} */ targetFb, /** @type {any} */ list) { painter.paintOverFb(targetFb, list); },
    /** Collision rectangle centre of component `comp`, frame `j` of the current frame's scene (automation / accessibility mirror). */
    /** @this {any} */ rectCenter(/** @type {any} */ comp, /** @type {any} */ j = 0) {
      const r = host.frame.ui.collisionRect(comp, j);
      return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
    },
    scenes: ROP4_FRAME_SCENE,
  };
  return fe;
}
