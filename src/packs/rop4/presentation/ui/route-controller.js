// @ts-check
/**
 * RoP4 route select (script op 41 = 0x29) of the event frame: the full-screen "which character do you follow" screen.  Ported from the
 * shipped EventMgr routines and replayed frame by frame against them under Unicorn (tools/rop-audit/rop4-ui-route-cpu.py ->
 * tests/fixtures/rop4-parity-ui/route-*.json, tests/rop4-parity-ui-route.test.js):
 *   EventMgr::LoadRouteSelect 0x87774   (case 0x8b6bc: StopSkip, then this; the park leaves the skip flag)
 *   EventMgr::ChangeRouteSelState 0x7e864, ChangeSelRouteSel 0x82c24, LoadRouteChr 0x82ae0
 *   EventMgr::DrawPreRouteSelect 0x82680 (PreRender tail 0x8ab90), DrawPostRouteSelect 0x820a4 (PostRender 0x8a4b4)
 *   EventMgr::KeyRouteSel 0x82dd4 / KeyPressRouteSel 0x82d60 (KeyReleased 0x862b8 -> 0x8640c)
 *   the TALK-scene touch arm of EventMgr::onReleasedComponent 0x86644 (comps 0x14 / 0x15 / 0x16)
 *   the op 0x29 arm of TickEvent 0x893f0-0x89444 (the committed route -> InitNewTemp, CheckAndDoEvent(-1, dst), FreeRouteSelect 0x81b4c),
 *   TickMovie 0x86d7c, MovieSkip 0x86aa0.
 *
 * EventMgr cells (state): +0x1d8 st (-1 none, 0 open flash, 1 choosing, 2 fade out), +0x26c row, +0x26d option count, +0x274.. option x,
 * +0x270 the Menu (cursor), +0x27c the background image (LoadGbm 0x1e4 + img), +0x280 the character sprite resource (SP_LoadCharSprite),
 * +0x1dc the title card sprite (def 0x600, image 0x5dc), +0x2c8 title action, +0x2c9 the action after the intro, +0x2ca title text gate,
 * +0x2cb the committed destination (-1 = none), +0x2cc the slide-in counter, +0x2cd the fade counter, +0x2c0 / +0x21c the sprite frames.
 *
 * The CSV row (CSVData::Set_RouteSel 0x4e220 stores it field-major) is read in the catalog's entry order, 6 values per entry:
 * [character, hour, minute, image, room, destination]; the room table gives the title text (name) and the title motion
 * (GetShowTitleMotion 0x7e7fc: episode 0 -> 0x16, else (episode - 1) * 3 + 1).
 *
 * `em.env.route`: { raw(row) -> the 18 catalog values, roomName(i) -> CP949 bytes, roomEpisode(i) } ; `em.env.def/container/single/costume/charSet`.
 * `em.sinks`: se(id) (SoundMgr::PlaySound), routePick(index, dst) -> boolean (EventMgr::CheckAndDoEvent(-1, dst): the VM dispatches the answer).
 */
import { Menu } from './menu.js';
import { applyRoP4Patch } from '../../domain/patches/policy.js';
import { uiSetFullScreenPosition } from './fullscreen.js';
import { spDrawEff, spMaxFrame, spriteResource } from '../render/ui-sprite.js';
import { rop4CharSpriteDef, rop4CharGbmIdx } from '../assets/character-sprites.js';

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

const s8 = (/** @type {any} */ v) => ((v & 0xff) << 24) >> 24;
const s16 = (/** @type {any} */ v) => ((v & 0xffff) << 16) >> 16;
const u16 = (/** @type {any} */ v) => v & 0xffff;

/** The entries a route row names: `raw` = the 18 catalog values; { n, entry(k) -> { ch, hour, min, img, room, dst } }. */
export function routeRow(/** @type {any} */ raw) {
  let n = 0;
  for (let k = 0; k < 3; k += 1) if (raw[6 * k] !== -1) n += 1; // @0x87804-0x8783c: each character byte that is not -1 counts
  const entry = (/** @type {any} */ k) => ({ ch: raw[6 * k], hour: raw[6 * k + 1], min: raw[6 * k + 2], img: raw[6 * k + 3], room: raw[6 * k + 4], dst: raw[6 * k + 5] });
  return { n, entry };
}

