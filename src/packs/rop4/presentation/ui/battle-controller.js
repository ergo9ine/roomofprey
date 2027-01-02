// @ts-check
/**
 * RoP4 battle host of the event frame: binds the battle lane of src/game/rop4/battle4.js (replayed against the shipped
 * code under Unicorn by tests/rop4-parity-battle.test.js) to an EventMgrUi (src/ui/rop4/eventmgr.js): the UI scene
 * (TALK_QUARRAL, scene 2), the sprite resources of the combatants (SpriteMgr char sprites through spDrawEff, the same
 * drawing the dialogue faces use), the text machine cells the battle code reads (+0x32a talk state, +0x34c / +0x350 typed
 * bytes) and the cells it writes back (+0x319, +0x31a, +0x354, +0x358, +0xc8).
 *
 * Shared cells (EventMgr offsets): the battle object `bt.m` owns every battle cell (+0x318..+0x321, +0x39a..+0x3c1, the
 * face slots at +0x3c8 + 0x48 * id); the text machine (textbox4.js) owns +0x32a / +0x34c / +0x350 / +0x354 / +0x35c;
 * the VM owns GameData param cell 0 (the gauge, `gd + 0x2fa`): CalcBattleParam is applied by the VM at op 58 (the delta
 * token) BEFORE BattleTwo runs on the host, so the host runs BattleTwo with delta 0 and reads / writes the VM cell.
 */
import { Battle4, GD_PARAM0 } from '../../application/battle.js';
import { Mem } from '../../domain/minigames/memory.js';
import { spDrawEff, spriteResource, spMaxFrame } from '../render/ui-sprite.js';
import { rop4CharSpriteDef, rop4CharGbmIdx } from '../assets/character-sprites.js';

const s8 = (/** @type {any} */ v) => ((v & 0xff) << 24) >> 24;

function battleSinks(/** @type {any} */ S) {
  return S.em.sinks ?? {};
}

function battleSync(/** @type {any} */ S) {
  const v = S.em.view;
  const view = S.view;
  view.w16(2, v.s2); view.w16(4, v.s4); view.w16(6, v.s6); view.w16(8, v.s8);
  view.w16(0xa, v.viewX); view.w16(0xc, v.viewY); view.w16(0xe, v.viewW); view.w16(0x10, v.viewH);
}

function createBattleGd(/** @type {any} */ S) {
  const gd = {
    u8: (/** @type {any} */ o) => (o === GD_PARAM0 ? (battleSinks(S).getParam0?.() ?? 0) & 0xff : 0),
    s8: (/** @type {any} */ o) => s8(gd.u8(o)),
    w8: (/** @type {any} */ o, /** @type {any} */ v) => { if (o === GD_PARAM0) battleSinks(S).setParam0?.(v & 0xff); },
  };
  return gd;
}

function createBattleSprite(/** @type {any} */ S) {
  const em = S.em;
  const res = S.res;
  return {
    /** @this {any} */ drawRes(/** @type {any[]} */ ...args) {
      const [slot, action, sub, frameOff, x, y, _anchor, sA, sB] = args;
      const r = res.get(slot);
      if (!r || !S.gfx) return; // an unloaded resource draws nothing (the guest would read a null table)
      const def = em.env.def(r.def);
      const frame = { value: s8(S.bt.m.u8(frameOff)) };
      spDrawEff(S.gfx, def, (/** @type {any} */ child, /** @type {any} */ subImg) => em.env.container(`df${r.images[child]}_0`, subImg), action, sub, frame, x, y, sA, sB, false);
      S.bt.m.w8(frameOff, frame.value & 0xff);
    },
    /** @this {any} */ loadRes(/** @type {any} */ slot, /** @type {any} */ def, /** @type {any} */ img) { // SP_LoadSpriteRes @0xcb094 over the +0xf8 resource (loads once)
      if (S.bt.m.u32(slot + 0x44) !== 0) return;
      res.set(slot, { sprite: spriteResource(em.env.def(def), img) });
      S.bt.m.w32(slot + 0x14, 1);
      S.bt.m.w32(slot + 0x44, 1);
    },
    /** @this {any} */ maxFrame(/** @type {any} */ slot, /** @type {any} */ action, /** @type {any} */ sub) { // SpriteMgr::SP_GetMaxFrame @0xc993c (0 while nothing is loaded)
      const r = res.get(slot);
      return r?.sprite && S.bt.m.u32(slot + 0x14) !== 0 ? spMaxFrame(r.sprite.def, action, sub) : 0;
    },
    /** @this {any} */ drawEff(/** @type {any[]} */ ...args) { // SP_DrawSpriteEff 0xc9f2c
      const [slot, _gbm, action, sub, frameOff, x, y, _anchor, sA, sB, flip] = args;
      const r = res.get(slot);
      if (!r?.sprite || !S.gfx) return;
      const frame = { value: s8(S.bt.m.u8(frameOff)) };
      spDrawEff(S.gfx, r.sprite.def, (/** @type {any} */ child, /** @type {any} */ idx) => em.env.container(r.sprite.containers[child], idx), action, sub, frame, x, y, sA, sB, flip !== 0);
      S.bt.m.w8(frameOff, frame.value & 0xff);
    },
    /** @this {any} */ loadChar(/** @type {any} */ slot, /** @type {any} */ spr, /** @type {any} */ a, /** @type {any} */ b, /** @type {any} */ c, /** @type {any} */ d) {
      res.set(slot, { def: spr, images: [a, b, c, d].map((/** @type {any} */ v) => v & 0xffff) });
      S.bt.m.w32(slot + 0x14, 1);
      S.bt.m.w32(slot + 0x44, 1);
    },
    /** @this {any} */ freeAll(/** @type {any} */ slot) {
      res.delete(slot);
      S.bt.m.w32(slot + 0x14, 0);
      S.bt.m.w32(slot + 0x44, 0);
    },
    charSprIdx: (/** @type {any} */ id) => rop4CharSpriteDef(id, (em.env.charSet?.() ?? 1) === 1),
    charGbmIdx: (/** @type {any} */ id, /** @type {any} */ k) => rop4CharGbmIdx(id, k),
    costume: (/** @type {any} */ b, /** @type {any} */ id, /** @type {any} */ k) => (em.env.costume?.(k, id) ?? 0) & 0xff,
  };
}

