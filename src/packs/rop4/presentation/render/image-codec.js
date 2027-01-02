// @ts-check
/* RoP4 container + GBM child image codec (P2a).
 *
 *  Guest authority: `libroomofprey4.arm32` disassembly under
 *  `.analysis/rop4/spec-scene/` (full spec: `image-codec.md`).
 *
 *  Framing (loader chain):
 *  - Container records: `GrpMgr::CreateGbmMergerImgPtr 0x9e96c` reads the
 *    child count (`GetMergedGbmImgCount 0x9e960` = u16/u32 at stream pos 0)
 *    and per child `GrpMgr::GetMergedGbmData 0x9e8bc` walks
 *    `pos=4; repeat i+1 times { v=u32@pos; pos += v+4 }`, i.e. interleaved
 *    `[u32 childCount][u32 len, bytes]xN` with exact EOF. Each child goes
 *    through `GrpMgr::LoadMergerImg 0x9e8b0` -> `LoadSDKImage`.
 *  - Raw single-image records: `SDKInputStream::loadImageObject 0x73fa0` ->
 *    `SDKUtils::createImage 0x76e30` -> `SDKImage::SDKImage 0x6f4d8`.
 *
 *  Child dispatch (`SDKImage::LoadSDKImage 0x6f34c`, same in ctor `0x6f4d8`):
 *  - `b0=='B' && b1=='M'` -> `bmp2native 0x70798`; `b1..b3=='PNG'` ->
 *    `_knlPngDecode 0x71e80/0x72824`; else `SDKImpl::gbm2native 0x719a8`.
 *    The corpus holds ZERO bmp/png children (all 2,881 are GBM), but the
 *    dispatch is carried here so a future child cannot silently mis-decode.
 *
 *  GBM payload (`gbm2native 0x719a8`; readers `readUint8 0x705e8`,
 *  `readInt16 0x70768` = LE s16, `readBuffer 0x7073c` = raw copy):
 *  - type B (byte0 >= 0x80, the only kind in the corpus): bit6 -> flag,
 *    `b0 & 0x3F` = bpp, then sentinel b1 (0xff everywhere in corpus), s16 w,
 *    s16 h, u16 paletteCount, paletteCount x u16le RGB565, then
 *    h rows x ceil(w*bpp/8) pixel bytes.
 *  - type A (byte0 < 0x80, code path exists 0x719dc, 0 occurrences in the
 *    corpus): bit4 -> flag, `b0 & 0x0F` = bpp, b1 = paletteCount (u8),
 *    s16 w, s16 h, then palette + rows. Decoded, never observed.
 *  - bpp is 4, 8 or 16. 4bpp = HIGH nibble is the LEFT pixel (the
 *    double-load mirror path byte-swaps nibbles, confirming native order).
 *    8bpp = one byte per index. 16bpp = direct RGB565 pixels (none observed).
 *
 *  Transparency (the 0xF81F magenta key, carried over from RoP1/RoP2):
 *  - `gbm2native` 0x71ab8-0x71bd4 scans the palette for the FIRST entry
 *    equal to 0xF81F and rewrites that slot with the caller's key
 *    (`SDKImage+0x2c`; the normal caller passes 0xF81F, i.e. a no-op — the
 *    key is initialized to 0xF81F by every GBM load path: `LoadSDKImage`
 *    0x6f3a4 `mov r3,#0xf800; add r3,#0x1f; str r3,[r4,#0x2c]` and ctor
 *    0x6f538 identically).
 *  - The draw path (`SDKGraphics::drawRegion 0x682a4`) carries the key in
 *    the graphics context and skips matching pixels.
 *  - `copyPalette 0x6ee40` dithers any NON-key palette color that would
 *    collide with the key by 1 LSB, so only the key entry stays transparent.
 *  - BLACK (0x0000) IS OPAQUE in RoP4. The blanket "zero = transparent" rule
 *    in the old extraction manifest note is the RoP1 convention, NOT RoP4
 *    code. This decoder therefore keys transparency ONLY on the palette
 *    index of the first 0xF81F entry (falling back to no transparency when
 *    no entry equals 0xF81F), never on zero pixels or zero indices.
 *
 *  Deliberately NOT decoded here (open items from image-codec.md §3):
 *  - flag bit6/bit4 (`SDKImage+0x31`): no consumer found in the load/draw
 *    range; carried verbatim as `flag`.
 *  - double-image mirror mode (`GrpMgr::LoadDoubleGbm 0x9eaac`): available
 *    as the `mirror` decode option, default OFF.
 *  - palette-override callers (`loadImageObjectWithPalette 0x74024`):
 *    available as the `key` option (default 0xF81F).
 *  - alpha BLEND domains (percent-vs-byte): UNKNOWN for RoP4 — no FillAlpha
 *    / DrawEffect symbols or alpha-scale divide sequences were found in the
 *    C++ guest (which carries zero path/alpha strings). This module emits
 *    key-only 0/255 alpha and performs NO blending, so no domain applies.
 *  - anchor numbering: not established for RoP4; no anchor math lives here.
 *
 *  Fail-closed: every entry point THROWS (`RangeError`/`TypeError`) on short
 *  reads, bad counts, or trailing residue — never a partial decode.
 */

