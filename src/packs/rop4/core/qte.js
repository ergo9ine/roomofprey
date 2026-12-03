/**
 * Pack-4 `QTE` (class at libroomofprey4.arm32 @0xc4954-0xc5940, 0x74 bytes): the quick-time prompt `EventMgr::TickEvent`
 * news for op 38 (`operator new(0x74)` + `QTE::QTE(x, y, w, h)` @0xc5788 with the camera view rectangle, then `QTE::init`
 * @0xc55cc with the six operand bytes), polls once per frame from `EventMgr::Process @0x8acd8` (`QTE::proc` @0xc5560 then
 * `getProcEvtNum` @0xc49d0), feeds touches through `EventMgr::Touch_Proc @0x89124` (`QTE::Touch_Proc` @0xc5154) and keys
 * through `EventMgr::KeyPressed @0x847c8` (`QTE::keyPressed` @0xc5068), and draws from `EventMgr::PostRender @0x8a464`
 * (`QTE::draw` @0xc4a7c).
 *
 * The object is a `tag_Sprite_Resource` (0x48 bytes: SpriteMgr state) followed by the QTE cells; every routine is ported
 * 1:1 from the ARM words on the same flat little-endian layout and replayed against the shipped code under Unicorn by
 * tests/rop4-parity-qte.test.js (tools/rop-audit/rop4-qte-cpu.py): the whole 0x74-byte object, the return values and the
 * leaf calls (sprite draws, UM_Rand arguments, GameData::TimerPause) are compared per frame.
 *
 * Cells (`this + n`):
 *   +0x48 / +0x4a / +0x4c / +0x4e  the camera view rectangle (x, y, w, h) the object was created with
 *   +0x50 / +0x52  screen position (view + size * percent / 100)
 *   +0x54  kind (0..7: 0 / 4 tap, 1 / 5 mash, 2 / 6 hold, 3 / 7 timing; 4..7 shake while the window is open)
 *   +0x55  group = the kind folded to 0..3 (anything else is 3)
 *   +0x56  frames per sprite frame - 1 of the current phase; +0x57 / +0x58 / +0x59 the three phase values (2, operand 4, 0)
 *   +0x5a  the required key, UM_Rand(0, 13) (0..9 numerals, 10..13 = the masks 8 / 2 / 4 / 1 = RIGHT / DOWN / LEFT / UP of SDKCanvas::translateCode @0xe4bb4)
 *   +0x5b  event on win (operand da), +0x5c event on loss (operand db)
 *   +0x5d  phase (0 intro, 1 window, 2 result); +0x5e..+0x62 the five sprite actions drawn (-1 none)
 *   +0x63..+0x65 constants set by initMotion; +0x66..+0x6a the frame cells of the five layers
 *   +0x6b  frame at which the timing key was pressed; +0x6c the sub-frame counter (s16)
 *   +0x6e  result flag (1 = win); +0x6f first-frame skip; +0x70 hold; +0x71 combo; +0x72 touch mode (always 1 after init);
 *   +0x73  the one-shot press latch of the timing kinds.
 *
 * `env` = the platform seam: rand(lo, hi) (UtilMgr::UM_Rand @0xd286c), spLoad / spFree / spMaxFrame / spDrawRes (SpriteMgr),
 * touch + touchIsPressState / touchIsReleaseState / touchInitAll (GameImpl::Touch_*), frameRect() (GameFrame +0x7c / +0x80 /
 * +0x8c / +0x90), gameData (Mem; +0x18b8 = the timer-paused byte) and timerPause(b) (GameData::TimerPause @0x91cd8).
 */
import { Mem, s8, s16 } from './minigames/memory.js';
import { applyRoP4Patch } from './patches/policy.js';

export const QTE_SIZE = 0x74;
/** SpriteMgr::SP_LoadSpriteRes arguments of QTE::init @0xc56ec: definition 2180 (0x884), image container 2174 (0x87e). */
export const QTE_DEF = 0x884;
export const QTE_IMG = 0x87e;
/** The EventMgr::KeyPressed key masks (SDKCanvas::translateCode @0xe4bb4: wipi UP -1 -> 0x1, DOWN -2 -> 0x2, LEFT -3 -> 0x4, RIGHT -4 -> 0x8, OK -5 -> 0x10, '#' -> 0x40000);
 *  the required key 10..13 of QTE::isPressRightKey @0xc49ec is RIGHT / DOWN / LEFT / UP. */
export const QTE_KEY = Object.freeze({ tap: 0x10, ignored: 0x40000, up: 1, down: 2, left: 4, right: 8 });

