// @ts-check
/*
 * [rop3-parity-faces] The pack-3 dialogue FACE STATE machine, transliterated
 * from guest3.arm32 and replayed against the Unicorn run of the real routines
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
 */

/**
 * @param {any} v
 */
const s8 = (v) => ((v & 0xff) << 24) >> 24;

/* EventMgr_setCenterFace @0x415f0 jump table: x = CX + dx[face] (face > 11: CX). */
export const ROP3_CENTER_FACE_DX = Object.freeze([-0x2d, -0x2d, -0x2d, -0x3a, -0x37, -0x41, -0x32, -0x37, -0x2d, -0x3a, -0x37, -0x2d]);

/* Shipped s/SPR_CH_04 action count: the head `01 00 16` of the sprite record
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

/**
 * @param {any} st
 * @param {any} face
 */
export function rop3FaceLoad(st, face) { loadFace(st, face); }
/**
 * @param {any} st
 * @param {any} face
 */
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

/**
 * @param {any} st
 * @param {any} face
 */
function releaseFace(st, face) {
  if (face < 0 || face > 11) return;
  st.loaded[face] = false;
}
/**
 * @param {any} st
 * @param {any} base
 * @param {any} face
 * @param {any} motion
 */
function setNewFace(st, base, face, motion) {
  st.slots[base + 4] = 2;
  st.slots[base + 6] = 0;
  st.slots[base + 0] = s8(face);
  st.slots[base + 1] = s8(motion);
  st.slots[base + 2] = s8(motion);
}
/**
 * @param {any} st
 * @param {any} dst
 * @param {any} src
 * @param {any} n
 */
function copySlot(st, dst, src, n) {
  const tmp = st.slots.slice(src, src + n);
  for (let k = 0; k < n; k += 1) st.slots[dst + k] = tmp[k];
}

/* EventMgr_releaseFaceAll @0x43618. */
/**
 * @param {any} st
 */
export function rop3FaceReleaseAll(st) {
  for (let f = 0; f < 12; f += 1) releaseFace(st, f);
  st.slots.fill(-1);
}

/* EventMgr_releaseAllFaceData @0x436e0 (bytes 6..8 come from stack garbage
 *  natively — only bytes 0..6 are ever read for a live slot). */
/**
 * @param {any} st
 */
export function rop3FaceReleaseAllData(st) {
  for (const base of [A, B]) {
    if (st.slots[base] !== -1) {
      releaseFace(st, st.slots[base]);
      for (let k = 0; k < 9; k += 1) st.slots[base + k] = -1;
    }
  }
}

/* EventMgr_setTextBoxWithFace @0x43c04 (op49): face = getRealCharImgIdx(op0),
 *  raw = s8 op0 (the name id), motion = s8 op1; cx = lcd CX. */
/**
 * @param {any} st
 * @param {any} arg1
 */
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

/* EventMgr_setTextBoxCenterFace @0x43b74 (op50). */
/**
 * @param {any} st
 * @param {any} arg1
 */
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
