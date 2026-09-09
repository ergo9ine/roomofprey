/**
 * [rop3-parity-faces] The pack-3 dialogue FACE machine, transliterated from
 * guest3.arm32 and replayed against the Unicorn run of the real routines
 * (tools/rop-audit/rop3-faces-cpu.py -> tests/rop3-parity-faces.test.js).
 *
 * State = the native `_eventManager` bytes:
 *   slot A  +0xbf..+0xc7  [face, motion, curMotion, side, slide, name, brightState, -, -]
 *   slot B  +0xc8..+0xd0  (same layout; the face that spoke before)
 *   +0xbe   which slot owns the name box (0 = A, 1 = B)
 *   +0xd3   2 after any face box;  +0xd8 the face anchor x
 *   +0xdc + 0x44*face   per-face sprite resource (SP_loadSpResS
 *                       "s/SPR_CH_%02d"/"i/MGR_CH_%02d", faces 9/10 keep
 *                       SPR_CH_09/10 but share the MGR_CH_03/04 image banks —
 *                       EventMgr_loadFace @0x43aac); +0x40 = its cell
 *   +0x40c + face       the applied brightness (100 = fresh palette)
 *
 * Setters: EventMgr_setTextBoxWithFace @0x43c04 (op49), setTextBoxCenterFace
 * @0x43b74 (op50; x from EventMgr_setCenterFace @0x415f0), releaseFaceAll
 * @0x43618 (event end: initTemp @0x49cc8 / EventMgr_tick @0x4bdd8),
 * releaseAllFaceData @0x436e0 (op51, battle start/end), setTalkerMotion
 * @0x417ec ('#N'), PauseText @0x41a78.
 * Painter: EventMgr_drawNormalFace @0x48494 (drawText @0x48a60, op49/50 with
 * +0xbd != 0xff), EventMgr_setBright @0x483e8 (DM_RestorePal +
 * DM_ChangeHSB(pal, 0, 0, level) on every face palette).
 */

const s8 = (v) => ((v & 0xff) << 24) >> 24;
const u8 = (v) => v & 0xff;

/** EventMgr_getRealCharImgIdx @0x41590: u8 c > 200 -> c+0x38, > 100 -> c-100,
 *  > 50 -> c-50, then s8 % 12 (C truncation). */
export function rop3RealCharImgIdx(charId) {
  let c = u8(charId);
  if (c > 0xc8) c = u8(c + 0x38);
  else if (c > 0x64) c = u8(c - 0x64);
  else if (c > 0x32) c = u8(c - 0x32);
  return s8(c) % 12;
}

/** EventMgr_setCenterFace @0x415f0 jump table: x = CX + dx[face] (face > 11: CX). */
export const ROP3_CENTER_FACE_DX = Object.freeze([-0x2d, -0x2d, -0x2d, -0x3a, -0x37, -0x41, -0x32, -0x37, -0x2d, -0x3a, -0x37, -0x2d]);

/** EventMgr_loadFace @0x43aac: the IMAGE-container NUMBER for a face slot
 *  (0x43ae4-0x43af8 maps 10->4, 9->3 only). 0x43b20 reloads the ORIGINAL
 *  face id before formatting the sprite name, so the shared image bank does
 *  NOT remap s/SPR_CH_09 / s/SPR_CH_10. */
export function rop3FaceResourceNo(face) {
  return face === 10 ? 4 : (face === 9 ? 3 : face);
}
export function rop3FaceResourceNames(face) {
  const spriteNo = String(face).padStart(2, '0');
  const imageNo = String(rop3FaceResourceNo(face)).padStart(2, '0');
  return { sprite: `s/SPR_CH_${spriteNo}`, images: `i/MGR_CH_${imageNo}` };
}

/** Shipped s/SPR_CH_04 action count: the head `01 00 16` of the sprite record
 *  (public/assets3/sprites.json). SP_loadSprite @0x8b470 stores this byte in
 *  the resource holder; the OOB glyph fetch of S09-08 reads it as the HIGH
 *  byte of the word at _aabHanInfo-1992 = 0xbc77c (holder+0x18). */
