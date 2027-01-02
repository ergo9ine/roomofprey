// @ts-check
/**
 * Pack-4 battle lane of EventMgr (libroomofprey4.arm32), transliterated from the instruction words and replayed frame by
 * frame against the shipped code under Unicorn (tools/rop-audit/rop4-battle-cpu.py ->
 * tests/fixtures/rop4-parity-battle/vectors.json, tests/rop4-parity-battle.test.js).
 *
 * The routines address the 0x1000-byte EventMgr object by byte offset, so the port keeps the same flat little-endian
 * layout (`m`) and every routine reads / writes the same cells:
 *
 *   BattleStart            0x83320   ReleaseBattle         0x80c88   ReleaseAllFaceData 0x80bc8
 *   ReleaseFace            0x80b80   LoadFace              0x82e10   BattleEnd          0x898ac
 *   CalcBattleParam        0x89b44   SetBattleGaugeMot     0x7ec98   InitBattleTextBox  0x81d2c
 *   SetTextBox_BattleTwo   0x89bd4 (the cell part; the text box itself is SetTextBox 0x805e4)
 *   DrawBattle             0x89604   DrawBattleFace        0x811ac   DrawBattleBack     0x802c4
 *   DrawBattleGauge        0x7f318   DrawBattleNameTag     0x7f200   DrawBattleComponent 0x7f28c
 *   PostRender battle arm  0x8a690 (+ the tail it shares with the talk arms, 0x8a4d4-0x8a52c)
 *   PreRender battle back  0x8ab20-0x8ac0c (DrawBattleBack when [em+0x31a] != 0)
 *   UI_OnSpriteEndFrame battle arm 0x89a28-0x89a5c
 *   LoadEyePlay (op 25)    0x80fbc   DrawEyePlay          0x819e8   FreeEyePlay        0x809f0
 *
 * `env` is the platform the native code reaches through globals (the Unicorn oracle provides the same):
 *   mark(tag)              an arm outside the lane ran here ('tbg' DrawTextBackGround, 'text', 'sel', ...; the oracle logs ['E', tag])
 *   view                   Mem of the camera view struct (_cGVar + 0x98): s16 +2 x, +4 y, +6 w, +8 h, +0xa, +0xe
 *   gd                     Mem of GameData (+0x2fa = param cell 0, the battle gauge)
 *   efontByteD()           EFont +0xd (s8)
 *   cvar0c() / setCvar0c() _cVar + 0xc (the text frame counter)
 *   selectState()          EvtPopup +0x1c; isSelectPopup()
 *   ui                     BaseFrame: sceneIndex(), single(comp), draw(comp), setSingle(comp, b), setAction(comp, a, b),
 *                          setActivated(comp, b)
 *   sprite                 drawRes(slot, action, sub, frameOff, x, y, anchor, sA, sB), loadChar(slot, a, b, c, d, e),
 *                          freeAll(slot), charSprIdx(id), charGbmIdx(id, k), costume(b, id, k),
 *                          loadRes(slot, def, img), maxFrame(slot, action, sub), drawEff(slot, gbmCell, action, sub, frameOff, x, y, anchor, sA, sB, flip)
 *   fillRectAlpha(x, y, w, h, argb), setMissionSwitch(id, v), checkAndDoEvent(a, b), stopScript(), setDefSkip(),
 *   setMapDelete(b, n), shake(n), setTextBox(id, mode), freeCloseImage(), freeString(ptr), onReleaseAllFaceData() (optional)
 */
import { Mem, s8, s16 } from '../domain/minigames/memory.js';
import { applyRoP4Patch, getActiveRoP4PatchPolicy } from '../domain/patches/policy.js';

/** Clamp opponent push offset `0x3a8` for direction `0` (+1 while <= 4) / `1` (-1 while >= -4) (`ROP4-B27`). */
/**
 * @param {any} m
 * @param {any} dir
 * @param {any} policy
 * @returns {any}
 */
function clampOppPush(m, dir, policy) {
  let b = m.u16(0x3a8);
  const cur = s16(b);
  const origOk = dir === 0 ? cur >= -4 : cur <= 4;
  const fixedOk = dir === 0 ? cur <= 4 : cur >= -4;
  const shouldStep = fixedOk !== origOk
    && applyRoP4Patch(policy, 'ROP4-B27', 'battle.oppPushClamp', { dir, cur })
    ? fixedOk
    : origOk;
  if (shouldStep) {
    b = u16(cur + (dir === 0 ? 1 : -1));
    m.w16(0x3a8, b);
  }
  return b;
}