export const GBM_TYPE_B_MIN = 0x80;
export const GBM_SENTINEL_B1 = 0xff;
/* Native RGB565 magenta transparency key (SDKImage+0x2c default). */
export const TRANSPARENT_KEY_565 = 0xf81f;
/* Container child-count walk bound (decoder `scripts/decode_images.py`). */
export const CONTAINER_MAX_CHILDREN = 64;
export const GBM_BPPS = Object.freeze([4, 8, 16]);

/**
 * @param {any} bytes
 * @param {any} offset
 */
function u16le(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

/**
 * @param {any} bytes
 * @param {any} offset
 */
function s16le(bytes, offset) {
  const v = u16le(bytes, offset);
  return v >= 0x8000 ? v - 0x10000 : v;
}

/**
 * @param {any} bytes
 * @param {any} offset
 * @param {any} length
 * @param {any} what
 */
function need(bytes, offset, length, what) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError(`rop4 image: ${what} needs Uint8Array`);
  if (offset < 0 || length < 0 || offset + length > bytes.length) {
    throw new RangeError(`rop4 image: ${what} past EOF (off=${offset} len=${length} size=${bytes.length})`);
  }
}

const UP5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) UP5[i] = (i << 3) | (i >> 2);
const UP6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) UP6[i] = (i << 2) | (i >> 4);
const IS_LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

/* RGB565 -> [r, g, b] with the standard replicate-high-bits expansion. */
/**
 * @param {any} px
 */
export function rgb565ToRgb(px) {
  return [UP5[(px >> 11) & 0x1f], UP6[(px >> 5) & 0x3f], UP5[px & 0x1f]];
}

/*
 * Decode one GBM child payload (exact-EOF: `byteLength === bytes.length`
 * required by the strict wrapper; the raw parse reports its own length).
 * Returns a frozen descriptor. bmp/png children return `{kind, byteLength}`
 * with no dims — the corpus has none; the kinds exist for dispatch parity
 * with `LoadSDKImage 0x6f34c`.
 */
/**
 * @param {any} bytes
 * @param {any} name
 */
