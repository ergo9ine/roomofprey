/** [p5-S07] cGameManager extra-unlock popup: AddExtraPopup @0x10bb1c, ProcExtraPopSpr @0x10b244,
 *  SetExtraPopState @0x10b0b4, DrawExtraPopSpr @0x10b264 (called every frame by cGameManager::Run
 *  after the env draw procs), ExtraPop_NetCB @0x10b184, FreeExtraPopSpr @0x10b00a. Self-timed (no input). */
import { applyRoP5Patch } from '../core/patches/policy.js';
import { getRoP5Text } from '../core/tables.js';

export const ROP5_EXTRAPOP = Object.freeze({
  spriteSet: 295, // [xls+0x94]+0xec = SET_40 row 59 (ChangeExtraPopSprMot @0x10a170-74)
  holdFrames: 20, // [gm+0x34] = 0x14 @0x10b0e2
  // NextCut calls until IsEnd per action of set 295 (1_295.bin: every cut duration 0).
  actionTicks: Object.freeze([1, 22, 10, 1, 22, 10, 2, 22, 10]),
  netReq: 0x42,
  uploadReq: 0x40,
  uploadLo: 0x21,
  uploadHi: 0x24, // ExtraPop_NetCB @0x10b1be-c4: 0x20 < idx <= 0x24
  x: 0, // DrawExtraPopSpr @0x10b264 anchor x
  y: 320, // DrawExtraPopSpr @0x10b264 anchor y (design 960x640)
});
const s8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;

const EXTRAPOP_TITLE_SHEETS = Object.freeze({
  1: Object.freeze({ sheet: 'SET_10', stride: 12 }),
  2: Object.freeze({ sheet: 'SET_13', stride: 16 }),
  3: Object.freeze({ sheet: 'SET_11', stride: 16 }),
});

function extraPopTableTitle(tables, kind, idx) {
  const spec = EXTRAPOP_TITLE_SHEETS[kind];
  const sheet = spec ? tables?.sheets?.[spec.sheet] : null;
  if (!sheet?.rows || !Number.isInteger(idx) || idx < 0 || idx >= (sheet.count ?? 0)) return null;
  const off = idx * spec.stride + 8;
  if (off + 4 > sheet.rows.byteLength) return null;
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  try {
    return getRoP5Text(tables, 'pool', view.getUint32(off, true));
  } catch {
    /* expected: a partial host fixture can lack the pool entry; title falls back to null */
    return null;
  }
}

function resolveExtraPopTitle(kind, idx, opts, explicit) {
  if (typeof explicit === 'string' && explicit.length > 0) return explicit;
  if (typeof opts.titleResolver === 'function') {
    try {
      const resolved = opts.titleResolver(kind, idx);
      if (typeof resolved === 'string' && resolved.length > 0) return resolved;
    } catch {
      /* expected: an injected title resolver may throw on a hostless fixture */
    }
  }
  if (Array.isArray(opts.titles)) {
    const direct = opts.titles[kind]?.[idx];
    if (typeof direct === 'string' && direct.length > 0) return direct;
  }
  if (opts.tables) {
    const title = extraPopTableTitle(opts.tables, kind, idx);
    if (typeof title === 'string' && title.length > 0) return title;
  }
  return null;
}

function shouldFireExtraUpload(front, patchPolicy) {
  if (!(front.idx > ROP5_EXTRAPOP.uploadLo - 1 && front.idx <= ROP5_EXTRAPOP.uploadHi)) return false;
  if (front.kind === 1) return true;
  return !applyRoP5Patch(patchPolicy, 'ROP5-B13', 'extraPopup.uploadKindGate', { kind: front.kind, idx: front.idx });
}

