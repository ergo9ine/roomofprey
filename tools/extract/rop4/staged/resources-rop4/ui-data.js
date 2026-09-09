/** GAME-PACK 4 (RoP4) UI scene bank: the `df1882_0` decoder + the
 *  `UICore`/`UIInterpreter` touch walk.
 *
 *  RoP4's shell is NOT the RoP3 `td/` page-bank world and NOT compiled into
 *  the guest. It is a single VFS asset — id 1882 (`df1882_0`, 19,718 B) —
 *  loaded once by `GameImpl::dynamic_ctor @0x98b50`, parsed by
 *  `UIData::load @0xcee3c` into a heap `UIData` (cached at `_cVar+0x7c`), and
 *  installed into `UICore+0x40` by `BaseFrame::UI_CreateUIScene @0x4a2f0`
 *  (`add r1,r1,#0x2c` = `&UIData->scenes`). There is no anchor bitmask and no
 *  `GM_CalcAnchorR`; every position and every hit box is explicit data.
 *
 *  Wire grammar (instruction-by-instruction from `UIData::load @0xcee3c`, the
 *  full 1,496-byte function; see `.analysis/rop4/spec-port/_dis_uidata.txt`):
 *
 *    [0]        u8 N                       ; header-block length (this asset: 14)
 *    [1 .. N]   header block                ; copied to UIData+4 (@0xcee54/@0xcee5c)
 *    [N+1]      -- skipped byte (never read) ; the loader jumps from N to N+2
 *    [N+2]      u8 G                        ; pre-scene group count (@0xcee60)
 *               G x { u8 skip; ... }         ; trailing-skip records (@0xcee74..)
 *    [.]        u8 SCENE_COUNT               ; (@0xcee98) this asset: 27
 *    SCENE_COUNT x scene:
 *               u8 len; len bytes name (NUL-inclusive; no bound check)
 *               u8 flag                      -> scene+0x14 (@0xcef00 strh)
 *               u8 compCount                 -> scene+0x20 (@0xcef28 str)
 *               compCount x component:
 *                 u8 clen; clen bytes cname (NUL-inclusive; no bound check)
 *                 s16 x  -> +0x14   s16 y -> +0x16   (via s16 reader @0xcea50)
 *                 u8 w%  -> +0x18   u8 h% -> +0x19
 *                 u8 id  -> +0x1a (stored as u16; @0xcef98 strh)
 *                 s8 action -> +0x1c
 *                 u8 nframe; nframe x 4 x s16 {dx,dy,w,h}  -> Frame[] +0x20
 *                 u8 nsub;   nsub  x 0x56 sub record        -> Sub[]   +0x2c
 *
 *  In-memory record sizes, verified from the same disassembly (do NOT trust a
 *  spec on faith):
 *    scene record  = 0x24 B  — `mov r3,#0x24; muls r3,r5,r3` (@0xceeb0),
 *                              `add r1,r1,#0x24` / `mov r1,#0x24; mla` (@0xcf134)
 *    component     = 0x40 B  — `lslle sb,sl,#6` (@0xcef18), `add r5,r5,#0x40`
 *                              (@0xcf118), `mov r2,#0x40` (@0xcf304)
 *    frame         = 0x08 B  — `add r6,r6,#8`, `lsl #3` frame index (@0xcf014)
 *    sub           = 0x56 B  — `mov r1,#0x56; mul r1,fp,r1` (@0xcf044)
 *  The earlier spec claim of a 0x20 component stride was WRONG; the disassembly
 *  settles it at 0x40.
 *
 *  The decoder REQUIRES exact EOF. A truncated or malformed record THROWS; it
 *  never returns a partial or empty scene set. This mirrors the RoP3 lesson:
 *  a silently-skipped record can never pass a byte spot check.
 */

