// @ts-check
/**
 * RoP4 minigame presenter: the in-story `MiniGame` (src/game/rop4/minigame4/*, ported from MiniGame::* 0xac7d8-0xb2c2c and
 * replayed under Unicorn by tests/rop4-parity-minigames.test.js) on the frame host of src/ui/rop4/framehost.js, as something a
 * page can run: asset preload, ONE native frame per `step()` (GameImpl::update + draw), scheduled at trunc(1000/fps)
 * (33 ms for the fresh profile's 30 fps), pointer input exactly like
 * GameImpl::appPointer* (latched, handled at the start of the next update) and `paint(rgba)`.
 *
 * Native frame order (GameFrame state 2 with [ev+0xf4] == 1):
 *   update: a latched press / release / drag -> GameFrame::Touch_Proc -> EventMgr::Touch_Proc 0x89124 ->
 *           MiniGame_checkTouchPoint 0xb1cf4; then EventMgr::Process 0x8acd8 -> MiniGame_Process 0xb0818;
 *   draw:   EventMgr::PreRender 0x8a924 ends with MiniGame_Render 0xb1c40 (over the already drawn room), then
 *           UICore::UIRender (nothing: every component is deactivated), then GameFrame::PostRender state 2 0x96338 ->
 *           EventMgr::DrawDefSingle 0x7eed8 (the scene-1 singles: the sidebar, component 6, and the back button,
 *           component 0x13).
 * EventMgr::TickEvent 0x8935c creates the object (op 34), hides every UI component (UI_SetComponentAllActivated(false)
 * 0x89530) and runs EventMgr::SetDefBack 0x7f424: UI scene 1, comp 6 single + action 1, comps 0xe / 0x16 off, comp 0x13
 * single on. Releasing comp 0x13 is MiniGame::onReleasedComponent 0xafbb8 (the game is given up).
 * EventMgr::FinishMiniGame 0x89810 (reached through `env.finishMiniGame`): the verdict is reported through `takeVerdict()`.
 *
 * No DOM; `fetchJson(path)` loads relative to the assets root.
 */
import { createFrameHost, BaseFrame } from './frame-controller.js';
import { createUiAssets } from '../assets/ui-assets.js';
import { createEFont, createText, createUiStrings } from './ui-text.js';
import { uiSetFullScreenPosition } from './fullscreen.js';
import { BigPopup, POPUP_CONTAINERS, POPUP_DEFS } from './big-popup.js';
import { MiniGame4, GBM_RES } from '../../application/minigames/core.js';
import { Mem } from '../../domain/minigames/memory.js';
import { createUmRand } from '../../domain/rng.js';
import { Fb565, prepareImage } from '../render/ui565.js';
import { paintRop4GfxOps565 } from '../render/rop4-draw.js';
import { ROP4_UI_DEF_BASE, ROP4_UI_CONTAINER_BASE, spDrawEff, spMaxFrame, spriteResource } from '../render/ui-sprite.js';
import { sceneView } from '../../domain/textbox.js';

const UP5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) UP5[i] = (i << 3) | (i >> 2);
const UP6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) UP6[i] = (i << 2) | (i >> 4);

/** Sprite definitions / image containers each body loads (SP_LoadSpriteRes calls of the Initialize routines). */
const BODY_SPRITES = Object.freeze({
  2: { defs: [2179], images: [2173] }, 3: { defs: [2179], images: [2173] },
  4: { defs: [2176], images: [2171] },
  10: { defs: [2177, 2178, 2182, 2183], images: [2172] },
});

