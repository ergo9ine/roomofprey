// @ts-check
/** RoP4 event frame presenter: the native EventMgr UI half (src/ui/rop4/eventmgr.js: dialogue boxes, choice boxes) on the
 *  frame host of src/ui/rop4/framehost.js as something a page can run: asset preload, ONE native frame per `step()`
 *  (scheduled at trunc(1000/fps), 33 ms for the fresh profile's 30 fps),
 *  (GameImpl::update + draw, the PreRender / UIRender / PostRender order of GameFrame state 2), pointer / key input
 *  exactly like GameImpl::appPointer* / appKey* (latched, handled at the start of the next update), and `paint(rgba)`
 *  which blits the frame's draw list over a 400x240 RGBA frame: UI sprites through Fb565.drawRegion (the byte-exact
 *  SDKGraphics::drawRegion port), fills through the 565 primitives, text through the baked MX bitmap glyphs.
 *
 *  No DOM; `fetchJson(path)` is the page's loader (path relative to the assets root, e.g. 'ui/uidata.json').
 */
import { createFrameHost, BaseFrame } from './frame-controller.js';
import { createUiAssets } from '../assets/ui-assets.js';
import { EventMgrUi } from './event-manager.js';
import { Fb565, prepareImage } from '../render/ui565.js';
import { paintRop4GfxOps565 } from '../render/rop4-draw.js';
import { ROP4_UI_DEF_BASE, ROP4_UI_CONTAINER_BASE, spriteResource } from '../render/ui-sprite.js';
import { rop4CharSpriteDef, rop4CharGbmIdx } from '../assets/character-sprites.js';
import { changeHsbPalette565 } from '../../../../platform/primitives/rgb565.js';
import { realCharImgIdx } from './face-machine.js';
import { battleFaceNames } from './battle-controller.js';
import { routeAssetNames, RT_DEF, RT_IMG, RT_COMP_LEFT, RT_COMP_RIGHT, RT_COMP_OK } from './route-controller.js';
import { QTE_DEF, QTE_IMG } from '../../application/qte.js';
import { sceneView } from '../../domain/textbox.js';

const UP5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) UP5[i] = (i << 3) | (i >> 2);
const UP6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) UP6[i] = (i << 2) | (i >> 4);

/** UI scenes the event frame lives on: 1 = TALK WINDOW, 2 = TALK_QUARRAL (EventMgr::SetDefSkip 0x7f4ec). */
const EVENT_SCENES = Object.freeze([1, 2]);

/** The GameFrame state-2 stand-in: UI scene + EventMgr UI half. */
export class EventFrame extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) { super(host, id); this.em = null; }

  /** @this {any} */ attach(/** @type {any} */ em) { this.em = em; return em; }
  /** @this {any} */ touchProc() { this.em?.touchProc(this.host); } // GameFrame::Touch_Proc state 2 -> EventMgr::Touch_Proc @0x89124
  /** @this {any} */ onPressedComponent(/** @type {any} */ i, /** @type {any} */ j) { this.em?.onPressedComponent(i, j); }
  /** @this {any} */ onReleasedComponent(/** @type {any} */ i, /** @type {any} */ j) { this.em?.onReleasedComponent(i, j); }
  /** @this {any} */ uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) { this.em?.uiOnSpriteEndFrame(i, a); }
  /** @this {any} */ keyPressed(/** @type {any} */ code) { this.em?.qte.keyPressed(code); super.keyPressed(code); } // EventMgr::KeyPressed @0x847c8 (the QTE) + the base
  /** @this {any} */ keyReleased(/** @type {any} */ code) { if (!this.em?.keyReleased(code)) super.keyReleased(code); }
  /** @this {any} */ process() { this.em?.process(); } // GameFrame::Process state 2 -> EventMgr::Process @0x8acd8
  /** @this {any} */ preRender(/** @type {any} */ g) { this.em?.preRender(g); }
  // GameFrame::PostRender state 2 @0x96294: EventMgr::PostRender (@0x96494), then DrawDefSingle (@0x96338)
  /** @this {any} */ postRender(/** @type {any} */ g) { this.em?.postRender(g); this.em?.drawDefSingle(g); }
}