export const EM_SIZE = 0x1000;
/** GameData param cell 0 (the battle gauge), `strb fp,[gd,#0x2fa]` 0x833a0. */
export const GD_PARAM0 = 0x2fa;

/**
 * @param {any} v
 * @returns {any}
 */
const u16 = (v) => v & 0xffff;
/**
 * @param {any} id
 * @returns {any}
 */
const slotOff = (id) => 0x3c8 + 0x48 * id;
/** UM_changeHexColorAlpha 0xd2920: `(color & 0xffffff) | (alpha << 24)`. */
/**
 * @param {any} alpha
 * @param {any} color
 * @returns {any}
 */
export const hexColorAlpha = (alpha, color) => (((color & 0xffffff) | (alpha << 24)) >>> 0);
/** C `v % 2` of a signed 32-bit value (`lsr 31; add; and 1; rsb`). */
/**
 * @param {any} v
 * @returns {any}
 */
const rem2 = (v) => { const sg = (v >>> 31) & 1; return (((v + sg) & 1) - sg); };

/** Battle cells of the EventMgr object. */
export const C = Object.freeze({
  busy: 0x320, id: 0x3b0, oppId: 0x39a, timer: 0x31b, f318: 0x318, f319: 0x319, f31a: 0x31a, f31c: 0x31c, f31d: 0x31d,
  f31e: 0x31e, f31f: 0x31f, result: 0x321, op: 0xc8, skip: 0x7c5,
});

/**
 * @param {any} bag
 * @returns {any}
 */
function faceTeardownOffsets(bag) {
  const { m } = bag;
  const sl = u16(m.u16(0x3be) - 1);
  const r8 = u16(m.u16(0x3a8) + 1);
  bag.r2 = (sl & 0x3fff) << 2;
  bag.fp = (r8 & 0x3fff) << 2;
  m.w16(0x3be, sl);
  m.w16(0x3a8, r8);
}

/**
 * @param {any} st
 * @returns {any}
 */
function facePushArm(st) {
  const { self, m, dir } = st;
  let a = m.u16(0x3be);
  if (dir === 0) {
    if (s16(a) <= 4) { a = u16(a + 1); m.w16(0x3be, a); }
  } else if (s16(a) >= -4) { a = u16(a - 1); m.w16(0x3be, a); }
  const b = clampOppPush(m, dir, self.patchPolicy);
  const r8 = m.u16(0x3be);
  const base = dir === 0 ? 1 : 0xffff;
  return { fp: u16(base + (b << 2)), sb: u16(base + (r8 << 2)), sp20: u16(base + (b << 2)), tweak: true };
}

/**
 * @param {any} bag
 * @returns {any}
 */
function facePushOffsets(bag) {
  const { self, m } = bag;
  const timer = m.s8(C.timer);
  let sb;
  let sp20;
  let fp;
  let tweak = false;
  if (timer > 0 && timer === 3 && m.u8(C.f31d) === 0) {
    const pr = facePushArm({ self, m, dir: 0 });
    fp = pr.fp; sb = pr.sb; sp20 = pr.sp20; tweak = pr.tweak;
  } else if (timer > 0 && timer === 3 && m.u8(C.f31d) === 1) {
    const pr = facePushArm({ self, m, dir: 1 });
    fp = pr.fp; sb = pr.sb; sp20 = pr.sp20; tweak = pr.tweak;
  } else {
    const r8 = m.u16(0x3be);
    const lr = m.u16(0x3a8);
    sb = (r8 & 0x3fff) << 2;
    sp20 = (lr & 0x3fff) << 2;
    fp = sp20;
    tweak = timer === 3 && timer > 0;
  }
  bag.r2 = sb;
  bag.fp = fp;
  if (!tweak) return;
  const p = s16(m.u16(0x3be));
  if (p === 5) bag.r2 = u16(sb + 3);
  else if (p === -5) bag.r2 = u16(sb - 3);
  const q = s16(m.u16(0x3a8));
  if (q === 5) bag.fp = u16(sp20 + 3);
  else if (q === -5) bag.fp = u16(sp20 - 3);
  else bag.fp = sp20;
}