export function parseGbmChild(bytes, { name = 'child' } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError(`rop4 image: ${name} needs Uint8Array`);
  need(bytes, 0, 4, `${name} header`);
  const b0 = bytes[0];
  if (b0 === 0x42 && bytes[1] === 0x4d) {
    return Object.freeze({ kind: 'bmp', byteLength: bytes.length, bytes });
  }
  if (b0 === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return Object.freeze({ kind: 'png', byteLength: bytes.length, bytes });
  }
  let kind;
  let flag;
  let bpp;
  let w;
  let h;
  let paletteCount;
  let headerBytes;
  if (b0 < GBM_TYPE_B_MIN) {
    // Type A path 0x719dc: flag=(b0>>4)&1, bpp=b0&0xF, palcnt=b1(u8).
    kind = 'gbmA';
    flag = (b0 >> 4) & 1;
    bpp = b0 & 0x0f;
    need(bytes, 0, 6, `${name} gbmA header`);
    paletteCount = bytes[1];
    w = s16le(bytes, 2);
    h = s16le(bytes, 4);
    headerBytes = 6;
  } else {
    // Type B path 0x71be4: flag=(b0>>6)&1, bpp=b0&0x3F, b1 skipped.
    kind = 'gbmB';
    flag = (b0 >> 6) & 1;
    bpp = b0 & 0x3f;
    need(bytes, 0, 8, `${name} gbmB header`);
    w = s16le(bytes, 2);
    h = s16le(bytes, 4);
    paletteCount = u16le(bytes, 6);
    headerBytes = 8;
  }
  if (!GBM_BPPS.includes(bpp)) throw new RangeError(`rop4 image: ${name} bad bpp ${bpp}`);
  if (w <= 0 || h <= 0) throw new RangeError(`rop4 image: ${name} bad dims ${w}x${h}`);
  const stride = Math.ceil((w * bpp) / 8);
  const byteLength = headerBytes + paletteCount * 2 + stride * h;
  need(bytes, 0, byteLength, `${name} pixels`);
  const palette = new Array(paletteCount);
  for (let i = 0; i < paletteCount; i += 1) palette[i] = u16le(bytes, headerBytes + 2 * i);
  // Native scan 0x71ab8-0x71bd4: FIRST 0xF81F entry is the key (-1 = none).
  let transparentIndex = -1;
  for (let i = 0; i < palette.length; i += 1) {
    if (palette[i] === TRANSPARENT_KEY_565) {
      transparentIndex = i;
      break;
    }
  }
  return Object.freeze({
    kind,
    bpp,
    flag,
    w,
    h,
    paletteCount,
    palette: Object.freeze(palette),
    transparentIndex,
    stride,
    headerBytes,
    byteLength,
    pixelBytes: bytes.slice(headerBytes + paletteCount * 2, byteLength),
  });
}

/* Strict: the child must consume its whole buffer (exact EOF). */
/**
 * @param {any} bytes
 * @param {any} opts
 */
export function decodeChild(bytes, opts = {}) {
  const child = parseGbmChild(bytes, opts);
  if (child.byteLength !== bytes.length) {
    throw new RangeError(
      `rop4 image: ${opts.name || 'child'} residue ${bytes.length - child.byteLength} (child ${child.byteLength} != buffer ${bytes.length})`,
    );
  }
  return child;
}

/*
 * Decode a container record: `[u32 childCount][u32 len, bytes]xN`, exact EOF.
 * `GetMergedGbmData 0x9e8bc` walk; count bound 1..64.
 */
/**
 * @param {any} bytes
 * @param {any} name
 */
export function decodeContainer(bytes, { name = 'container', decodeChildren = true } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError(`rop4 image: ${name} needs Uint8Array`);
  need(bytes, 0, 4, `${name} count`);
  const childCount = u16le(bytes, 0) | (u16le(bytes, 2) << 16);
  if (childCount < 1 || childCount > CONTAINER_MAX_CHILDREN) {
    throw new RangeError(`rop4 image: ${name} bad childCount ${childCount}`);
  }
  let cursor = 4;
  const children = [];
  for (let i = 0; i < childCount; i += 1) {
    need(bytes, cursor, 4, `${name} child[${i}] len`);
    const length = u16le(bytes, cursor) | (u16le(bytes, cursor + 2) << 16);
    if (length < 6) throw new RangeError(`rop4 image: ${name} child[${i}] bad len ${length}`);
    need(bytes, cursor + 4, length, `${name} child[${i}] bytes`);
    const raw = bytes.slice(cursor + 4, cursor + 4 + length);
    children.push(Object.freeze({
      index: i,
      offset: cursor + 4,
      length,
      bytes: raw,
      child: decodeChildren ? decodeChild(raw, { name: `${name} child[${i}]` }) : null,
    }));
    cursor += 4 + length;
  }
  if (cursor !== bytes.length) {
    throw new RangeError(`rop4 image: ${name} residue ${bytes.length - cursor} after ${childCount} children`);
  }
  return Object.freeze({
    kind: 'container',
    childCount,
    children: Object.freeze(children),
    byteLength: cursor,
    exactEof: true,
  });
}

