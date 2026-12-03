/** RoP4 dialogue FACE machine (EventMgr): the speaker portraits of the TALK page, transliterated from
 *  libroomofprey4.arm32 and replayed against the shipped code under unicorn
 *  (tools/rop-audit/rop4-dialogue-cpu.py -> tests/fixtures/rop4-parity-dialogue/dialogue-vectors.json,
 *  tests/rop4-parity-dialogue.test.js).
 *
 *  Cells (EventMgr offsets): +0x394 centre x (s32), +0x398 talker (u8; 0xff = nobody), +0x399 name-box owner (u8: 0 = slot A,
 *  1 = slot B), +0x32e last talker (u8). Two face SLOTS of 11 halfwords each, A at +0x39a and B at +0x3b0 (the template copy
 *  ChangeFaceData @0x7e5ec moves them): [0] character (s16, -1 = none), [1] motion, [2] drawn motion, [3] side (1 = right,
 *  2 = centred), [4] slide-in counter, [5] raw speaker id, [6] state (0 entering, 1/-1/2 settled, 4 leaving), [7..8] spare,
 *  [9] last x, [10] last y. Per character `k` (0..8) a sprite resource at +0x3c8 + 0x48 * k: +0x14 loaded, +0x40 frame byte;
 *  the applied brightness lives at +0x728 + k (100 = untouched palette).
 *
 *  Routines: SetPrintPDir @0x7e620, SetTextBoxWithFace @0x8301c, SetTextBoxCenterFace @0x82f70, SetCenterFace @0x7e590,
 *  SetNewFace @0x7e5c4, LoadFace @0x82e10, SetBright @0x84aac, ReleaseFace @0x80b80, ReleaseFaceAll @0x80a9c,
 *  ReleaseAllFaceData @0x80bc8, SetChrFaceOut @0x80b3c, GetRealCharImgIdx @0x7e554, DrawNormalFace @0x84b74.
 */
import { spDrawEff } from '../render/uisprite.js';
import { rop4CharSpriteDef, rop4CharGbmIdx } from '../resources/character-sprites.js';
import { applyRoP4Patch } from '../core/patches/policy.js';
import { TALK_SPEED } from '../core/textbox.js';

const s8 = (v) => ((v & 0xff) << 24) >> 24;
const s16 = (v) => ((v & 0xffff) << 16) >> 16;
const u16 = (v) => v & 0xffff;
const u8 = (v) => v & 0xff;

export const SLOT = Object.freeze({ id: 0, mot: 1, mot2: 2, side: 3, fade: 4, flag: 5, state: 6, x: 9, y: 10 });

/** EventMgr::GetRealCharImgIdx @0x7e554: raw ids above 99 are the mirrored variants; the result is `id % 9` (signed byte). */
export function realCharImgIdx(raw) {
  let c = u8(raw);
  if (c > 0x63) c = u8(c - 100);
  return s8(c) % 9;
}

/** C `%` 2 of the signed halfword (`lsr #31 ... and #1 ... rsb` @0x84bd8-0x84be4). */
const signedMod2 = (v) => { const x = s16(v); return x < 0 ? -((-x) % 2) : x % 2; };