/**
 * @param {any} bag
 * @returns {any}
 */
function facePlainOffsets(bag) {
  const { m } = bag;
  bag.r2 = (m.u16(0x3be) & 0x3fff) << 2;
  bag.fp = (m.u16(0x3a8) & 0x3fff) << 2;
}

/**
 * @param {any} bag
 * @returns {any}
 */
function faceAdjustOffsets(bag) {
  const { m, busy } = bag;
  const x394 = m.u32(0x394) & 0xffff;
  bag.fp = u16(x394 + bag.fp);
  let r1 = u16(x394 + bag.r2);
  if (m.u16(0x3bc) === 3) {
    const r8 = m.u16(0x3b8);
    r1 = u16(r1 - 2 * r8);
    bag.fp = u16(bag.fp + (m.u16(0x3a2) << 1));
  }
  if (busy === 3) {
    if (m.u16(0x3bc) === 1) r1 = u16(r1 + (m.u16(0x3b8) << 1));
    if (m.s16(0x3a6) === 1) r1 = u16(r1 - 2 * m.u16(0x3b8));
  }
  return r1;
}


/**
 * @param {any} bag
 * @param {any} r1
 * @returns {any}
 */
function drawBattleFaces(bag, r1) {
  const { self, m, env, h, y0, fp } = bag;
  if (m.u16(0x3b0) === 0xffff) return;
  let r8;
  let sp24;
  const efontD = env.efontByteD();
  if (m.s16(C.op) === 0x19) {
    r8 = m.u16(0x3b2); sp24 = m.u16(0x39c);
  } else if (m.u8(C.f31d) !== 0) {
    if (m.u8(C.f31d) === 1) {
      sp24 = (self.textTyping() && efontD !== 1) ? m.u16(0x39e) : m.u16(0x39c);
      r8 = m.u16(0x3b2);
    } else { r8 = m.u16(0x3b2); sp24 = m.u16(0x39c); }
  } else if (self.textTyping() && efontD !== 1) {
    r8 = m.u16(0x3b4); sp24 = m.u16(0x39c);
  } else {
    r8 = m.u16(0x3b2); sp24 = m.u16(0x39c);
  }
  const y = s16(h + y0);
  const sl = s16(m.u16(0x3b0));
  const sp = env.sprite;
  sp.drawRes(slotOff(sl), s8(r8 + 0xc), 0, 0x408 + 0x48 * sl, s16(r1), y, 0x12, -1, -1);
  const odd = rem2(env.cvar0c() | 0) === 1;
  if ((r8 & 1) === 0 || odd) m.w8(0x408 + 0x48 * sl, m.u8(0x408 + 0x48 * sl) + 1);
  const op = s16(m.u16(0x39a));
  sp.drawRes(slotOff(op), s8(sp24), 0, 0x408 + 0x48 * op, s16(fp), y, 0x12, -1, -1);
  if ((sp24 & 1) === 0 || rem2(env.cvar0c() | 0) === 1) m.w8(0x408 + 0x48 * op, m.u8(0x408 + 0x48 * op) + 1);
}

/**
 * @param {any} self
 * @returns {any}
 */
function battleFaceTail(self) {
  const m = self.m;
  const env = self.env;
  let a = m.u16(0x3b8);
  if (s16(a) > 0) m.w16(0x3b8, a - 1);
  a = m.u16(0x3a2);
  if (s16(a) > 0) m.w16(0x3a2, a - 1);
  if (!self.isTalkState()) return;
  let t = m.u8(C.timer);
  if (s8(t) <= 0) return;
  t = (t - 1) & 0xff;
  m.w8(C.timer, t);
  if (t !== 0) return;
  const k = m.u8(C.f31d);
  env.ui.setActivated(k > 1 ? 0 : 1 - k, 0);
  env.ui.setSingle(2, 0);
}

/**
 * @param {any} self
 * @returns {any}
 */
