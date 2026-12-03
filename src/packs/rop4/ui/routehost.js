/**
 * RoP4 route select (script op 41 = 0x29) of the event frame: the full-screen "which character do you follow" screen.  Ported from the
 * shipped EventMgr routines and replayed frame by frame against them under Unicorn (tools/rop-audit/rop4-ui-route-cpu.py ->
 * tests/fixtures/rop4-parity-ui/route-*.json, tests/rop4-parity-ui-route.test.js):
 *   EventMgr::LoadRouteSelect @0x87774   (case @0x8b6bc: StopSkip, then this; the park leaves the skip flag)
 *   EventMgr::ChangeRouteSelState @0x7e864, ChangeSelRouteSel @0x82c24, LoadRouteChr @0x82ae0
 *   EventMgr::DrawPreRouteSelect @0x82680 (PreRender tail @0x8ab90), DrawPostRouteSelect @0x820a4 (PostRender @0x8a4b4)
 *   EventMgr::KeyRouteSel @0x82dd4 / KeyPressRouteSel @0x82d60 (KeyReleased @0x862b8 -> @0x8640c)
 *   the TALK-scene touch arm of EventMgr::onReleasedComponent @0x86644 (comps 0x14 / 0x15 / 0x16)
 *   the op 0x29 arm of TickEvent @0x893f0-0x89444 (the committed route -> InitNewTemp, CheckAndDoEvent(-1, dst), FreeRouteSelect @0x81b4c),
 *   TickMovie @0x86d7c, MovieSkip @0x86aa0.
 *
 * EventMgr cells (state): +0x1d8 st (-1 none, 0 open flash, 1 choosing, 2 fade out), +0x26c row, +0x26d option count, +0x274.. option x,
 * +0x270 the Menu (cursor), +0x27c the background image (LoadGbm 0x1e4 + img), +0x280 the character sprite resource (SP_LoadCharSprite),
 * +0x1dc the title card sprite (def 0x600, image 0x5dc), +0x2c8 title action, +0x2c9 the action after the intro, +0x2ca title text gate,
 * +0x2cb the committed destination (-1 = none), +0x2cc the slide-in counter, +0x2cd the fade counter, +0x2c0 / +0x21c the sprite frames.
 *
 * The CSV row (CSVData::Set_RouteSel @0x4e220 stores it field-major) is read in the catalog's entry order, 6 values per entry:
 * [character, hour, minute, image, room, destination]; the room table gives the title text (name) and the title motion
 * (GetShowTitleMotion @0x7e7fc: episode 0 -> 0x16, else (episode - 1) * 3 + 1).
 *
 * `em.env.route`: { raw(row) -> the 18 catalog values, roomName(i) -> CP949 bytes, roomEpisode(i) } ; `em.env.def/container/single/costume/charSet`.
 * `em.sinks`: se(id) (SoundMgr::PlaySound), routePick(index, dst) -> boolean (EventMgr::CheckAndDoEvent(-1, dst): the VM dispatches the answer).
 */
import { Menu } from './menu.js';
import { applyRoP4Patch } from '../core/patches/policy.js';
import { uiSetFullScreenPosition } from './fullscreen.js';
import { spDrawEff, spMaxFrame, spriteResource } from '../render/uisprite.js';
import { rop4CharSpriteDef, rop4CharGbmIdx } from '../resources/character-sprites.js';

export const RT_DEF = 0x600; // SP_LoadSpriteRes(+0x1dc, 0x600, 0x5dc) @0x877d0
export const RT_IMG = 0x5dc;
export const RT_STRIP = 'df2120_0'; // GrpMgr::LoadGbmMerGer(+0x744, 0x848): the digit strip
export const RT_BG_BASE = 0x1e4; // GrpMgr::LoadGbm(0x1e4 + image) @0x82cec
export const RT_SND_MOVE = 0x66a; // @0x866f4 (arrows)
export const RT_SND_OK = 0x656; // @0x86628 / @0x8667c (OK button)
export const RT_COMP_RIGHT = 0x14;
export const RT_COMP_LEFT = 0x15;
export const RT_COMP_OK = 0x16;
export const RT_COMP_TIME = 0x17;

const s8 = (v) => ((v & 0xff) << 24) >> 24;
const s16 = (v) => ((v & 0xffff) << 16) >> 16;
const u16 = (v) => v & 0xffff;

/** The entries a route row names: `raw` = the 18 catalog values; { n, entry(k) -> { ch, hour, min, img, room, dst } }. */
export function routeRow(raw) {
  let n = 0;
  for (let k = 0; k < 3; k += 1) if (raw[6 * k] !== -1) n += 1; // @0x87804-0x8783c: each character byte that is not -1 counts
  const entry = (k) => ({ ch: raw[6 * k], hour: raw[6 * k + 1], min: raw[6 * k + 2], img: raw[6 * k + 3], room: raw[6 * k + 4], dst: raw[6 * k + 5] });
  return { n, entry };
}