/** The frame the minigame lives on: the GameFrame state-2 stand-in (UI scene 1 + the MiniGame object). */
export class MinigameFrame extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) { super(host, id); this.mg = null; this.defMotComp = -1; }

  /** @this {any} */ attach(/** @type {any} */ mg) { this.mg = mg; return mg; }

  // GameFrame::Touch_Proc -> EventMgr::Touch_Proc @0x89124 ([ev+0xf4] == 1 -> MiniGame_checkTouchPoint)
  /** @this {any} */ touchProc() { this.mg?.checkTouchPoint(); }
  // EventMgr::Process @0x8acd8 -> MiniGame_Process
  /** @this {any} */ process() { this.mg?.process(); }
  // EventMgr::PreRender @0x8a924 tail: MiniGame_Render
  /** @this {any} */ preRender(/** @type {any} */ g) { this.mg?.render(g); }
  // GameFrame::PostRender state 2 @0x96338 -> EventMgr::DrawDefSingle @0x7eed8: the scene-1 arm (the mount is always
  // scene 1 via SetDefBack @0x7f424) draws the singles 6 / 0xe / 0x1a / 0x13 / 0x16 in order; UI_DrawSingleComponent
  // skips the unset ones, so this paints the sidebar (comp 6) and the give-up button (comp 0x13).
  /** @this {any} */ postRender(/** @type {any} */ g) {
    if (this.UI_GetSceneIndex() !== 1) return;
    for (const c of [6, 0xe, 0x1a, 0x13, 0x16]) this.UI_DrawSingleComponent(g, c);
  }

  /** EventMgr::onPressedComponent 0x7ecd4: scene 1, comps 0x13 / 0x16 show the pressed motion 3 (and remember it). */
  /** @this {any} */ onPressedComponent(/** @type {any} */ i) {
    if (this.UI_GetSceneIndex() !== 1) return;
    if (i === 0x16 || i === 0x13) {
      this.defMotComp = i;
      this.UI_SetComponentAction(i, 3, false);
    }
  }

  /** EventMgr::onReleasedComponent 0x86480: UI_SetDefMot (pressed motion back), then the MiniGame. */
  /** @this {any} */ onReleasedComponent(/** @type {any} */ i, /** @type {any} */ j) {
    if (this.defMotComp !== -1) {
      this.UI_SetComponentAction(this.defMotComp, 0, false); // EventMgr::UI_SetDefMot @0x7ede4
      this.defMotComp = -1;
    }
    this.mg?.onReleasedComponent(i, j);
  }
}

async function preloadMinigameFor(/** @type {any} */ assets, /** @type {any} */ loaded, /** @type {any} */ idx) {
  const key = `idx${idx}`;
  if (loaded.has(key)) return;
  const containers = [`df${GBM_RES[idx]}_0`];
  const defs = [];
  const spr = (/** @type {any} */ (BODY_SPRITES))[idx];
  if (spr) {
    defs.push(...spr.defs);
    for (const i of spr.images) containers.push(`df${i}_0`);
  }
  if (idx === 5 || idx === 6) { containers.push(...POPUP_CONTAINERS); defs.push(...POPUP_DEFS); }
  await assets.preloadContainers(containers);
  await assets.preloadDefs(defs);
  loaded.add(key);
}

async function preloadMinigameScene1(/** @type {any} */ assets, /** @type {any} */ loaded) {
  if (loaded.has('scene1')) return;
  const names = new Set(['df2120_0']);
  for (const c of assets.uiData.pages[1].comps) {
    if (!c.art) continue;
    try {
      await assets.preloadDefs([c.art + ROP4_UI_DEF_BASE]);
      for (const rel of assets.def(c.art + ROP4_UI_DEF_BASE).relImages) names.add(`df${ROP4_UI_CONTAINER_BASE + rel}_0`);
    } catch { /* expected: unstaged UI art is skipped gracefully */ }
  }
  for (const n of names) { try { await assets.preloadContainers([n]); } catch { /* expected: missing container is skipped gracefully */ } }
  loaded.add('scene1');
}