async function preloadEventPresenterAssets(/** @type {any} */ assets) {
  // every UI art of the two TALK pages (their sprite defs and the image containers the defs name)
  const arts = new Set();
  for (const sc of EVENT_SCENES) for (const c of assets.uiData.pages[sc].comps) if (c.art) arts.add(c.art);
  // an art whose def / image record is not staged (the battle comps of the same pages) is skipped: a frame that draws it
  // throws there, loudly, instead of at boot
  const missing = [];
  const names = new Set(['df2120_0']);
  for (const a of arts) {
    try {
      await assets.preloadDefs([a + ROP4_UI_DEF_BASE]);
      for (const rel of assets.def(a + ROP4_UI_DEF_BASE).relImages) names.add(`df${ROP4_UI_CONTAINER_BASE + rel}_0`);
    } catch { missing.push(`art ${a}`); }
  }
  for (const n of names) { try { await assets.preloadContainers([n]); } catch { missing.push(n); } }
  return missing;
}

function createEventPresenterEnv(/** @type {any} */ { assets, lcd, hero, costume, charName, npcName, route, patchPolicy, getHost }) {
  const prepared = new Map();
  /** GrpMgr::ChangeHSB(img, 0, 0, level) applied per container by EventMgr::SetBright (RestorePal first): rec -> level. */
  const brightOf = new Map();
  const imageOf = (/** @type {any} */ rec, /** @type {any} */ child) => {
    const level = brightOf.get(rec) ?? 0;
    const k = `${rec}:${child ?? 0}:${level}`;
    if (!prepared.has(k)) {
      const data = assets.childData(rec, child ?? 0);
      prepared.set(k, prepareImage(level === 0 ? data : { ...data, palette: changeHsbPalette565(data.palette, 0, 0, level, 0xf81f) }));
    }
    return prepared.get(k);
  };
  const env = {
    lcd, hero, costume, charName, npcName, route, patchPolicy,
    charSet: () => (getHost()?.cVar ? 1 : 1), // [G+0x16] == 1: the booted option byte
    def: (/** @type {any} */ id) => assets.def(id),
    container: (/** @type {any} */ name, /** @type {any} */ sub) => assets.handle(name, sub),
    single: (/** @type {any} */ id) => { const name = `df${id}_0`; const c = assets.childData(name, 0); return { rec: name, child: null, w: c.w, h: c.h }; },
    loadChar: (/** @type {any} */ c, /** @type {any} */ res) => { for (const id of res.images) brightOf.delete(`df${id}_0`); },
    setBright: (/** @type {any} */ c, /** @type {any} */ level, /** @type {any} */ res) => { for (const id of res.images) { if (level === 0) brightOf.delete(`df${id}_0`); else brightOf.set(`df${id}_0`, level); } },
  };
  return { env, imageOf };
}