/** The names a route open needs loaded: the background pictures, the character sprites (def + the four image containers), the title card. */
export function routeAssetNames(raw, { costume = () => 0, charSet = 1 } = {}) {
  const { n, entry } = routeRow(raw);
  const names = [];
  const defs = [RT_DEF];
  const images = [];
  for (let k = 0; k < n; k += 1) {
    const e = entry(k);
    images.push(RT_BG_BASE + e.img);
    names.push(`df${RT_BG_BASE + e.img}_0`);
    if (e.ch >= 0 && e.ch <= 8) {
      defs.push(rop4CharSpriteDef(e.ch, charSet === 1));
      for (let p = 0; p < 4; p += 1) names.push(`df${rop4CharGbmIdx(e.ch, p) + costume(p, e.ch)}_0`);
    }
  }
  return { defs, names, images };
}

export function createRouteHost(em) {
  const c = { st: -1, row: 0, n: 0, x: [0, 0, 0], a8: 0, a9: 0, aa: 0, ab: 0xff, ac: 0, ad: 0, f1: 0, f21c: 0, tail: 0 };
  let menu = null;
  let bg = null;
  let chr = null; // { def, images }
  let title = null; // spriteResource(def 0x600, image 0x5dc)
  let raw = null;
  const f = () => em.frame;
  const env = () => em.env;
  const sinks = () => em.sinks ?? {};
  const rowInfo = () => routeRow(raw);
  const cur = () => (menu ? menu.getCurSel() : 0);

  /** EventMgr::ChangeRouteSelState @0x7e864: the fade counter restarts on entering states 0 and 2. */
  function changeState(s) {
    if (s === 0 || s === 2) c.ad = 0;
    c.st = s;
  }

  /** EventMgr::GetShowTitleMotion @0x7e7fc over the room's episode byte. */
  function showTitleMotion(room) {
    const ep = env().route.roomEpisode(room) & 0xff;
    if (ep === 0) return 0x16;
    return s8(((s8(ep) - 1) * 3 + 1) & 0xff);
  }

  /** EventMgr::LoadRouteChr @0x82ae0: the character sprite (costume parts of GameData::GetCostume(true, ch, part)), the answer cell cleared. */
  function loadRouteChr(ch) {
    chr = null;
    if (ch >= 0 && ch <= 8) {
      const images = [];
      for (let p = 0; p < 4; p += 1) images.push(u16(rop4CharGbmIdx(ch, p) + s8(env().costume(p, ch))));
      chr = { def: env().def(rop4CharSpriteDef(ch, (env().charSet?.() ?? 1) === 1)), images };
    }
    c.tail = 0; // SP_LoadCharSprite -> SP_LoadSprite re-initialises the resource's frame cell (+0x2c0 = +0x280 + 0x40)
    c.ab = 0xff;
  }

  /** EventMgr::ChangeSelRouteSel(sel, flag) @0x82c24. */
  function changeSel(sel, flag) {
    if (!flag) {
      if (sel === cur()) return; // @0x82d40
      menu.setCurSel(sel);
    }
    const e = rowInfo().entry(cur());
    c.ac = 2;
    c.a8 = 0;
    c.aa = 0;
    c.a9 = showTitleMotion(e.room) & 0xff;
    bg = env().single(RT_BG_BASE + e.img); // GrpMgr::DestroyGbm + LoadGbm
    loadRouteChr(e.ch);
  }

  /** EventMgr::SetDefOK @0x7f364. */
  function setDefOK() {
    const fr = f();
    if (fr.UI_GetSceneIndex() !== 1) {
      fr.UI_ChangeUIScene(1);
      uiSetFullScreenPosition(fr, 1, em.view); // GameFrame::UI_SetFullScreenPosition(1) @0x93e7c
    }
    fr.UI_SetComponentSingle(6, true);
    fr.UI_SetComponentAction(6, 1, false);
    fr.UI_SetComponentSingle(0xe, false);
    fr.UI_SetComponentSingle(0x13, false);
    if (!fr.UI_GetComponentSingle(0x16)) fr.UI_SetComponentSingle(0x16, true);
  }

  /** EventMgr::FreeRouteSelect @0x81b4c. */
  function free() {
    menu = null;
    bg = null;
    chr = null;
    title = null;
    const fr = f();
    if (fr.UI_GetSceneIndex() === 1) {
      fr.UI_SetComponentSingle(RT_COMP_OK, false);
      if (c.n > 1) { fr.UI_SetComponentSingle(RT_COMP_RIGHT, false); fr.UI_SetComponentSingle(RT_COMP_LEFT, false); }
      fr.UI_SetComponentActivated(RT_COMP_TIME, false);
    }
    c.st = -1;
  }

  /** EventMgr::KeyPressRouteSel @0x82d60 (key 4 / 8 / 0x10). */
  function keyPress(key) {
    if (c.st !== 1) return;
    if (key === 8 || key === 4) {
      menu.keyLeftRight(key);
      if (c.n > 1) changeSel(menu.getCurSel(), true);
    } else if (key === 0x10) changeState(2);
  }

  /** Sub-pixel horizontal slots of the options (LoadRouteSelect @0x87888-0x879fc). */
  function slots(view) {
    const { s2, s6 } = view;
    if (c.n === 1) return [u16(s2 + (s16(s6) >> 1)), 0, 0];
    if (c.n === 2) {
      const q = Math.trunc(s16(s6) / 3);
      return [u16(s2 + u16(q)), u16(s2 + 2 * u16(q)), 0];
    }
    const q = (s16(s6) << 14 >>> 16) & 0xffff;
    return [u16(s2 + q), u16(s2 + (s16(s6) >> 1)), u16(s2 + 3 * q)];
  }

  function drawFlash(g, alpha, color) {
    const v = em.view;
    g.fillRectArgb(v.s2, v.s4, v.s6, v.s8, (((alpha & 0xff) << 24) | color) >>> 0); // UM_changeHexColorAlpha(alpha, color) @0xd2920
  }

  return {
    c,
    get active() { return c.st !== -1; },
    get st() { return c.st; },
    get menu() { return menu; },
    get committed() { return c.ab !== 0xff; },
    get hasBg() { return bg !== null; },

    /** EventMgr::LoadRouteSelect @0x87774 (the case body @0x8b6bc ran StopSkip before). */
    start(bytes) {
      const e = env();
      raw = e.route.raw(s8(bytes?.[0] ?? 0) & 0xff);
      c.row = (bytes?.[0] ?? 0) & 0xff;
      title = spriteResource(e.def(RT_DEF), RT_IMG);
      c.f21c = 0; // SP_LoadSpriteRes -> SP_LoadSprite: the resource's frame cell (+0x21c = +0x1dc + 0x40)
      changeState(0);
      c.n = rowInfo().n;
      menu = new Menu();
      menu.setMenu(0, c.n, c.n);
      c.x = slots(em.view);
      changeSel(menu.getCurSel(), true);
      setDefOK();
      if (c.n > 1) { f().UI_SetComponentSingle(RT_COMP_RIGHT, true); f().UI_SetComponentSingle(RT_COMP_LEFT, true); }
      f().UI_SetComponentActivated(RT_COMP_TIME, true);
      f().UI_SetComponentAction(RT_COMP_TIME, 1, false);
    },

    /** EventMgr::KeyRouteSel @0x82dd4: the pad codes of left / right / OK. */
    keyRouteSel(code) {
      if (code === 0x100 || code === 4) keyPress(4);
      else if (code === 0x400 || code === 8) keyPress(8);
      else if (code === 0x10 || code === 0x1000) keyPress(0x10);
    },

    /** The TALK-scene touch arm of onReleasedComponent @0x86644: true when the component is a route button. */
    onReleasedComponent(i) {
      if (i === RT_COMP_RIGHT || i === RT_COMP_LEFT) {
        keyPress(i === RT_COMP_RIGHT ? 8 : 4);
        sinks().se?.(RT_SND_MOVE);
      } else if (i === RT_COMP_OK) {
        keyPress(0x10);
        sinks().se?.(RT_SND_OK);
      } else return false;
      f().host.touchInitAll(); // @0x866a8
      return true;
    },

    /** TickEvent arm @0x893f0-0x89444: a committed route (`[+0x2cb] != -1`) dispatches CheckAndDoEvent(-1, dst), then FreeRouteSelect. */
    commit() {
      const dst = s8(c.ab);
      if (em.tb.f319) em.initBattleTextBoxUi(); else em.initTextBoxUi(); // EventMgr::InitNewTemp @0x8727c (StopScript is the VM's)
      em.op = -1; // `strh -1,[+0xc8]` @0x872a4 / @0x872e4
      const index = (() => { const r = rowInfo(); for (let k = 0; k < r.n; k += 1) if (r.entry(k).dst === dst) return k; return 0; })();
      sinks().routePick?.(index, dst);
      free();
      return Boolean(em.tb.f319);
    },

    /** TickMovie @0x86d7c: the route select holds the script while it is up. */
    tickMovie() { return c.st !== -1; },
    /** MovieSkip @0x86aa0: `st != 0xff`. */
    movieSkip() { return c.st !== -1; },

    /** DrawPreRouteSelect @0x82680. */
    drawPre(g) {
      if (!bg) return;
      const v = em.view;
      g.drawEffect(bg, v.s2 + (v.s6 >> 1), v.s4 + (v.s8 >> 1), 100, 100, 0, 0xff, 0, 0, 0x12);
      if (c.st !== 1) return;
      const cc = s8(c.ac);
      const lr = cc * 2;
      if (chr) {
        const frame = { value: s8(c.tail) };
        spDrawEff(g, chr.def, (child, sub) => env().container(`df${chr.images[child]}_0`, sub), 1, 0, frame, lr + (v.s6 >> 1) + v.s2, lr + v.s8, -1, -1, false);
        c.tail = frame.value & 0xff;
      }
      if (s8(c.ac) > 0) c.ac = (c.ac - 1) & 0xff;
      c.tail = (c.tail + 1) & 0xff;
      {
        const frame = { value: s8(c.f21c) };
        const action = s8(c.a8);
        spDrawEff(g, title.def, (child, sub) => env().container(title.containers[child], sub), action, 0, frame, v.s2, v.s4 + v.s8, -1, -1, false);
        c.f21c = (frame.value + 1) & 0xff;
        const max = spMaxFrame(title.def, action, 0);
        if (s8(c.f21c) > s8(max & 0xff)) {
          const prevAction = c.a8;
          if (c.a8 === 0) { c.a8 = c.a9; } else if (c.a8 === c.a9) { c.a8 = (c.a8 + 1) & 0xff; c.aa = 1; }
          if (applyRoP4Patch(em.patchPolicy, 'ROP4-B11', 'routehost.titleFrameReset', { prevAction, nextAction: c.a8, f21c: c.f21c })) {
            c.f21c = 0;
          } else {
            c.f1 = 0;
          }
        }
      }
      if (c.aa === 0) return;
      const room = rowInfo().entry(cur()).room;
      const t = f().host.text;
      t.setColor(0xdcd3b5);
      t.drawText(v.s2 + 0xd, v.s4 + v.s8 - 0x14, env().route.roomName(room));
    },

    /** DrawPostRouteSelect @0x820a4. */
    drawPost(g) {
      const v = em.view;
      if (c.st === 0 || c.st === 2) {
        const alpha = c.st === 0 ? 0xff - 0x14 * s8(c.ad) : Math.min(0xff, 0x1e * s8(c.ad));
        drawFlash(g, alpha, c.st === 0 ? 0x00ffffff : 0); // @0x82188 (white) / @0x821e4 (black)
        c.ad = (c.ad + 1) & 0xff;
      } else if (c.st === 1) {
        this.drawChoice(g, v);
      }
      if (s8(c.ad) > 9) {
        if (c.st === 0) changeState(1);
        else if (c.st === 2) c.ab = rowInfo().entry(cur()).dst & 0xff;
      }
    },

    /** DrawPostRouteSelect state 1 @0x8220c: the title band, the option names, the arrows, the clock of the chosen entry. */
    drawChoice(g, v) {
      const fr = f();
      const t = fr.host.text;
      g.fillRectArgb(v.s2, v.s4, v.s6, 0x18, 0xb2000000);
      const r = rowInfo();
      for (let i = 0; i < c.n; i += 1) {
        t.setOutColorType(menu.getCurSel() === i ? 2 : 3);
        const name = env().charName(r.entry(i).ch);
        t.drawOutTextAnchorH(s16(c.x[i]), v.s4 + 8, name, name.length, 1, g.width ?? 400);
      }
      fr.UI_DrawSingleComponent(g, RT_COMP_RIGHT);
      fr.UI_DrawSingleComponent(g, RT_COMP_LEFT);
      const strip = env().container(RT_STRIP, 0);
      const cell = Math.trunc(strip.w / 12);
      const e = r.entry(cur());
      const x0 = s16(fr.UI_GetComponentPositionX(RT_COMP_TIME, true) + 0x2d);
      const y = s16(fr.UI_GetComponentPositionY(RT_COMP_TIME, true) + 0xf);
      const tens = (n) => Math.trunc(n / 10);
      const clip = (x, digit) => g.drawImageClip(strip, x, y, cell, strip.h, cell * digit, 0, 9);
      clip(x0, tens(e.hour));
      clip(x0 + cell, e.hour - 10 * tens(e.hour));
      clip(x0 + 2 * cell, 10);
      clip(x0 + 2 * cell + 7, tens(e.min));
      clip(x0 + 3 * cell + 7, e.min - 10 * tens(e.min));
    },
  };
}