function createBattleEnv(/** @type {any} */ S, /** @type {any} */ gd) {
  const em = S.em;
  return {
    patchPolicy: em.patchPolicy ?? null,
    mark: (/** @type {any} */ tag) => { if (tag === 'tbg' && S.gfx) em.drawTextBackGround(S.gfx); },
    /** @this {any} */ get view() { return S.view; },
    gd,
    efontByteD: () => s8(em.tb.pauseState), // EFont +0xd = the text pause state (textbox4.js): 1 = the page waits for a key, the mouth stops
    cvar0c: () => em.frame.host.cVar.procCount,
    setCvar0c: (/** @type {any} */ v) => { em.frame.host.cVar.procCount = v | 0; },
    selectState: () => em.select?.state ?? 0,
    isSelectPopup: () => Boolean(em.select?.isOpen()),
    textTyping: null,
    talkState: () => em.tb.id >= 0,
    textCur: () => em.tb.cur,
    textPlen: () => em.tb.plen,
    ui: {
      sceneIndex: () => em.frame.UI_GetSceneIndex(),
      single: (/** @type {any} */ c) => em.frame.UI_GetComponentSingle(c),
      draw: (/** @type {any} */ c) => { if (S.gfx) em.frame.UI_DrawSingleComponent(S.gfx, c); },
      setSingle: (/** @type {any} */ c, /** @type {any} */ b) => em.frame.UI_SetComponentSingle(c, !!b),
      setAction: (/** @type {any} */ c, /** @type {any} */ a, /** @type {any} */ r) => em.frame.UI_SetComponentAction(c, a, !!r),
      setActivated: (/** @type {any} */ c, /** @type {any} */ b) => em.frame.UI_SetComponentActivated(c, !!b),
    },
    sprite: createBattleSprite(S),
    fillRectAlpha: (/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h, /** @type {any} */ argb) => { if (S.gfx) S.gfx.fillRectArgb(x, y, w, h, argb | 0); },
    setMissionSwitch: () => {}, // applied by the VM (op 58 / op 59 / CalcBattleParam)
    checkAndDoEvent: () => {}, // the VM dispatches the verdict event
    stopScript: () => {},
    setDefSkip: () => em.setDefSkip(),
    setMapDelete: (/** @type {any} */ b, /** @type {any} */ n) => battleSinks(S).mapDelete?.(b, n), // DrawBattle state 5 only (never reached: BattleEnd releases at once)
    shake: () => {}, // Camera::SetEffShake(camera, 4) of BattleTwo: applied by the VM at op 58 (cam4.setEffShake4, the room camera is the VM's)
    setTextBox: (/** @type {any} */ id, /** @type {any} */ mode) => { em.tb.f319 = 1; em.setTextBox(id, mode); },
    freeCloseImage: () => { em.closeImg = null; },
    freeString: () => {},
    onReleaseAllFaceData: () => em.fm.releaseAllFaceData(),
  };
}

function battlePull(/** @type {any} */ S) { // the cells the text machine / the em own, as the battle code reads them
  const em = S.em;
  const bt = S.bt;
  battleSync(S);
  bt.m.w16(0xc8, em.op & 0xffff);
  bt.m.w16(0xca, (em.opPrev ?? -1) & 0xffff);
  bt.m.w8(0x7c5, em.skipping ? 1 : 0);
  bt.m.w8(0xbb, em.busy ? 1 : 0); // TickEvent's verdict of the last PreRender (Battle4.postRender's gate reads it)
  bt.m.w8(0x31a, em.select?.f31a ? 1 : 0);
  bt.m.w8(0x319, em.tb.f319 ? 1 : 0);
  bt.m.w8(0x358, em.f358 ? 1 : 0);
}

