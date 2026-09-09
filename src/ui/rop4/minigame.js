/**
 * RoP4 minigame presenter: the in-story `MiniGame` (src/game/rop4/minigame4/*, ported from MiniGame::* @0xac7d8-0xb2c2c and
 * replayed under Unicorn by tests/rop4-parity-minigames.test.js) on the frame host of src/ui/rop4/framehost.js, as something a
 * page can run: asset preload, ONE native frame per `step()` (GameImpl::update + draw), scheduled at trunc(1000/fps)
 * (33 ms for the fresh profile's 30 fps), pointer input exactly like
 * GameImpl::appPointer* (latched, handled at the start of the next update) and `paint(rgba)`.
 *
 * Native frame order (GameFrame state 2 with [ev+0xf4] == 1):
 *   update: a latched press / release / drag -> GameFrame::Touch_Proc -> EventMgr::Touch_Proc @0x89124 ->
 *           MiniGame_checkTouchPoint @0xb1cf4; then EventMgr::Process @0x8acd8 -> MiniGame_Process @0xb0818;
 *   draw:   EventMgr::PreRender @0x8a924 ends with MiniGame_Render @0xb1c40 (over the already drawn room), then
 *           UICore::UIRender (nothing: every component is deactivated), then GameFrame::PostRender state 2 @0x96338 ->
 *           EventMgr::DrawDefSingle @0x7eed8 (the scene-1 singles: the sidebar, component 6, and the back button,
 *           component 0x13).
 * EventMgr::TickEvent @0x8935c creates the object (op 34), hides every UI component (UI_SetComponentAllActivated(false)
 * @0x89530) and runs EventMgr::SetDefBack @0x7f424: UI scene 1, comp 6 single + action 1, comps 0xe / 0x16 off, comp 0x13
 * single on. Releasing comp 0x13 is MiniGame::onReleasedComponent @0xafbb8 (the game is given up).
 * EventMgr::FinishMiniGame @0x89810 (reached through `env.finishMiniGame`): the verdict is reported through `takeVerdict()`.
 *
 * No DOM; `fetchJson(path)` loads relative to the assets root.
 */
import { createFrameHost, BaseFrame } from './framehost.js';
import { createUiAssets } from './assets.js';
import { createEFont, createText, createUiStrings } from './uitext.js';
import { uiSetFullScreenPosition } from './fullscreen.js';
import { BigPopup, POPUP_CONTAINERS, POPUP_DEFS } from './bigpopup.js';
import { MiniGame4, GBM_RES } from '../../game/rop4/minigame4/core.js';
import { Mem } from '../../game/rop4/minigame4/mem.js';
import { createUmRand } from '../../game/rop4/umrand4.js';
import { Fb565, prepareImage } from '../../render/rop4/ui565.js';
import { drawSDKString } from '../../render/rop4/efont.js';
import { paintOps565 } from '../../render/rop4/mxtext.js';
import { ROP4_UI_DEF_BASE, ROP4_UI_CONTAINER_BASE, spDrawEff, spMaxFrame, spriteResource } from '../../render/rop4/uisprite.js';
import { sceneView } from '../../game/rop4/textbox4.js';
import { fillRectAlpha4, fillRectColor4, fillRectBlend4 } from '../../render/rop4/prim565.js';

const E5 = (v) => (v << 3) | (v >> 2);
const E6 = (v) => (v << 2) | (v >> 4);

/** Sprite definitions / image containers each body loads (SP_LoadSpriteRes calls of the Initialize routines). */
const BODY_SPRITES = Object.freeze({
  2: { defs: [2179], images: [2173] }, 3: { defs: [2179], images: [2173] },
  4: { defs: [2176], images: [2171] },
  10: { defs: [2177, 2178, 2182, 2183], images: [2172] },
});

/** The frame the minigame lives on: the GameFrame state-2 stand-in (UI scene 1 + the MiniGame object). */
export class MinigameFrame extends BaseFrame {
  constructor(host, id) { super(host, id); this.mg = null; this.defMotComp = -1; }

  attach(mg) { this.mg = mg; return mg; }