/** Scene record stride in the parsed `UIData` (native `mla` / `add #0x24`). */
export const SCENE_RECORD_BYTES = 0x24;
/** Component record stride (native `lsl #6` / `add #0x40`). */
export const COMPONENT_RECORD_BYTES = 0x40;
/** Frame record stride: 4 x s16 `{dx,dy,w,h}`. */
export const FRAME_RECORD_BYTES = 0x8;
/** Sub record stride (fixed part; strings grow the wire record, not the array). */
export const SUB_RECORD_BYTES = 0x56;
/** Nominal name field sizes (scene: +0x14 flag follows; component: +0x14 x
 *  follows). These are NOT enforced: `UIData::load @0xceee0/@0xcef48` calls
 *  `memcpy` with the wire u8 length and no bound check, so df1882_0 ships names
 *  of 22/25 B (`15_OPTION` comp 15/19) whose overflow is repaired by the later
 *  x/y store. The decoder accepts any length that fits the buffer. */
export const SCENE_NAME_FIELD_BYTES = 0x14;
export const COMPONENT_NAME_FIELD_BYTES = 0x14;

/** `UIData` struct offsets, from `UIData::load` + `BaseFrame::UI_CreateUIScene`. */
export const UIDATA_SCENES_OFFSET = 0x2c;
export const UIDATA_SCENE_COUNT_OFFSET = 0x34;
/** `UICore+0x40` holds `&UIData->scenes` (`loadStaticData @0xce58c`). */
export const UICORE_SCENES_PTR_OFFSET = 0x40;

/** The logical screen. Landscape: 400x240 (AXML `screenOrientation=0`; the
 *  `399x240`/`400x240` raw bands; the dex clamp `#399`/`#239`). The guest reads
 *  it from the canvas and hands it to `UICore::setScreenSize @0xce580`
 *  (`UICore+8 = w`, `UICore+0xa = h`), which the hit walk reads back. */
export const ROP4_SCREEN = Object.freeze({ W: 400, H: 240 });

/** Touch kinds in `UIInterpreter+0x9c` (`notifyTouch* @0xd182c/@0xd17e8/@0xd17a4`). */
export const TOUCH_PRESS = 2;
export const TOUCH_RELEASE = 3;
export const TOUCH_DRAGGED = 4;

/** Per-field map. `off` is the in-memory byte offset; `evidence` names the
 *  symbol + hex address that proves it. Fields with no located reader/writer
 *  are marked UNKNOWN rather than guessed. */
export const UIDATA_FIELDS = Object.freeze({
  vptr: { off: 0x00, type: 'void*', meaning: 'vtable (`UIData::UIData @0xcf414`)', evidence: 'UIData::UIData @0xcf414' },
  header: { off: 0x04, type: 'u8[N]', meaning: 'asset header block (N = blob[0]); this asset decodes to "panicroom.xml\\0"', evidence: 'UIData::load @0xcee54 add r0,r0,#4 + memcpy @0xcee5c' },
  scenes: { off: UIDATA_SCENES_OFFSET, type: 'UIPage*', meaning: 'scene record array base', evidence: 'BaseFrame::UI_CreateUIScene @0x4a2f8 add r1,r1,#0x2c; UIData::load @0xceea0' },
  sceneCount: { off: UIDATA_SCENE_COUNT_OFFSET, type: 's32', meaning: 'number of scene records', evidence: 'UIData::load @0xceebc str r5,[r2,#0x34]' },
});

export const SCENE_FIELDS = Object.freeze({
  name: { off: 0x00, type: 'char[]', meaning: 'NUL-terminated scene name (memcpy; wire length is a u8 with NO bound check)', evidence: 'UIData::load @0xceee0 memcpy to scene+0' },
  flag: { off: 0x14, type: 'u8', meaning: 'UNKNOWN — written once per scene (@0xcef00); value 0 in all 27 records of df1882_0, no reader located', evidence: 'UIData::load @0xcef00 strh r2,[r1,#0x14]' },
  reserved16: { off: 0x16, type: 'u8', meaning: 'UNKNOWN — explicitly zeroed by the loader, no reader located', evidence: 'UIData::load @0xceef0 strb r1,[r2,#0x16]' },
  components: { off: 0x18, type: 'UIComponent*', meaning: 'component record array base', evidence: 'UIData::load @0xcef2c; Event_GetConditionTouch @0xd0aa4 ldr r1,[r8,#0x18]' },
  capacity: { off: 0x1c, type: 's32', meaning: 'component array capacity (allocation hint)', evidence: 'UIData::load @0xcef0c ldr r3,[r1,#0x1c]' },
  componentCount: { off: 0x20, type: 's16', meaning: 'component count', evidence: 'UIData::load @0xcef28 str sl,[r1,#0x20]; Event_GetComponentSize @0xd0818 ldrsh r0,[r3,#0x20]' },
  recordBytes: { off: null, type: 'const', meaning: '0x24', evidence: 'UIData::load @0xceeb0/@0xcf13c mov #0x24' },
});