/*
 * Classify + strictly decode a whole record: container first (exact EOF),
 * else a raw single child (exact EOF). Throws for non-image data records —
 * the corpus holds 1,209 of those (script banks / tables, P1/P3 territory);
 * they are classified by the caller, never force-decoded here.
 */
/**
 * @param {any} bytes
 * @param {any} name
 */
export function decodeRecord(bytes, { name = 'record' } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError(`rop4 image: ${name} needs Uint8Array`);
  if (bytes.length >= 8) {
    const childCount = u16le(bytes, 0) | (u16le(bytes, 2) << 16);
    if (childCount >= 1 && childCount <= CONTAINER_MAX_CHILDREN) {
      try {
        return decodeContainer(bytes, { name });
      } catch {
        /* expected: not a clean container walk — fall through to raw-child attempt */
      }
    }
  }
  const child = decodeChild(bytes, { name: `${name}:raw` });
  return Object.freeze({
    kind: 'raw-single', childCount: 1, children: Object.freeze([]), child, byteLength: child.byteLength, exactEof: true,
  });
}

/* Palette index of pixel (x, y): 4bpp = high nibble is the LEFT pixel. */
/**
 * @param {any} child
 * @param {any} x
 * @param {any} y
 */
export function childPixelIndex(child, x, y) {
  if (!child || (child.kind !== 'gbmA' && child.kind !== 'gbmB')) {
    throw new TypeError('rop4 image: childPixelIndex needs a GBM child');
  }
  if (x < 0 || x >= child.w || y < 0 || y >= child.h) {
    throw new RangeError(`rop4 image: pixel (${x},${y}) outside ${child.w}x${child.h}`);
  }
  const pb = child.pixelBytes;
  const rowOff = y * child.stride;
  if (child.bpp === 8) return pb[rowOff + x];
  if (child.bpp === 4) {
    const byte = pb[rowOff + (x >> 1)];
    return (x & 1) === 0 ? (byte >> 4) & 0x0f : byte & 0x0f;
  }
  return u16le(pb, rowOff + 2 * x);
}

/*
 * Per-palette-index transparency flags (1 = skipped by the draw), the way the
 * native draw decides it: `SDKGraphics::drawRegion 0x682a4` loads the
 * palette word of every pixel and skips it when it EQUALS the image key
 * (`ldrh r7,[r2,ip]` / `cmp r7,r8` 0x69148-0x69150 for 4bpp, the same
 * compare on the 8bpp path), so EVERY palette entry holding the key colour is
 * transparent - not only the first one. `gbm2native 0x71ab8-0x71bd4`
 * rewrites just the FIRST 0xF81F entry with the caller's key (`SDKImage+0x2c`,
 * 0xF81F by default = no-op), which this mirrors for a non-default key.
 * Verified by running the native draw over all 2,881 staged children
 * (tests/rop4-parity-resources.test.js): 16 children carry 2..209 key entries.
 */
/**
 * @param {any} palette
 * @param {any} key
 */
export function paletteKeyFlags(palette, key = TRANSPARENT_KEY_565) {
  const flags = new Uint8Array(palette.length);
  let rewritten = key === TRANSPARENT_KEY_565;
  for (let i = 0; i < palette.length; i += 1) {
    let v = palette[i];
    if (!rewritten && v === TRANSPARENT_KEY_565) {
      v = key;
      rewritten = true;
    }
    flags[i] = v === key ? 1 : 0;
  }
  return flags;
}

