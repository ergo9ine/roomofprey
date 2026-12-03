/** GAME-PACK 3 (RoP3) `td/` touch-layout bank: the 'EAST' decoder + the native
 *  `stu` (Simplified Touch Unit) runtime.
 *
 *  This is RoP3's single structural departure from the RoP2 shell: touch zones
 *  are NOT hardcoded rectangles, they are a DATA BANK (`td/T_D_MM` 48 pages,
 *  `td/T_D_IG` 15, `td/T_D_GM` 25, `td/T_D_MG` 10). Every shell surface reads
 *  its exact pixel rects from here, so this module is the foundation the whole
 *  RoP3 port stops guessing on. Grammar recovered instruction-by-instruction:
 *
 *  EAST file grammar (stuAttachPageAt @0x8fe5c / stuInitWithResource @0x901e8):
 *    file header 10 B : 'EAST' (45 41 53 54) | u16 @4 (== 2) | u16 @6 (== 0)
 *                       | s16 pageCount @8
 *    page header  8 B : page0 @blob+0x0a, page k+1 @header_k + 8 + 10*count_k
 *                       { u16 flags @0 | s16 x @2 | s16 y @4 | s16 zoneCount @6 }
 *    zone        10 B : { u16 actCode @0 | s16 x1 @2 | s16 y1 @4 | s16 x2 @6
 *                         | s16 y2 @8 }
 *  Total consumed = 0x0a + Σ (8 + 10*count). Proven exact-EOF on all four
 *  records: T_D_MM 3734 / 0xe96-of-3734, T_D_IG 1320 / 0x528, T_D_GM 2070 /
 *  0x816, T_D_MG 750 / 0x2ee (`.analysis/rop3/spec-port/shell-surfaces.md`
 *  step 1). The decoder REQUIRES exact EOF — a silently-truncated page can
 *  never pass a spot check, so a decoder that stops early throws.
 *
 *  Anchor origin (stuAttachPageAt @0x8fe5c, flags decode @0x8ff90/@0x8ffb8):
 *    flags & 0x3  -> originY  : 0 -> y | 1 -> y + H/2 | 2 -> y + (H-1) | 3 -> y
 *    flags & 0xC  -> originX  : 0 -> x | 4 -> x + W/2 | 8 -> x + (W-1) | C -> x
 *  W = G[0xd4], H = G[0xd0] (2nd/3rd args of stuInitWithResource @0x901e8) —
 *  the logical LCD, PROVEN 240x400 by the data: T_D_MM page 3 (flags 0xa,
 *  x=0, y=0) resolves origin (239,399) and its single act-15005 rect (-67,-27)
 *  -(1,1) lands on abs (172,372)-(240,400) exactly (see ROP3_SCREEN / tests).
 *
 *  Hit test (stuOnEvent @0x8fc5c, zone loop @0x8fcfc..0x8fd38) is HALF-OPEN on
 *  the upper bound — `cmp r4,x2 / bge miss` (@0x8fd24/@0x8fd28) and
 *  `cmp r7,y2 / blt HIT` (@0x8fd34/@0x8fd38):
 *    x1 <= (px-originX) < x2  &&  y1 <= (py-originY) < y2
 *  i.e. the zone's bottom-right (x2,y2) is EXCLUSIVE, unlike
 *  MainFrame_isPointInZone @0x6dd80 which is inclusive on every edge.
 *
 *  Pages are walked in ATTACH ORDER and the FIRST hit wins: the HIT branch
 *  (@0x8fd84) stores stu_info {relX, relY, px, py, act} and RETURNS (b
 *  #0x8fc88 epilogue), so it never reaches the zone-continue (@0x8fd3c ->
 *  @0x8fcf8) nor the page-continue (@0x8fd44 -> @0x8fcc8). A tap that matches
 *  no zone on any attached page publishes {px, py, px, py, -1} (@0x8fd58..).
 *  Only events 0x13 (press) and 0x14 (release) are processed (@0x8fc68/
 *  @0x8fc7c); any other returns -1 without touching stu_info.
 *
 *  Page lifecycle (verified from the disassembly):
 *   stuSetPage @0x90154   = MainFrame_ElementPointXY + stuClear + stuAttachPage
 *                          (so setPage CLEARS the previously attached pages,
 *                           then attaches one)
 *   stuClear @0x8fe3c     = zero the attached-page count
 *   stuAttachPage @0x9002c = append the page at index = current count
 *                           (attachPage ADDS, does not clear)
 *   stuGetActCode @0x8fdb8 = `ldr r0,[r2,#0x10]` — a PURE read, NO consume/clear
 *   stuInitActCode @0x8fe18 = the ONLY place the act slot is reset (to -1)
 *
 *  The whole subsystem is gated on `_isSndVolOnOffMode @0xb3357` (GOT 0xc8c):
 *  a byte whose ONLY store in the entire binary is MainFrame_Initialize @0x6e6ec
 *  writing `MainFrame_IsTouchPhone @0x6da7c`, which is the constant 1. All 57
 *  other GOT references are `ldrb` gate reads. So it is 1 for the whole life of
 *  a shipped build — the touch layer has no off-state (see the job report).
 */