export function createFaceMachine(em) {
  const A = Array.from({ length: 11 }, () => -1); // +0x39a
  const B = Array.from({ length: 11 }, () => -1); // +0x3b0
  const m = {
    A, B, cx: 0, owner: 0,
    res: Array.from({ length: 12 }, () => ({ loaded: false, frame: 0, images: null, def: null })),
    bright: new Array(12).fill(0),

    /** ChangeFaceData(dst, src, n) @0x7e5ec. */
    copy(dst, src, n) { for (let i = 0; i < n; i += 1) dst[i] = src[i]; },

    /** SetNewFace(slot, c, expr) @0x7e5c4. */
    setNewFace(slot, c, expr) {
      slot[SLOT.id] = s16(c); slot[SLOT.mot] = s16(expr); slot[SLOT.mot2] = s16(expr); slot[SLOT.fade] = 2; slot[SLOT.state] = 0;
    },

    /** LoadFace(c) @0x82e10: the character's sprite resource (definition + the four image containers by costume). */
    loadFace(c) {
      if (c > 8 || c < 0) return;
      const r = m.res[c];
      if (r.loaded) return;
      const costume = [0, 1, 2, 3].map((k) => em.env.costume?.(k, c) ?? 0);
      r.def = rop4CharSpriteDef(c, (em.env.charSet?.() ?? 1) === 1);
      r.images = [0, 1, 2, 3].map((k) => rop4CharGbmIdx(c, k) + costume[k]);
      r.loaded = true;
      r.frame = 0; // SP_LoadSpriteData @0xcafe4 starts the sprite at frame 0
      m.bright[c] = 100; // `strb 0x64,[this + c + 0x728]` @0x82f5c
      em.env.loadChar?.(c, r); // a fresh resource carries the original palettes
    },

    /** ReleaseFace(c) @0x80b80 (SP_FreeAll: the resource is unloaded, its frame byte stays). */
    releaseFace(c) {
      if (c > 0xb || c < 0) return;
      const r = m.res[c];
      if (!r.loaded) return;
      r.loaded = false; r.images = null;
    },

    /** ReleaseFaceAll @0x80a9c: every resource freed, both slots cleared (every halfword -1). */
    releaseFaceAll() {
      for (let k = 0; k < 12; k += 1) { const r = m.res[k]; r.loaded = false; r.images = null; }
      for (let i = 0; i < 11; i += 1) { A[i] = -1; B[i] = -1; }
    },

    /** ReleaseAllFaceData @0x80bc8: a present face is freed and its slot takes the template (the guest copies 11 halfwords from
     *  a stack template of which only 12 bytes are initialised: the tail is stack residue, which the port keeps). */
    releaseAllFaceData() {
      const tmpl = [-1, -1, -1, -1, -1, -1];
      if (A[SLOT.id] !== -1) { m.releaseFace(s8(A[SLOT.id])); m.copy(A, tmpl, 6); }
      if (B[SLOT.id] !== -1) { m.releaseFace(s8(B[SLOT.id])); m.copy(B, tmpl, 6); }
    },

    /** SetChrFaceOut @0x80b3c (op 62): both faces start leaving (state 4, slide counter 0); with the skip flag all faces go. */
    setChrFaceOut() {
      if (em.skipping) { m.releaseFaceAll(); return; }
      A[SLOT.state] = 4; A[SLOT.fade] = 0;
      B[SLOT.state] = 4; B[SLOT.fade] = 0;
    },

    /** SetPrintPDir(dir) @0x7e620 (op 73 with a speaker): the speaker's character takes slot A, the side flips on a new one. */
    setPrintPDir(dir) {
      let c;
      if (dir > 0x64 || (dir === 0x64 && applyRoP4Patch(em.patchPolicy, 'ROP4-B18', 'facemachine.setPrintPDir100', { dir }))) {
        c = u8(dir - 0x64);
      } else if (dir === -1) return;
      else c = u8(dir);
      const cur = A[SLOT.id];
      if (cur === -1) { // @0x7e690: the empty A slot is copied to B, A takes the speaker
        m.copy(B, A, 10);
        A[SLOT.id] = s8(c);
        A[SLOT.side] = 0;
        return;
      }
      if (cur === s8(c)) return;
      A[SLOT.side] = (u8(A[SLOT.side]) === 1) ? 0 : 1;
      A[SLOT.id] = s8(c);
    },

    /** SetBright(c, level) @0x84aac: the palette of the character's images (hue 0, saturation 0). */
    setBright(c, level) {
      if (c < 0 || c > 11) return;
      const r = m.res[c];
      if (!r.loaded) return;
      if (s8(m.bright[c]) === s8(level)) return;
      em.env.setBright?.(c, s8(level), r);
      m.bright[c] = s8(level);
    },

    /** SetTextBoxWithFace(textId, char, raw, expr) @0x8301c (op 66). */
    setTextBoxWithFace(textId, ch, raw, expr) {
      if (s16(A[SLOT.side]) === 2) { // @0x83288
        m.releaseFaceAll();
        m.loadFace(ch);
      }
      if (A[SLOT.id] === -1) { // @0x832ac: nobody yet
        m.setNewFace(A, ch, expr);
        A[SLOT.flag] = s16(raw); A[SLOT.side] = 0; m.owner = 0;
        m.loadFace(ch);
      } else if (B[SLOT.id] === -1) { // @0x83144
        if (A[SLOT.id] === ch) { // @0x83268
          A[SLOT.mot2] = s16(expr); A[SLOT.mot] = s16(expr);
          A[SLOT.flag] = s16(raw); m.owner = 0;
          m.loadFace(ch);
        } else {
          m.copy(B, A, 10);
          m.setNewFace(A, ch, expr);
          A[SLOT.flag] = s16(raw);
          A[SLOT.side] = (s16(B[SLOT.side]) - 1) !== 0 ? 1 : 0;
          B[SLOT.state] = 1;
          m.loadFace(ch); // `b @0x83110` skips the owner store
        }
      } else if (A[SLOT.id] === ch) { // @0x832ec
        A[SLOT.mot2] = s16(expr); A[SLOT.mot] = s16(expr);
        m.loadFace(ch);
      } else if (B[SLOT.id] === ch) { // @0x831bc: the faces swap
        const tmp = Array.from({ length: 11 }, () => 0);
        m.copy(tmp, B, 11); m.copy(B, A, 11); m.copy(A, tmp, 11);
        A[SLOT.mot2] = s16(expr); A[SLOT.mot] = s16(expr);
        B[SLOT.state] = 1; A[SLOT.state] = 2;
        A[SLOT.flag] = s16(raw); m.owner = 0;
        m.loadFace(ch);
      } else { // @0x8308c: a third speaker: B's face goes, A moves to B, the new one takes A
        m.releaseFace(s8(B[SLOT.id]));
        m.copy(B, A, 11);
        m.setNewFace(A, ch, expr);
        A[SLOT.side] = B[SLOT.side] === 0 ? 1 : 0;
        A[SLOT.flag] = s16(raw);
        m.loadFace(ch);
        m.owner = 0;
      }
      const v = em.view;
      m.cx = v.viewX + (v.viewW >> 1); // `str r3,[+0x394]` @0x83134
      em.setTextBox(textId, 0);
    },

    /** SetTextBoxCenterFace(textId, char, raw, expr) @0x82f70 (op 67): one face in the middle. */
    setTextBoxCenterFace(textId, ch, raw, expr) {
      if (A[SLOT.id] !== ch) {
        m.releaseFaceAll();
        m.setNewFace(A, ch, expr);
      }
      m.loadFace(ch);
      A[SLOT.mot2] = s16(expr); A[SLOT.mot] = s16(expr);
      A[SLOT.flag] = s16(raw);
      A[SLOT.side] = 2;
      m.owner = 0;
      const v = em.view;
      m.cx = v.viewX - 0x4b + (v.viewW >> 1); // SetCenterFace @0x7e590
      em.setTextBox(textId, 0);
    },

    /** EventMgr::DrawNormalFace @0x84b74 (PreRender, ops 0x42 / 0x43 with a speaker, op 0x3e while the faces leave). */
    drawNormalFace(g) {
      const view = em.view;
      const op = u16(em.op);
      const faceY = u16(view.s8); // GetFaceY @0x7e6fc
      const draw = (c, action, x, y) => {
        const r = m.res[c];
        if (!r.loaded) return; // (the guest would fault on an unloaded resource)
        const def = em.env.def(r.def);
        const frame = { value: r.frame };
        const gbm = (child, sub) => em.env.container(`df${r.images[child]}_0`, sub);
        spDrawEff(g, def, gbm, s8(action), 0, frame, x, y, -1, -1, false);
        r.frame = frame.value & 0xff;
      };
      const bumpFrame = (c) => { m.res[c].frame = (m.res[c].frame + 1) & 0xff; };
      const fillBottom = () => { // @0x84f30: the strip under the playfield
        const y = s16(view.viewY) + s16(view.viewH);
        const lcd = em.lcd;
        g.fillRectArgb(0, y, lcd.w, lcd.h - y, 0xff000000);
      };
      if (op === 0x3e && s16(A[SLOT.side]) > 3) return; // @0x84f70
      let sx; let sy;
      // ---- slot B @0x84ba8
      const bid = u16(B[SLOT.id]);
      if (bid <= 8) {
        const c = bid;
        const mot = u16(B[SLOT.mot]);
        let action = (mot + (signedMod2(mot) !== 1 ? 1 : 0)) & 0xff;
        const st = s16(B[SLOT.state]);
        if (st === 1 || st === -1 || st === 4) m.setBright(c, s8(-30 * u8(B[SLOT.fade])));
        const side = u16(B[SLOT.side]);
        const fade = u16(B[SLOT.fade]);
        if (op === 0x3e) { // @0x84fe0
          sx = s16((side !== 0 ? -3 : 3) * fade + u16(B[SLOT.x]));
          sy = s16(fade * 3 + u16(B[SLOT.y]));
        } else {
          sx = s16((side !== 0 ? -2 : 2) * fade + (m.cx | 0));
          sy = s16(faceY + fade * 2);
        }
        if (side === 1) action = (action + 12) & 0xff;
        draw(c, action, sx, sy);
        bumpFrame(c);
        if (op === 0x3e) { if (s16(B[SLOT.fade]) <= 3) B[SLOT.fade] = s16(B[SLOT.fade] + 1); } else if (s16(B[SLOT.fade]) <= 1) B[SLOT.fade] = s16(B[SLOT.fade] + 1);
        B[SLOT.x] = sx; B[SLOT.y] = sy;
      }
      // ---- slot A @0x84d24
      const aid = u16(A[SLOT.id]);
      if (aid > 8) { fillBottom(); return; }
      const c = aid;
      const rc = realCharImgIdx(em.talker);
      if (c === rc && !(em.tb.cur >= em.tb.plen) && !(s8(em.tb.pauseState) === 1)) {
        A[SLOT.mot2] = A[SLOT.mot]; // @0x84fa8
      } else if ((u16(A[SLOT.mot2]) & 1) === 0) {
        A[SLOT.mot2] = s16(u16(A[SLOT.mot]) + 1); // @0x84d78
      }
      const stA = u16(A[SLOT.state]);
      if (stA === 4) m.setBright(s8(A[SLOT.id]), s8(-30 * u8(A[SLOT.fade])));
      else if (stA !== 0 || u16(A[SLOT.fade]) === 0) { A[SLOT.state] = -1; m.setBright(s8(A[SLOT.id]), 0); } else m.setBright(s8(A[SLOT.id]), s8(-30 * u16(A[SLOT.fade])));
      const sideA = u16(A[SLOT.side]);
      const fadeA = u16(A[SLOT.fade]);
      let ry;
      if (op === 0x3e) { // @0x850a8
        sx = s16((sideA !== 0 ? -3 : 3) * fadeA + u16(A[SLOT.x]));
        ry = u16(fadeA * 3 + u16(A[SLOT.y]));
      } else {
        sx = s16((sideA !== 0 ? -2 : 2) * fadeA + (m.cx | 0));
        ry = u16(faceY + fadeA * 2);
      }
      let actionA = u8(A[SLOT.mot2]);
      if (sideA === 1) actionA = (actionA + 12) & 0xff;
      draw(c, actionA, sx, s16(ry));
      const hold = s16(A[SLOT.state]) !== 0 && u8(em.tb.speed) === 2 && u8(em.tb.sctr) !== TALK_SPEED[2]; // @0x84ea0 / @0x85188
      if (!hold) {
        bumpFrame(c);
        if (op === 0x3e) { if (s16(A[SLOT.fade]) <= 3) A[SLOT.fade] = s16(A[SLOT.fade] + 1); } else if (s16(A[SLOT.fade]) > 0) A[SLOT.fade] = s16(A[SLOT.fade] - 1);
      }
      A[SLOT.x] = sx; A[SLOT.y] = s16(ry);
      fillBottom();
    },
  };
  return m;
}