/** Fetch what a text op is about to need (the frames draw synchronously): the speaker's sprite definition + image containers, the cut-in / close-up picture. */
async function presenterPrepare(/** @type {any} */ assets, /** @type {any} */ costume, /** @type {any} */ route, /** @type {any} */ op, /** @type {any} */ bytes) {
  const assetNames = [];
  const defs = [];
  if (op === 0x42 || op === 0x43 || op === 66 || op === 67) {
    const c = realCharImgIdx(bytes[0] ?? 0);
    if (c >= 0 && c <= 8) {
      defs.push(rop4CharSpriteDef(c, true));
      for (let k = 0; k < 4; k += 1) assetNames.push(`df${rop4CharGbmIdx(c, k) + costume(k, c)}_0`);
    }
  }
  if (op === 60) { // BattleStart: LoadFace(opponent = token2), LoadFace(player = token0) (@0x833bc / @0x83540)
    const f = battleFaceNames([bytes[2] ?? 0, bytes[0] ?? 0], { charSet: 1, costume: (/** @type {any} */ k, /** @type {any} */ c) => costume(k, c) });
    defs.push(...f.defs);
    assetNames.push(...f.names);
  }
  if (op === 25) { // LoadEyePlay @0x80fbc: SP_LoadSpriteRes(+0xf8, def 0x625 + id, image 0x61b) for an operand <= 8
    const id = (((bytes[0] ?? 0) << 24) >> 24);
    if (id <= 8) {
      defs.push((0x625 + id) & 0xffff);
      await assets.preloadDefs(defs);
      assetNames.push(...spriteResource(assets.def((0x625 + id) & 0xffff), 0x61b).containers);
    }
  }
  if (op === 38) { // the QTE sprite (QTE::init @0xc56ec: SP_LoadSpriteRes(def 2180, image 2174))
    defs.push(QTE_DEF);
    assetNames.push(`df${QTE_IMG}_0`);
  }
  if (op === 0x29) { // LoadRouteSelect @0x87774: the title card (def 0x600, image 0x5dc), the strip, every option's background + character sprite
    const nm = routeAssetNames(route.raw(bytes[0] & 0xff), { costume: (/** @type {any} */ k, /** @type {any} */ c) => costume(k, c), charSet: 1 });
    defs.push(...nm.defs);
    assetNames.push(...nm.names, 'df2120_0');
    await assets.preloadDefs(defs);
    assetNames.push(...spriteResource(assets.def(RT_DEF), RT_IMG).containers);
  }
  if (op === 63 || op === 64) assetNames.push(`df${0x257 + (bytes[0] ?? 0)}_0`);
  if (op === 69 || op === 70) assetNames.push(`df${0x213 + (bytes[0] ?? 0)}_0`);
  if (defs.length) await assets.preloadDefs(defs);
  await assets.preloadContainers(assetNames);
}

/**
 * @param {object} p
 * @param {(path:string)=>Promise<object>} p.fetchJson page loader (path relative to the assets root)
 * @param {()=>number} p.clock the app clock (ms)
 * @param {object|null} p.font baked MX bitmap font (render/rop4/mxtext.js createMxFont)
 * @param {()=>number} [p.hero] GameData +0 (the current hero character)
 * @param {(part:number, ch:number)=>number} [p.costume] GameData::GetCostume(true, ch, part)
 * @param {(id:number)=>Uint8Array} [p.charName] the character table name (CP949)
 * @param {(id:number)=>Uint8Array} [p.npcName] SDKUtils::getString(id + 0x130) (CP949)
 * @param {{raw:(row:number)=>number[], roomName:(i:number)=>Uint8Array, roomEpisode:(i:number)=>number}|null} [p.route] the route select CSV (op 41, routehost.js)
 */
