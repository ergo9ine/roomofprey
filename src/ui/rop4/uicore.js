/**
 * Pack-4 (검은방 4) UI scene runtime: `UICore` / `UIInterpreter` (script-less
 * scenes, `UICore::start(scene, false)` @0xce860) and the `BaseFrame::UI_*`
 * component API every frame (MenuFrame, GameStart, NewLoad, Option, Help,
 * SelSaveSlotFrame, GameFrame ...) is built on. Verified against Unicorn
 * runs of the shipped frames (tests/rop4-parity-ui-*.test.js).
 *
 * Component runtime cells (UIData::load @0xcf0e4-0xcf11c, accessors
 * @0xd0348-0xd0698):  +0x14/+0x16 s16 base x/y (SetComponentPositionX/Y write
 * them), +0x1c action, +0x38 activated, +0x3a frame, +0x3b sprReplay, +0x3c
 * sprEndFrm, +0x3d single, +0x3e collision (1 at load).
 *
 * Semantics (every one read from the named routine):
 *  - UI_CreateUIScene @0x4a2d0 -> UICore::start: all components activated 0,
 *    single 0, action 0 (UICore::setComponentAction(i,0,false) @0xce788: frame 0,
 *    replay false, sprEnd false).
 *  - UI_SetComponentActivated @0x493c8: frame := 0, sprEnd := 0, replay := 0,
 *    and, when the component was inactive, is being activated and is not
 *    single, its sprite (def art+1945) is loaded @0x494b8; then the flag is set.
 *    UI_SetComponentSingle @0x49584 only loads the sprite (@0x49658) and sets
 *    the flag.
 *  - UI_SetComponentAction(i, a, replay) @0x492e4 -> setComponentAction: action
 *    := a, frame := 0, replay := replay, sprEnd := false.
 *  - UIInterpreter::Paint @0xd019c draws every component with activated != 0
 *    in index order at base + trunc(W*wp/100) (smull by 0x51eb851f @0xd0254) via
 *    BaseFrame::onDrawAnimation @0x498c8 -> UI_DrawSprite @0x49734.
 *  - UI_DrawSprite: SP_DrawSpriteAuto at the component's frame, then frame += 1;
 *    past the last frame: replay keeps counting (the next draw wraps to 0),
 *    otherwise sprEnd is set, UI_OnSpriteEndFrame(comp, action) fires once and
 *    the frame is pinned at the last one (@0x49850-0x498bc).
 *  - Touch (UIInterpreter::Event_GetConditionTouch @0xd0a64): components with
 *    (activated || single) and collision on and at least one collision frame are
 *    scanned in index order, frames in order, the first rectangle hit wins
 *    (Event_Collision_Check @0xd0150: x inclusive both ends with x clamped >= 0,
 *    y exclusive top / inclusive bottom, rect y < 0 never hits). Press (mode 2)
 *    arms [+0xa0] and calls onPressedComponent(i, j); release (mode 3) clears it
 *    and calls onReleasedComponent(i, j) for the rectangle under the finger;
 *    a drag (mode 4) that leaves the pressed (i, j) disarms it and calls
 *    onDraggedComponent(-1, 0).
 */

import { spDrawAuto, spMaxFrame, ROP4_UI_DEF_BASE } from '../../render/rop4/uisprite.js';
import { uiPage } from '../../render/rop4/uidata.js';