/** UtilMgr::UM_getKeyValue @0xd28cc: `key <= 1 -> 0`, else floor(log2(key)) as a signed byte. */
export function umGetKeyValue(key) {
  key |= 0;
  if (key <= 1) return 0;
  let n = 0;
  let v = key;
  do { v >>= 1; n += 1; } while (v > 1);
  return s8(n);
}

/** GameImpl::Touch_IsInRegion @0x97e24: x in [rx, rx + rw] and y in [ry, ry + rh] (inclusive; all shorts). */
export function touchIsInRegion(x, y, rx, ry, rw, rh) {
  if (x < rx) return false;
  if (x > rx + rw) return false;
  if (y < ry) return false;
  return y <= ry + rh;
}

export class Qte4 {
  /** QTE::QTE(short x, short y, short w, short h) @0xc5788. */
  constructor(env, x, y, w, h) {
    this.env = env;
    this.m = new Mem(QTE_SIZE);
    this.h = null; // the loaded sprite resource handle (res + 0x44)
    const m = this.m;
    m.w16(0x48, x); m.w16(0x4a, y); m.w16(0x4c, w); m.w16(0x4e, h);
    m.w16(0x6c, 0); m.w8(0x6f, 1);
    // every other cell is zeroed (the strb r2 run @0xc57dc-0xc5858): +0x50 .. +0x6b, +0x6e, +0x70, +0x73, +0x71, +0x72
  }

  /** QTE::init(a, b, kind, x, da, db) @0xc55cc (all `signed char`). */
  init(a, b, kind, x, da, db) {
    const m = this.m;
    const env = this.env;
    const w = m.s16(0x4c);
    const hh = m.s16(0x4e);
    // (w * a) / 100 and (h * b) / 100: the magic-number signed division (smull 0x51eb851f, asr 5, minus the sign)
    m.w16(0x50, m.u16(0x48) + Math.trunc(Math.imul(a | 0, w) / 100));
    m.w16(0x52, m.u16(0x4a) + Math.trunc(Math.imul(b | 0, hh) / 100));
    m.w8(0x54, kind);
    m.w8(0x72, 1);
    let act;
    if (kind === 0 || kind === 4) { m.w8(0x55, 0); act = 0x5c; }
    else if (kind === 1 || kind === 5) { m.w8(0x55, 1); act = 0x5d; }
    else if (kind === 2 || kind === 6) { m.w8(0x55, 2); act = 0x5e; }
    else { m.w8(0x55, 3); act = 0x5f; }
    m.w8(0x62, act);
    m.w8(0x5b, da);
    m.w8(0x5c, db);
    m.w8(0x57, 2);
    m.w8(0x58, x);
    m.w8(0x6a, 0); m.w8(0x59, 0); m.w16(0x6c, 0); m.w8(0x6e, 0); m.w8(0x70, 0); m.w8(0x71, 0); m.w8(0x73, 0);
    m.w8(0x5a, env.rand(0, 0xd));
    this.spLoad(QTE_DEF, QTE_IMG);
    if (s8(m.u8(0x55)) === 3) { m.w8(0x5d, 1); m.w8(0x6b, 0); } else m.w8(0x5d, 0);
    this.initMotion();
  }

  /** SpriteMgr::SP_LoadSpriteRes(this, def, img) @0xcb094: loads once. */
  spLoad(def, img) {
    if (this.h) return;
    this.h = this.env.spLoad(0, def, img);
  }

  /** QTE::~QTE @0xc5720: SP_FreeAll(this). */
  free() {
    this.h = null;
    this.m.fill(0, 0x48, 0);
    if (this.env.spFree) this.env.spFree(0);
  }

  /** SpriteMgr::SP_GetMaxFrame(this, action, 0) @0xc993c (0 while nothing is loaded). */
  maxFrame(action) {
    if (!this.h) return 0;
    return this.env.spMaxFrame(this.h, s8(action), 0);
  }

  // ---------------------------------------------------------------- QTE::changeMotion @0xc4954
  changeMotion(layer, action) {
    const m = this.m;
    if (layer === 1) { m.w8(0x67, 0); m.w8(0x5f, action); return; }
    if (layer === 2) { m.w8(0x68, 0); m.w8(0x60, action); return; }
    if (layer === 0) { m.w8(0x66, 0); m.w8(0x5e, action); }
  }

  /** QTE::setComboMot(bool) @0xc498c. */
  setComboMot(on) {
    const m = this.m;
    m.w8(0x71, on);
    if (on === 0 || (on & 0xff) === 0) return;
    const g = m.s8(0x55);
    if (g === 1) m.w8(0x61, 0x35);
    else if (g === 3) m.w8(0x61, 0x54);
  }