export async function createEventPresenter(/** @type {any} */ {
  fetchJson, root = 'assets4', clock, font = null, lcd = { w: 400, h: 240 },
  hero = () => 0, costume = () => 0, charName = () => new Uint8Array(0), npcName = () => new Uint8Array(0), route = null,
  patchPolicy = null,
}) {
  const assets = createUiAssets({ fetchJson, root });
  await assets.preloadCore();
  const missing = await preloadEventPresenterAssets(assets);
  /** @type {any} */ let host = null;
  /** @type {any} */ let frame = null;
  /** @type {any} */ let ops = [];
  let pauseCount = 0;
  const { env, imageOf } = createEventPresenterEnv({ assets, lcd, hero, costume, charName, npcName, route, patchPolicy, getHost: () => host });
  const fb = new Fb565(lcd.w, lcd.h);

  const boot = (/** @type {any} */ make) => {
    host = createFrameHost({
      data: assets.uiData, sprites: assets.sprites, images: assets, services: {}, now: clock,
      factories: { 2: (/** @type {any} */ h, /** @type {any} */ id) => new EventFrame(h, id) },
    });
    host.cVar.gfxReady = true;
    host.cVar.op = 1; host.cVar.idx = 2;
    host.framemgrProc();
    frame = host.frame;
    ops = [];
    pauseCount = 0;
    return make(frame);
  };
  const mkEm = (/** @type {any} */ f, /** @type {any} */ { view, getString, sinks }) => f.attach(new EventMgrUi({ frame: f, view, getString, now: () => host.now(), sinks, env }));

  const presenter = {
    /** @this {any} */ get em() { return frame?.em ?? null; },
    /** @this {any} */ get isOpen() { return Boolean(frame); },
    missing,
    /** @this {any} */ get ops() { return ops; },
    /** The Scene::InitVar view struct of a room whose map is mapW x mapH. */
    /** @this {any} */ viewFor(/** @type {any} */ mapW, /** @type {any} */ mapH) { return { s2: 0, ...sceneView(lcd.w, lcd.h, mapW, mapH) }; },

    /** Start the event session (GameFrame state 2: the UI scene + EventMgr UI half live until `close`). */
    /** @this {any} */ begin(/** @type {any} */ { view, getString, sinks = {} }) {
      if (frame) { frame.em.view = view; frame.em.getString = getString; frame.em.sinks = sinks; return frame.em; }
      return boot((/** @type {any} */ f) => mkEm(f, { view, getString, sinks }));
    },
    /** Fetch what a text op is about to need (the frames draw synchronously): the speaker's sprite definition + image containers,
     *  the cut-in / close-up picture. */
    /** @this {any} */ async prepare(/** @type {any} */ op, /** @type {any} */ bytes) { return presenterPrepare(assets, costume, route, op, bytes); },
    /** EventMgr::onFunction(op, token) for a text op. `bytes` = the op's operand bytes. */
    /** @this {any} */ text(/** @type {any} */ op, /** @type {any} */ bytes) { return frame.em.onFunction(op, bytes); },
    /** [P4-C29] Fetch image containers the page's event-sprite sink pushes leaves of (LoadEvtSpr's resources, vm-rop4 evtSpr4). */
    /** @this {any} */ async prepareContainers(/** @type {any} */ containerNames) { await assets.preloadContainers(containerNames); },
    /** [P4-C29] True when `paint` can resolve a container (it was prepared). */
    /** @this {any} */ hasContainer(/** @type {any} */ name) { return assets.has(name); },
    /** EventMgr::onFunction(60, token): BattleStart (the faces must be prepared first). */
    /** @this {any} */ battleStart(/** @type {any} */ bytes) { return frame.em.onFunction(60, bytes); },
    /** EventMgr::onFunction(59, token): BattleEnd(result). */
    /** @this {any} */ battleEnd(/** @type {any} */ result) { return frame.em.onFunction(59, [result & 0xff]); },
    /** EventMgr::ReleaseBattle 0x80c88 (scene start: InitTemp 0x87300). */
    /** @this {any} */ battleRelease() { return frame?.em?.battle.release(); },
    /** @this {any} */ get battle() { return frame?.em?.battle ?? null; },
    /** EventMgr::onFunction(38, token): the QTE launch (def 2180 + image 2174 must be prepared first). */
    /** @this {any} */ qteStart(/** @type {any} */ bytes) { return frame.em.onFunction(38, bytes); },
    /** @this {any} */ get qte() { return frame?.em?.qte ?? null; },
    /** EventMgr::onFunction(25, token): LoadEyePlay (the compare card; `prepare(25, bytes)` first). */
    /** @this {any} */ eyeStart(/** @type {any} */ bytes) { return frame.em.onFunction(25, bytes); },
    /** EventMgr::onFunction(0x29, token): LoadRouteSelect (`prepare(0x29, bytes)` first). */
    /** @this {any} */ routeStart(/** @type {any} */ bytes) { return frame.em.onFunction(0x29, bytes); },
    /** @this {any} */ get route() { return frame?.em?.route ?? null; },
    /** The collision rectangles of the route buttons (screen space) while the screen is up: { left, right, ok }. */
    /** @this {any} */ routeButtons() {
      if (!frame || !frame.em.route.active) return null;
      const rect = (/** @type {any} */ i) => { try { return { ...frame.ui.collisionRect(i, 0) }; } catch { return null; } };
      return { left: rect(RT_COMP_LEFT), right: rect(RT_COMP_RIGHT), ok: rect(RT_COMP_OK) };
    },
    /** EventMgr::onFunction(op, token) for a choice box (104..107 = 0x68..0x6b). */
    /** @this {any} */ select(/** @type {any} */ op, /** @type {any} */ bytes) { return frame.em.openSelect(op, bytes); },
    /** @this {any} */ set sinks(/** @type {any} */ v) { if (frame) frame.em.sinks = v; },
    /** @this {any} */ close() { host = null; frame = null; ops = []; pauseCount = 0; },

    /** One native frame (GameImpl::update + draw); the clock must have advanced by the caller (`clock`). */
    /** @this {any} */ step() {
      if (!host) return [];
      host.update();
      if (!host) return []; // a verdict raised during the update closed the session (the VM resumed)
      ops = structuredClone(host.draw());
      pauseCount = frame?.em?.tb?.pauseCount ?? 0;
      return ops;
    },
    /** GameImpl::update 0x9969c only (the touch latches, then GameFrame::Process): false when no session is up after it. */
    /** @this {any} */ update() {
      if (!host) return false;
      host.update();
      return Boolean(host); // a verdict raised during the update may have closed the session (the VM resumed)
    },
    /** GameImpl::draw 0x995a8 only, for the frame `update()` advanced (P4-C07: the QTE's Process runs inside session.tick). */
    /** @this {any} */ render() {
      if (!host) return [];
      ops = structuredClone(host.draw());
      pauseCount = frame?.em?.tb?.pauseCount ?? 0;
      return ops;
    },
    /** @this {any} */ pointer(/** @type {any} */ kind, /** @type {any} */ x, /** @type {any} */ y) { if (host) host.pointer(kind, x, y); },
    /** @this {any} */ key(/** @type {any} */ kind, /** @type {any} */ code) { if (host) host.key(kind, code); },

    /** Blit the last frame's ops over `rgba` (Uint8ClampedArray w*h*4, 400x240): the canvas pixels are quantised to 565
     *  first (the room is 565 art), drawn, and expanded back. */
    /** @this {any} */ paint(/** @type {any} */ rgba, /** @type {any} */ w = lcd.w, /** @type {any} */ h = lcd.h) {
      if (w !== fb.width || h !== fb.height) throw new RangeError('rop4 event presenter: the screen is 400x240');
      for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) {
        fb.data[i] = ((rgba[p] >> 3) << 11) | ((rgba[p + 1] >> 2) << 5) | (rgba[p + 2] >> 3);
      }
      paintRop4GfxOps565(fb, ops, { imageOf, font, pauseCount });
      for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) {
        const v = fb.data[i];
        rgba[p] = UP5[(v >> 11) & 31]; rgba[p + 1] = UP6[(v >> 5) & 63]; rgba[p + 2] = UP5[v & 31]; rgba[p + 3] = 255;
      }
    },
    /** @this {any} */ paintFb(/** @type {any} */ targetFb) {
      if (!targetFb || targetFb.width !== lcd.w || targetFb.height !== lcd.h) {
        throw new RangeError('rop4 event presenter: the screen is 400x240');
      }
      return paintRop4GfxOps565(targetFb, ops, { imageOf, font, pauseCount });
    },
  };
  return presenter;
}