const s8 = (v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

/** Event_Collision_Check @0xd0150 (rect x/y/w/h, point px/py). */
export function uiCollisionCheck(rx, ry, rw, rh, px, py) {
  if (ry < 0) return false;
  const x = Math.max(rx, 0);
  if (px < x) return false;
  if (px > x + rw) return false;
  return ry + rh >= py && py > ry;
}

export function createUiCore({ data, sprites, images, screen = { w: 400, h: 240 }, handler = {} }) {
  let comps = [];
  let sceneIndex = -1;
  let pressed = { armed: false, flag: false, comp: -1, frame: -1 }; // [+0xa0], [+0xa1], [+0xa2], [+0xa4]
  const core = {
    screen,
    handler,
    get sceneIndex() { return sceneIndex; },
    get comps() { return comps; },
    get size() { return comps.length; },

    /** BaseFrame::UI_CreateUIScene(scene) @0x4a2d0. */
    createScene(scene) {
      const page = uiPage(data, scene);
      sceneIndex = scene;
      comps = page.comps.map((c) => ({
        name: c.name, x: c.x, y: c.y, wp: c.wp, hp: c.hp, art: c.art, frames: c.frames,
        action: 0, activated: false, single: false, collision: true,
        frame: 0, sprReplay: false, sprEnd: false, def: null,
      }));
      pressed = { armed: false, flag: false, comp: -1, frame: -1 };
      return core;
    },

    comp(i) {
      const c = comps[i];
      if (!c) throw new RangeError(`rop4 uicore: component ${i} outside scene ${sceneIndex} (${comps.length})`);
      return c;
    },

    loadSprite(i) {
      const c = core.comp(i);
      if (c.def === null && c.art !== 0) c.def = sprites.get(c.art + ROP4_UI_DEF_BASE);
    },

    /** BaseFrame::UI_SetComponentActivated @0x493c8. */
    setActivated(i, on) {
      if (i < 0 || i >= comps.length) return;
      const c = comps[i];
      const was = c.activated;
      c.frame = 0; c.sprEnd = false; c.sprReplay = false;
      if (!was && on && !c.single && c.def === null) core.loadSprite(i);
      c.activated = !!on;
    },

    /** BaseFrame::UI_SetComponentOnlyActivated @0x49324 -> UICore::setComponentActivated @0xce7f0: the flag alone. */
    setActivatedOnly(i, on) { if (i >= 0 && i < comps.length) comps[i].activated = !!on; },

    /** BaseFrame::UI_SetComponentSingle @0x49584. */
    setSingle(i, on) {
      if (i < 0 || i >= comps.length) return;
      const c = comps[i];
      if (!on) { c.single = false; return; }
      if (!c.single) c.single = true;
      if (c.def === null) core.loadSprite(i);
    },

    /** BaseFrame::UI_SetComponentOnlySingle @0x4954c -> UICore::setComponentSingle @0xce6e8: the flag alone. */
    setSingleOnly(i, on) { if (i >= 0 && i < comps.length) comps[i].single = !!on; },

    /** uiResMgr::UIFreeResource: the component's sprite is dropped (reloaded on the next activation). */
    freeSprite(i) { if (i >= 0 && i < comps.length) comps[i].def = null; },
    /** BaseFrame::CallFrame @0x4a728 frees every component sprite of the covered frame. */
    freeAllSprites() { for (const c of comps) c.def = null; },
    /** BaseFrame::ReturnFrame @0x4a138 / TopState @0x49f98: activated or single components load their sprite again. */
    reloadSprites() { for (let i = 0; i < comps.length; i += 1) if (comps[i].activated || comps[i].single) core.loadSprite(i); },

    /** BaseFrame::UI_SetComponentAction(i, action, replay) @0x492e4 -> UICore::setComponentAction @0xce788. */
    setAction(i, action, replay = false) {
      if (i < 0 || i >= comps.length) return;
      const c = comps[i];
      c.action = s8(action); c.frame = 0; c.sprReplay = !!replay; c.sprEnd = false;
    },

    setCollision(i, on) { core.comp(i).collision = !!on; },
    setPositionX(i, v) { core.comp(i).x = s16(v); },
    setPositionY(i, v) { core.comp(i).y = s16(v); },

    /** UIInterpreter::Event_GetComponentPositionX/Y @0xd0460/@0xd04f4: base position, plus screen * percent / 100 when `abs`. */
    positionX(i, abs = true) { const c = core.comp(i); return abs ? s16(c.x + Math.trunc((screen.w * c.wp) / 100)) : c.x; },
    positionY(i, abs = true) { const c = core.comp(i); return abs ? s16(c.y + Math.trunc((screen.h * c.hp) / 100)) : c.y; },

    /** Collision rectangle j of component i in screen space (@0xd0b4c-0xd0bc4). */
    collisionRect(i, j) {
      const c = core.comp(i);
      const f = c.frames[j];
      return { x: core.positionX(i) + f.dx, y: core.positionY(i) + f.dy, w: f.w, h: f.h };
    },

    /**
     * BaseFrame::UI_DrawSprite @0x49734: draw component i's sprite at (x, y) through the Gfx
     * layer `g` (skipped when the sprite is not loaded, the frame still advances), frame += 1,
     * and past the last frame (SP_GetMaxFrame of the action, taken BEFORE the draw): a replaying
     * component just keeps counting; otherwise sprEnd is set, UI_OnSpriteEndFrame(i, action)
     * fires once and the frame is pinned at the old last frame - AFTER the callback, whatever it
     * changed (@0x4987c-0x4988c: setComponentFrame(i, max) follows the callback unconditionally).
     */
    drawSprite(i, x, y, g) {
      const c = comps[i];
      if (!c) return;
      const action = c.action;
      const maxFrame = c.def ? spMaxFrame(c.def, action, 0) : 0;
      if (c.def) {
        const ref = { get value() { return c.frame; }, set value(v) { c.frame = v; } };
        spDrawAuto(g, c.def, images, action, 0, ref, x, y);
      }
      c.frame = s8(c.frame + 1);
      if (c.frame <= maxFrame) return;
      if (c.sprReplay) return;
      if (!c.sprEnd) {
        c.sprEnd = true;
        if (typeof handler.onSpriteEndFrame === 'function') handler.onSpriteEndFrame(i, action);
      }
      c.frame = maxFrame;
    },

    /** UIInterpreter::Paint @0xd019c: every activated component, index order. */
    paint(g) {
      for (let i = 0; i < comps.length; i += 1) {
        const c = comps[i];
        if (!c.activated) continue;
        core.drawSprite(i, core.positionX(i), core.positionY(i), g);
      }
    },

    /** BaseFrame::UI_DrawSingleComponent @0x49964 (single components only). */
    drawSingle(i, g) {
      const c = comps[i];
      if (!c || c.def === null || !c.single) return;
      core.drawSprite(i, core.positionX(i), core.positionY(i), g);
    },

    /** Component state as the oracle's UICore getters report it: [activated, single, action, frame, posX, posY]. */
    state() {
      return { scene: sceneIndex, comps: comps.map((c, i) => [c.activated ? 1 : 0, c.single ? 1 : 0, c.action, c.frame, core.positionX(i), core.positionY(i)]) };
    },

    /** Event_GetConditionTouch @0xd0a64 (mode 2 press, 3 release, 4 drag). */
    touch(mode, px, py) {
      let hit = null;
      for (let i = 0; i < comps.length && hit === null; i += 1) {
        const c = comps[i];
        if (!(c.activated || c.single)) continue;
        if (!c.collision) continue;
        if (c.frames.length <= 0) continue;
        for (let j = 0; j < c.frames.length; j += 1) {
          const r = core.collisionRect(i, j);
          if (uiCollisionCheck(r.x, r.y, r.w, r.h, px, py)) { hit = [i, j]; break; }
          if (mode === 4 && pressed.armed && pressed.comp === i && pressed.frame === j && pressed.flag) {
            pressed.armed = false; pressed.flag = false;
            if (typeof handler.onDraggedComponent === 'function') handler.onDraggedComponent(-1, 0);
          }
        }
      }
      if (hit === null) return null;
      const [i, j] = hit;
      if (mode === 2) {
        if (!pressed.armed) {
          pressed = { armed: true, flag: true, comp: i, frame: j };
          if (typeof handler.onPressedComponent === 'function') handler.onPressedComponent(i, j);
        }
      } else if (mode === 3) {
        if (pressed.armed) {
          pressed = { armed: false, flag: pressed.flag, comp: -1, frame: -1 };
          if (typeof handler.onReleasedComponent === 'function') handler.onReleasedComponent(i, j);
        }
      }
      return hit;
    },

    notifyTouchPressed(x, y) { return core.touch(2, x, y); },
    notifyTouchReleased(x, y) { return core.touch(3, x, y); },
    notifyTouchDragged(x, y) { return core.touch(4, x, y); },
  };
  return core;
}