export const COMPONENT_FIELDS = Object.freeze({
  name: { off: 0x00, type: 'char[]', meaning: 'NUL-terminated component name (memcpy; wire length is a u8 with NO bound check)', evidence: 'UIData::load @0xcef48 memcpy to comp+0' },
  x: { off: 0x14, type: 's16', meaning: 'base X, added to `screenW * wPercent/100`', evidence: 'Event_GetComponentPositionX @0xd0488 ldrh r0,[r1,#0x14]' },
  y: { off: 0x16, type: 's16', meaning: 'base Y, added to `screenH * hPercent/100`', evidence: 'Event_GetComponentPositionY @0xd051c ldrh r0,[r1,#0x16]' },
  wPercent: { off: 0x18, type: 'u8', meaning: 'screen-W-relative X offset in percent (NOT the box width; `mul` by UICore+8 then /100)', evidence: 'Event_GetComponentCollisionX @0xd06f4 ldrb ip,[r1,#0x18]' },
  hPercent: { off: 0x19, type: 'u8', meaning: 'screen-H-relative Y offset in percent (NOT the box height; `mul` by UICore+0xa then /100)', evidence: 'Event_GetComponentCollisionY @0xd075c ldrb ip,[r1,#0x19]' },
  id: { off: 0x1a, type: 'u16', meaning: 'resource id (art link): `loadResIndex @0xce608` collects `ldrh [comp,#0x1a]` into the u16 index array', evidence: 'UICore::loadResIndex @0xce608 ldrh r0,[r0,#0x1a]' },
  action: { off: 0x1c, type: 's8', meaning: 'action/behaviour selector', evidence: 'Event_GetComponentAction @0xd03b8 ldrsb r0,[r3,#0x1c]' },
  frames: { off: 0x20, type: 'Frame*', meaning: 'frame array; each frame 4 x s16 {dx,dy,w,h} (box = base+ dx/dy, size w/h)', evidence: 'Event_GetComponentCollisionW @0xd07c0 add r3,r3,r2,lsl #3 + ldrsh [r3,#4]' },
  frameCapacity: { off: 0x24, type: 's32', meaning: 'frame array capacity', evidence: 'UIData::load @0xcef90 ldr r3,[r5,#0x24]' },
  frameCount: { off: 0x28, type: 's32', meaning: 'frame count', evidence: 'Event_GetConditionTouch @0xd0ad8 ldrsh ip,[r3,#0x28]' },
  subs: { off: 0x2c, type: 'Sub*', meaning: 'sub record array; sub = {u16 a@0, u16 b@2, u8 c@4, str0@6, str1@0x2e}', evidence: 'UIData::load @0xcf050 ldr r7,[r5,#0x2c]' },
  subCapacity: { off: 0x30, type: 's32', meaning: 'sub array capacity', evidence: 'UIData::load @0xcf030 ldr r3,[r5,#0x30]' },
  subCount: { off: 0x34, type: 's32', meaning: 'sub count', evidence: 'UIData::load @0xcf054 str fp,[r5,#0x34]' },
  activated: { off: 0x38, type: 'u8', meaning: 'runtime: activated (init 0); gate 1 of the hit walk', evidence: 'UIData::load @0xcf114 strb r1,[r5,#0x38]; Event_GetComponentActivated @0xd0318' },
  reserved39: { off: 0x39, type: 'u8', meaning: 'UNKNOWN — written per-component by the collision scan at @0xd088c, no accessor named', evidence: '@0xd088c strbne/strbeq [r5,#0x39]' },
  frame: { off: 0x3a, type: 'u8', meaning: 'runtime: current frame index (init 0); `Event_GetComponentFrame` returns &comp+0x3a', evidence: 'UIData::load @0xcf0e8 strb r2,[r5,#0x3a]; Event_GetComponentFrame @0xd0368 add r0,r0,#0x3a' },
  sprReplay: { off: 0x3b, type: 'u8', meaning: 'runtime: sprite replay flag (init 0)', evidence: 'Event_GetComponentSprReplay @0xd0408 ldrb r0,[r3,#0x3b]' },
  sprEndFrm: { off: 0x3c, type: 'u8', meaning: 'runtime: sprite end frame (init 0)', evidence: 'Event_GetComponentSprEndFrm @0xd0458 ldrb r0,[r3,#0x3c]' },
  single: { off: 0x3d, type: 'u8', meaning: 'runtime: single/one-shot flag (init 0); gate 1 alternative of the hit walk', evidence: 'Event_GetComponentSingle @0xd0670 ldrb r0,[r3,#0x3d]' },
  enabled: { off: 0x3e, type: 'u8', meaning: 'runtime: collision-enabled (init 1); gate 2 of the hit walk; `getComponentCollision` returns it', evidence: 'Event_GetComponentCollision @0xd06c0 ldrb r0,[r3,#0x3e]; UIData::load @0xcf114 strb r2,[r5,#0x3e]' },
  recordBytes: { off: null, type: 'const', meaning: '0x40', evidence: 'UIData::load @0xcef18 lsl #6 / @0xcf118 add #0x40' },
});