export const ROP3_FACE10_SPRITE_ACTION_COUNT = 0x16;

export function createRoP3FaceState() {
  return {
    slots: new Array(18).fill(-1), // +0xbf..+0xd0 (s8)
    be: 0, d3: 0, d8: 0,
    loaded: new Array(12).fill(false),
    cell: new Array(12).fill(0), // res+0x40 (u8)
    bright: new Array(12).fill(0), // +0x40c+face (s8)
    // ORIGINAL-BUG P3-S09-08: SP_freeSprite @0x8b340 frees the holder pointers
    // without clearing the action-count byte, so once SPR_CH_10 has loaded the
    // word at 0xbc77c stays 0x1600 (0 before the first load).
    oobFace10Count: 0,
  };
}

const A = 0;
const B = 9;

export function rop3FaceLoad(st, face) { loadFace(st, face); }
function loadFace(st, face) {
  if (face < 0 || face > 11 || st.loaded[face]) return;
  st.loaded[face] = true;
  st.cell[face] = 0;
  st.bright[face] = 100;
  // ORIGINAL-BUG P3-S09-08: SP_loadSprite @0x8b470 writes the shipped action
  // count into the face-10 holder (0x16), which the out-of-range glyph fetch
  // later reads from placeholder memory; release does not clear it.
  if (face === 10) st.oobFace10Count = ROP3_FACE10_SPRITE_ACTION_COUNT;
}

/** The 16-bit word the native unchecked glyph fetch reads at 0xbc77c for the
 *  shipped a6 69 pair: 0x0000 before face 10 loads, 0x1600 after. */
export function rop3FaceOobWord(st) {
  return ((st?.oobFace10Count ?? 0) & 0xff) << 8;
}
function releaseFace(st, face) {
  if (face < 0 || face > 11) return;
  st.loaded[face] = false;
}
function setNewFace(st, base, face, motion) {
  st.slots[base + 4] = 2;
  st.slots[base + 6] = 0;
  st.slots[base + 0] = s8(face);
  st.slots[base + 1] = s8(motion);
  st.slots[base + 2] = s8(motion);
}
function copySlot(st, dst, src, n) {
  const tmp = st.slots.slice(src, src + n);
  for (let k = 0; k < n; k += 1) st.slots[dst + k] = tmp[k];
}

/** EventMgr_releaseFaceAll @0x43618. */
export function rop3FaceReleaseAll(st) {
  for (let f = 0; f < 12; f += 1) releaseFace(st, f);
  st.slots.fill(-1);
}

/** EventMgr_releaseAllFaceData @0x436e0 (bytes 6..8 come from stack garbage
 *  natively — only bytes 0..6 are ever read for a live slot). */
export function rop3FaceReleaseAllData(st) {
  for (const base of [A, B]) {
    if (st.slots[base] !== -1) {
      releaseFace(st, st.slots[base]);
      for (let k = 0; k < 9; k += 1) st.slots[base + k] = -1;
    }
  }
}

/** EventMgr_setTextBoxWithFace @0x43c04 (op49): face = getRealCharImgIdx(op0),
 *  raw = s8 op0 (the name id), motion = s8 op1; cx = lcd CX. */