function battleArmNameplate(self) {
  const m = self.m;
  const env = self.env;
  if (m.u8(C.f319) === 0) return;
  if (m.u8(C.f31f) === 1 && m.s8(C.timer) > 0) {
    const k = m.u8(C.f31d);
    if (k <= 1) {
      env.ui.draw(k > 1 ? 0 : 1 - k);
      env.ui.draw(2);
      const v = env.view;
      if (k === 0) env.fillRectAlpha(v.s16(2) + v.s16(6) - 0x43, v.s16(4), 0x43, 0xca, hexColorAlpha(0xb2, 0));
      else env.fillRectAlpha(v.s16(2), v.s16(4), 0x3f, 0xca, hexColorAlpha(0xb2, 0));
    }
  }
  self.drawBattleNameTag();
}


export class Battle4 {
  /**
   * @param {any} env
   * @param {any} opts
   */
  constructor(env, opts = {}) {
    this.env = env;
    this.patchPolicy = opts?.patchPolicy ?? env?.patchPolicy ?? null;
    this.m = new Mem(EM_SIZE);
  }

  get busy() { return this.m.s8(C.busy); }

  // ----------------------------------------------------------- face slots
  /** EventMgr::ReleaseFace 0x80b80. */
  /**
   * @param {any} id
   * @returns {any}
   */
  releaseFace(id) {
    if (id > 0xb) return; // `cmp r1,#0xb; bxgt lr`
    const slot = slotOff(id);
    if (this.m.u32(slot + 0x14) === 0) return;
    this.env.sprite.freeAll(slot);
  }

  /** EventMgr::ChangeFaceData 0x7e5ec: `n` halfwords copied from `srcHalves` (the 6-halfword template, then stale stack). */
  /**
   * @param {any} dst
   * @param {any} srcHalves
   * @param {any} n
   * @returns {any}
   */
  changeFaceData(dst, srcHalves, n) {
    for (let i = 0; i < n; i += 1) this.m.w16(dst + 2 * i, srcHalves[i] ?? 0);
  }

  /** EventMgr::ReleaseAllFaceData 0x80bc8: the template is 6 x 0xffff (rodata) followed by 5 stale stack halfwords. */
  releaseAllFaceData() {
    const tmpl = [0xffff, 0xffff, 0xffff, 0xffff, 0xffff, 0xffff];
    if (this.m.s16(0x39a) !== -1) {
      this.releaseFace(s8(this.m.u16(0x39a)));
      this.changeFaceData(0x39a, tmpl, 11);
    }
    if (this.m.s16(0x3b0) !== -1) {
      this.releaseFace(s8(this.m.u16(0x3b0)));
      this.changeFaceData(0x3b0, tmpl, 11);
    }
    this.env.onReleaseAllFaceData?.(); // the dialogue face machine shares the two slots
  }

  /** EventMgr::LoadFace 0x82e10. */
  /**
   * @param {any} id
   * @returns {any}
   */
  loadFace(id) {
    if (id > 8) return;
    const slot = slotOff(id);
    if (this.m.u32(slot + 0x14) !== 0) return;
    const sp = this.env.sprite;
    /** @type {any} */
    const part = [];
    for (let k = 0; k < 4; k += 1) part.push(s8(sp.costume(1, id, k) & 0xff));
    const spr = sp.charSprIdx(id);
    /**
     * @param {any} k
     * @returns {any}
     */
    const g = (k) => (sp.charGbmIdx(id, k) + part[k]) & 0xffff;
    sp.loadChar(slot, spr, g(0), g(1), g(2), g(3));
    this.m.w8(0x728 + id, 0x64);
  }