function createMinigameEnv(/** @type {any} */ st, /** @type {any} */ { inGame, gd, getSwitchEvent, menuGate, rand, sinks }) {
  const { assets, efont, host, lcd, patchPolicy } = st;
  return {
    inGame,
    patchPolicy,
    screen: { w: lcd.w, h: lcd.h },
    centre: () => ({ x: (lcd.w - 0x28) >> 1, y: lcd.h >> 1 }),
    touch: host.cVar,
    now: () => host.now() | 0,
    rand,
    playSound: (/** @type {any} */ id, /** @type {any} */ a, /** @type {any} */ b) => sinks.sound?.(id, a, b),
    getSwitchEvent,
    finishMiniGame: (/** @type {any} */ win) => {
      if (st.verdict !== null || st.mg === null) return;
      st.verdict = { win: win !== 0 };
      const done = st.mg;
      st.mg = null;
      if (st.frame) st.frame.mg = null;
      done.finalize();
      if (st.frame) st.frame.UI_SetComponentSingle(0x13, false);
    },
    menuGate,
    gameData: gd,
    saveMiniGame: () => sinks.save?.(gd),
    pageSetMiniGameState: (/** @type {any} */ state) => sinks.pageState?.(state),
    touchIsReleaseState: () => host.cVar.release.x >= 0,
    touchIsMoveState: () => host.cVar.drag.x >= 0,
    touchInitAll: () => host.touchInitAll(),
    gbmLoad: (/** @type {any} */ res) => {
      const rec = `df${res}_0`;
      return Array.from({ length: assets.count(rec) }, (/** @type {any} */ _, /** @type {any} */ i) => assets.handle(rec, i));
    },
    spLoad: (/** @type {any} */ _off, /** @type {any} */ defId, /** @type {any} */ imgId) => spriteResource(assets.def(defId), imgId),
    spFree: () => {},
    spMaxFrame: (/** @type {any} */ h, /** @type {any} */ action, /** @type {any} */ sub) => spMaxFrame(h.def, action, sub),
    spDrawRes: (/** @type {any[]} */ ...args) => {
      const [g, h, action, sub, frameRef, x, y, _anchor, sA, sB] = args;
      spDrawEff(g, h.def, (/** @type {any} */ child, /** @type {any} */ idx) => assets.handle(h.containers[child], idx), action, sub, frameRef, x, y, sA, sB, false);
    },
    spDrawPlain: (/** @type {any[]} */ ...args) => {
      const [g, h, action, sub, frameRef, x, y] = args;
      spDrawEff(g, h.def, (/** @type {any} */ child, /** @type {any} */ idx) => assets.handle(h.containers[child], idx), action, sub, frameRef, x, y, -1, -1, false);
    },
    textFor: (/** @type {any} */ g) => createText(g, efont),
    newPopup: () => new BigPopup(st.popupHost),
  };
}

function setupMinigameFrame(/** @type {any} */ frame, /** @type {any} */ _mg, /** @type {any} */ inGame, /** @type {any} */ lcd) {
  if (!inGame) {
    frame.UI_SetComponentAllActivated(false);
    frame.postRender = () => {};
    return;
  }
  frame.UI_SetComponentAllActivated?.(false);
  const view = { s2: 0, ...sceneView(lcd.w, lcd.h, lcd.w - 0x28, lcd.h) };
  if (frame.UI_GetSceneIndex() !== 1) {
    frame.UI_ChangeUIScene(1);
    uiSetFullScreenPosition(frame, 1, view);
  }
  frame.UI_SetComponentSingle(6, true);
  frame.UI_SetComponentAction(6, 1, false);
  frame.UI_SetComponentSingle(0xe, false);
  frame.UI_SetComponentSingle(0x16, false);
  if (!frame.UI_GetComponentSingle(0x13)) frame.UI_SetComponentSingle(0x13, true);
}

function paintMinigameFrame(/** @type {any} */ st, /** @type {any} */ rgba, /** @type {any} */ w, /** @type {any} */ h) {
  const { fb, imageOf, font, ops } = st;
  if (w !== fb.width || h !== fb.height) throw new RangeError('rop4 minigame presenter: the screen is 400x240');
  for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) {
    fb.data[i] = ((rgba[p] >> 3) << 11) | ((rgba[p + 1] >> 2) << 5) | (rgba[p + 2] >> 3);
  }
  paintRop4GfxOps565(fb, ops, { imageOf, font });
  for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) {
    const v = fb.data[i];
    rgba[p] = UP5[(v >> 11) & 31]; rgba[p + 1] = UP6[(v >> 5) & 63]; rgba[p + 2] = UP5[v & 31]; rgba[p + 3] = 255;
  }
}

function attachMinigameToPage(/** @type {any} */ st, /** @type {any} */ presenter, /** @type {any} */ page) {
  if (!st.mg || st.mg.env.inGame) throw new Error('rop4 minigame presenter: attach requires page mode');
  const h = page.host ?? page;
  if (!h?.cVar || typeof h.touchInitAll !== 'function') throw new TypeError('rop4 minigame presenter: page host required');
  st.mg.env.touch = h.cVar;
  st.mg.env.now = () => h.now() | 0;
  st.mg.env.touchIsReleaseState = () => h.cVar.release.x >= 0;
  st.mg.env.touchIsMoveState = () => h.cVar.drag.x >= 0;
  st.mg.env.touchInitAll = () => h.touchInitAll();
  st.mg.popup.host.cVar = h.cVar;
  st.mg.popup.host.text = h.text;
  st.mg.popup.host.touchInitPressed = () => h.touchInitPressed();
  st.mg.popup.host.touchInitAll = () => h.touchInitAll();
  return presenter;
}