export function rop3FaceSetWithFace(st, { face, raw, motion, cx }) {
  const S = st.slots;
  if (S[A + 3] === 2) {
    rop3FaceReleaseAll(st);
    loadFace(st, face);
  }
  if (S[A] === -1) {
    setNewFace(st, A, face, motion);
    st.d3 = 2;
    S[A + 5] = s8(raw);
    S[A + 3] = 0;
    loadFace(st, face);
    st.be = 0;
  } else if (S[B] === -1) {
    if (face === S[A]) {
      st.be = 0;
      S[A + 1] = s8(motion);
      S[A + 5] = s8(raw);
      S[A + 2] = s8(motion);
    } else {
      copySlot(st, B, A, 8);
      setNewFace(st, A, face, motion);
      S[B + 6] = 1;
      S[A + 5] = s8(raw);
      S[A + 3] = 1;
      loadFace(st, face);
    }
  } else if (face === S[A]) {
    S[A + 1] = s8(motion);
    S[A + 2] = s8(motion);
  } else if (face === S[B]) {
    const tmp = S.slice(B, B + 9);
    copySlot(st, B, A, 9);
    for (let k = 0; k < 9; k += 1) S[A + k] = tmp[k];
    st.be = 0;
    S[B + 6] = 1;
    S[A + 1] = s8(motion);
    S[A + 6] = 2;
    S[A + 5] = s8(raw);
    S[A + 2] = s8(motion);
  } else {
    releaseFace(st, S[B]);
    copySlot(st, B, A, 9);
    setNewFace(st, A, face, motion);
    S[A + 3] = S[B + 3] === 0 ? 1 : 0;
    S[A + 5] = s8(raw);
    loadFace(st, face);
    st.be = 0;
  }
  st.d8 = cx;
}

/** EventMgr_setTextBoxCenterFace @0x43b74 (op50). */
export function rop3FaceSetCenter(st, { face, raw, motion, cx }) {
  const S = st.slots;
  if (S[A] !== face) {
    rop3FaceReleaseAll(st);
    setNewFace(st, A, face, motion);
  }
  loadFace(st, face);
  S[A + 1] = s8(motion);
  st.d3 = 2;
  S[A + 5] = s8(raw);
  st.be = 0;
  S[A + 2] = s8(motion);
  S[A + 3] = 2;
  st.d8 = face >= 0 && face <= 11 ? cx + ROP3_CENTER_FACE_DX[face] : cx;
}

/** EventMgr_setTalkerMotion @0x417ec ('#N' walked by the text draw). */
export function rop3FaceTalkerMotion(st, motion) {
  if (st.slots[A + 1] !== s8(motion)) {
    st.slots[A + 1] = s8(motion);
    st.slots[A + 2] = s8(motion);
  }
}

/** EventMgr_PauseText @0x41a78 face side ([em+0x74] == 0 boxes only):
 *  pause -> closed mouth (curMotion = motion+1 when even); resume -> motion. */
export function rop3FacePause(st, on) {
  if (on) {
    if ((st.slots[A + 2] & 1) === 0) st.slots[A + 2] = s8(st.slots[A + 1] + 1);
  } else {
    st.slots[A + 2] = st.slots[A + 1];
  }
}

/** EventMgr_setBright @0x483e8: returns the level applied (null when skipped). */
function setBright(st, face, level) {
  if (face < 0 || face > 11 || !st.loaded[face]) return null;
  if (st.bright[face] === s8(level)) return null;
  st.bright[face] = s8(level);
  return st.bright[face];
}

/**
 * EventMgr_drawNormalFace @0x48494 for one frame. `env`:
 *   frame      MainFrame counter (odd frames advance the idle cells)
 *   cy         getFaceY @0x41838 = lcd CY
 *   speaker    u8 [em+0xbd] (the op0 byte)
 *   typing     [em+0x98] < [em+0x9c] (page still typing)
 *   paused     _iPauseState == 1
 *   speed      [em+0x8a]; speedCount s8 [em+0x8b]; talkSpeed2 = TALK_SPEED[2]
 *   maxFrame(face, action) -> SP_getMaxFrame (dir 0) for the face sprite
 * Returns the frame's calls in native order: {kind:'bright', face, level}
 * and {kind:'sprite', face, action, cell, x, y, flags: 0x12, ret}.
 */