export const FRAME_FIELDS = Object.freeze({
  dx: { off: 0, type: 's16', meaning: 'X delta from the component base (right = comp.x + W*wPercent/100)', evidence: 'Event_GetConditionTouch @0xd0b98 ldrsh r1,[r3,r4]; Event_GetComponentCollisionX @0xd0704 ldrh r0,[r0,r2]' },
  dy: { off: 2, type: 's16', meaning: 'Y delta from the component base (bottom = comp.y + H*hPercent/100)', evidence: 'Event_GetConditionTouch @0xd0b9c ldrsh r2,[ip,#2]' },
  w: { off: 4, type: 's16', meaning: 'hit-box width', evidence: 'Event_GetConditionTouch @0xd0ba0 ldrsh r3,[ip,#4]; Event_GetComponentCollisionW @0xd07c8 ldrsh r0,[r3,#4]' },
  h: { off: 6, type: 's16', meaning: 'hit-box height', evidence: 'Event_GetConditionTouch @0xd0ba4 ldrsh ip,[ip,#6]; Event_GetComponentCollisionH @0xd07f8 ldrsh r0,[r3,#6]' },
  recordBytes: { off: null, type: 'const', meaning: '8', evidence: 'UIData::load @0xcf014 add r6,r6,#8' },
});

export const SUB_FIELDS = Object.freeze({
  a: { off: 0x00, type: 'u16', meaning: 'UNKNOWN (sub grammar is load-verified; 0 instances in df1882_0)', evidence: 'UIData::load @0xcf06c strh r0,[r7]' },
  b: { off: 0x02, type: 'u16', meaning: 'UNKNOWN', evidence: 'UIData::load @0xcf080 strh r0,[r7,#2]' },
  c: { off: 0x04, type: 'u8', meaning: 'UNKNOWN', evidence: 'UIData::load @0xcf090 strh r2,[r7,#4]' },
  str0: { off: 0x06, type: 'char[]', meaning: 'UNKNOWN (u8 len + bytes)', evidence: 'UIData::load @0xcf09c/@0xcf0a8' },
  str1: { off: 0x2e, type: 'char[]', meaning: 'UNKNOWN (u8 len + bytes)', evidence: 'UIData::load @0xcf0b8/@0xcf0c0' },
  recordBytes: { off: null, type: 'const', meaning: '0x56', evidence: 'UIData::load @0xcf044 mov r1,#0x56' },
});

const s8 = (v) => (v >= 0x80 ? v - 0x100 : v);
const u16 = (v) => v & 0xffff;
const s16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
const latin1 = (bytes) => Array.from(bytes, (b) => String.fromCharCode(b)).join('');
const stripNul = (s) => s.replace(/\0+$/, '');
const truncDiv100 = (n) => (n < 0 ? -Math.floor(-n / 100) : Math.floor(n / 100));