  // ------------------------------------------------------------ BattleStart
  /** EventMgr::BattleStart 0x83320 (a = id, b = formation, c = opponent id, d = formation, e = param cell 0). */
  /**
   * @param {any} a
   * @param {any} b
   * @param {any} c
   * @param {any} d
   * @param {any} e
   * @returns {any}
   */
  battleStart(a, b, c, d, e) {
    const m = this.m;
    const env = this.env;
    a = s8(a); b = s8(b); c = s8(c); d = s8(d); e = s8(e);
    m.w8(C.f318, 1);
    this.releaseAllFaceData();
    m.w8(C.timer, 0);
    m.w8(C.f31c, 0xff);
    m.w16(0x3a8, 0);
    m.w16(0x3aa, 0);
    m.w16(0x3be, 0);
    m.w16(0x3c0, 0);
    env.gd.w8(GD_PARAM0, e);
    if (m.s16(0x39a) !== -1) this.releaseBattle();
    this.loadFace(c);
    if (m.s16(0x3b0) === -1) this.loadFace(a);
    const view = env.view;
    m.w32(0x394, (view.s16(0xa) + (view.s16(0xe) >> 1)) | 0);
    m.w16(0x39a, c);
    m.w16(0x3b0, a);
    m.w16(0x39c, rem2(d) === 1 ? d : d + 1);
    m.w16(0x39e, (d & 1) !== 0 ? d - 1 : d);
    m.w8(C.timer, 0xa);
    m.w8(C.f31e, 0xff);
    m.w16(0x3b2, rem2(b) === 1 ? b : b + 1);
    m.w16(0x3b4, (b & 1) !== 0 ? b - 1 : b);
    m.w16(0x3a0, 0);
    m.w8(C.busy, 0);
    m.w16(0x3b6, 1);
    m.w16(0x3a6, 3);
    m.w16(0x3bc, 3);
    m.w16(0x3a2, 2);
    m.w16(0x3b8, 2);
    env.ui.setSingle(3, 1);
    env.ui.setAction(3, 0, 0);
    env.setDefSkip();
    env.ui.setSingle(4, 1);
  }

  /** EventMgr::ReleaseBattle 0x80c88. */
  releaseBattle() {
    const m = this.m;
    m.w8(C.f318, 0);
    this.releaseAllFaceData();
    m.w8(C.busy, 0xff);
    m.w8(C.f31a, 0);
    m.w8(C.f319, 0);
    m.w8(C.f31c, 0xff);
  }

  /** EventMgr::BattleEnd 0x898ac. */
  /**
   * @param {any} result
   * @returns {any}
   */
  battleEnd(result) {
    const m = this.m;
    const env = this.env;
    result = s8(result);
    m.w8(C.result, result);
    m.w16(C.op, 0x3b);
    if (m.u8(C.skip) === 0) {
      m.w16(0x3a6, 4);
      m.w16(0x3bc, 4);
      m.w8(C.f31d, 2);
      m.w8(C.f31f, 0xff);
      m.w8(C.timer, 5);
      m.w8(C.busy, 4);
    }
    env.stopScript();
    this.releaseBattle();
    env.checkAndDoEvent(-1, s8(m.u8(C.result)));
  }

  /** EventMgr::CalcBattleParam 0x89b44: returns 1 when the gauge reached 10 (SetMissionSwitch(12, 1) + BattleEnd(20)). */
  /**
   * @param {any} delta
   * @returns {any}
   */
  calcBattleParam(delta) {
    const gd = this.env.gd;
    const t = delta + gd.s8(GD_PARAM0);
    if (t < 0) { gd.w8(GD_PARAM0, 0); return 0; }
    if (t > 10) {
      gd.w8(GD_PARAM0, 10);
    } else {
      const v = (delta + gd.u8(GD_PARAM0)) & 0xff;
      gd.w8(GD_PARAM0, v);
      if (v !== 10) return 0;
    }
    this.env.setMissionSwitch(12, 1);
    this.battleEnd(0x14);
    return 1;
  }

  /** EventMgr::SetBattleGaugeMot 0x7ec98: UI_SetComponentAction(3, param0 + 1, false). */
  setBattleGaugeMot() {
    this.env.ui.setAction(3, s8((this.env.gd.u8(GD_PARAM0) + 1) & 0xff), 0);
  }

  /** EventMgr::InitBattleTextBox 0x81d2c. */
  initBattleTextBox() {
    const m = this.m;
    const env = this.env;
    env.freeCloseImage(); // FreeCloseImage 0x81c7c (+0x74c)
    m.w32(0x338, 0);
    m.w32(0x334, 0);
    m.w32(0x34c, 0);
    m.w32(0x340, 0);
    m.w32(0x33c, 0);
    m.w8(0x344, 0);
    const str = m.u32(0x370);
    env.setCvar0c(0);
    m.w16(0x32a, 0xffff);
    m.w32(0x360, 0x29);
    m.w32(0x354, 2);
    m.w8(0x398, 0xff);
    m.w8(0x324, 0);
    m.w32(0x330, 0);
    m.w32(0x35c, 0xffffffff);
    m.w8(0x325, 0);
    if (str !== 0) { env.freeString(str); m.w32(0x370, 0); }
    env.ui.setActivated(0, 0);
  }

