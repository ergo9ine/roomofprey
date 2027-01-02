// @ts-check
/** GameFrame::UI_SetFullScreenPosition(scene) 0x93e7c: the in-game UI scenes are laid out against the room's view
 *  rectangle (Scene::InitVar 0xa7a04): every listed component gets its percent anchors zeroed
 *  (UI_SetComponentPositionHor / Ver -> 0, `[comp+0x18] / +0x19`) and an absolute base position built from the
 *  view struct S = [_cGVar +0x98]: S+0xa viewX (`v.a`), S+0xc viewY (`v.c`), S+0xe viewW (`v.e`), S+0x10 viewH (`v.h`).
 *  Scene 0 = 0_COMMON (HUD), 1 = 1_TALK WINDOW, 2 = 2_TALK_QUARRAL; any other scene id returns untouched
 *  (`cmp r1,#1 / #2 / #0 ; bne 0x93fd8`).
 *
 *  Generated from the guest's instruction stream (calls and operand arithmetic of 0x93ea8-0x93fd8 (scene 0),
 *  0x93fdc-0x94248 (scene 2) and 0x94248-0x94310.. (scene 1)) and replayed against the routine under unicorn by
 *  tests/rop4-parity-select.test.js (every comp position / percent of scenes 0..2 after the call).
 *  `frame` is a BaseFrame (src/ui/rop4/framehost.js); `v` the view struct {viewX, viewY, viewW, viewH}.
 */
export function uiSetFullScreenPosition(/** @type {any} */ frame, /** @type {any} */ scene, /** @type {any} */ view) {
  const v = { a: view.viewX, c: view.viewY, e: view.viewW, h: view.viewH };
  // UI_SetComponentPositionHor / Ver @0x49190 / @0x49158 -> UIInterpreter::Event_SetComponentPositionHor/Ver: the
  // component's percent anchors ([comp+0x18] wp, [comp+0x19] hp)
  const hv = (/** @type {any} */ comp) => {
    if (typeof frame.UI_SetComponentPositionHor === 'function') {
      frame.UI_SetComponentPositionHor(comp, 0);
      frame.UI_SetComponentPositionVer(comp, 0);
    } else if (comp >= 0 && comp < frame.ui.size) {
      const c = frame.ui.comp(comp);
      c.wp = 0; c.hp = 0;
    }
  };
  const xy = (/** @type {any} */ comp, /** @type {any} */ x, /** @type {any} */ y) => { hv(comp); frame.UI_SetComponentPositionX(comp, x); if (y !== undefined) frame.UI_SetComponentPositionY(comp, y); };
  switch (scene) {
    case 0:
      xy(4, v.a + 6, (v.c + v.h) - 35);
      xy(14, v.a + 6, v.c + 5);
      xy(16, v.a + 6, v.c + 27);
      break;
    case 1:
      xy(0, v.a, (v.c + v.h) - 80);
      xy(1, v.a + 7, v.c + 21);
      xy(2, (v.a + v.e) - 12, v.c + 21);
      xy(3, (v.a + v.e) - 19, (v.c + v.h) - 20);
      xy(4, v.a + 5, (v.c + v.h) - 20);
      xy(5, (v.a + v.e) - 27, (v.c + v.h) - 21);
      xy(20, (v.a + v.e) - 29, v.c + 6);
      xy(21, v.a + 5, v.c + 6);
      xy(23, v.a - 19, v.c + 28);
      break;
    case 2:
      xy(4, v.a, (v.c + v.h) - 80);
      xy(5, (v.a + v.e) - 12, v.c + 149);
      xy(6, v.a + 6, v.c + 149);
      xy(18, (v.a + v.e) - 27, (v.c + v.h) - 21);
      xy(19, (v.a + v.e) - 29, (v.c + v.h) - 21);
      xy(20, v.a + 5, v.c + 6);
      break;
    default:
      break;
  }
}