function fail(bytes, pos, msg) {
  const error = new Error(`rop4 ui-data: ${msg}${pos >= 0 ? ` at byte ${pos}/${bytes ? bytes.length : '?'}` : ''}`);
  error.pos = pos;
  return error;
}

function reader(bytes) {
  const len = bytes.length;
  const need = (pos, n, what) => {
    if (pos < 0 || pos + n > len) throw fail(bytes, pos, `${what} runs past EOF (needs ${n} B)`);
  };
  return {
    u8(pos, what) { need(pos, 1, what); return bytes[pos]; },
    s8(pos, what) { need(pos, 1, what); return s8(bytes[pos]); },
    s16(pos, what) { need(pos, 2, what); return s16(bytes[pos] | (bytes[pos + 1] << 8)); },
    u16(pos, what) { need(pos, 2, what); return u16(bytes[pos] | (bytes[pos + 1] << 8)); },
    slice(pos, n, what) { need(pos, n, what); return bytes.slice(pos, pos + n); },
  };
}

/**
 * Decode the `UIData` scene bank (`df1882_0`) exactly as `UIData::load
 * @0xcee3c` walks it. Requires exact EOF; throws on any malformed record.
 *
 * `expectScenes` / `expectComponents` (when given) are cross-checked against
 * the in-file values and a disagreement throws with BOTH real numbers — the
 * grammar is never bent to hit a spec.
 */