export function rop3FaceDraw(st, env) {
  const S = st.slots;
  const out = [];
  const odd = (env.frame % 2) === 1;
  const y0 = env.cy;
  const spDraw = (face, action, x, y) => {
    const cell = s8(st.cell[face]);
    let ret = 0;
    if (st.loaded[face]) {
      const mf = env.maxFrame(face, u8(action));
      ret = (mf < 0 || cell < 0 || cell > mf) ? 0 : cell;
    }
    out.push({ kind: 'sprite', face, action: s8(action), cell, x, y, flags: 0x12, ret });
    return ret;
  };
  const bright = (face, level) => {
    const applied = setBright(st, face, level);
    out.push({ kind: 'bright', face, level: s8(level), applied: applied !== null });
  };
  // slot B (the listener): drawn first, closed mouth, receding
  if (u8(S[B]) <= 11) {
    const face = S[B];
    let action = u8(S[B + 1]);
    if ((s8(action) % 2) !== 1) action = u8(action + 1);
    if (S[B + 6] === 1 || S[B + 6] === -1) bright(face, s8(u8(S[B + 4]) * -30));
    const right = S[B + 3] === 1;
    if (right) action = u8(action + 10);
    const slide = S[B + 4];
    const x = st.d8 + (right ? -7 : 7) + slide * (right ? -2 : 2);
    const y = y0 - 2 * slide + (S[A + 4] !== 0 ? -1 : 0);
    st.cell[face] = u8(spDraw(face, s8(action), x, y));
    if (odd) {
      st.cell[face] = u8(st.cell[face] + 1);
      if (S[B + 4] <= 1) S[B + 4] = s8(S[B + 4] + 1);
    }
  }
  if (u8(S[A]) > 11) return out;
  const face = S[A];
  const isSpeaker = face === rop3RealCharImgIdx(env.speaker);
  if (isSpeaker && env.typing && !env.paused) S[A + 2] = S[A + 1];
  else if ((u8(S[A + 2]) & 1) === 0) S[A + 2] = s8(S[A + 1] + 1);
  if (S[A + 6] === 0 && u8(S[A + 4]) !== 0) bright(face, s8(S[A + 4] * -30));
  else { S[A + 6] = -1; bright(face, 0); }
  const right = S[A + 3] === 1;
  const action = right ? s8(u8(S[A + 2]) + 10) : S[A + 2];
  const slide = S[A + 4];
  const x = st.d8 + (right ? -7 : 7) + slide * (right ? -2 : 2);
  const y = y0 - 2 * slide + (u8(S[A + 4]) !== 0 ? -1 : 0);
  const ret = u8(spDraw(face, action, x, y));
  st.cell[face] = ret;
  if (S[A + 6] !== 0 && env.speed === 2 && s8(env.speedCount) !== env.talkSpeed2) return out;
  if (u8(S[A + 2]) & 1) {
    if (!odd) return out;
    st.cell[face] = u8(st.cell[face] + 1);
  } else {
    st.cell[face] = u8(ret + 1);
  }
  if (S[A + 4] > 0) S[A + 4] = s8(S[A + 4] - 1);
  return out;
}

/** The face brightness the palette currently carries (100 = untouched). */
export function rop3FaceBrightness(st, face) {
  const b = st.bright[face];
  return b === 100 ? 0 : b;
}

/** drawTextFrame @0x47670-0x476a8 / @0x478bc-0x47990: which name box the
 *  frame draws (mode <= 1 sheet arm only). op49/50: [em+0xbe] 0 -> slot A
 *  (name +0xc4, side +0xc2 == 1), 1 -> slot B (+0xcd, +0xcb == 1), else none;
 *  op52/56: [em+0xbd] != 0xff -> (bd, +0xd2 == 1). */
export function rop3FaceNameBoxArgs(st, { op, speaker, pdirSide }) {
  if (op === 49 || op === 50) {
    if (st.be === 0) return { id: u8(st.slots[A + 5]), side: st.slots[A + 3] === 1 ? 1 : 0 };
    if (st.be === 1) return { id: u8(st.slots[B + 5]), side: st.slots[B + 3] === 1 ? 1 : 0 };
    return null;
  }
  if ((op === 52 || op === 56) && u8(speaker) !== 0xff) return { id: u8(speaker), side: pdirSide === 1 ? 1 : 0 };
  return null;
}