  // GameFrame::Touch_Proc -> EventMgr::Touch_Proc @0x89124 ([ev+0xf4] == 1 -> MiniGame_checkTouchPoint)
  touchProc() { this.mg?.checkTouchPoint(); }
  // EventMgr::Process @0x8acd8 -> MiniGame_Process
  process() { this.mg?.process(); }
  // EventMgr::PreRender @0x8a924 tail: MiniGame_Render
  preRender(g) { this.mg?.render(g); }
  // GameFrame::PostRender state 2 @0x96338 -> EventMgr::DrawDefSingle @0x7eed8: the scene-1 arm (the mount is always
  // scene 1 via SetDefBack @0x7f424) draws the singles 6 / 0xe / 0x1a / 0x13 / 0x16 in order; UI_DrawSingleComponent
  // skips the unset ones, so this paints the sidebar (comp 6) and the give-up button (comp 0x13).
  postRender(g) {
    if (this.UI_GetSceneIndex() !== 1) return;
    for (const c of [6, 0xe, 0x1a, 0x13, 0x16]) this.UI_DrawSingleComponent(g, c);
  }

  /** EventMgr::onPressedComponent @0x7ecd4: scene 1, comps 0x13 / 0x16 show the pressed motion 3 (and remember it). */
  onPressedComponent(i) {
    if (this.UI_GetSceneIndex() !== 1) return;
    if (i === 0x16 || i === 0x13) {
      this.defMotComp = i;
      this.UI_SetComponentAction(i, 3, false);
    }
  }

  /** EventMgr::onReleasedComponent @0x86480: UI_SetDefMot (pressed motion back), then the MiniGame. */
  onReleasedComponent(i, j) {
    if (this.defMotComp !== -1) {
      this.UI_SetComponentAction(this.defMotComp, 0, false); // EventMgr::UI_SetDefMot @0x7ede4
      this.defMotComp = -1;
    }
    this.mg?.onReleasedComponent(i, j);
  }
}