export function decodeUIData(bytes, { name = '', expectScenes = null, expectComponents = null } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('rop4 ui-data: bytes must be a Uint8Array');
  const r = reader(bytes);
  let pos = 0;

  const headerLength = r.u8(pos, 'header length'); pos += 1;
  const header = r.slice(pos, headerLength, 'header block'); pos += headerLength;
  pos += 1; // @0xcee58 add r5,r5,#2 jumps from N to N+2; the byte at N+1 is never read
  const groupCount = r.u8(pos, 'pre-scene group count'); pos += 1;

  for (let g = 0; g < groupCount; g += 1) {
    const skip = r.u8(pos, `group ${g} skip`); pos += 2; // @0xcee78 add r6,r6,#2
    const probe = pos + skip; // @0xcee80 add r2,r6,r2
    const tail = r.u8(probe, `group ${g} tail length`); // @0xcee84 ldrb r1,[r4,r2]
    pos = probe + 1 + tail; // @0xcee90 add r6,r2,r1
  }

  const sceneCount = r.u8(pos, 'scene count'); pos += 1; // @0xcee98
  if (sceneCount === 0) throw fail(bytes, pos - 1, `${name || 'record'}: zero scenes is not a valid UI bank`);
  if (expectScenes !== null && sceneCount !== expectScenes) {
    throw fail(bytes, pos - 1, `${name || 'record'}: sceneCount ${sceneCount} != expected ${expectScenes}`);
  }

  const scenes = [];
  let componentTotal = 0;
  let frameTotal = 0;
  let subTotal = 0;

  for (let s = 0; s < sceneCount; s += 1) {
    const sceneStart = pos;
    const nameLength = r.u8(pos, `scene ${s} name length`); pos += 1; // @0xceecc
    const sceneName = r.slice(pos, nameLength, `scene ${s} name`); pos += nameLength; // memcpy @0xceee0 (no bound check)
    const flag = r.u8(pos, `scene ${s} flag`); pos += 1; // @0xceef4
    const componentCount = r.u8(pos, `scene ${s} component count`); pos += 1; // @0xcef04

    const components = [];
    for (let c = 0; c < componentCount; c += 1) {
      const compStart = pos;
      const cNameLength = r.u8(pos, `scene ${s} comp ${c} name length`); pos += 1; // @0xcef34
      const compName = r.slice(pos, cNameLength, `scene ${s} comp ${c} name`); pos += cNameLength; // memcpy @0xcef48 (no bound check)
      const x = r.s16(pos, `scene ${s} comp ${c} x`); pos += 2; // @0xcef58
      const y = r.s16(pos, `scene ${s} comp ${c} y`); pos += 2; // @0xcef68
      const wPercent = r.u8(pos, `scene ${s} comp ${c} wPercent`); pos += 1; // @0xcef78
      const hPercent = r.u8(pos, `scene ${s} comp ${c} hPercent`); pos += 1; // @0xcef88
      const id = r.u8(pos, `scene ${s} comp ${c} id`); pos += 1; // @0xcef98 (wire u8 -> u16)
      const action = r.s8(pos, `scene ${s} comp ${c} action`); pos += 1; // @0xcefa8
      const frameCount = r.u8(pos, `scene ${s} comp ${c} frame count`); pos += 1; // @0xcefac

      const frames = [];
      for (let f = 0; f < frameCount; f += 1) {
        const dx = r.s16(pos, `scene ${s} comp ${c} frame ${f} dx`); pos += 2; // @0xcefe4
        const dy = r.s16(pos, `scene ${s} comp ${c} frame ${f} dy`); pos += 2; // @0xceff0
        const fw = r.s16(pos, `scene ${s} comp ${c} frame ${f} w`); pos += 2; // @0xceffc
        const fh = r.s16(pos, `scene ${s} comp ${c} frame ${f} h`); pos += 2; // @0xcf010
        frames.push(Object.freeze({ dx, dy, w: fw, h: fh }));
      }
      frameTotal += frameCount;

      const subCount = r.u8(pos, `scene ${s} comp ${c} sub count`); pos += 1; // @0xcf02c
      const subs = [];
      for (let k = 0; k < subCount; k += 1) {
        const a = r.u16(pos, `sub ${k} a`); pos += 2; // @0xcf06c
        const b = r.u16(pos, `sub ${k} b`); pos += 2; // @0xcf080
        const cv = r.u8(pos, `sub ${k} c`); pos += 1; // @0xcf090
        const len0 = r.u8(pos, `sub ${k} str0 length`); pos += 1; // @0xcf094
        const str0 = latin1(r.slice(pos, len0, `sub ${k} str0`)); pos += len0; // @0xcf0a8
        const len1 = r.u8(pos, `sub ${k} str1 length`); pos += 1; // @0xcf0ac
        const str1 = latin1(r.slice(pos, len1, `sub ${k} str1`)); pos += len1; // @0xcf0c0
        subs.push(Object.freeze({ a, b, c: cv, str0, str1 }));
      }
      subTotal += subCount;

      components.push(Object.freeze({
        index: c,
        name: latin1(compName),
        label: stripNul(latin1(compName)),
        x, y, wPercent, hPercent, id, action,
        frames: Object.freeze(frames),
        subs: Object.freeze(subs),
        // runtime fields, initialized exactly as UIData::load @0xcf0e4.. does
        runtime: Object.freeze({ activated: 0, frame: 0, sprReplay: 0, sprEndFrm: 0, single: 0, enabled: 1 }),
        wireOffset: compStart,
      }));
    }

    componentTotal += componentCount;
    scenes.push(Object.freeze({
      index: s,
      name: latin1(sceneName),
      label: stripNul(latin1(sceneName)),
      flag,
      reserved16: 0,
      componentCount,
      components: Object.freeze(components),
      wireOffset: sceneStart,
    }));
  }

  if (expectComponents !== null && componentTotal !== expectComponents) {
    throw fail(bytes, pos, `${name || 'record'}: componentTotal ${componentTotal} != expected ${expectComponents}`);
  }
  if (pos !== bytes.length) {
    throw fail(bytes, pos, `${name || 'record'}: walk consumed ${pos} of ${bytes.length} bytes (residue ${bytes.length - pos})`);
  }

  return Object.freeze({
    name,
    header,
    headerText: latin1(header),
    groupCount,
    sceneCount,
    componentTotal,
    frameTotal,
    subTotal,
    bytes: pos,
    exactEof: true,
    scenes: Object.freeze(scenes),
  });
}

/* ====================== geometry + the touch hit walk ===================== */

/**
 * One frame's absolute hit box, exactly as `Event_GetConditionTouch @0xd0a64`
 * builds it: `right = comp.x + screenW*wPercent/100`,
 * `bottom = comp.y + screenH*hPercent/100`, then `x = right+frame.dx`,
 * `y = bottom+frame.dy`, size = frame `{w,h}`. (Division is the native signed
 * `/100` via the 0x51eb851f magic — truncation toward zero.)
 */