  /** QTE::keyReleased(int) @0xc49bc: a hold prompt lets go. */
  keyReleased() {
    const m = this.m;
    if (m.s8(0x55) === 2) m.w8(0x70, 0);
  }

  /** QTE::getProcEvtNum @0xc49d0: the event the verdict dispatches (win -> da, else db), as a signed byte. */
  getProcEvtNum() {
    const m = this.m;
    return m.u8(0x6e) !== 0 ? m.s8(0x5b) : m.s8(0x5c);
  }

  /** QTE::isPressRightKey(int) @0xc49ec. */
  isPressRightKey(key) {
    const m = this.m;
    if (m.u8(0x72) !== 0 && key === 0x10) return 1;
    const req = m.s8(0x5a);
    if (req > 9) {
      if (key === 8 && req === 0xa) return 1;
      if (key === 2 && req === 0xb) return 1;
      if (key === 4 && req === 0xc) return 1;
      return key === 1 && req === 0xd ? 1 : 0;
    }
    return umGetKeyValue(key) - 7 === req ? 1 : 0;
  }

  // ---------------------------------------------------------------- QTE::initMotion @0xc4d2c
  initMotion() {
    const m = this.m;
    const group = m.s8(0x55);
    const phaseU = m.u8(0x5d);
    const phase = s8(phaseU);
    let skipTo = 'dd8'; // where the tail resumes after the group / kind specific part
    const resultAction = () => {
      // 0xc4eb8: [0x5f] = -1, [0x5e] = win ? 0x55 : 0x56, [0x60] = -1
      m.w8(0x5f, 0xff);
      m.w8(0x5e, m.u8(0x6e) !== 0 ? 0x55 : 0x56);
      m.w8(0x60, 0xff);
    };
    if (group === 3) {
      if (phase === 1) {
        // 0xc4f5c
        const touch = m.u8(0x72);
        m.w8(0x5f, 0x44);
        m.w8(0x5e, 0x45);
        m.w8(0x60, touch === 0 ? (m.u8(0x5a) + 0x46) & 0xff : 0x5a);
      } else if (phase === 2) resultAction();
    } else if (phase === 1) {
      m.w8(0x5e, 0x12);
    } else if (phase === 2) {
      resultAction();
    } else if (phase === 0) {
      const touch = m.u8(0x72);
      m.w8(0x5e, 0);
      m.w8(0x60, touch === 0 ? (m.u8(0x5a) + 2) & 0xff : 0x57);
    }
    // 0xc4d98
    if (phaseU === 2) m.w8(0x62, 0xff);
    const kindU = m.u8(0x54);
    if (kindU <= 6) {
      const bit = 1 << m.s8(0x54);
      if (bit & 0x44) {
        // kinds 2 / 6
        if (phase === 0) m.w8(0x5f, 1);
        else if (phase === 1) {
          // 0xc4f28
          const touch = m.u8(0x72);
          m.w8(0x5f, 0x14);
          m.w8(0x60, touch === 0 ? (m.u8(0x5a) + 0x18) & 0xff : 0x58);
        }
      } else if (bit & 0x22) {
        // kinds 1 / 5 (0xc4edc)
        if (phase === 0) m.w8(0x5f, 1);
        else if (phase === 1) {
          const touch = m.u8(0x72);
          m.w8(0x5f, 0x14);
          m.w8(0x60, touch === 0 ? (m.u8(0x5a) + 0x36) & 0xff : 0x59);
        }
      } else if (bit & 0x11) {
        // kinds 0 / 4 (0xc4e4c)
        if (phase === 0) m.w8(0x5f, 0xff);
        else if (phase === 1) m.w8(0x68, this.maxFrame(m.s8(0x60)));
      }
    }
    void skipTo;
    // 0xc4dd8: the duration of the phase
    const ph = s8(m.u8(0x5d));
    if (ph === 1) m.w8(0x56, m.u8(0x58));
    else if (ph === 2) m.w8(0x56, m.u8(0x59));
    else if (ph === 0) m.w8(0x56, m.u8(0x57));
    // 0xc4df4
    m.w8(0x65, 1); m.w8(0x67, 0); m.w8(0x63, 1); m.w8(0x64, 1); m.w8(0x66, 0);
    if (group !== 0 || m.s8(0x5d) !== 1) m.w8(0x68, 0);
    m.w8(0x69, 0);
  }