/** 'EAST' file magic bytes. */
export const EAST_MAGIC = Object.freeze([0x45, 0x41, 0x53, 0x54]);
/** File-header size (magic + u16 + u16 + s16 pageCount) and page-0 offset. */
export const EAST_FILE_HEADER_BYTES = 10;
export const EAST_PAGE0_OFFSET = 0x0a;
export const EAST_PAGE_HEADER_BYTES = 8;
export const EAST_ZONE_BYTES = 10;

/** The logical LCD the data proves: W=240, H=400 (DM_Initialize @0x3f5e0
 *  +0x4c/+0x4e, confirmed by the anchor resolution of T_D_MM page 3). */
export const ROP3_SCREEN = Object.freeze({ W: 240, H: 400 });

/** Touch events stuOnEvent accepts; everything else is ignored (return -1). */
export const TOUCH_PRESS = 0x13;
export const TOUCH_RELEASE = 0x14;

/** actCode base: pages publish 15000+k; the shell maps them per-surface. */
export const ACT_BASE = 15000; // 0x3a98

const s16 = (v) => (((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : (v & 0xffff)) | 0);
const u16 = (v) => (v & 0xffff);

function fail(bytes, pos, msg) {
  const error = new Error(`rop3 touch-layout: ${msg}${pos >= 0 ? ` at byte ${pos}/${bytes ? bytes.length : '?'}` : ''}`);
  error.pos = pos;
  return error;
}

/** Resolve a page's absolute origin from its header flags against the screen. */
export function resolveOrigin(flags, x, y, W = ROP3_SCREEN.W, H = ROP3_SCREEN.H) {
  const fy = flags & 0x3;
  const fx = flags & 0xC;
  const originY = y + (fy === 1 ? (H >> 1) : fy === 2 ? H - 1 : 0);
  const originX = x + (fx === 4 ? (W >> 1) : fx === 8 ? W - 1 : 0);
  return { originX, originY };
}

/** The full 9-reachable anchor mapping (0/1/2 for Y, 0/4/8 for X), as a table
 *  so the test can pin each combination independently of resolveOrigin. */
export const ANCHOR_RULES = Object.freeze({
  y: Object.freeze({ 0: 'y + 0', 1: 'y + H/2', 2: 'y + (H-1)', 3: 'y + 0' }),
  x: Object.freeze({ 0: 'x + 0', 4: 'x + W/2', 8: 'x + (W-1)', 12: 'x + 0' }),
});

/**
 * Decode one 'EAST' td/ record into pages with absolute origins. The walk MUST
 * land exactly on EOF (no truncation, no residue); `expectPages` (when given)
 * is cross-checked against the in-file s16 pageCount and any disagreement
 * throws with both real numbers — the grammar is never bent to hit a spec.
 */
export function decodeTouchLayout(bytes, { name = '', expectPages = null, W = ROP3_SCREEN.W, H = ROP3_SCREEN.H } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('rop3 touch-layout: bytes must be a Uint8Array');
  if (bytes.length < EAST_FILE_HEADER_BYTES) throw fail(bytes, 0, `${name || 'record'}: shorter than the 10-byte EAST header`);
  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== EAST_MAGIC[i]) throw fail(bytes, i, `${name || 'record'}: magic is not 'EAST'`);
  }
  const version = u16(bytes[4] | (bytes[5] << 8));
  if (version !== 2) throw fail(bytes, 4, `${name || 'record'}: EAST version ${version} != 2`);
  const pageCount = s16(bytes[8] | (bytes[9] << 8));
  if (!(pageCount >= 0)) throw fail(bytes, 8, `${name || 'record'}: negative pageCount ${pageCount}`);
  if (expectPages !== null && pageCount !== expectPages) {
    throw fail(bytes, 8, `${name || 'record'}: pageCount ${pageCount} != expected ${expectPages}`);
  }

  let pos = EAST_PAGE0_OFFSET;
  const pages = [];
  for (let id = 0; id < pageCount; id += 1) {
    if (pos + EAST_PAGE_HEADER_BYTES > bytes.length) throw fail(bytes, pos, `${name || 'record'}: page ${id} header truncated`);
    const flags = u16(bytes[pos] | (bytes[pos + 1] << 8));
    const x = s16(bytes[pos + 2] | (bytes[pos + 3] << 8));
    const y = s16(bytes[pos + 4] | (bytes[pos + 5] << 8));
    const zoneCount = s16(bytes[pos + 6] | (bytes[pos + 7] << 8));
    if (zoneCount < 0) throw fail(bytes, pos + 6, `${name || 'record'}: page ${id} negative zoneCount ${zoneCount}`);
    const { originX, originY } = resolveOrigin(flags, x, y, W, H);
    pos += EAST_PAGE_HEADER_BYTES;
    if (pos + EAST_ZONE_BYTES * zoneCount > bytes.length) {
      throw fail(bytes, pos, `${name || 'record'}: page ${id} zones (${zoneCount}) run past EOF`);
    }
    const zones = [];
    for (let z = 0; z < zoneCount; z += 1) {
      const base = pos + EAST_ZONE_BYTES * z;
      const act = u16(bytes[base] | (bytes[base + 1] << 8));
      const x1 = s16(bytes[base + 2] | (bytes[base + 3] << 8));
      const y1 = s16(bytes[base + 4] | (bytes[base + 5] << 8));
      const x2 = s16(bytes[base + 6] | (bytes[base + 7] << 8));
      const y2 = s16(bytes[base + 8] | (bytes[base + 9] << 8));
      if (!(x1 < x2)) throw fail(bytes, base + 2, `${name || 'record'}: page ${id} zone ${z} x1>=x2 (${x1},${x2})`);
      if (!(y1 < y2)) throw fail(bytes, base + 4, `${name || 'record'}: page ${id} zone ${z} y1>=y2 (${y1},${y2})`);
      zones.push({
        act,
        x1, y1, x2, y2,
        absX1: originX + x1, absY1: originY + y1, absX2: originX + x2, absY2: originY + y2,
      });
    }
    pos += EAST_ZONE_BYTES * zoneCount;
    pages.push({
      id, flags, x, y, zoneCount, originX, originY, zones,
    });
  }

  if (pos !== bytes.length) {
    throw fail(bytes, pos, `${name || 'record'}: walk consumed ${pos} of ${bytes.length} bytes (residue ${bytes.length - pos})`);
  }
  const zoneTotal = pages.reduce((n, p) => n + p.zoneCount, 0);
  return {
    name, W, H, version, pageCount,
    bytes: pos, exactEof: true, zoneTotal,
    pages: Object.freeze(pages.map((p) => Object.freeze({ ...p, zones: Object.freeze(p.zones.map((z) => Object.freeze({ ...z })) ) }))),
  };
}