export async function createMinigamePresenter(/** @type {any} */ { fetchJson, root = 'assets4', clock, font = null, lcd = { w: 400, h: 240 }, patchPolicy = null }) {
  const assets = createUiAssets({ fetchJson, root });
  await assets.preloadCore();
  const strings = createUiStrings(await fetchJson(`${root}/ui/strings.json`));
  const loaded = new Set();
  const prepared = new Map();
  const imageOf = (/** @type {any} */ rec, /** @type {any} */ child) => {
    const k = `${rec}:${child}`;
    if (!prepared.has(k)) prepared.set(k, prepareImage(assets.childData(rec, child)));
    return prepared.get(k);
  };
  const fb = new Fb565(lcd.w, lcd.h);
  /** @type {any} */ const st = {
    assets, strings, loaded, imageOf, fb,
    efont: createEFont(), font, lcd, patchPolicy,
    host: null, frame: null, mg: null, ops: [], verdict: null, rand: createUmRand(0), popupHost: null,
  };
  const presenter = {
    /** @this {any} */ get mg() { return st.mg; },
    /** @this {any} */ get isOpen() { return st.mg !== null; },
    /** @this {any} */ get ops() { return st.ops; },
    /** @this {any} */ takeVerdict() { const v = st.verdict; st.verdict = null; return v; },
    /** @this {any} */ async begin(/** @type {any} */ { gameIdx, str = null, getSwitchEvent = () => 0, inGame = 1, gameData = null, menuGate = () => 0, rand: r = null, sinks = {} }) {
      await preloadMinigameFor(assets, loaded, gameIdx);
      if (inGame) await preloadMinigameScene1(assets, loaded);
      st.rand = r ?? createUmRand(clock() >>> 0);
      st.verdict = null;
      st.host = createFrameHost({ data: assets.uiData, sprites: assets.sprites, images: assets, services: {}, now: clock, factories: { 2: (/** @type {any} */ h, /** @type {any} */ id) => new MinigameFrame(h, id) } });
      st.host.cVar.gfxReady = true; st.host.cVar.op = 1; st.host.cVar.idx = 2; st.host.framemgrProc();
      st.frame = st.host.frame;
      st.popupHost = { cVar: st.host.cVar, images: assets, strings, text: createText(st.host.gfx, st.efont), playSound: (/** @type {any} */ id, /** @type {any} */ a, /** @type {any} */ b) => sinks.sound?.(id, a, b), touchInitPressed: () => st.host.touchInitPressed(), touchInitAll: () => st.host.touchInitAll() };
      const gd = gameData ?? new Mem(0x2000);
      const env = createMinigameEnv(st, { inGame, gd, getSwitchEvent, menuGate, rand: st.rand, sinks });
      st.mg = new MiniGame4(env); st.mg.initialize(gameIdx, str); st.frame.attach(st.mg);
      setupMinigameFrame(st.frame, st.mg, inGame, lcd);
      st.ops = [];
      return st.mg;
    },
    /** @this {any} */ step() { if (!st.host) return []; st.host.update(); st.ops = structuredClone(st.host.draw()); return st.ops; },
    /** @this {any} */ pointer(/** @type {any} */ kind, /** @type {any} */ x, /** @type {any} */ y) { if (st.host) st.host.pointer(kind, x, y); },
    attach: (/** @type {any} */ page) => attachMinigameToPage(st, presenter, page),
    /** @this {any} */ touchProc() { st.mg?.checkTouchPoint(); },
    /** @this {any} */ process() { st.mg?.process(); },
    /** @this {any} */ render(/** @type {any} */ g) { if (st.mg) st.mg.render(g); },
    /** @this {any} */ close() { st.host = null; st.frame = null; st.mg = null; st.ops = []; },
    /** @this {any} */ free() { if (st.mg) st.mg.finalize(); if (st.frame) st.frame.UI_SetComponentSingle(0x13, false); },
    paint: (/** @type {any} */ rgba, /** @type {any} */ w = lcd.w, /** @type {any} */ h = lcd.h) => paintMinigameFrame(st, rgba, w, h),
    /** @this {any} */ paintFb(/** @type {any} */ targetFb) {
      if (!targetFb || targetFb.width !== lcd.w || targetFb.height !== lcd.h) {
        throw new RangeError('rop4 minigame presenter: the screen is 400x240');
      }
      return paintRop4GfxOps565(targetFb, st.ops, { imageOf: st.imageOf, font: st.font });
    },
  };
  return presenter;
}