  /**
   * EventMgr::SetTextBox_BattleTwo 0x89bd4: a0..a2 = r1..r3, a3..a6 = the stack tokens. Returns 1 when CalcBattleParam
   * ended the battle (the text box is then never shown).
   */
  /**
   * @param {any[]} args
   * @returns {any}
   */
  setTextBoxBattleTwo(...args) {
    const m = this.m;
    const env = this.env;
    const view = env.view;
    let [a0, a1, a2, a3, a4, a5, a6] = args;
    a0 = s8(a0); a1 = s8(a1); a2 = s8(a2); a3 = s8(a3); a4 = s8(a4); a5 &= 0xff; a6 = s8(a6);
    m.w8(0x358, 1);
    m.w32(0x394, (view.s16(0xa) + (view.s16(0xe) >> 1)) | 0);
    m.w8(C.f319, 1);
    m.w16(0x39c, rem2(a3) === 1 ? a3 : a3 + 1);
    m.w16(0x39e, (a3 & 1) !== 0 ? a3 - 1 : a3);
    m.w16(0x3b2, rem2(a2) === 1 ? a2 : a2 + 1);
    m.w16(0x3b4, (a2 & 1) !== 0 ? a2 - 1 : a2);
    m.w16(0x3a6, 0xffff);
    const prev31e = m.u8(C.f31e);
    m.w16(0x3bc, 0xffff);
    m.w8(C.f31e, a1);
    m.w8(C.f31d, a4);
    if (a4 === 0) {
      m.w16(0x3aa, 0);
      m.w16(0x3c0, 1);
    } else if (a4 === 1) {
      m.w16(0x3aa, a4);
      m.w16(0x3c0, 0);
    } else {
      m.w16(0x3aa, 0);
      m.w16(0x3c0, 0);
    }
    m.w8(C.f31f, a0);
    if (a0 === 0) {
      m.w8(C.timer, 1);
    } else {
      m.w8(C.timer, 4);
      if (a4 !== 2) {
        env.ui.setSingle(a4 > 1 ? 0 : 1 - a4, 1);
        env.ui.setSingle(2, 1);
      }
      env.shake(4); // Camera::SetEffShake(camera, 4) 0xa81f8 (r1 = 4 on both paths)
    }
    if (this.calcBattleParam(a6) !== 0) return 1;
    this.setBattleGaugeMot();
    if (a1 !== s8(prev31e) || m.s16(0xca) !== 0x3a) {
      // 0x89db8: the speaker plate
      const k = m.s8(C.f31d);
      let comp;
      if (k === 1) { env.ui.setSingle(6, 0); comp = 5; } else { env.ui.setSingle(5, 0); comp = 6; }
      env.ui.setSingle(comp, 1);
      env.ui.setAction(comp, 1, 0);
    }
    // 0x89e2c
    if (m.u8(C.skip) === 0) env.setTextBox(a5, 0xa);
    else m.w16(0x322, 0xa);
    m.w8(C.busy, 3);
    m.w8(C.f31c, 0xa);
    m.w32(0x354, 3);
    return 0;
  }

  // ----------------------------------------------------- the compare card (op 25)
  /** EventMgr::LoadEyePlay 0x80fbc (op 25, operand `id`): the eye-play card of the characters' comparison. */
  /**
   * @param {any} id
   * @returns {any}
   */
  loadEyePlay(id) {
    const m = this.m;
    const env = this.env;
    id = s8(id);
    if (id > 8) return;
    if (m.u8(C.skip) !== 0) return;
    m.w8(0xf7, 1);
    env.sprite.loadRes(0xf8, (id + 0x625) & 0xffff, 0x61b);
    m.w8(0x140, m.s16(C.id) === id ? 1 : 0);
    env.ui.setSingle(5, 0);
    env.ui.setSingle(6, 0);
  }

  /** EventMgr::FreeEyePlay 0x809f0. */
  freeEyePlay() {
    this.env.sprite.freeAll(0xf8);
    this.m.w8(0xf7, 0);
  }