function battlePush(/** @type {any} */ S) { // the cells the battle code wrote back
  const em = S.em;
  const bt = S.bt;
  em.tb.f319 = bt.m.u8(0x319);
  if (em.select && bt.m.u8(0x31a) === 0) em.select.f31a = 0;
  em.f358 = bt.m.u8(0x358);
  em.op = bt.m.s16(0xc8);
}

function battleRun(/** @type {any} */ S, /** @type {any} */ g, /** @type {any} */ fn) {
  S.gfx = g;
  battlePull(S);
  try { return fn(); } finally { battlePush(S); S.gfx = null; }
}

export function createBattleHost(/** @type {any} */ em) {
  /** The drawing surface of the call in flight (set by `with(g, fn)`), the sprite resource table and the battle lane. */
  /** @type {any} */ const S = {
    em,
    gfx: null,
    view: new Mem(0x40),
    res: new Map(), // slot offset -> { def, images } (a character face) / { sprite } (the op 25 compare card at +0xf8)
    bt: null,
  };
  const env = createBattleEnv(S, createBattleGd(S));
  S.bt = new Battle4(env);
  const bt = S.bt;
  // the face slots start empty: ctor / ReleaseAllFaceData leave the template (-1) in every halfword
  for (const base of [0x398, 0x3b0]) for (let i = 0; i < 12; i += 1) bt.m.w16(base + 2 * i, 0xffff);
  bt.m.w8(0x398, 0xff);
  bt.m.w8(0x320, 0xff);
  bt.m.w8(0x31c, 0xff);
  bt.m.w8(0x141, 0xff);

  return {
    bt,
    /** @this {any} */ get active() { return bt.m.u8(0x318) !== 0; },
    /** @this {any} */ get busy() { return bt.m.s8(0x320); },
    /** BattleStart (op 60): the token bytes land at +0xd6..; the sprite resources of both combatants must be preloaded. */
    /** @this {any} */ start(/** @type {any} */ tok) {
      return battleRun(S, null, () => bt.battleStart(tok[0], tok[1], tok[2], tok[3], tok[4]));
    },
    /** LoadEyePlay (op 25): the compare card; it draws until its sprite ends (FreeEyePlay), `busy` is the TickMovie 25 hold. */
    /** @this {any} */ check(/** @type {any} */ tok) { return battleRun(S, null, () => bt.loadEyePlay(tok[0])); },
    /** @this {any} */ get eyeActive() { return bt.m.u8(0xf7) !== 0; },
    /** SetTextBox_BattleTwo (op 58); the VM applied CalcBattleParam already (delta token: see the file header). */
    /** @this {any} */ two(/** @type {any} */ tok) {
      return battleRun(S, null, () => bt.setTextBoxBattleTwo(tok[0], tok[1], tok[2], tok[3], tok[4], tok[5], 0));
    },
    /** BattleEnd(result) (op 59 / the gauge win). */
    /** @this {any} */ end(/** @type {any} */ result) { return battleRun(S, null, () => bt.battleEnd(result)); },
    /** ReleaseBattle 0x80c88 (InitTemp 0x87300 on every scene start): the faces go, the battle is over without a script verdict. */
    /** @this {any} */ release() { return battleRun(S, null, () => bt.releaseBattle()); },
    /** InitBattleTextBox 0x81d2c: the battle text box closed. */
    /** @this {any} */ initBattleTextBox() {
      return battleRun(S, null, () => {
        bt.m.w8(0x319, bt.m.u8(0x319));
        em.initBattleTextBoxUi();
      });
    },
    /** The battle arm of PostRender (faces, gauge, nameplates). */
    /** @this {any} */ postRender(/** @type {any} */ g) { if (bt.m.u8(0x318) !== 0) battleRun(S, g, () => bt.battleArm()); },
    /** The compare card, after the select popup (0x8a520: `[+0xf7] != 0` -> DrawEyePlay 0x819e8). */
    /** @this {any} */ postRenderEye(/** @type {any} */ g) { if (bt.m.u8(0xf7) !== 0) battleRun(S, g, () => bt.drawEyePlay()); },
    /** PreRender 0x8ab20: the letterbox while a quarrel select is up. */
    /** @this {any} */ preRender(/** @type {any} */ g) { battleRun(S, g, () => bt.preRenderBack()); },
    /** UI_OnSpriteEndFrame battle arm. */
    /** @this {any} */ uiOnSpriteEndFrame(/** @type {any} */ comp, /** @type {any} */ action) { return battleRun(S, null, () => bt.uiOnSpriteEndFrame(comp, action)); },
  };
}

/** Sprite definitions + image containers the combatants of an op 60 need (SP_LoadCharSprite of LoadFace 0x82e10). */
export function battleFaceNames(/** @type {any} */ ids, /** @type {any} */ { charSet = 1, costume = () => 0 } = {}) {
  const defs = [];
  const names = [];
  for (const raw of ids) {
    const c = s8(raw);
    if (c < 0 || c > 8) continue;
    defs.push(rop4CharSpriteDef(c, charSet === 1));
    for (let k = 0; k < 4; k += 1) names.push(`df${rop4CharGbmIdx(c, k) + costume(k, c)}_0`);
  }
  return { defs, names };
}