export function componentFrameBox(scene, comp, frame, { W = ROP4_SCREEN.W, H = ROP4_SCREEN.H } = {}) {
  const right = comp.x + truncDiv100(W * comp.wPercent);
  const bottom = comp.y + truncDiv100(H * comp.hPercent);
  const x0 = right + frame.dx;
  const y0 = bottom + frame.dy;
  return { x0, y0, w: frame.w, h: frame.h, x1: x0 + frame.w, y1: y0 + frame.h };
}

/**
 * `UIInterpreter::Event_Collision_Check @0xd0150` — the native point-in-box
 * with its EXACT edge semantics (and without an anchor bitmask):
 *   - `y0 < 0`            -> miss (no clamp on Y)
 *   - `x0` is clamped to `max(x0, 0)`
 *   - left  edge: `tx >= max(x0,0)`        INCLUSIVE
 *   - right edge: `tx <= max(x0,0) + w`    INCLUSIVE
 *   - top   edge: `ty >  y0`               EXCLUSIVE (strict)
 *   - bottom edge:`ty <= y0 + h`           INCLUSIVE
 * The far edge (right/bottom) is INCLUSIVE; the top edge is the one strict
 * bound. See the disassembly: `blt miss` (x lo), `bgt miss` (x hi),
 * `cmp r3,r0 / cmpge r0,r2 / movle #0 / movgt #1`.
 */
export function collisionCheck(x0, y0, w, h, tx, ty) {
  if (y0 < 0) return false;
  const left = x0 < 0 ? 0 : x0;
  if (tx < left) return false;
  if (tx > left + w) return false;
  if (!(ty > y0)) return false;
  if (ty > y0 + h) return false;
  return true;
}

/**
 * Walk one scene for the FIRST frame whose box contains the point — the
 * `Event_GetConditionTouch @0xd0a64` order: components 0..count-1 (stride
 * 0x40), frames 0..frameCount-1 (stride 8). A hit RETURNS immediately (press
 * kind 2 / release kind 3 both branch to the publish blocks @0xd0c88/@0xd0cd8
 * and then return), so this is FIRST-HIT-WINS in array order — there is no
 * z-order / last-wins step.
 *
 * `isHittable(comp)` defaults to the native gate:
 *   `(activated != 0 || single != 0) && enabled != 0 && frameCount > 0`
 * (`@0xd0ab4..@0xd0afc`). On load `activated=0, single=0, enabled=1`, so a
 * member is inert until the script activates it; pass a predicate to probe the
 * raw geometry.
 */
export function hitComponentAt(decoded, sceneIndex, x, y, { W = ROP4_SCREEN.W, H = ROP4_SCREEN.H, isHittable = null } = {}) {
  if (!decoded || !Array.isArray(decoded.scenes)) throw new TypeError('rop4 ui-data: hitComponentAt needs a decoded UI bank');
  const scene = decoded.scenes[sceneIndex];
  if (!scene) throw new RangeError(`rop4 ui-data: no scene ${sceneIndex}`);
  const gate = isHittable || ((comp) => {
    const rt = comp.runtime;
    return (rt.activated !== 0 || rt.single !== 0) && rt.enabled !== 0;
  });
  for (const comp of scene.components) {
    if (!gate(comp)) continue;
    if (comp.frames.length === 0) continue;
    for (let f = 0; f < comp.frames.length; f += 1) {
      const box = componentFrameBox(scene, comp, comp.frames[f], { W, H });
      if (collisionCheck(box.x0, box.y0, box.w, box.h, x, y)) {
        return { sceneIndex, componentIndex: comp.index, frameIndex: f, component: comp, box };
      }
    }
  }
  return null;
}

/**
 * A faithful, minimal `UIInterpreter` touch model: mutable runtime flags plus
 * `notifyTouch*` publish semantics.
 *
 * Native `notifyTouchPressed/Released/Dragged @0xd182c/@0xd17e8/@0xd17a4` set
 * `+0x9c` kind, `+0x94/+0x98` touch x/y, then (when `+0x8c == 0`) enter
 * `Event_GetConditionTouch`. Press publishes `+0xa0 = 1, +0xa1 = 1,
 * +0xa2 = compIndex, +0xa4 = frameIndex` and calls `UICore` vtable[0x10];
 * it refuses a second press while `+0xa0 != 0`. Release only acts when
 * `+0xa0 != 0`, clears it, resets `+0xa2/+0xa4 = -1`, and calls vtable[0x14].
 * A miss returns 0 and touches nothing. Drag (`kind 4`) returns the first
 * collision without publishing (the drag-out release block @0xd0bd0 is not
 * modelled here; it is not part of press/release routing).
 */