/* ============================ the stu runtime ============================ */

/**
 * One active td/ resource with an ordered list of attached pages and the
 * last-tap act code — a faithful model of the native `stu_info` (20 bytes:
 * relX@0, relY@4, px@8, py@0xc, actCode@0x10) plus the attached-page array.
 * All page indices refer to the decoded resource's `pages` (by `id`).
 */
export function createRoP3Stu() {
  let resource = null;
  let width = ROP3_SCREEN.W;
  let height = ROP3_SCREEN.H;
  let initialized = false;
  const attached = []; // page ids, ATTACH ORDER (searched front-to-back)
  let relX = 0;
  let relY = 0;
  let px = 0;
  let py = 0;
  let act = -1;

  function resetActCode() { act = -1; } // stuInitActCode @0x8fe18

  /** stuInitWithResource @0x901e8: bind a decoded record + the screen size and
   *  reset the attached-page count. */
  function initWithResource(decoded) {
    if (!decoded || !Array.isArray(decoded.pages)) throw new TypeError('rop3 stu: initWithResource needs a decoded touch-layout');
    resource = decoded;
    width = decoded.W || width;
    height = decoded.H || height;
    initialized = true;
    attached.length = 0;
    resetActCode();
    relX = px = relY = py = 0;
    return decoded;
  }

  function requireResource() {
    if (!initialized || !resource) {
      const e = new Error('rop3 stu: no td/ resource loaded (call initWithResource first)');
      e.code = 'NOT_INITIALIZED';
      throw e;
    }
    return resource;
  }

  function pageById(id) {
    const r = requireResource();
    const p = r.pages[id];
    if (!p) throw new RangeError(`rop3 stu: resource has no page ${String(id)}`);
    return p;
  }

  /** stuClear @0x8fe3c: drop every attached page (count -> 0). */
  function clear() { attached.length = 0; }

  /** stuAttachPage @0x9002c: append a page (ADD, does not clear). */
  function attachPage(id) {
    requireResource();
    pageById(id); // bounds-check
    attached.push(id); // native appends unconditionally (setPage is what clears)
    return attached.length;
  }

  /** stuDetachPage @0x900ec: remove one page from the attached list. */
  function detachPage(id) {
    const at = attached.indexOf(id);
    if (at >= 0) attached.splice(at, 1);
    return at >= 0;
  }

  /** stuSetPage @0x90154: ElementPointXY + CLEAR + attach — CLEARS the prior
   *  attached pages, then attaches the one page. The page id is bounds-checked
   *  FIRST so a bad id throws WITHOUT clearing (never leaves a half-applied
   *  page list); native would attach garbage, the port refuses to corrupt. */
  function setPage(id) {
    requireResource();
    pageById(id); // validate before mutating
    clear();
    attached.push(id);
    return attached.slice();
  }

  /** A single page's hit (no order semantics): first zone in order that hits. */
  function hitOnPage(page, tapX, tapY) {
    const lx = tapX - page.originX;
    const ly = tapY - page.originY;
    for (let z = 0; z < page.zones.length; z += 1) {
      const zone = page.zones[z];
      if (zone.x1 <= lx && lx < zone.x2 && zone.y1 <= ly && ly < zone.y2) {
        return { page, zone, pageIndex: page.id, zoneIndex: z, relX: lx - zone.x1, relY: ly - zone.y1 };
      }
    }
    return null;
  }

  /**
   * stuOnEvent @0x8fc5c. ev must be TOUCH_PRESS/TOUCH_RELEASE. Walks ATTACHED
   * pages in attach order, zones in order; the FIRST hit wins and is published.
   * Returns the hit actCode (15000+k) or -1 (also published as the miss).
   */
  function onEvent(ev, x, y) {
    if (ev !== TOUCH_PRESS && ev !== TOUCH_RELEASE) return -1; // ignore, stu_info untouched
    px = x; py = y;
    if (!initialized || !resource || attached.length === 0) { // miss publish (no pages)
      relX = x; relY = y; act = -1;
      return -1;
    }
    for (let k = 0; k < attached.length; k += 1) {
      const page = pageById(attached[k]);
      const hit = hitOnPage(page, x, y);
      if (hit) {
        relX = hit.relX; relY = hit.relY; act = hit.zone.act;
        return act;
      }
    }
    relX = x; relY = y; act = -1; // miss publish
    return -1;
  }

  /** stuGetActCode @0x8fdb8: PURE read of the last act (no consume/clear). */
  function getActCode() { return act; }

  /** stuExistActCode @0x8fdd8: whether the last tap hit something (act != -1). */
  function existActCode() { return initialized && act !== -1; }

  return {
    // lifecycle
    initWithResource,
    setPage,
    attachPage,
    detachPage,
    clear,
    resetActCode,
    // dispatch + accessors
    onEvent,
    getActCode,
    existActCode,
    hitOnPage,
    // introspection (mirror of stu_info + the attached array)
    get initialized() { return initialized; },
    get resourceName() { return resource ? resource.name : null; },
    get attachedPages() { return attached.slice(); },
    get screen() { return { W: width, H: height }; },
    get lastTouch() { return { relX, relY, px, py, act }; },
    page: pageById,
  };
}