/**
 * EventMgr_drawNameBox @0x46f88 (sl == 0 arm, x arg 0 as drawTextFrame
 * passes it): GUI child 0x10 through DM_DrawEffect anchor 9 at
 * y = boxY + 3 - H — side 1: mode 8 (mirrored) at x = 0; side 0: mode 0x10
 * at x = lcdW - W. The name: Text_getText / ItemData_getCharName per id
 * (@0x47200-0x473fc), outline 0x36342c, colour 0xb59b5b for the current
 * player (s8 _iCurPlayerIdx) else white, at y+5: side 1 left-anchored at 8,
 * side 0 right-anchored at lcdW - 8.
 */
export function rop3NameBoxPlan({ id, side, boxY, lcdW, artW, artH, heroChar }) {
  const y = boxY + 3 - artH;
  const art = side ? { child: 0x10, x: 0, y, mirror: true, mode: 8 } : { child: 0x10, x: lcdW - artW, y, mirror: false, mode: 0x10 };
  // drawer: ItemData_DrawOutlineTextAnchor @0x6a2bc (flag 1 = the [len][bytes]
  // char-name record, flag 0 = a whole Text_getText string) or
  // HF_DrawTextOutline @0x662dc; both outline every glyph (rop3DrawOutlineGlyphs).
  let source;
  if (id === 0xca) source = { kind: 'char', id: 8, drawer: 'item', flag: 1 };
  else if (id === 0xcb || id === 0xd1) source = { kind: 'text', bank: 3, index: 3, drawer: 'hf', flag: -1 };
  else if (id === 0x3d) source = { kind: 'text', bank: 3, index: 0xc, drawer: 'hf', flag: -1 };
  else if (id >= 0x33 && id <= 0x3a) source = { kind: 'text', bank: 3, index: id - 0x2f, drawer: 'hf', flag: -1 };
  else if (id <= 0x63) source = { kind: 'char', id, drawer: 'item', flag: 1 };
  else source = { kind: 'text', bank: 3, index: 0, drawer: 'item', flag: 0 };
  return {
    art,
    text: {
      source, x: side ? 8 : lcdW - 8, y: y + 5, anchor: side ? 0 : 2,
      color: id === s8(heroChar) ? 0xb59b5b : 0xffffff, outline: 0x36342c,
    },
  };
}

/**
 * [rop3-parity-faces] The MainFrame counter the face idle cells read
 * (tools/rop-audit/rop3-faceloop-cpu.py — the real event loop under Unicorn):
 *   - every frame MainFrame_Process @0x6e4d8 steps it (old > 1000 -> 0) BEFORE
 *     the element's tick and Render;
 *   - EventMgr_initTextBox @0x48bdc zeroes it: the OK that closes a box
 *     (keyPressedInTextBox @0x48c84, between frames), a dwell close inside
 *     tickMovie @0x49f6c and the event end (initTemp @0x49c8c);
 *   - a new box is set by the interpreter AFTER that frame's tickMovie
 *     (EventMgr_tickEvent @0x4bf08 -> EventMgr_tick), so its first Render is
 *     untyped (cursor 0) while +0x9c still holds the PREVIOUS box's page
 *     length (initTextBox never clears it) — the face's "typing" test reads it.
 */
export function createRoP3EvtClock() { return { n: 0, stalePageLen: 0, seq: null }; }
export function rop3EvtClockStep(c) { c.n = c.n > 1000 ? 0 : c.n + 1; return c.n; }
export function rop3EvtClockInitTextBox(c, pageLen = null) {
  c.n = 0;
  if (Number.isInteger(pageLen)) c.stalePageLen = pageLen;
}