  // ---------------------------------------------------------------- QTE::incGauge @0xc4f90
  /** Returns 1 when the gauge filled (the result was set to a win), else 0. */
  incGauge(delta) {
    const m = this.m;
    m.w8(0x67, m.u8(0x67) + delta);
    const max = this.maxFrame(m.s8(0x5f));
    if (m.s8(0x67) < max) return 0;
    const act = m.u8(0x5f);
    if (s8(act) > 0x17) return 0;
    if (m.s8(0x5d) === 1 && s8(act) !== 0x17) {
      this.changeMotion(1, s8(act + 1));
      return 0;
    }
    // 0xc4ff8: phase 1 with action 0x17 (or any other phase): the bytes +0x5d / +0x5f must read 1 / 0x17
    if (m.u8(0x5d) === 1 && m.u8(0x5f) === 0x17) {
      m.w8(0x5d, 2);
      m.w8(0x6e, 1);
      this.initMotion();
      return 1;
    }
    return 0;
  }

  // ---------------------------------------------------------------- QTE::keyPressed @0xc5068
  keyPressed(key) {
    key |= 0;
    if (key === 0x40000) return;
    const m = this.m;
    const kind = m.s8(0x54);
    if (kind < 0 || kind > 7) return;
    switch (kind & 3) {
      case 0: // 0xc50a8: a tap counts inside the window only
        if (m.s8(0x5d) === 1) {
          m.w8(0x6e, this.isPressRightKey(key));
          m.w8(0x5d, 2);
          this.initMotion();
        }
        break;
      case 1: // 0xc50f8: mash
        if (this.isPressRightKey(key) === 0) break;
        this.incGauge(9);
        this.setComboMot(1);
        break;
      case 2: // 0xc5120: hold
        if (this.isPressRightKey(key) !== 0) m.w8(0x70, 1);
        break;
      default: // 0xc50b8: timing, one press only
        if (m.u8(0x73) !== 0) break;
        m.w8(0x73, 1);
        if (this.isPressRightKey(key) !== 0) m.w8(0x6b, m.u8(0x66));
        if (m.u8(0x71) === 0) this.setComboMot(1);
        break;
    }
  }

  // ---------------------------------------------------------------- QTE::Touch_Proc @0xc5154
  touchProc() {
    const env = this.env;
    const t = env.touch;
    const r = env.frameRect();
    const inside = (p) => touchIsInRegion(s16(p.x), s16(p.y), s16(r.x), s16(r.y), s16(r.w), s16(r.h));
    const pressed = env.touchIsPressState() && inside(t.press);
    if (pressed) this.keyPressed(0x10);
    if (env.touchIsReleaseState()) {
      const releaseIn = inside(t.release);
      const nativeWouldDrop = pressed || !releaseIn;
      if (!nativeWouldDrop || applyRoP4Patch(env?.patchPolicy, 'ROP4-B29', 'qte.touchRelease', { sameFrame: pressed, inside: releaseIn })) {
        this.keyReleased(0x10);
      }
    }
    env.touchInitAll();
  }