/*
 * Render a GBM child to RGBA bytes (w*h*4). Alpha is key-only: 0 iff the
 * pixel's palette colour is the key colour (`paletteKeyFlags`: every palette
 * entry equal to the key, per the native draw compare; or — for 16bpp direct
 * pixels — the color itself is 0xF81F); everything else is 255, INCLUDING
 * black. `key` overrides the native key slot (default 0xF81F = native
 * no-op rewrite); `mirror` selects the `LoadDoubleGbm 0x9eaac` row-mirror
 * path (default off).
 */
/**
 * @param {any} v
 */
function rgba565Word(v) {
  return (UP5[(v >> 11) & 0x1f] | (UP6[(v >> 5) & 0x3f] << 8) | (UP5[v & 0x1f] << 16) | 0xff000000) >>> 0;
}

/**
 * @param {any} st
 */
function decodeChild16Le(st) {
  const out32 = new Uint32Array(st.out.buffer);
  for (let y = 0; y < st.h; y += 1) {
    const rowOff = y * st.stride;
    const dstOff = y * st.w;
    for (let x = 0; x < st.w; x += 1) {
      const sx = st.mirror ? st.w - 1 - x : x;
      const off = rowOff + (sx << 1);
      const v = st.pb[off] | (st.pb[off + 1] << 8);
      if (v !== st.key) out32[dstOff + x] = rgba565Word(v);
    }
  }
}

/**
 * @param {any} st
 */
function decodeChild16Be(st) {
  for (let y = 0; y < st.h; y += 1) {
    const rowOff = y * st.stride;
    for (let x = 0; x < st.w; x += 1) {
      const sx = st.mirror ? st.w - 1 - x : x;
      const off = rowOff + (sx << 1);
      const v = st.pb[off] | (st.pb[off + 1] << 8);
      if (v !== st.key) {
        const o = (y * st.w + x) * 4;
        st.out[o] = UP5[(v >> 11) & 0x1f];
        st.out[o + 1] = UP6[(v >> 5) & 0x3f];
        st.out[o + 2] = UP5[v & 0x1f];
        st.out[o + 3] = 255;
      }
    }
  }
}

/**
 * @param {any} st
 */
function buildChildPal32(st) {
  const pal32 = new Uint32Array(st.lutLen);
  pal32.fill(0xff000000);
  const palCount = Math.min(st.palette.length, st.lutLen);
  for (let i = 0; i < palCount; i += 1) {
    pal32[i] = st.isKey[i] === 1 ? 0 : rgba565Word(st.palette[i]);
  }
  return pal32;
}

/**
 * @param {any} st
 * @param {any} pal32
 * @param {any} out32
 */
function decodeChild8Le(st, pal32, out32) {
  for (let y = 0; y < st.h; y += 1) {
    const rowOff = y * st.stride;
    const dstOff = y * st.w;
    for (let x = 0; x < st.w; x += 1) {
      const sx = st.mirror ? st.w - 1 - x : x;
      out32[dstOff + x] = pal32[st.pb[rowOff + sx]];
    }
  }
}

/**
 * @param {any} st
 * @param {any} pal32
 * @param {any} out32
 */
function decodeChild4LeRows(st, pal32, out32) {
  const pairs = st.w >> 1;
  const odd = st.w & 1;
  for (let y = 0; y < st.h; y += 1) {
    const rowOff = y * st.stride;
    let dst = y * st.w;
    for (let bx = 0; bx < pairs; bx += 1) {
      const byte = st.pb[rowOff + bx];
      out32[dst++] = pal32[(byte >> 4) & 0x0f];
      out32[dst++] = pal32[byte & 0x0f];
    }
    if (odd) out32[dst] = pal32[(st.pb[rowOff + pairs] >> 4) & 0x0f];
  }
}

/**
 * @param {any} st
 * @param {any} pal32
 * @param {any} out32
 */