export async function createMinigamePresenter({ fetchJson, root = 'assets4', clock, font = null, lcd = { w: 400, h: 240 } }) {
  const assets = createUiAssets({ fetchJson, root });
  await assets.preloadCore();
  const stringsDoc = await fetchJson(`${root}/ui/strings.json`);
  const strings = createUiStrings(stringsDoc);
  const loaded = new Set();
  const prepared = new Map();
  const imageOf = (rec, child) => {
    const k = `${rec}:${child}`;
    if (!prepared.has(k)) prepared.set(k, prepareImage(assets.childData(rec, child)));
    return prepared.get(k);
  };
  const fb = new Fb565(lcd.w, lcd.h);
  const surf = { w: lcd.w, h: lcd.h, px: fb.data };
  const efont = createEFont();

  let host = null;
  let frame = null;
  let mg = null;
  let ops = [];
  let verdict = null;
  let rand = createUmRand(0);

  async function preloadFor(idx) {
    const key = `idx${idx}`;
    if (loaded.has(key)) return;
    const containers = [`df${GBM_RES[idx]}_0`];
    const defs = [];
    const spr = BODY_SPRITES[idx];
    if (spr) {
      defs.push(...spr.defs);
      for (const i of spr.images) containers.push(`df${i}_0`);
    }
    if (idx === 5 || idx === 6) { containers.push(...POPUP_CONTAINERS); defs.push(...POPUP_DEFS); }
    await assets.preloadContainers(containers);
    await assets.preloadDefs(defs);
    loaded.add(key);
  }
  // UI scene 1 (TALK WINDOW) art: the back button lives on it
  async function preloadScene1() {
    if (loaded.has('scene1')) return;
    const names = new Set(['df2120_0']);
    for (const c of assets.uiData.pages[1].comps) {
      if (!c.art) continue;
      try {
        await assets.preloadDefs([c.art + ROP4_UI_DEF_BASE]);
        for (const rel of assets.def(c.art + ROP4_UI_DEF_BASE).relImages) names.add(`df${ROP4_UI_CONTAINER_BASE + rel}_0`);
      } catch { /* an art that is not staged is skipped (a frame that draws it throws there) */ }
    }
    for (const n of names) { try { await assets.preloadContainers([n]); } catch { /* idem */ } }
    loaded.add('scene1');
  }

  const presenter = {
    get mg() { return mg; },
    get isOpen() { return mg !== null; },
    get ops() { return ops; },
    takeVerdict() { const v = verdict; verdict = null; return v; },

    /**
     * Start the minigame (MiniGame_Initialize @0xb26d0 + EventMgr::TickEvent's UI work).
     * `rand` = the session's UM_Rand; `getSwitchEvent(id)`; `str` = the getString(strTok) bytes of the op;
     * `gameData` = the saved minigame record (a Mem of the GameData block; +0x1840..) for the MiniGamePage mode;
     * `sinks` = { sound(id, a, b), save(gameData) }.
     */
    async begin({ gameIdx, str = null, getSwitchEvent = () => 0, inGame = 1, gameData = null, menuGate = () => 0, rand: r = null, sinks = {} }) {
      await preloadFor(gameIdx);
      if (inGame) await preloadScene1();
      rand = r ?? createUmRand(clock() >>> 0);
      verdict = null;
      host = createFrameHost({
        data: assets.uiData, sprites: assets.sprites, images: assets, services: {}, now: clock,
        factories: { 2: (h, id) => new MinigameFrame(h, id) },
      });
      host.cVar.gfxReady = true;
      host.cVar.op = 1; host.cVar.idx = 2;
      host.framemgrProc();
      frame = host.frame;
      const popupHost = {
        cVar: host.cVar, images: assets, strings, text: createText(host.gfx, efont),
        playSound: (id, a, b) => sinks.sound?.(id, a, b),
        touchInitPressed: () => host.touchInitPressed(),
        touchInitAll: () => host.touchInitAll(),
      };
      const gd = gameData ?? new Mem(0x2000);
      const env = {
        inGame,
        screen: { w: lcd.w, h: lcd.h },
        centre: () => ({ x: (lcd.w - 0x28) >> 1, y: lcd.h >> 1 }), // GameFrame::InitValue @0x968c8
        touch: host.cVar,
        now: () => host.now() | 0,
        rand,
        playSound: (id, a, b) => sinks.sound?.(id, a, b),
        getSwitchEvent,
        // EventMgr::FinishMiniGame @0x89810: the first finish wins (a second one finds the object null
        // and dispatches nothing), and FreeMiniGame @0x84864 runs synchronously: the destructor, [ev+0xf0] = 0,
        // [ev+0xf4] = 2, single(0x13, false). The detached mg is the [ev+0xf4] gate: touchProc / process /
        // preRender / onReleasedComponent all no-op through `?.`, so no later update or input can replace the verdict.
        finishMiniGame: (win) => {
          if (verdict !== null || mg === null) return;
          verdict = { win: win !== 0 };
          const done = mg;
          mg = null;
          if (frame) frame.mg = null;
          done.finalize();
          if (frame) frame.UI_SetComponentSingle(0x13, false);
        },
        menuGate,
        gameData: gd,
        saveMiniGame: () => sinks.save?.(gd),
        pageSetMiniGameState: (state) => sinks.pageState?.(state),
        touchIsReleaseState: () => host.cVar.release.x >= 0,
        touchIsMoveState: () => host.cVar.drag.x >= 0,
        touchInitAll: () => host.touchInitAll(),
        gbmLoad: (res) => {
          const rec = `df${res}_0`;
          const n = assets.count(rec);
          return Array.from({ length: n }, (_, i) => assets.handle(rec, i));
        },
        spLoad: (_off, defId, imgId) => spriteResource(assets.def(defId), imgId),
        spFree: () => {},
        spMaxFrame: (h, action, sub) => spMaxFrame(h.def, action, sub),
        spDrawRes: (g, h, action, sub, frameRef, x, y, _anchor, sA, sB) => {
          spDrawEff(g, h.def, (child, idx) => assets.handle(h.containers[child], idx), action, sub, frameRef, x, y, sA, sB, false);
        },
        spDrawPlain: (g, h, action, sub, frameRef, x, y) => {
          spDrawEff(g, h.def, (child, idx) => assets.handle(h.containers[child], idx), action, sub, frameRef, x, y, -1, -1, false);
        },
        textFor: (g) => createText(g, efont),
        newPopup: () => new BigPopup(popupHost),
      };
      mg = new MiniGame4(env);
      mg.initialize(gameIdx, str);
      frame.attach(mg);
      // MiniGamePage::Init @0xb3e80 uses family 5 with _cGVar[0xa] == 0.
      // Its page owns UI scene 23; the in-story scene-1 back button is not drawn.
      if (!inGame) {
        frame.UI_SetComponentAllActivated(false);
        frame.postRender = (g) => { if (mg?.m.u8(0x350)) mg.drawPopup(g); };
        ops = [];
        return mg;
      }
      // EventMgr::TickEvent @0x89530: UI_SetComponentAllActivated(false); then SetDefBack @0x7f424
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
      ops = [];
      return mg;
    },

    /** One native frame (GameImpl::update + draw); the clock must have advanced by the caller. */
    step() {
      if (!host) return [];
      host.update();
      ops = JSON.parse(JSON.stringify(host.draw()));
      return ops;
    },
    pointer(kind, x, y) { if (host) host.pointer(kind, x, y); },
    /** Attach page mode to MiniGamePage's native touch / popup host, without a second frame loop. */
    attach(page) {
      if (!mg || mg.env.inGame) throw new Error('rop4 minigame presenter: attach requires page mode');
      const h = page.host ?? page;
      if (!h?.cVar || typeof h.touchInitAll !== 'function') throw new TypeError('rop4 minigame presenter: page host required');
      mg.env.touch = h.cVar;
      mg.env.now = () => h.now() | 0;
      mg.env.touchIsReleaseState = () => h.cVar.release.x >= 0;
      mg.env.touchIsMoveState = () => h.cVar.drag.x >= 0;
      mg.env.touchInitAll = () => h.touchInitAll();
      mg.popup.host.cVar = h.cVar;
      mg.popup.host.text = h.text;
      mg.popup.host.touchInitPressed = () => h.touchInitPressed();
      mg.popup.host.touchInitAll = () => h.touchInitAll();
      return presenter;
    },
    /** MiniGamePage::Touch_Proc @0xb33e0 / Process @0xb3d4c / PostRender @0xb34f0 page-body seams. */
    touchProc() { mg?.checkTouchPoint(); },
    process() { mg?.process(); },
    render(g) { if (mg) { mg.render(g); if (mg.m.u8(0x350)) mg.drawPopup(g); } },
    close() { host = null; frame = null; mg = null; ops = []; },

    /** The unmount-time remainder of FreeMiniGame @0x84864 (the finish itself already freed synchronously). */
    free() {
      if (mg) mg.finalize();
      if (frame) frame.UI_SetComponentSingle(0x13, false);
    },

    /** Blit the last frame's ops over `rgba` (Uint8ClampedArray w*h*4, 400x240). */
    paint(rgba, w = lcd.w, h = lcd.h) {
      if (w !== fb.width || h !== fb.height) throw new RangeError('rop4 minigame presenter: the screen is 400x240');
      for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) {
        fb.data[i] = ((rgba[p] >> 3) << 11) | ((rgba[p + 1] >> 2) << 5) | (rgba[p + 2] >> 3);
      }
      for (const op of ops) {
        if (op.op === 'region' || op.op === 'region2') {
          fb.alpha = op.alpha; fb.blendMode = op.mode;
          const img = imageOf(op.rec, op.child);
          if (op.op === 'region') fb.drawRegion(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor);
          else fb.drawRegionScaled(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.pctW, op.pctH, op.anchor);
          fb.alpha = 0xff; fb.blendMode = 0;
        } else if (op.op === 'fill') {
          fillRectColor4(surf, op.x, op.y, op.w, op.h, op.rgb | 0xff000000);
        } else if (op.op === 'fillA') {
          fillRectAlpha4(surf, op.x, op.y, op.w, op.h, op.argb);
        } else if (op.op === 'fillBlend') {
          fillRectBlend4(surf, op.x, op.y, op.w, op.h, op.mode, op.argb);
        } else if (op.op === 'text' && font) {
          const bytes = Uint8Array.from(op.hex.match(/../g) ?? [], (x) => parseInt(x, 16));
          const [start, , end, mode, fcolor, bcolor, sb, fp, b3] = op.args;
          const d = drawSDKString(bytes, { x: op.x, y: op.y, width: op.w, start, end, mode, fcolor, bcolor, sb, fp, b3, mx: { mode: 0, fore: fcolor, bold: bcolor } });
          paintOps565(fb.data, fb.width, fb.height, font, bytes, d.ops);
        }
      }
      for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) {
        const v = fb.data[i];
        rgba[p] = E5((v >> 11) & 31); rgba[p + 1] = E6((v >> 5) & 63); rgba[p + 2] = E5(v & 31); rgba[p + 3] = 255;
      }
    },
  };
  return presenter;
}