  // ---------------------------------------------------------------- QTE::incFrm @0xc5238
  /** One animation step: -1 while running, else the result byte ([+0x6e]). */
  incFrm() {
    const m = this.m;
    const sub = m.s16(0x6c);
    const group = m.u8(0x55);
    if (sub === 0) m.w8(0x66, m.u8(0x66) + 1);
    let common = false; // true: go to 0xc52c0
    let again = false;
    if (group === 0 && m.s8(0x5d) === 1) common = true; // 0xc53a4
    else {
      if (sub === 0) m.w8(0x68, m.u8(0x68) + 1);
      const g = s8(group);
      if (g === 2) {
        // 0xc538c
        if (m.u8(0x70) !== 0) {
          if (m.s8(0x5d) === 1) {
            // 0xc54a0: r1 is still the group (2)
            if (this.incGauge(2) !== 0) return -1;
            if (m.s8(0x5d) === 1) {
              const touch = m.u8(0x72);
              const want = touch === 0 ? m.s8(0x5a) + 0x26 : 0x5b;
              if (m.s8(0x60) !== want) this.changeMotion(2, s8(touch === 0 ? (m.u8(0x5a) + 0x26) & 0xff : 0x5b));
            }
          }
        } else if (m.s8(0x5d) === 1) {
          // 0xc5410
          const touch = m.u8(0x72);
          const want = touch === 0 ? m.s8(0x5a) + 0x18 : 0x58;
          if (m.s8(0x60) !== want) this.changeMotion(2, s8(touch === 0 ? (m.u8(0x5a) + 0x18) & 0xff : 0x58));
        }
        common = true;
      } else if (g === 1) {
        // 0xc54f4
        if (m.u8(0x71) !== 0) {
          m.w8(0x69, m.u8(0x69) + 1);
          if (m.s8(0x69) >= this.maxFrame(0x35)) { m.w8(0x71, 0); m.w8(0x69, 0); }
        }
        common = true;
      } else if (g === 3) {
        // 0xc52a4
        if (m.u8(0x71) !== 0) {
          // 0xc53ac: the combo animation
          m.w8(0x69, m.u8(0x69) + 1);
          if (m.s8(0x69) >= this.maxFrame(0x35)) {
            const at = m.u8(0x6b);
            m.w8(0x71, 0);
            m.w8(0x69, 0);
            m.w8(0x5d, 2);
            if (((at - 0xf) >>> 0) <= 9) m.w8(0x6e, 1);
            this.initMotion();
            return -1;
          }
        }
        if (m.s8(0x5d) === 1) again = true; // 0xc546c
        else common = true;
      } else common = true;
    }
    if (again) {
      // 0xc546c: the timing prompt's window animation
      if (m.s8(0x66) >= this.maxFrame(m.s8(0x5e))) {
        m.w8(0x5d, 2);
        this.initMotion();
        return -1;
      }
    }
    void common;
    // 0xc52c0
    const v56 = m.s8(0x56);
    const c = m.u16(0x6c);
    if (((v56 << 16) | 0) > ((c << 16) | 0)) m.w16(0x6c, c + 1);
    else m.w16(0x6c, 0);
    if (m.s8(0x66) < this.maxFrame(m.s8(0x5e))) return -1;
    if (m.s16(0x6c) !== 0) return -1;
    if (m.s8(0x5e) === 0x12) {
      // 0xc5544: the window ran out of frames: the late action
      m.w8(0x66, 0);
      m.w8(0x5e, 0x13);
      return -1;
    }
    const ph = m.u8(0x5d);
    if (ph === 0) {
      m.w8(0x5d, 1);
    } else if (m.u8(0x5d) === 1 && m.u8(0x5e) === 0x13) {
      m.w8(0x5d, ph + 1);
    } else if (ph === 2) {
      return s8(m.u8(0x6e));
    }
    this.initMotion();
    return -1;
  }

  /** QTE::proc @0xc5560: -1 while the prompt runs, else the result byte. */
  proc() {
    const m = this.m;
    const env = this.env;
    if (env.gameData.u8(0x18b8) !== 0) env.timerPause(0);
    if (m.u8(0x6f) !== 0) { m.w8(0x6f, 0); return -1; }
    return this.incFrm();
  }

  // ---------------------------------------------------------------- QTE::draw @0xc4a7c
  draw(g) {
    const m = this.m;
    let ox = 0;
    let oy = 0;
    if (m.s8(0x54) > 3 && m.s8(0x5d) === 1) {
      const kind = m.s8(0x54);
      const act = m.s8(0x5e);
      let lo;
      let hi;
      if (kind === 7 || act === 0x12) { lo = -1; hi = 1; } else if (act === 0x13) { lo = -4; hi = 4; } else { lo = 0; hi = 0; }
      const a = this.env.rand(lo, hi);
      const b = this.env.rand(lo, hi);
      ox = a & 0xffff;
      oy = b & 0xffff;
    }
    const x = s16(ox + m.u16(0x50));
    const y = s16(oy + m.u16(0x52));
    const layer = (actOff, frameOff) => this.drawLayer(g, m.s8(actOff), frameOff, x, y);
    if (m.s8(0x5e) !== -1) layer(0x5e, 0x66);
    if (m.s8(0x5f) !== -1) layer(0x5f, 0x67);
    if (m.s8(0x60) !== -1) layer(0x60, 0x68);
    if (m.u8(0x71) !== 0) {
      layer(0x61, 0x69);
      if (m.s8(0x62) !== -1) layer(0x62, 0x6a);
    } else if (m.s8(0x62) !== -1) layer(0x62, 0x6a);
  }

  /** SpriteMgr::SP_DrawSprite_Res(g, this, action, 0, &frame, x, y, 0x12, -1, -1). */
  drawLayer(g, action, frameOff, x, y) {
    if (!this.h) return;
    const m = this.m;
    const frameRef = { get value() { return m.s8(frameOff); }, set value(v) { m.w8(frameOff, v); } };
    this.env.spDrawRes(g, this.h, action, 0, frameRef, x, y, 0x12, -1, -1);
  }
}