function decodeChild4LeMirror(st, pal32, out32) {
  for (let y = 0; y < st.h; y += 1) {
    const rowOff = y * st.stride;
    const dstOff = y * st.w;
    for (let x = 0; x < st.w; x += 1) {
      const sx = st.w - 1 - x;
      const byte = st.pb[rowOff + (sx >> 1)];
      out32[dstOff + x] = pal32[(sx & 1) === 0 ? ((byte >> 4) & 0x0f) : (byte & 0x0f)];
    }
  }
}

/**
 * @param {any} st
 * @param {any} pal32
 * @param {any} out32
 */
function decodeChild4Le(st, pal32, out32) {
  if (!st.mirror) decodeChild4LeRows(st, pal32, out32);
  else decodeChild4LeMirror(st, pal32, out32);
}

/**
 * @param {any} st
 */
function buildChildPalRgba(st) {
  const palRgba = new Uint8Array(st.lutLen * 4);
  for (let i = 0; i < st.lutLen; i += 1) palRgba[i * 4 + 3] = 255;
  const palCount = Math.min(st.palette.length, st.lutLen);
  for (let i = 0; i < palCount; i += 1) fillChildPalRgbaEntry(st, palRgba, i);
  return palRgba;
}

/**
 * @param {any} st
 * @param {any} palRgba
 * @param {any} i
 */
function fillChildPalRgbaEntry(st, palRgba, i) {
  const p = i * 4;
  if (st.isKey[i] === 1) {
    palRgba[p + 3] = 0;
    return;
  }
  const v = st.palette[i];
  palRgba[p] = UP5[(v >> 11) & 0x1f];
  palRgba[p + 1] = UP6[(v >> 5) & 0x3f];
  palRgba[p + 2] = UP5[v & 0x1f];
  palRgba[p + 3] = 255;
}

/**
 * @param {any} st
 * @param {any} rowOff
 * @param {any} sx
 */
function childBePixelIndex(st, rowOff, sx) {
  if (st.bpp === 8) return st.pb[rowOff + sx];
  const byte = st.pb[rowOff + (sx >> 1)];
  return (sx & 1) === 0 ? (byte >> 4) & 0x0f : byte & 0x0f;
}

/**
 * @param {any} st
 */
function decodeChildIndexedBe(st) {
  const palRgba = buildChildPalRgba(st);
  for (let y = 0; y < st.h; y += 1) {
    const rowOff = y * st.stride;
    for (let x = 0; x < st.w; x += 1) {
      const sx = st.mirror ? st.w - 1 - x : x;
      const p = childBePixelIndex(st, rowOff, sx) * 4;
      const o = (y * st.w + x) * 4;
      st.out[o] = palRgba[p];
      st.out[o + 1] = palRgba[p + 1];
      st.out[o + 2] = palRgba[p + 2];
      st.out[o + 3] = palRgba[p + 3];
    }
  }
}

/**
 * @param {any} child
 * @param {any} key
 */
export function decodeChildToRgba(child, { key = TRANSPARENT_KEY_565, mirror = false } = {}) {
  if (!child || (child.kind !== 'gbmA' && child.kind !== 'gbmB')) {
    throw new TypeError('rop4 image: decodeChildToRgba needs a GBM child');
  }
  const /** @type {any} */ st = {
    w: child.w, h: child.h, stride: child.stride, bpp: child.bpp, pb: child.pixelBytes,
    out: new Uint8ClampedArray(child.w * child.h * 4), key, mirror,
    palette: child.palette, isKey: null, lutLen: child.bpp === 4 ? 16 : 256,
  };
  if (st.bpp === 16) {
    if (IS_LITTLE_ENDIAN) decodeChild16Le(st);
    else decodeChild16Be(st);
    return st.out;
  }
  st.isKey = paletteKeyFlags(st.palette, key);
  if (IS_LITTLE_ENDIAN) {
    const pal32 = buildChildPal32(st);
    const out32 = new Uint32Array(st.out.buffer);
    if (st.bpp === 8) decodeChild8Le(st, pal32, out32);
    else decodeChild4Le(st, pal32, out32);
    return st.out;
  }
  decodeChildIndexedBe(st);
  return st.out;
}
