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
import { Battle4, GD_PARAM0 } from '../core/battle.js';
import { Mem } from '../core/minigames/memory.js';
import { spDrawEff, spriteResource, spMaxFrame } from '../render/uisprite.js';
import { rop4CharSpriteDef, rop4CharGbmIdx } from '../resources/character-sprites.js';

const s8 = (v) => ((v & 0xff) << 24) >> 24;

export function createBattleHost(em) {
  /** The drawing surface of the call in flight (set by `with(g, fn)`). */
  let gfx = null;
  const view = new Mem(0x40);
  const sync = () => {
    const v = em.view;
    view.w16(2, v.s2); view.w16(4, v.s4); view.w16(6, v.s6); view.w16(8, v.s8);
    view.w16(0xa, v.viewX); view.w16(0xc, v.viewY); view.w16(0xe, v.viewW); view.w16(0x10, v.viewH);
  };
  const res = new Map(); // slot offset -> { def, images } (a character face) / { sprite } (the op 25 compare card at +0xf8)
  const f = () => em.frame;
  const sinks = () => em.sinks ?? {};
  const gd = {
    u8: (o) => (o === GD_PARAM0 ? (sinks().getParam0?.() ?? 0) & 0xff : 0),
    s8: (o) => s8(gd.u8(o)),
    w8: (o, v) => { if (o === GD_PARAM0) sinks().setParam0?.(v & 0xff); },
  };
  let bt = null;
  const env = {
    patchPolicy: em.patchPolicy ?? null,
    mark: (tag) => { if (tag === 'tbg' && gfx) em.drawTextBackGround(gfx); },
    get view() { return view; },
    gd,
    efontByteD: () => s8(em.tb.pauseState), // EFont +0xd = the text pause state (textbox4.js): 1 = the page waits for a key, the mouth stops
    cvar0c: () => em.frame.host.cVar.procCount,
    setCvar0c: (v) => { em.frame.host.cVar.procCount = v | 0; },
    selectState: () => em.select?.state ?? 0,
    isSelectPopup: () => Boolean(em.select?.isOpen()),
    textTyping: null,
    talkState: () => em.tb.id >= 0,
    textCur: () => em.tb.cur,
    textPlen: () => em.tb.plen,
    ui: {
      sceneIndex: () => f().UI_GetSceneIndex(),
      single: (c) => f().UI_GetComponentSingle(c),
      draw: (c) => { if (gfx) f().UI_DrawSingleComponent(gfx, c); },
      setSingle: (c, b) => f().UI_SetComponentSingle(c, !!b),
      setAction: (c, a, r) => f().UI_SetComponentAction(c, a, !!r),
      setActivated: (c, b) => f().UI_SetComponentActivated(c, !!b),
    },
    sprite: {
      drawRes(slot, action, sub, frameOff, x, y, _anchor, sA, sB) {
        const r = res.get(slot);
        if (!r || !gfx) return; // an unloaded resource draws nothing (the guest would read a null table)
        const def = em.env.def(r.def);
        const frame = { value: s8(bt.m.u8(frameOff)) };
        spDrawEff(gfx, def, (child, subImg) => em.env.container(`df${r.images[child]}_0`, subImg), action, sub, frame, x, y, sA, sB, false);
        bt.m.w8(frameOff, frame.value & 0xff);
      },
      loadRes(slot, def, img) { // SP_LoadSpriteRes @0xcb094 over the +0xf8 resource (loads once)
        if (bt.m.u32(slot + 0x44) !== 0) return;
        res.set(slot, { sprite: spriteResource(em.env.def(def), img) });
        bt.m.w32(slot + 0x14, 1);
        bt.m.w32(slot + 0x44, 1);
      },
      maxFrame(slot, action, sub) { // SpriteMgr::SP_GetMaxFrame @0xc993c (0 while nothing is loaded)
        const r = res.get(slot);
        return r?.sprite && bt.m.u32(slot + 0x14) !== 0 ? spMaxFrame(r.sprite.def, action, sub) : 0;
      },
      drawEff(slot, _gbm, action, sub, frameOff, x, y, _anchor, sA, sB, flip) { // SP_DrawSpriteEff @0xc9f2c
        const r = res.get(slot);
        if (!r?.sprite || !gfx) return;
        const frame = { value: s8(bt.m.u8(frameOff)) };
        spDrawEff(gfx, r.sprite.def, (child, idx) => em.env.container(r.sprite.containers[child], idx), action, sub, frame, x, y, sA, sB, flip !== 0);
        bt.m.w8(frameOff, frame.value & 0xff);
      },
      loadChar(slot, spr, a, b, c, d) {
        res.set(slot, { def: spr, images: [a, b, c, d].map((v) => v & 0xffff) });
        bt.m.w32(slot + 0x14, 1);
        bt.m.w32(slot + 0x44, 1);
      },
      freeAll(slot) {
        res.delete(slot);
        bt.m.w32(slot + 0x14, 0);
        bt.m.w32(slot + 0x44, 0);
      },
      charSprIdx: (id) => rop4CharSpriteDef(id, (em.env.charSet?.() ?? 1) === 1),
      charGbmIdx: (id, k) => rop4CharGbmIdx(id, k),
      costume: (b, id, k) => (em.env.costume?.(k, id) ?? 0) & 0xff,
    },
    fillRectAlpha: (x, y, w, h, argb) => { if (gfx) gfx.fillRectArgb(x, y, w, h, argb | 0); },
    setMissionSwitch: () => {}, // applied by the VM (op 58 / op 59 / CalcBattleParam)
    checkAndDoEvent: () => {}, // the VM dispatches the verdict event
    stopScript: () => {},
    setDefSkip: () => em.setDefSkip(),
    setMapDelete: (b, n) => sinks().mapDelete?.(b, n), // DrawBattle state 5 only (never reached: BattleEnd releases at once)
    shake: () => {}, // Camera::SetEffShake(camera, 4) of BattleTwo: applied by the VM at op 58 (cam4.setEffShake4, the room camera is the VM's)
    setTextBox: (id, mode) => { em.tb.f319 = 1; em.setTextBox(id, mode); },
    freeCloseImage: () => { em.closeImg = null; },
    freeString: () => {},
    onReleaseAllFaceData: () => em.fm.releaseAllFaceData(),
  };
  bt = new Battle4(env);
  // the face slots start empty: ctor / ReleaseAllFaceData leave the template (-1) in every halfword
  for (const base of [0x398, 0x3b0]) for (let i = 0; i < 12; i += 1) bt.m.w16(base + 2 * i, 0xffff);
  bt.m.w8(0x398, 0xff);
  bt.m.w8(0x320, 0xff);
  bt.m.w8(0x31c, 0xff);
  bt.m.w8(0x141, 0xff);

  const pull = () => { // the cells the text machine / the em own, as the battle code reads them
    sync();
    bt.m.w16(0xc8, em.op & 0xffff);
    bt.m.w16(0xca, (em.opPrev ?? -1) & 0xffff);
    bt.m.w8(0x7c5, em.skipping ? 1 : 0);
    bt.m.w8(0xbb, em.busy ? 1 : 0); // TickEvent's verdict of the last PreRender (Battle4.postRender's gate reads it)
    bt.m.w8(0x31a, em.select?.f31a ? 1 : 0);
    bt.m.w8(0x319, em.tb.f319 ? 1 : 0);
    bt.m.w8(0x358, em.f358 ? 1 : 0);
  };
  const push = () => { // the cells the battle code wrote back
    em.tb.f319 = bt.m.u8(0x319);
    if (em.select && bt.m.u8(0x31a) === 0) em.select.f31a = 0;
    em.f358 = bt.m.u8(0x358);
    em.op = bt.m.s16(0xc8);
  };
  const run = (g, fn) => {
    gfx = g;
    pull();
    try { return fn(); } finally { push(); gfx = null; }
  };

  return {
    bt,
    get active() { return bt.m.u8(0x318) !== 0; },
    get busy() { return bt.m.s8(0x320); },
    /** BattleStart (op 60): the token bytes land at +0xd6..; the sprite resources of both combatants must be preloaded. */
    start(tok) {
      return run(null, () => bt.battleStart(tok[0], tok[1], tok[2], tok[3], tok[4]));
    },
    /** LoadEyePlay (op 25): the compare card; it draws until its sprite ends (FreeEyePlay), `busy` is the TickMovie 25 hold. */
    check(tok) { return run(null, () => bt.loadEyePlay(tok[0])); },
    get eyeActive() { return bt.m.u8(0xf7) !== 0; },
    /** SetTextBox_BattleTwo (op 58); the VM applied CalcBattleParam already (delta token: see the file header). */
    two(tok) {
      return run(null, () => bt.setTextBoxBattleTwo(tok[0], tok[1], tok[2], tok[3], tok[4], tok[5], 0));
    },
    /** BattleEnd(result) (op 59 / the gauge win). */
    end(result) { return run(null, () => bt.battleEnd(result)); },
    /** ReleaseBattle @0x80c88 (InitTemp @0x87300 on every scene start): the faces go, the battle is over without a script verdict. */
    release() { return run(null, () => bt.releaseBattle()); },
    /** InitBattleTextBox @0x81d2c: the battle text box closed. */
    initBattleTextBox() {
      return run(null, () => {
        bt.m.w8(0x319, bt.m.u8(0x319));
        em.initBattleTextBoxUi();
      });
    },
    /** The battle arm of PostRender (faces, gauge, nameplates). */
    postRender(g) { if (bt.m.u8(0x318) !== 0) run(g, () => bt.battleArm()); },
    /** The compare card, after the select popup (@0x8a520: `[+0xf7] != 0` -> DrawEyePlay @0x819e8). */
    postRenderEye(g) { if (bt.m.u8(0xf7) !== 0) run(g, () => bt.drawEyePlay()); },
    /** PreRender @0x8ab20: the letterbox while a quarrel select is up. */
    preRender(g) { run(g, () => bt.preRenderBack()); },
    /** UI_OnSpriteEndFrame battle arm. */
    uiOnSpriteEndFrame(comp, action) { return run(null, () => bt.uiOnSpriteEndFrame(comp, action)); },
  };
}

/** Sprite definitions + image containers the combatants of an op 60 need (SP_LoadCharSprite of LoadFace @0x82e10). */
export function battleFaceNames(ids, { charSet = 1, costume = () => 0 } = {}) {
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