export function createRoP4UI(decoded, { W = ROP4_SCREEN.W, H = ROP4_SCREEN.H } = {}) {
  if (!decoded || !Array.isArray(decoded.scenes)) throw new TypeError('rop4 ui-data: createRoP4UI needs a decoded UI bank');
  const runtime = decoded.scenes.map((scene) => scene.components.map(() => ({
    activated: 0, frame: 0, sprReplay: 0, sprEndFrm: 0, single: 0, enabled: 1,
  })));

  let sceneIndex = 0;
  let kind = 0;
  let x = 0;
  let y = 0;
  let down = false;
  let hitComponent = -1;
  let hitFrame = -1;
  let lastCallback = null;

  const sceneOf = (i) => {
    const s = decoded.scenes[i];
    if (!s) throw new RangeError(`rop4 ui-data: no scene ${i}`);
    return s;
  };
  const rtOf = (si, ci) => {
    sceneOf(si);
    const comp = decoded.scenes[si].components[ci];
    if (!comp) throw new RangeError(`rop4 ui-data: scene ${si} has no component ${ci}`);
    return runtime[si][ci];
  };
  function findHit(x0, y0) {
    const scene = sceneOf(sceneIndex);
    for (const comp of scene.components) {
      const rt = runtime[sceneIndex][comp.index];
      if (!((rt.activated !== 0 || rt.single !== 0) && rt.enabled !== 0)) continue;
      if (comp.frames.length === 0) continue;
      for (let f = 0; f < comp.frames.length; f += 1) {
        const box = componentFrameBox(scene, comp, comp.frames[f], { W, H });
        if (collisionCheck(box.x0, box.y0, box.w, box.h, x0, y0)) {
          return { componentIndex: comp.index, frameIndex: f, box };
        }
      }
    }
    return null;
  }

  function notifyTouch(touchKind, tx, ty) {
    kind = touchKind;
    x = tx;
    y = ty;
    if (touchKind === TOUCH_PRESS) {
      if (down) return 0; // @0xd0c88: a press while +0xa0 != 0 is ignored
      const hit = findHit(tx, ty);
      if (!hit) return 0;
      down = true;
      hitComponent = hit.componentIndex;
      hitFrame = hit.frameIndex;
      lastCallback = 'press';
      return 1;
    }
    if (touchKind === TOUCH_RELEASE) {
      const hit = findHit(tx, ty);
      if (!hit || !down) return 0; // @0xd0cd8: release needs a prior down
      down = false;
      hitComponent = -1;
      hitFrame = -1;
      lastCallback = 'release';
      return 1;
    }
    if (touchKind === TOUCH_DRAGGED) {
      return findHit(tx, ty) ? 1 : 0;
    }
    return 0;
  }

  return {
    notifyTouch,
    setScene(i) { sceneIndex = i; sceneOf(i); return sceneIndex; },
    getScene() { return sceneIndex; },
    setActivated(si, ci, v) { rtOf(si, ci).activated = v ? 1 : 0; return v ? 1 : 0; },
    setSingle(si, ci, v) { rtOf(si, ci).single = v ? 1 : 0; return v ? 1 : 0; },
    setEnabled(si, ci, v) { rtOf(si, ci).enabled = v ? 1 : 0; return v ? 1 : 0; },
    setFrame(si, ci, f) { rtOf(si, ci).frame = f & 0xff; return f & 0xff; },
    runtime: (si, ci) => rtOf(si, ci),
    get down() { return down; },
    get lastHit() { return { componentIndex: hitComponent, frameIndex: hitFrame }; },
    get lastCallback() { return lastCallback; },
    get lastTouch() { return { kind, x, y }; },
    get screen() { return { W, H }; },
  };
}