/* ======================= served shell-records.json glue ================== */

/** Decode the hex payload of one named record out of a staged
 *  `shell-records.json` into a decoded touch-layout. Throws if the record is
 *  absent — a shell surface never renders from guessed rects. */
export function decodeTouchRecordFromShellRecords(shellRecordsJson, name, opts = {}) {
  const rec = shellRecordsJson?.records?.[name];
  if (!rec || typeof rec.payloadHex !== 'string') {
    throw new RangeError(`rop3 touch-layout: shell-records.json has no ${name}`);
  }
  const bytes = Uint8Array.from(rec.payloadHex.match(/../g) || [], (h) => Number.parseInt(h, 16));
  if (bytes.length !== rec.size) {
    throw new Error(`rop3 touch-layout: ${name} staged ${bytes.length} != ${rec.size}`);
  }
  return decodeTouchLayout(bytes, { name, ...opts });
}

/** Decode all four td/ records from a shell-records.json into `{name: decoded}`
 *  keyed by record name (with the spec's expected page counts pinned). */
export function loadTouchLayouts(shellRecordsJson, { W = ROP3_SCREEN.W, H = ROP3_SCREEN.H } = {}) {
  const expect = { 'td/T_D_MM': 48, 'td/T_D_IG': 15, 'td/T_D_GM': 25, 'td/T_D_MG': 10 };
  const out = {};
  for (const [name, pageCount] of Object.entries(expect)) {
    out[name] = decodeTouchRecordFromShellRecords(shellRecordsJson, name, { expectPages: pageCount, W, H });
  }
  return out;
}