  /** EventMgr::DrawEyePlay 0x819e8 (PostRender, while `[+0xf7] != 0`): one sprite, its frame advances every other draw. */
  /**
   * @param {any} [opts]
   * @returns {any}
   */
  drawEyePlay(opts) {
    const m = this.m;
    const env = this.env;
    if (m.u32(0x10c) === 0) return; // the resource is not loaded (+0xf8 + 0x14)
    const v = env.view;
    const match = m.u8(0x140);
    let x;
    let y;
    if (match !== 0) { // 0x81b0c
      x = u16(v.u16(2) + 0x69);
      const policy = opts?.patchPolicy ?? env?.patchPolicy ?? this?.patchPolicy ?? getActiveRoP4PatchPolicy();
      if (policy?.isEnabled?.('ROP4-B06')) {
        y = u16(v.u16(4) + 0x11 + (v.s16(8) >> 1));
        policy.patchFired({
          id: 'ROP4-B06',
          site: 'battle.drawEyePlay',
          detail: { match, x, y },
        });
      } else {
        y = u16(v.u16(2) + 0x36 + (v.s16(6) >> 1));
      }
    } else {
      y = u16(v.u16(4) + 0x11 + (v.s16(8) >> 1));
      x = u16(v.u16(2) + v.u16(6) - 0x69);
    }
    env.sprite.drawEff(0xf8, m.u32(0x13c), 0, 0, 0x138, s16(x), s16(y), 0x12, -1, -1, match);
    let f = m.u8(0x138);
    if ((env.cvar0c() & 1) === 0) { f = (f + 1) & 0xff; m.w8(0x138, f); }
    if (s8(f) > s8(env.sprite.maxFrame(0xf8, 0, 0))) this.freeEyePlay();
  }

  // ------------------------------------------------------------------ draws
  /** EventMgr::DrawBattleBack 0x802c4 (letterbox bars). */
  drawBattleBack() {
    const m = this.m;
    const env = this.env;
    const v = env.view;
    let h = (((m.u8(C.timer) << 27) >> 24));
    if (h >= 0x28) h = 0x28;
    h = s8(0x28 - h);
    env.fillRectAlpha(v.s16(2), v.s16(4), v.s16(6), h, 0xff000000);
    env.fillRectAlpha(v.s16(2), (v.s16(8) + v.s16(4)) - h, v.s16(6), h, 0xff000000);
    if (env.selectState() === 3) {
      if (m.s8(C.timer) <= 4) m.w8(C.timer, m.u8(C.timer) + 1);
    } else if (m.s8(C.timer) > 0) {
      m.w8(C.timer, m.u8(C.timer) - 1);
    }
  }

  /** EventMgr::DrawBattleGauge 0x7f318. */
  drawBattleGauge() {
    if (this.env.ui.single(3) !== 0) this.env.ui.draw(3);
  }

  /** EventMgr::DrawBattleNameTag 0x7f200. */
  drawBattleNameTag() {
    const ui = this.env.ui;
    if (ui.sceneIndex() !== 2) return;
    if (ui.single(6) !== 0) ui.draw(6);
    if (ui.single(5) !== 0) ui.draw(5);
  }

  /** EventMgr::DrawBattleComponent 0x7f28c. */
  drawBattleComponent() {
    const ui = this.env.ui;
    if (ui.sceneIndex() !== 2) return;
    if (ui.single(0xf) !== 0) ui.draw(0xf);
    if (ui.single(0x10) !== 0) ui.draw(0x10);
  }

  /** `s16(em+0x32a) >= 0` — EventMgr::IsTalkState 0x7e6c4 (`env.talkState()` when the text machine lives elsewhere). */
  isTalkState() { return this.env.talkState ? this.env.talkState() : this.m.s16(0x32a) >= 0; }

  /** s32 +0x34c (revealed bytes) < s32 +0x350 (page length): the speaker's mouth still moves. */
  textTyping() {
    const e = this.env;
    return e.textCur ? e.textCur() < e.textPlen() : this.m.s32(0x34c) < this.m.s32(0x350);
  }

  /** EventMgr::DrawBattleFace 0x811ac. */
  drawBattleFace() {
    const m = this.m;
    const env = this.env;
    const v = env.view;
    const busy = m.s8(C.busy);
    const h = v.u16(8);
    const y0 = v.u16(4);
    const bag = { self: this, m, env, busy, h, y0, r2: 0, fp: 0 };
    if (busy === 4) faceTeardownOffsets(bag);
    else if (m.u8(C.f31f) === 1) facePushOffsets(bag);
    else facePlainOffsets(bag);
    const r1 = faceAdjustOffsets(bag);
    drawBattleFaces(bag, r1);
    battleFaceTail(this);
  }