export function createRoP5ExtraPop({
  netGuard = () => 0,
  onNet = () => {},
  onExtraSet = () => {},
  patchPolicy = null,
  tables = null,
  titleResolver = null,
  titles = null,
} = {}) {
  const opts = { tables, titleResolver, titles };
  const queue = []; // deque @gm+0xc
  let cb = null; // [gm+0x4c]/[gm+0x48]
  let sprite = null; // [gm+8]
  let state = 0; // [gm+0x36]
  let hold = 0; // [gm+0x34]
  let curKind = 0; // [gm+0x38]
  let last = null; // what the latest step drew (paint data for S18)
  const changeMot = (action) => { // ChangeExtraPopSprMot @0x10a154 -> SetSprite | ChangeAction (SetActionIndex @0x1928d8)
    if (sprite === null) { sprite = { action, ticks: 0, end: false }; return; }
    if (sprite.action !== action) { sprite.action = action; sprite.ticks = 0; }
    sprite.end = false;
  };
  const netCb = (req) => { // ExtraPop_NetCB @0x10b184 (offline same-frame reply; the native result is not tested)
    const front = queue[0];
    if (req === ROP5_EXTRAPOP.netReq) {
      if (front.kind === 2) onExtraSet(2, front.idx); // SetSwitchExtra(2, idx, 1, 0, 0, 0, 0) @0x10b1b2
      if (shouldFireExtraUpload(front, patchPolicy)) {
        onNet(ROP5_EXTRAPOP.uploadReq, front);
        netCb(ROP5_EXTRAPOP.uploadReq);
        return;
      }
    }
    setState(4); // @0x10b228 (both legs)
  };
  function setState(s) { // SetExtraPopState @0x10b0b4
    state = s;
    const base = 3 * (curKind - 1);
    if (s === 1) changeMot(base + 1);
    else if (s === 2) { hold = ROP5_EXTRAPOP.holdFrames; changeMot(base); }
    else if (s === 3) {
      if (!queue[0]) { setState(4); return; }
      onNet(ROP5_EXTRAPOP.netReq, queue[0]);
      netCb(ROP5_EXTRAPOP.netReq);
    } else if (s === 4) changeMot(base + 2);
    else if (s === 5) { // FreeExtraPopSpr(0) @0x10b00a
      queue.shift();
      sprite = null;
      if (queue.length === 0 && cb) { const f = cb; cb = null; f(); }
    }
  }
  return {
    add(kind, idx, callback = null, title = null) { // AddExtraPopup @0x10bb1c
      if (netGuard() !== 0) return false; // [GS+0x27] @0x10bb32-36
      if (((kind - 1) & 0xff) > 2) return false; // @0x10bb38-3e
      const entry = { kind: s8(kind), idx: s16(idx) };
      const resolved = resolveExtraPopTitle(entry.kind, entry.idx, opts, title);
      if (resolved !== null) entry.title = resolved;
      queue.push(entry);
      if (callback) cb = callback; // single slot, last wins (@0x10bb6e-72)
      return true;
    },
    step() { // DrawExtraPopSpr @0x10b264
      if (queue.length && sprite === null && queue[0]) { curKind = queue[0].kind; setState(1); } // ProcExtraPopSpr
      if (sprite === null) { last = null; return; }
      // cGameSprite::Draw draws the current cut (@0x192ae6), THEN NextCut (@0x192aec). Durations are all 0,
      // so the drawn cut index equals the ticks so far; the state is the pre-transition one (text in 2/3).
      const front = queue[0];
      last = Object.freeze({
        set: ROP5_EXTRAPOP.spriteSet,
        action: sprite.action,
        cut: sprite.ticks,
        state,
        kind: curKind,
        idx: front.idx,
        title: front.title ?? null,
        x: ROP5_EXTRAPOP.x,
        y: ROP5_EXTRAPOP.y,
      });
      sprite.ticks += 1; // Draw mode 1 -> NextCut @0x192aec
      if (sprite.ticks >= ROP5_EXTRAPOP.actionTicks[sprite.action]) { sprite.ticks = 0; sprite.end = true; }
      if (state === 2) {
        hold = s16(hold - 1);
        if (hold <= 0) setState(3); // @0x10b436-46
      } else if (sprite.end) {
        if (state === 1) setState(2);
        else if (state === 4) setState(5); // IsEnd @0x10b44c
      }
    },
    holdsCallback: () => cb !== null,
    drawn: () => last, // {set, action (= data index), cut, state, kind, idx, title, x, y} or null
    reset() { queue.length = 0; sprite = null; state = 0; cb = null; last = null; }, // FreeExtraPopSpr(1) shape: drop, no call
    snapshot() {
      return sprite === null ? null : Object.freeze({
        kind: curKind, idx: queue[0]?.idx ?? null, state, action: sprite.action,
        tick: sprite.ticks, hold, queued: queue.length, set: ROP5_EXTRAPOP.spriteSet,
      });
    },
  };
}