/** The names a route open needs loaded: the background pictures, the character sprites (def + the four image containers), the title card. */
export function routeAssetNames(/** @type {any} */ raw, /** @type {any} */ { costume = () => 0, charSet = 1 } = {}) {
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

function routeEnv(/** @type {any} */ S) {
  return S.em.env;
}

function routeSinks(/** @type {any} */ S) {
  return S.em.sinks ?? {};
}

function routeRowInfo(/** @type {any} */ S) {
  return routeRow(S.raw);
}

function routeCur(/** @type {any} */ S) {
  return S.menu ? S.menu.getCurSel() : 0;
}

/** EventMgr::ChangeRouteSelState 0x7e864: the fade counter restarts on entering states 0 and 2. */
function routeChangeState(/** @type {any} */ S, /** @type {any} */ s) {
  if (s === 0 || s === 2) S.c.ad = 0;
  S.c.st = s;
}

/** EventMgr::GetShowTitleMotion 0x7e7fc over the room's episode byte. */
function routeShowTitleMotion(/** @type {any} */ S, /** @type {any} */ room) {
  const ep = routeEnv(S).route.roomEpisode(room) & 0xff;
  if (ep === 0) return 0x16;
  return s8(((s8(ep) - 1) * 3 + 1) & 0xff);
}

/** EventMgr::LoadRouteChr 0x82ae0: the character sprite (costume parts of GameData::GetCostume(true, ch, part)), the answer cell cleared. */
function routeLoadChr(/** @type {any} */ S, /** @type {any} */ ch) {
  const c = S.c;
  S.chr = null;
  if (ch >= 0 && ch <= 8) {
    const images = [];
    for (let p = 0; p < 4; p += 1) images.push(u16(rop4CharGbmIdx(ch, p) + s8(routeEnv(S).costume(p, ch))));
    S.chr = { def: routeEnv(S).def(rop4CharSpriteDef(ch, (routeEnv(S).charSet?.() ?? 1) === 1)), images };
  }
  c.tail = 0; // SP_LoadCharSprite -> SP_LoadSprite re-initialises the resource's frame cell (+0x2c0 = +0x280 + 0x40)
  c.ab = 0xff;
}

/** EventMgr::ChangeSelRouteSel(sel, flag) 0x82c24. */
function routeChangeSel(/** @type {any} */ S, /** @type {any} */ sel, /** @type {any} */ flag) {
  const c = S.c;
  if (!flag) {
    if (sel === routeCur(S)) return; // @0x82d40
    S.menu.setCurSel(sel);
  }
  const e = routeRowInfo(S).entry(routeCur(S));
  c.ac = 2;
  c.a8 = 0;
  c.aa = 0;
  c.a9 = routeShowTitleMotion(S, e.room) & 0xff;
  S.bg = routeEnv(S).single(RT_BG_BASE + e.img); // GrpMgr::DestroyGbm + LoadGbm
  routeLoadChr(S, e.ch);
}

/** EventMgr::SetDefOK 0x7f364. */
function routeSetDefOK(/** @type {any} */ S) {
  const fr = S.em.frame;
  if (fr.UI_GetSceneIndex() !== 1) {
    fr.UI_ChangeUIScene(1);
    uiSetFullScreenPosition(fr, 1, S.em.view); // GameFrame::UI_SetFullScreenPosition(1) @0x93e7c
  }
  fr.UI_SetComponentSingle(6, true);
  fr.UI_SetComponentAction(6, 1, false);
  fr.UI_SetComponentSingle(0xe, false);
  fr.UI_SetComponentSingle(0x13, false);
  if (!fr.UI_GetComponentSingle(0x16)) fr.UI_SetComponentSingle(0x16, true);
}

/** EventMgr::FreeRouteSelect 0x81b4c. */
function routeFree(/** @type {any} */ S) {
  S.menu = null;
  S.bg = null;
  S.chr = null;
  S.title = null;
  const fr = S.em.frame;
  if (fr.UI_GetSceneIndex() === 1) {
    fr.UI_SetComponentSingle(RT_COMP_OK, false);
    if (S.c.n > 1) { fr.UI_SetComponentSingle(RT_COMP_RIGHT, false); fr.UI_SetComponentSingle(RT_COMP_LEFT, false); }
    fr.UI_SetComponentActivated(RT_COMP_TIME, false);
  }
  S.c.st = -1;
}

/** EventMgr::KeyPressRouteSel 0x82d60 (key 4 / 8 / 0x10). */
function routeKeyPress(/** @type {any} */ S, /** @type {any} */ key) {
  if (S.c.st !== 1) return;
  if (key === 8 || key === 4) {
    S.menu.keyLeftRight(key);
    if (S.c.n > 1) routeChangeSel(S, S.menu.getCurSel(), true);
  } else if (key === 0x10) routeChangeState(S, 2);
}

/** Sub-pixel horizontal slots of the options (LoadRouteSelect 0x87888-0x879fc). */
function routeSlots(/** @type {any} */ S, /** @type {any} */ view) {
  const { s2, s6 } = view;
  if (S.c.n === 1) return [u16(s2 + (s16(s6) >> 1)), 0, 0];
  if (S.c.n === 2) {
    const q = Math.trunc(s16(s6) / 3);
    return [u16(s2 + u16(q)), u16(s2 + 2 * u16(q)), 0];
  }
  const q = (s16(s6) << 14 >>> 16) & 0xffff;
  return [u16(s2 + q), u16(s2 + (s16(s6) >> 1)), u16(s2 + 3 * q)];
}

function routeDrawFlash(/** @type {any} */ S, /** @type {any} */ g, /** @type {any} */ alpha, /** @type {any} */ color) {
  const v = S.em.view;
  g.fillRectArgb(v.s2, v.s4, v.s6, v.s8, (((alpha & 0xff) << 24) | color) >>> 0); // UM_changeHexColorAlpha(alpha, color) @0xd2920
}

/** EventMgr::LoadRouteSelect 0x87774 (the case body 0x8b6bc ran StopSkip before). */
function routeStart(/** @type {any} */ S, /** @type {any} */ bytes) {
  const c = S.c;
  const e = routeEnv(S);
  S.raw = e.route.raw(s8(bytes?.[0] ?? 0) & 0xff);
  c.row = (bytes?.[0] ?? 0) & 0xff;
  S.title = spriteResource(e.def(RT_DEF), RT_IMG);
  c.f21c = 0; // SP_LoadSpriteRes -> SP_LoadSprite: the resource's frame cell (+0x21c = +0x1dc + 0x40)
  routeChangeState(S, 0);
  c.n = routeRowInfo(S).n;
  S.menu = new Menu();
  S.menu.setMenu(0, c.n, c.n);
  c.x = routeSlots(S, S.em.view);
  routeChangeSel(S, S.menu.getCurSel(), true);
  routeSetDefOK(S);
  if (c.n > 1) { S.em.frame.UI_SetComponentSingle(RT_COMP_RIGHT, true); S.em.frame.UI_SetComponentSingle(RT_COMP_LEFT, true); }
  S.em.frame.UI_SetComponentActivated(RT_COMP_TIME, true);
  S.em.frame.UI_SetComponentAction(RT_COMP_TIME, 1, false);
}

/** EventMgr::KeyRouteSel 0x82dd4: the pad codes of left / right / OK. */
function routeKeyRouteSel(/** @type {any} */ S, /** @type {any} */ code) {
  if (code === 0x100 || code === 4) routeKeyPress(S, 4);
  else if (code === 0x400 || code === 8) routeKeyPress(S, 8);
  else if (code === 0x10 || code === 0x1000) routeKeyPress(S, 0x10);
}

/** The TALK-scene touch arm of onReleasedComponent 0x86644: true when the component is a route button. */
function routeOnReleased(/** @type {any} */ S, /** @type {any} */ i) {
  if (i === RT_COMP_RIGHT || i === RT_COMP_LEFT) {
    routeKeyPress(S, i === RT_COMP_RIGHT ? 8 : 4);
    routeSinks(S).se?.(RT_SND_MOVE);
  } else if (i === RT_COMP_OK) {
    routeKeyPress(S, 0x10);
    routeSinks(S).se?.(RT_SND_OK);
  } else return false;
  S.em.frame.host.touchInitAll(); // @0x866a8
  return true;
}

/** TickEvent arm 0x893f0-0x89444: a committed route (`[+0x2cb] != -1`) dispatches CheckAndDoEvent(-1, dst), then FreeRouteSelect. */
function routeCommit(/** @type {any} */ S) {
  const c = S.c;
  const em = S.em;
  const dst = s8(c.ab);
  if (em.tb.f319) em.initBattleTextBoxUi(); else em.initTextBoxUi(); // EventMgr::InitNewTemp @0x8727c (StopScript is the VM's)
  em.op = -1; // `strh -1,[+0xc8]` @0x872a4 / @0x872e4
  const index = (() => { const r = routeRowInfo(S); for (let k = 0; k < r.n; k += 1) if (r.entry(k).dst === dst) return k; return 0; })();
  routeSinks(S).routePick?.(index, dst);
  routeFree(S);
  return Boolean(em.tb.f319);
}

/** DrawPreRouteSelect 0x82680. */
function routeDrawPre(/** @type {any} */ S, /** @type {any} */ g) {
  const c = S.c;
  const em = S.em;
  if (!S.bg) return;
  const v = em.view;
  g.drawEffect(S.bg, v.s2 + (v.s6 >> 1), v.s4 + (v.s8 >> 1), 100, 100, 0, 0xff, 0, 0, 0x12);
  if (c.st !== 1) return;
  const cc = s8(c.ac);
  const lr = cc * 2;
  if (S.chr) {
    const chr = S.chr;
    const frame = { value: s8(c.tail) };
    spDrawEff(g, chr.def, (/** @type {any} */ child, /** @type {any} */ sub) => routeEnv(S).container(`df${chr.images[child]}_0`, sub), 1, 0, frame, lr + (v.s6 >> 1) + v.s2, lr + v.s8, -1, -1, false);
    c.tail = frame.value & 0xff;
  }
  if (s8(c.ac) > 0) c.ac = (c.ac - 1) & 0xff;
  c.tail = (c.tail + 1) & 0xff;
  {
    const title = S.title;
    const frame = { value: s8(c.f21c) };
    const action = s8(c.a8);
    spDrawEff(g, title.def, (/** @type {any} */ child, /** @type {any} */ sub) => routeEnv(S).container(title.containers[child], sub), action, 0, frame, v.s2, v.s4 + v.s8, -1, -1, false);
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
  const room = routeRowInfo(S).entry(routeCur(S)).room;
  const t = S.em.frame.host.text;
  t.setColor(0xdcd3b5);
  t.drawText(v.s2 + 0xd, v.s4 + v.s8 - 0x14, routeEnv(S).route.roomName(room));
}

/** DrawPostRouteSelect 0x820a4. */
function routeDrawPost(/** @type {any} */ S, /** @type {any} */ g, /** @type {any} */ hostObj) {
  const c = S.c;
  const v = S.em.view;
  if (c.st === 0 || c.st === 2) {
    const alpha = c.st === 0 ? 0xff - 0x14 * s8(c.ad) : Math.min(0xff, 0x1e * s8(c.ad));
    routeDrawFlash(S, g, alpha, c.st === 0 ? 0x00ffffff : 0); // @0x82188 (white) / @0x821e4 (black)
    c.ad = (c.ad + 1) & 0xff;
  } else if (c.st === 1) {
    hostObj.drawChoice(g, v);
  }
  if (s8(c.ad) > 9) {
    if (c.st === 0) routeChangeState(S, 1);
    else if (c.st === 2) c.ab = routeRowInfo(S).entry(routeCur(S)).dst & 0xff;
  }
}

/** DrawPostRouteSelect state 1 0x8220c: the title band, the option names, the arrows, the clock of the chosen entry. */
function routeDrawChoice(/** @type {any} */ S, /** @type {any} */ g, /** @type {any} */ v) {
  const c = S.c;
  const fr = S.em.frame;
  const t = fr.host.text;
  g.fillRectArgb(v.s2, v.s4, v.s6, 0x18, 0xb2000000);
  const r = routeRowInfo(S);
  for (let i = 0; i < c.n; i += 1) {
    t.setOutColorType(S.menu.getCurSel() === i ? 2 : 3);
    const name = routeEnv(S).charName(r.entry(i).ch);
    t.drawOutTextAnchorH(s16(c.x[i]), v.s4 + 8, name, name.length, 1, g.width ?? 400);
  }
  fr.UI_DrawSingleComponent(g, RT_COMP_RIGHT);
  fr.UI_DrawSingleComponent(g, RT_COMP_LEFT);
  const strip = routeEnv(S).container(RT_STRIP, 0);
  const cell = Math.trunc(strip.w / 12);
  const e = r.entry(routeCur(S));
  const x0 = s16(fr.UI_GetComponentPositionX(RT_COMP_TIME, true) + 0x2d);
  const y = s16(fr.UI_GetComponentPositionY(RT_COMP_TIME, true) + 0xf);
  const tens = (/** @type {any} */ n) => Math.trunc(n / 10);
  const clip = (/** @type {any} */ x, /** @type {any} */ digit) => g.drawImageClip(strip, x, y, cell, strip.h, cell * digit, 0, 9);
  clip(x0, tens(e.hour));
  clip(x0 + cell, e.hour - 10 * tens(e.hour));
  clip(x0 + 2 * cell, 10);
  clip(x0 + 2 * cell + 7, tens(e.min));
  clip(x0 + 3 * cell + 7, e.min - 10 * tens(e.min));
}

export function createRouteHost(/** @type {any} */ em) {
  /** @type {any} */ const S = {
    em,
    c: { st: -1, row: 0, n: 0, x: [0, 0, 0], a8: 0, a9: 0, aa: 0, ab: 0xff, ac: 0, ad: 0, f1: 0, f21c: 0, tail: 0 },
    menu: null,
    bg: null,
    chr: null, // { def, images }
    title: null, // spriteResource(def 0x600, image 0x5dc)
    raw: null,
  };
  const c = S.c;
  return {
    c,
    /** @this {any} */ get active() { return c.st !== -1; },
    /** @this {any} */ get st() { return c.st; },
    /** @this {any} */ get menu() { return S.menu; },
    /** @this {any} */ get committed() { return c.ab !== 0xff; },
    /** @this {any} */ get hasBg() { return S.bg !== null; },

    /** EventMgr::LoadRouteSelect 0x87774 (the case body 0x8b6bc ran StopSkip before). */
    /** @this {any} */ start(/** @type {any} */ bytes) { routeStart(S, bytes); },

    /** EventMgr::KeyRouteSel 0x82dd4: the pad codes of left / right / OK. */
    /** @this {any} */ keyRouteSel(/** @type {any} */ code) { routeKeyRouteSel(S, code); },

    /** The TALK-scene touch arm of onReleasedComponent 0x86644: true when the component is a route button. */
    /** @this {any} */ onReleasedComponent(/** @type {any} */ i) { return routeOnReleased(S, i); },

    /** TickEvent arm 0x893f0-0x89444: a committed route (`[+0x2cb] != -1`) dispatches CheckAndDoEvent(-1, dst), then FreeRouteSelect. */
    /** @this {any} */ commit() { return routeCommit(S); },

    /** TickMovie 0x86d7c: the route select holds the script while it is up. */
    /** @this {any} */ tickMovie() { return c.st !== -1; },
    /** MovieSkip 0x86aa0: `st != 0xff`. */
    /** @this {any} */ movieSkip() { return c.st !== -1; },

    /** DrawPreRouteSelect 0x82680. */
    /** @this {any} */ drawPre(/** @type {any} */ g) { routeDrawPre(S, g); },

    /** DrawPostRouteSelect 0x820a4. */
    /** @this {any} */ drawPost(/** @type {any} */ g) { routeDrawPost(S, g, this); },

    /** DrawPostRouteSelect state 1 0x8220c: the title band, the option names, the arrows, the clock of the chosen entry. */
    /** @this {any} */ drawChoice(/** @type {any} */ g, /** @type {any} */ v) { routeDrawChoice(S, g, v); },
  };
}