  /** EventMgr::SetBattleGaugeMot caller + DrawBattle 0x89604 (state machine + the fade). */
  drawBattle() {
    const m = this.m;
    const env = this.env;
    const st = m.s8(C.busy);
    if (st === -1) return;
    if (st === 4 || st === 1) {
      this.drawBattleFace();
    } else if (st === 5) {
      const v = env.view;
      const t = m.s8(C.timer);
      let a = s16(30 * t);
      if (a >= 0xff) a = 0xff;
      a = s16(0xff - a);
      env.fillRectAlpha(v.s16(2), v.s16(4), v.s16(6), v.s16(8), hexColorAlpha(a, 0));
    }
    let t = m.u8(C.timer);
    if (s8(t) <= 0) return;
    t = (t - 1) & 0xff;
    m.w8(C.timer, t);
    if (t !== 0) return;
    switch (m.s8(C.busy)) {
      case 0:
        m.w8(C.timer, 10);
        m.w8(C.busy, 1);
        break;
      case 1:
        m.w8(C.busy, 2);
        this.setBattleGaugeMot();
        break;
      case 4:
        env.ui.setSingle(3, 0);
        m.w8(C.timer, 10);
        m.w8(C.busy, 5);
        break;
      case 5:
        env.setMapDelete(1, 0);
        m.w8(C.busy, 0xff);
        env.stopScript();
        this.releaseBattle();
        env.checkAndDoEvent(-1, m.s8(C.result));
        break;
      default:
        break;
    }
  }

  /** The battle arm of EventMgr::PostRender (0x8a4c4: `[em+0x318] != 0` -> 0x8a690 .. 0x8a6e4, the nameplate tail 0x8a804). */
  battleArm() {
    const m = this.m;
    const env = this.env;
    if (m.u8(C.f318) === 0) return;
    const s = m.s8(C.busy);
    if (s === 4 || m.u8(C.busy) <= 1 || s === 5) {
      this.drawBattle();
    } else {
      this.drawBattleFace();
      env.mark('tbg'); // DrawTextBackGround 0x8450c
      battleArmNameplate(this);
    }
    this.drawBattleGauge();
  }

  /**
   * The EventMgr::PostRender sequence (0x8a464) restricted to the arms that can run while a battle is up: the guard, the
   * battle arm and the tail it shares with the talk arms. Arms outside the lane are reported as `env.mark(tag)` so the
   * compositor keeps the native order (tone / mosaic fills 0x8a52c-0x8a5e4 are not part of the lane).
   */
  postRender() {
    const m = this.m;
    const env = this.env;
    if (m.u8(0xbb) === 0 || m.u8(C.skip) !== 0 || m.u8(0x141) !== 0xff) return;
    if (m.u8(0x1d8) !== 0xff) env.mark('prs');
    if (m.u8(0x751) !== 0) env.mark('par');
    this.battleArm();
    const op = m.u16(C.op);
    if (u16(op - 0x37) <= 2) env.mark('aline');
    else if (this.isTalkState()) env.mark('text');
    if (m.u8(0xba) !== 0) env.mark('qte');
    else if (m.u8(C.f31a) !== 0) this.drawBattleComponent();
    if (env.isSelectPopup()) env.mark('sel');
    if (m.u8(0xf7) !== 0) this.drawEyePlay();
  }

  /** The PreRender half (0x8ab20-0x8ac0c): the letterbox is drawn when `[em+0x31a] != 0`. */
  preRenderBack() {
    if (this.m.u8(C.f31a) !== 0) this.drawBattleBack();
  }

  /** UI_OnSpriteEndFrame 0x8992c, battle arm (0x89a28): the gauge sprite action 0xb of component 3 ended with param 10. */
  /**
   * @param {any} comp
   * @param {any} action
   * @returns {any}
   */
  uiOnSpriteEndFrame(comp, action) {
    if (this.env.ui.sceneIndex() !== 2) return false;
    if (action !== 0xb || comp !== 3) return false;
    if (this.env.gd.u8(GD_PARAM0) !== 0xa) return false;
    this.env.setMissionSwitch(12, 1);
    this.battleEnd(0x14);
    return true;
  }
}
